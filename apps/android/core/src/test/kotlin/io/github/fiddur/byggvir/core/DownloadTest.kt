package io.github.fiddur.byggvir.core

import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.OkHttpClient
import okio.Buffer
import okio.ByteString.Companion.toByteString
import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertIs

class DownloadTest {
    private val server = MockWebServer()
    private val folder = File(Files.createTempDirectory("byggvir").toFile(), "updates")
    private val content = ByteArray(300_000) { (it % 251).toByte() }
    private val app = AndroidApp(content.size.toLong(), content.toByteString().sha256().hex())

    @BeforeTest
    fun start() = server.start()

    @AfterTest
    fun stop() {
        server.close()
        folder.parentFile.deleteRecursively()
    }

    private fun answer(body: ByteArray, status: Int = 200) =
        server.enqueue(MockResponse.Builder().code(status).body(Buffer().write(body)).build())

    private fun download(onPart: (Float) -> Unit = {}) = runBlocking {
        downloadApp(OkHttpClient(), server.url("/").toString().trimEnd('/'), app, folder, onPart)
    }

    private fun left() = folder.list().orEmpty().toList()

    @Test
    fun `downloads the app once, and removes older ones`() {
        folder.mkdirs()
        File(folder, "older.apk").writeText("older")
        answer(content)
        val parts = mutableListOf<Float>()
        val file = assertIs<Download.Done>(download(parts::add)).file

        assertContentEquals(content, file.readBytes())
        assertEquals("/app/byggvir.apk", server.takeRequest().target)
        assertEquals(parts.sorted(), parts)
        assertEquals(1f, parts.last())
        assertEquals(Download.Done(file), download())
        assertEquals(1, server.requestCount)
        assertEquals(listOf(file.name), left())
    }

    @Test
    fun `keeps nothing that is not the app the server told of`() {
        answer(content.copyOf(content.size - 1))
        answer(content + 1)
        answer(content.clone().also { it[7] = 0 })

        repeat(3) { assertEquals(Download.Broken, download()) }
        assertEquals(emptyList(), left())
    }

    @Test
    fun `downloads again when the file on the phone is damaged`() {
        answer(content)
        val file = assertIs<Download.Done>(download()).file
        file.writeBytes(content.copyOf(1000))
        answer(content)

        assertContentEquals(content, assertIs<Download.Done>(download()).file.readBytes())
    }

    @Test
    fun `does not take a path for a hash`() = runBlocking {
        val sly = app.copy(sha256 = "../sly")

        assertEquals(Download.Broken, downloadApp(OkHttpClient(), "http://localhost:9", sly, folder) {})
    }

    @Test
    fun `can be tried again after no answer`() {
        answer(ByteArray(0), 502)
        answer(content)

        assertEquals(Download.NoAnswer, download())
        assertIs<Download.Done>(download())
    }
}
