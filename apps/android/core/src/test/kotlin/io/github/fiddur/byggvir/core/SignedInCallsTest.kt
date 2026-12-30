package io.github.fiddur.byggvir.core

import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class SignedInCallsTest {
    private val server = MockWebServer()
    private val now = Instant.parse("2026-12-27T12:00:00Z")
    private var saved: Tokens? = Tokens("old", "refresh-1", now.plusSeconds(3600))
    private var renewal = MockResponse.Builder()
        .body("""{"access_token":"new","refresh_token":"refresh-2","expires_in":3600}""").build()
    private var taken = setOf("new")
    private val asked = mutableListOf<String?>()

    private val shelf = object : TokenShelf {
        override fun read() = saved

        override fun save(tokens: Tokens?) {
            saved = tokens
        }
    }

    private val address by lazy { server.url("/").toString().trimEnd('/') }
    private val client by lazy {
        OkHttpClient().signedInWith(TokenKeeper(shelf, TokenDesk(OkHttpClient(), address) { now }, { now }, {}))
    }

    @BeforeTest
    fun start() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                if (request.target == "/oauth/token") return renewal
                val token = request.headers["Authorization"]
                asked += token

                return MockResponse(code = if (token?.removePrefix("Bearer ") in taken) 200 else 401)
            }
        }
        server.start()
    }

    @AfterTest
    fun stop() = server.close()

    private fun ask(): Int = client.newCall(Request.Builder().url("$address/api/me").build()).execute().use { it.code }

    @Test
    fun `renews a token that the server does not take, and asks again`() {
        assertEquals(200, ask())
        assertEquals(listOf<String?>("Bearer old", "Bearer new"), asked)
        assertEquals("refresh-2", saved?.refresh)
    }

    @Test
    fun `gives up when the new one is not taken either`() {
        taken = emptySet()

        assertEquals(401, ask())
        assertEquals(2, asked.size)
    }

    @Test
    fun `asks as a visitor without a sign-in`() {
        saved = null

        assertEquals(401, ask())
        assertEquals(listOf<String?>(null), asked)
    }

    @Test
    fun `an ended sign-in is not the same as a server that does not answer`() {
        renewal = MockResponse(code = 502)
        assertFailsWith<IOException> { ask() }
        assertEquals("refresh-1", saved?.refresh)

        renewal = MockResponse.Builder().code(400).body("""{"error":"invalid_grant"}""").build()
        assertEquals(401, ask())
        assertEquals(null, saved)
    }
}
