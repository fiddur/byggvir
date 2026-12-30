package io.github.fiddur.byggvir.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class TokensTest {
    private val server = MockWebServer()
    private var time = Instant.parse("2026-12-27T12:00:00Z")
    private var saved: Tokens? = Tokens("access-1", "refresh-1", time.plusSeconds(3600))
    private var signedOut = 0

    private val shelf = object : TokenShelf {
        override fun read() = saved

        override fun save(tokens: Tokens?) {
            saved = tokens
        }
    }

    private val desk by lazy { TokenDesk(OkHttpClient(), server.url("/").toString().trimEnd('/')) { time } }

    private val keeper by lazy { TokenKeeper(shelf, desk, { time }, { signedOut += 1 }) }

    @BeforeTest
    fun start() = server.start()

    @AfterTest
    fun stop() = server.close()

    private fun answer(body: String, status: Int = 200) =
        server.enqueue(MockResponse.Builder().code(status).body(body).build())

    private fun give(number: Int) = answer(
        """{"access_token":"access-$number","token_type":"Bearer","expires_in":3600,
           "refresh_token":"refresh-$number","scope":"lists:write"}""",
    )

    private fun sent(): Map<String, String?> = server.takeRequest().let { request ->
        val form = "http://localhost/?${request.body?.utf8()}".let(::formIn)
        form + ("path" to request.target)
    }

    @Test
    fun `gives the tokens away once when the person leaves`() = runBlocking {
        val before = saved

        assertEquals(before, keeper.forget())
        assertNull(saved)
        assertNull(keeper.access())
        assertNull(keeper.forget())
    }

    @Test
    fun `changes a code for tokens, once`() = runBlocking {
        give(1)
        val started = SignInStarted("https://byggvir.example.org", "state", "verifier")
        val given = desk.withCode("code", started, "back:/signed-in")

        assertEquals(TokenAnswer.Given(Tokens("access-1", "refresh-1", time.plusSeconds(3600))), given)
        assertEquals(
            mapOf(
                "path" to "/oauth/token",
                "grant_type" to "authorization_code",
                "code" to "code",
                "code_verifier" to "verifier",
                "redirect_uri" to "back:/signed-in",
                "client_id" to "byggvir-android",
            ),
            sent(),
        )
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `uses a token until just before it ends, and saves the new ones`() = runBlocking {
        assertEquals("access-1", keeper.access())
        time = time.plusSeconds(3550)
        give(2)

        assertEquals("access-2", keeper.access())
        assertEquals("refresh-1", sent()["refresh_token"])
        assertEquals("refresh-2", saved?.refresh)
        assertEquals("access-2", keeper.access())
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `renews once when many ask at the same time`() = runBlocking {
        give(2)
        val all = List(20) { async(Dispatchers.Default) { keeper.accessAfter("access-1") } }.awaitAll()

        assertEquals(setOf<String?>("access-2"), all.toSet())
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `keeps the tokens when the server does not answer as it should`() = runBlocking {
        val before = saved
        answer("Bad gateway", 502)
        answer("<html>", 200)
        answer("""{"error":"temporarily_unavailable"}""", 400)
        answer("""{"error":"too_many"}""", 429)

        repeat(4) { assertNull(keeper.accessAfter("access-1")) }
        assertEquals(before, saved)
        assertEquals(0, signedOut)
        give(2)
        assertEquals("access-2", keeper.accessAfter("access-1"))
    }

    @Test
    fun `signs out when the server has ended the connection`() = runBlocking {
        answer("""{"error":"invalid_grant"}""", 400)

        assertNull(keeper.accessAfter("access-1"))
        assertNull(saved)
        assertEquals(1, signedOut)
        assertNull(keeper.access())
        assertEquals(1, server.requestCount)
    }
}

private fun formIn(address: String): Map<String, String?> =
    address.toHttpUrl().let { url -> url.queryParameterNames.associateWith(url::queryParameter)
}
