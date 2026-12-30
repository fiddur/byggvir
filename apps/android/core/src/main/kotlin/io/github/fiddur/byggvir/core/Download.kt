package io.github.fiddur.byggvir.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okio.BufferedSource
import okio.HashingSink
import okio.HashingSource
import okio.blackholeSink
import okio.buffer
import okio.sink
import okio.source
import java.io.File
import java.io.IOException

sealed interface Download {
    data class Done(val file: File) : Download

    data object NoAnswer : Download

    data object Broken : Download

    data object NoRoom : Download
}

private const val STEP = 64L * 1024

private val SHA256 = Regex("[0-9a-f]{64}")

private class NoRoom(cause: IOException) : IOException(cause)

fun hashOf(file: File): String = HashingSource.sha256(file.source()).use { hashing ->
    hashing.buffer().readAll(blackholeSink())
    hashing.hash.hex()
}

private suspend fun write(from: BufferedSource, file: File, app: AndroidApp, onPart: (Float) -> Unit): Boolean {
    val hashing = HashingSink.sha256(file.sink())
    val size = app.size
    var written = 0L
    hashing.buffer().use { to ->
        while (written <= size) {
            currentCoroutineContext().ensureActive()
            val read = from.read(to.buffer, STEP)
            if (read == -1L) break
            written += read
            try {
                to.emit()
            } catch (cause: IOException) {
                throw NoRoom(cause)
            }
            onPart((written.toFloat() / size).coerceAtMost(1f))
        }
    }

    return written == size && hashing.hash.hex() == app.sha256
}

suspend fun downloadApp(
    client: OkHttpClient,
    address: String,
    app: AndroidApp,
    folder: File,
    onPart: (Float) -> Unit,
): Download = withContext(Dispatchers.IO) {
    if (!SHA256.matches(app.sha256)) return@withContext Download.Broken
    val ready = File(folder, "${app.sha256}.apk")
    val coming = File(folder, "coming")
    folder.listFiles()?.filter { it != ready }?.forEach { it.delete() }
    if (ready.exists() && hashOf(ready) == app.sha256) return@withContext Download.Done(ready)
    ready.delete()
    folder.mkdirs()

    try {
        client.newCall(Request.Builder().url("$address/app/byggvir.apk").build()).execute().use { response ->
            when {
                !response.isSuccessful -> Download.NoAnswer
                !write(response.body.source(), coming, app, onPart) -> Download.Broken
                !coming.renameTo(ready) -> Download.NoRoom
                else -> Download.Done(ready)
            }
        }
    } catch (_: NoRoom) {
        Download.NoRoom
    } catch (_: IOException) {
        Download.NoAnswer
    } finally {
        coming.delete()
    }
}
