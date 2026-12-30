package io.github.fiddur.byggvir.trying

import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import mockwebserver3.SocketEffect
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okio.Buffer
import java.io.Closeable
import java.io.IOException
import java.util.concurrent.TimeUnit

private val notPassedOn = setOf("host", "content-length", "accept-encoding", "connection", "transfer-encoding")

class BetweenServer : Closeable {
    private val between = MockWebServer()
    private val client = OkHttpClient.Builder().followRedirects(false).readTimeout(1, TimeUnit.MINUTES).build()
    private val cutOff = MockResponse.Builder().onResponseStart(SocketEffect.CloseSocket()).build()

    @Volatile
    var isCut = false

    init {
        between.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = if (isCut) cutOff else passOn(request)
        }
        between.start()
    }

    val address: String get() = "http://localhost:${between.port}"

    override fun close() = between.close()

    private fun passOn(request: RecordedRequest): MockResponse {
        val asked = Request.Builder().url("$site${request.target}")
        request.headers.filter { (name) -> name.lowercase() !in notPassedOn }.forEach { (name, value) -> asked.header(name, value) }
        val hasBody = request.method !in setOf("GET", "HEAD")
        asked.method(request.method, if (hasBody) (request.body?.toByteArray() ?: ByteArray(0)).toRequestBody() else null)

        return try {
            client.newCall(asked.build()).execute().use { answer ->
                val headers = answer.headers.newBuilder()
                notPassedOn.forEach(headers::removeAll)
                MockResponse.Builder().code(answer.code).headers(headers.build())
                    .body(Buffer().write(answer.body.bytes())).build()
            }
        } catch (_: IOException) {
            cutOff
        }
    }
}
