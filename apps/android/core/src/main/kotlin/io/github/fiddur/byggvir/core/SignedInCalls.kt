package io.github.fiddur.byggvir.core

import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException

private const val HEADER = "Authorization"
private const val BEFORE_TOKEN = "Bearer "

private fun Request.with(token: String): Request = newBuilder().header(HEADER, BEFORE_TOKEN + token).build()

private fun TokenKeeper.orStop(token: String?): String? =
    if (token == null && isSignedIn) throw IOException("The server did not renew the sign-in") else token

fun OkHttpClient.signedInWith(keeper: TokenKeeper): OkHttpClient = newBuilder()
    .addInterceptor { chain ->
        val token = keeper.orStop(runBlocking { keeper.access() })
        chain.proceed(if (token == null) chain.request() else chain.request().with(token))
    }
    .authenticator { _, response ->
        val refused = response.request.header(HEADER)?.removePrefix(BEFORE_TOKEN)
        if (refused == null || response.priorResponse != null) {
            null
        } else {
            keeper.orStop(runBlocking { keeper.accessAfter(refused) })?.let { response.request.with(it) }
        }
    }
    .build()
