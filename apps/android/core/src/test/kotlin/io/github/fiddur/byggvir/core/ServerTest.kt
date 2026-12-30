package io.github.fiddur.byggvir.core

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.OkHttpClient
import java.io.File
import java.io.IOException
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull

class ServerTest {
    private val web = MockWebServer()
    private val folder = File(Files.createTempDirectory("byggvir").toFile(), "shelf")
    private val shelf = Shelf(folder, most = 3)
    private val server by lazy { Server(web.url("/").toString().trimEnd('/'), OkHttpClient(), shelf) }

    @BeforeTest
    fun start() = web.start()

    @AfterTest
    fun stop() {
        web.close()
        folder.parentFile.deleteRecursively()
    }

    private fun answer(body: String, status: Int = 200) =
        web.enqueue(MockResponse.Builder().code(status).body(body).build())

    @Test
    fun `keeps what it has read`() = runBlocking {
        assertNull(server.kept<Named>("/api/x"))
        answer("""{"id":"a","name":"Bröd","slug":"brod","more":1}""")

        assertEquals(Named("a", "Bröd", "brod"), server.get<Named>("/api/x"))
        web.close()
        assertFailsWith<IOException> { server.get<Named>("/api/x") }
        assertEquals("Bröd", server.kept<Named>("/api/x")?.name)
        server.forgetAll()
        assertNull(server.kept<Named>("/api/x"))
    }

    @Test
    fun `tells why the server refused`() = runBlocking {
        answer("""{"error":"not_found"}""", 404)
        answer("<html>", 502)

        assertEquals("not_found", assertFailsWith<Refused> { server.get<Named>("/api/x") }.code)
        assertEquals("failed", assertFailsWith<Refused> { server.tell("POST", "/api/x") }.code)
        assertNull(server.kept<Named>("/api/x"))
    }

    @Test
    fun `sends what was asked for`() = runBlocking {
        answer("""{"id":"a","name":"x","slug":"x"}""")
        server.send<Named>("PATCH", "/api/x", buildJsonObject { put("name", "x") })
        val sent = web.takeRequest()

        assertEquals("PATCH", sent.method)
        assertEquals("""{"name":"x"}""", sent.body?.utf8())
    }

    @Test
    fun `makes room by throwing away the oldest`() {
        listOf("a", "b", "c").forEachIndexed { at, path ->
            shelf.save(path, path)
            folder.listFiles().orEmpty().forEach { it.setLastModified(1_000_000L + at * 10_000 + it.length()) }
        }
        shelf.save("d", "d")

        assertEquals(3, folder.listFiles()?.size)
        assertEquals("d", shelf.read("d"))
    }

    @Test
    fun `tells Byggvir from other sites`() = runBlocking {
        suspend fun ask(body: String, status: Int = 200) = answer(body, status).let { askVersion(server) }

        assertEquals("0.1.7", assertIs<Answer.Found>(ask("""{"name":"byggvir","version":"0.1.7"}""")).version.version)
        assertEquals(Answer.NotByggvir, ask("<html>"))
        assertEquals(Answer.NotByggvir, ask("""{"version":"0.1.7"}"""))
        assertEquals(Answer.NotByggvir, ask("""{"name":"grotti","version":"0.1.7"}"""))
        assertEquals(Answer.NotByggvir, ask("""{"error":"not_found"}""", 404))
        assertEquals(Answer.NoAnswer, ask("", 502))
        web.close()
        assertEquals(Answer.NoAnswer, askVersion(server))
    }
}
