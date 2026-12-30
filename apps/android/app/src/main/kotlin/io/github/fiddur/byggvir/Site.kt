package io.github.fiddur.byggvir

import android.annotation.SuppressLint
import android.content.SharedPreferences
import android.os.SystemClock
import androidx.core.content.edit
import io.github.fiddur.byggvir.core.Me
import io.github.fiddur.byggvir.core.Server
import io.github.fiddur.byggvir.core.Shelf
import io.github.fiddur.byggvir.core.SignInAnswer
import io.github.fiddur.byggvir.core.SignInStarted
import io.github.fiddur.byggvir.core.TokenAnswer
import io.github.fiddur.byggvir.core.TokenDesk
import io.github.fiddur.byggvir.core.TokenKeeper
import io.github.fiddur.byggvir.core.TokenShelf
import io.github.fiddur.byggvir.core.Tokens
import io.github.fiddur.byggvir.core.readSignIn
import io.github.fiddur.byggvir.core.signInPage
import io.github.fiddur.byggvir.core.signedInWith
import io.github.fiddur.byggvir.core.startSignIn
import io.github.fiddur.byggvir.core.wire
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.serializer
import okhttp3.OkHttpClient
import java.io.File
import java.io.IOException
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap

private const val OWNER = "address"
private const val ACCESS = "access"
private const val REFRESH = "refresh"
private const val UNTIL = "until"
private const val STATE = "state"
private const val VERIFIER = "verifier"

@SuppressLint("ApplySharedPref", "UseKtx")
private class SavedTokens(private val saved: SharedPreferences, private val address: String) : TokenShelf {
    private val isOurs: Boolean
        get() = saved.getString(OWNER, null) == address

    override fun read(): Tokens? {
        if (!isOurs) return null
        val access = saved.getString(ACCESS, null) ?: return null
        val refresh = saved.getString(REFRESH, null) ?: return null

        return Tokens(access, refresh, Instant.ofEpochMilli(saved.getLong(UNTIL, 0)))
    }

    override fun save(tokens: Tokens?) {
        if (tokens == null && !isOurs) return
        val change = saved.edit()
        if (tokens == null) {
            change.remove(OWNER).remove(ACCESS).remove(REFRESH).remove(UNTIL)
        } else {
            change.putString(OWNER, address)
                .putString(ACCESS, tokens.access)
                .putString(REFRESH, tokens.refresh)
                .putLong(UNTIL, tokens.until.toEpochMilli())
        }
        if (!change.commit() && tokens != null) throw IOException("The sign-in could not be saved")
    }
}

enum class SigningIn { DONE, DECLINED, NOT_OURS, OTHER_ADDRESS, USED_UP, NO_ANSWER, NOT_SAVED }

class Site(
    val address: String,
    private val saved: SharedPreferences,
    client: OkHttpClient,
    folder: File,
    private val phoneName: String,
    private val scope: CoroutineScope,
) {
    private val desk = TokenDesk(client, address, Instant::now)
    private val keeper = TokenKeeper(SavedTokens(saved, address), desk, Instant::now, onSignedOut = ::becameSomeoneElse)
    val server = Server(address, client.signedInWith(keeper), Shelf(folder))
    private val pages = ConcurrentHashMap<String, Page<*>>()
    private val current = MutableStateFlow(0)

    val era: StateFlow<Int> = current

    val me: Page<Me> = page("/api/me")

    val hasTokens: Boolean get() = keeper.isSignedIn

    inline fun <reified T : Any> page(path: String): Page<T> = page(path, wire.serializersModule.serializer())

    @Suppress("UNCHECKED_CAST")
    fun <T : Any> page(path: String, how: KSerializer<T>): Page<T> =
        pages.getOrPut(path) { Page(server, path, how, SystemClock::elapsedRealtime) } as Page<T>

    fun changed(vararg paths: String) {
        val wanted = paths.toSet()
        pages.values.filter { page -> wanted.any { page.path.startsWith(it) } }.forEach(Page<*>::isOld)
        current.update { it + 1 }
    }

    fun picture(id: String, isSmall: Boolean = false): String = "$address/img/$id${if (isSmall) "-thumb" else ""}.jpg"

    fun whole(url: String): String = if (url.startsWith("/")) "$address$url" else url

    fun startSignIn(): String {
        val started = startSignIn(address)
        saved.edit {
            putString(STATE, started.state)
            putString(VERIFIER, started.verifier)
        }

        return signInPage(started, SIGNED_IN, phoneName)
    }

    suspend fun finishSignIn(back: String): SigningIn {
        val started = started() ?: return SigningIn.NOT_OURS

        return when (val answer = readSignIn(started, back)) {
            is SignInAnswer.Code -> {
                forgetStarted()
                take(desk.withCode(answer.code, started, SIGNED_IN))
            }

            SignInAnswer.Declined -> {
                forgetStarted()
                SigningIn.DECLINED
            }

            SignInAnswer.NotOurs -> SigningIn.NOT_OURS

            SignInAnswer.OtherAddress -> {
                forgetStarted()
                SigningIn.OTHER_ADDRESS
            }
        }
    }

    suspend fun signOut() {
        val tokens = keeper.forget()
        withContext(Dispatchers.IO) { server.forgetAll() }
        pages.values.forEach(Page<*>::empty)
        current.update { it + 1 }
        scope.launch { me.refresh() }
        if (tokens != null) scope.launch { desk.giveBack(tokens) }
    }

    private suspend fun take(answer: TokenAnswer): SigningIn = when (answer) {
        is TokenAnswer.Given -> try {
            keeper.signedIn(answer.tokens)
            pages.values.forEach(Page<*>::isOld)
            me.refresh()
            current.update { it + 1 }
            SigningIn.DONE
        } catch (_: IOException) {
            SigningIn.NOT_SAVED
        }

        TokenAnswer.Refused -> SigningIn.USED_UP

        TokenAnswer.NoAnswer -> SigningIn.NO_ANSWER
    }

    private fun becameSomeoneElse() {
        scope.launch {
            pages.values.forEach(Page<*>::isOld)
            me.refresh()
            current.update { it + 1 }
        }
    }

    private fun started(): SignInStarted? {
        val state = saved.getString(STATE, null) ?: return null
        val verifier = saved.getString(VERIFIER, null) ?: return null

        return SignInStarted(address, state, verifier)
    }

    private fun forgetStarted() = saved.edit {
        remove(STATE)
        remove(VERIFIER)
    }

    companion object {
        const val SIGNED_IN = "${BuildConfig.APPLICATION_ID}:/signed-in"
    }
}
