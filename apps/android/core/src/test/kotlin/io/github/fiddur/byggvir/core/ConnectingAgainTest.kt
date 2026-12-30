package io.github.fiddur.byggvir.core

import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.ConnectException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketAddress
import java.net.SocketTimeoutException
import java.time.Duration
import javax.net.SocketFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class ConnectingAgainTest {
    private val server = MockWebServer()
    private val here = InetAddress.getByAddress("localhost", byteArrayOf(127, 0, 0, 1))
    private val newer = InetAddress.getByAddress("localhost", ByteArray(16) { if (it == 15) 1 else 0 })
    private var addresses = listOf(here)
    private var unanswered = 0
    private var tries = 0
    private var refused = 0

    private val sockets = object : SocketFactory() {
        override fun createSocket(): Socket = object : Socket() {
            override fun connect(endpoint: SocketAddress?, timeout: Int) {
                if ((endpoint as InetSocketAddress).address == newer) {
                    refused++
                    throw ConnectException("Network is unreachable")
                }
                tries++
                if (tries <= unanswered) throw SocketTimeoutException("Nobody answered")
                super.connect(endpoint, timeout)
            }
        }

        override fun createSocket(host: String?, port: Int): Socket = error("Not used")

        override fun createSocket(host: String?, port: Int, localHost: InetAddress?, localPort: Int): Socket = error("Not used")

        override fun createSocket(host: InetAddress?, port: Int): Socket = error("Not used")

        override fun createSocket(address: InetAddress?, port: Int, localAddress: InetAddress?, localPort: Int): Socket =
            error("Not used")
    }

    private val client = OkHttpClient.Builder()
        .socketFactory(sockets)
        .dns { addresses }
        .readTimeout(Duration.ofMillis(200))
        .build()
        .tryingToConnectAgain()

    @BeforeTest
    fun start() = server.start(here, 0)

    @AfterTest
    fun stop() = server.close()

    private fun send(): Int =
        client.newCall(Request.Builder().url(server.url("/")).post("milk".toRequestBody()).build()).execute().use { it.code }

    @Test
    fun `connects again when nobody answered`() {
        unanswered = 1
        server.enqueue(MockResponse())

        assertEquals(200, send())
        assertEquals(2, tries)
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `connects again when the only address that can be reached did not answer`() {
        addresses = listOf(newer, here)
        unanswered = 1
        server.enqueue(MockResponse())

        assertEquals(200, send())
        assertEquals(2, tries)
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `gives up at once when no address can be reached`() {
        addresses = listOf(newer)

        assertFailsWith<ConnectException> { send() }
        assertEquals(1, refused)
    }

    @Test
    fun `gives up when nobody answers the second time either`() {
        unanswered = 2

        assertFailsWith<SocketTimeoutException> { send() }
        assertEquals(2, tries)
    }

    @Test
    fun `never sends again what may have come through`() {
        server.enqueue(MockResponse.Builder().onResponseStart(SocketEffect.Stall).build())
        server.enqueue(MockResponse())

        assertFailsWith<SocketTimeoutException> { send() }
        assertEquals(1, server.requestCount)
    }
}
