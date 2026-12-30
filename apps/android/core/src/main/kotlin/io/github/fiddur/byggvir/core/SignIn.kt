package io.github.fiddur.byggvir.core

import okhttp3.HttpUrl.Companion.toHttpUrl
import okio.ByteString.Companion.encodeUtf8
import okio.ByteString.Companion.toByteString
import java.net.URI
import java.net.URLDecoder
import java.security.SecureRandom

const val CLIENT = "byggvir-android"

data class SignInStarted(val address: String, val state: String, val verifier: String)

sealed interface SignInAnswer {
    data class Code(val code: String) : SignInAnswer

    data object Declined : SignInAnswer

    data object NotOurs : SignInAnswer

    data object OtherAddress : SignInAnswer
}

private fun ByteArray.inAddress(): String = toByteString().base64Url().trimEnd('=')

private fun secret(random: SecureRandom): String = ByteArray(32).also(random::nextBytes).inAddress()

fun startSignIn(address: String, random: SecureRandom = SecureRandom()): SignInStarted =
    SignInStarted(address, state = secret(random), verifier = secret(random))

fun signInPage(started: SignInStarted, back: String, phone: String): String =
    "${started.address}/oauth/authorize".toHttpUrl().newBuilder()
        .addQueryParameter("response_type", "code")
        .addQueryParameter("client_id", CLIENT)
        .addQueryParameter("redirect_uri", back)
        .addQueryParameter("code_challenge", started.verifier.encodeUtf8().sha256().toByteArray().inAddress())
        .addQueryParameter("code_challenge_method", "S256")
        .addQueryParameter("state", started.state)
        .addQueryParameter("device_name", phone)
        .build()
        .toString()

internal fun fieldsIn(address: String): Map<String, String> =
    (runCatching { URI(address).rawQuery }.getOrNull() ?: "")
        .split("&")
        .filter { "=" in it }
        .associate { field ->
            val (name, value) = field.split("=", limit = 2).map { URLDecoder.decode(it, "UTF-8") }
            name to value
        }

fun readSignIn(started: SignInStarted, back: String): SignInAnswer {
    val fields = runCatching { fieldsIn(back) }.getOrDefault(emptyMap())
    if (fields["state"] != started.state || "iss" !in fields) return SignInAnswer.NotOurs
    if (fields["iss"] != started.address) return SignInAnswer.OtherAddress

    return fields["code"]?.let(SignInAnswer::Code) ?: SignInAnswer.Declined
}

data class Opening(val address: String, val path: String)

fun openingIn(link: String, plainHosts: Set<String> = emptySet()): Opening? {
    if (!link.startsWith("byggvir://open?")) return null
    val fields = runCatching { fieldsIn(link) }.getOrDefault(emptyMap())
    val address = fields["address"]?.let { serverAddressIn(it, plainHosts) } ?: return null

    return Opening(address, fields["path"].orEmpty())
}

private val RECIPE_PATH = Regex("^/r/([a-z0-9-]+)(?:\\?(?:.*&)?key=([\\w-]+))?(?:[?&#].*)?$")

data class RecipeLink(val slug: String, val key: String?)

fun recipeIn(path: String): RecipeLink? =
    RECIPE_PATH.find(path)?.let { RecipeLink(it.groupValues[1], it.groupValues[2].ifEmpty { null }) }

private val WEB_ADDRESS = Regex("https?://\\S+", RegexOption.IGNORE_CASE)

fun webAddressIn(shared: String): String? = WEB_ADDRESS.find(shared)?.value?.trimEnd('.', ',', ')', '"', '\'', '>')
