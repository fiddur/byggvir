package io.github.fiddur.byggvir.core

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.DeserializationStrategy
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.serializer
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import javax.net.ssl.SSLException

class Refused(val status: Int, val code: String) : Exception("The server answered $status $code")

private val JSON = "application/json".toMediaType()
private val JPEG = "image/jpeg".toMediaType()

val emptyBody: JsonObject = JsonObject(emptyMap())

class Server(val address: String, private val client: OkHttpClient, private val shelf: Shelf) {
    suspend inline fun <reified T> get(path: String): T = read(path, wire.serializersModule.serializer())

    inline fun <reified T> kept(path: String): T? = keptAs(path, wire.serializersModule.serializer())

    suspend inline fun <reified T> send(method: String, path: String, body: JsonElement? = emptyBody): T =
        wire.decodeFromString(answer(method, path, body?.asBody()))

    suspend fun tell(method: String, path: String, body: JsonElement? = emptyBody) {
        answer(method, path, body?.asBody())
    }

    suspend inline fun <reified T> upload(method: String, path: String, picture: ByteArray): T =
        wire.decodeFromString(answer(method, path, pictureBody(picture)))

    suspend fun <T> read(path: String, how: DeserializationStrategy<T>): T {
        val text = answer("GET", path, null)
        val made = try {
            wire.decodeFromString(how, text)
        } catch (broken: SerializationException) {
            throw IOException("Not an answer from Byggvir", broken)
        }
        withContext(Dispatchers.IO) { shelf.save(path, text) }

        return made
    }

    fun <T> keptAs(path: String, how: DeserializationStrategy<T>): T? = try {
        shelf.read(path)?.let { wire.decodeFromString(how, it) }
    } catch (_: SerializationException) {
        null
    }

    fun forget(path: String) = shelf.forget(path)

    fun forgetAll() = shelf.clear()

    fun pictureBody(picture: ByteArray): RequestBody = MultipartBody.Builder().setType(MultipartBody.FORM)
        .addFormDataPart("file", "picture.jpg", picture.toRequestBody(JPEG)).build()

    fun JsonElement.asBody(): RequestBody = toString().toRequestBody(JSON)

    suspend fun answer(method: String, path: String, body: RequestBody?): String = withContext(Dispatchers.IO) {
        val asked = Request.Builder().url("$address$path").method(method, body).build()
        client.newCall(asked).execute().use { response ->
            val text = response.body.string()
            if (!response.isSuccessful) throw Refused(response.code, codeIn(text))
            text
        }
    }

    private fun codeIn(text: String): String = try {
        (wire.parseToJsonElement(text) as? JsonObject)?.get("error")?.let { it as? JsonPrimitive }?.contentOrNull
    } catch (_: SerializationException) {
        null
    } ?: "failed"
}

sealed interface Answer {
    data class Found(val version: VersionInfo) : Answer

    data object NotByggvir : Answer

    data object NotSafe : Answer

    data object NoAnswer : Answer
}

suspend fun askVersion(server: Server): Answer = try {
    server.get<VersionInfo>("/api/version").let { if (it.name == "byggvir") Answer.Found(it) else Answer.NotByggvir }
} catch (stopped: CancellationException) {
    throw stopped
} catch (_: SSLException) {
    Answer.NotSafe
} catch (refused: Refused) {
    if (refused.status >= 500) Answer.NoAnswer else Answer.NotByggvir
} catch (failure: IOException) {
    if (failure.cause is SerializationException) Answer.NotByggvir else Answer.NoAnswer
}
