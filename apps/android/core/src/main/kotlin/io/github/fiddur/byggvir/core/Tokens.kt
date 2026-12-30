package io.github.fiddur.byggvir.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.time.Duration
import java.time.Instant

data class Tokens(val access: String, val refresh: String, val until: Instant)

sealed interface TokenAnswer {
    data class Given(val tokens: Tokens) : TokenAnswer

    data object Refused : TokenAnswer

    data object NoAnswer : TokenAnswer
}

@Serializable
private data class TokensGiven(
    @SerialName("access_token") val access: String,
    @SerialName("refresh_token") val refresh: String,
    @SerialName("expires_in") val seconds: Long,
)

@Serializable
private data class TokensRefused(val error: String)

private val json = Json { ignoreUnknownKeys = true }

class TokenDesk(client: OkHttpClient, private val address: String, private val now: () -> Instant) {
    private val client = client.newBuilder().retryOnConnectionFailure(false).followRedirects(false).build()

    suspend fun withCode(code: String, started: SignInStarted, back: String): TokenAnswer = ask(
        "grant_type" to "authorization_code",
        "code" to code,
        "code_verifier" to started.verifier,
        "redirect_uri" to back,
    )

    suspend fun renewed(tokens: Tokens): TokenAnswer =
        ask("grant_type" to "refresh_token", "refresh_token" to tokens.refresh)

    suspend fun giveBack(tokens: Tokens): Boolean =
        post("revoke", listOf("token" to tokens.refresh))?.let { (status, _) -> status == 200 } ?: false

    private suspend fun ask(vararg fields: Pair<String, String>): TokenAnswer {
        val (status, body) = post("token", fields.toList() + ("client_id" to CLIENT)) ?: return TokenAnswer.NoAnswer

        return try {
            when (status) {
                200 -> json.decodeFromString<TokensGiven>(body).let {
                    TokenAnswer.Given(Tokens(it.access, it.refresh, now().plusSeconds(it.seconds)))
                }

                400 -> if (json.decodeFromString<TokensRefused>(body).error == "invalid_grant") {
                    TokenAnswer.Refused
                } else {
                    TokenAnswer.NoAnswer
                }

                else -> TokenAnswer.NoAnswer
            }
        } catch (_: SerializationException) {
            TokenAnswer.NoAnswer
        }
    }

    private suspend fun post(path: String, fields: List<Pair<String, String>>): Pair<Int, String>? =
        withContext(Dispatchers.IO) {
            val form = FormBody.Builder().apply { fields.forEach { (name, value) -> add(name, value) } }.build()
            try {
                client.newCall(Request.Builder().url("$address/oauth/$path").post(form).build()).execute().use {
                    it.code to it.body.string()
                }
            } catch (_: IOException) {
                null
            }
        }
}

interface TokenShelf {
    fun read(): Tokens?

    fun save(tokens: Tokens?)
}

private val EARLY = Duration.ofMinutes(1)

class TokenKeeper(
    private val shelf: TokenShelf,
    private val desk: TokenDesk,
    private val now: () -> Instant,
    private val onSignedOut: () -> Unit,
) {
    private val one = Mutex()

    val isSignedIn: Boolean
        get() = shelf.read() != null

    suspend fun access(): String? = one.withLock {
        val tokens = shelf.read() ?: return null
        if (now() < tokens.until - EARLY) tokens.access else renew(tokens)
    }

    suspend fun accessAfter(refused: String): String? = one.withLock {
        val tokens = shelf.read() ?: return null
        if (tokens.access == refused) renew(tokens) else tokens.access
    }

    suspend fun signedIn(tokens: Tokens) = one.withLock { shelf.save(tokens) }

    suspend fun forget(): Tokens? = one.withLock { shelf.read().also { shelf.save(null) } }

    private suspend fun renew(tokens: Tokens): String? = when (val answer = desk.renewed(tokens)) {
        is TokenAnswer.Given -> {
            shelf.save(answer.tokens)
            answer.tokens.access
        }

        TokenAnswer.Refused -> {
            shelf.save(null)
            onSignedOut()
            null
        }

        TokenAnswer.NoAnswer -> null
    }
}
