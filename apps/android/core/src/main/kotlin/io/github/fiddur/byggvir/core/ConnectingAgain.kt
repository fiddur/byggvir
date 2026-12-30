package io.github.fiddur.byggvir.core

import okhttp3.OkHttpClient
import java.io.IOException
import java.net.SocketTimeoutException
import java.time.Duration

private class Connected(var isSo: Boolean = false)

private val IOException.isUnanswered: Boolean
    get() = (listOf(this) + suppressed).any { it is SocketTimeoutException }

fun OkHttpClient.tryingToConnectAgain(patience: Duration = Duration.ofSeconds(5)): OkHttpClient = newBuilder()
    .connectTimeout(patience)
    .addInterceptor { chain ->
        val connected = Connected()
        val asked = chain.request().newBuilder().tag(Connected::class.java, connected).build()
        try {
            chain.proceed(asked)
        } catch (failure: IOException) {
            if (connected.isSo || !failure.isUnanswered) throw failure
            chain.proceed(asked)
        }
    }
    .addNetworkInterceptor { chain ->
        chain.request().tag(Connected::class.java)?.isSo = true
        chain.proceed(chain.request())
    }
    .build()
