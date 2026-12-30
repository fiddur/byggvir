package io.github.fiddur.byggvir.core

import okio.ByteString.Companion.encodeUtf8
import java.io.File
import java.io.IOException

class Shelf(private val folder: File, private val most: Int = 400) {
    private fun file(path: String) = File(folder, path.encodeUtf8().sha256().hex())

    fun read(path: String): String? = try {
        file(path).takeIf(File::exists)?.also { it.setLastModified(System.currentTimeMillis()) }?.readText()
    } catch (_: IOException) {
        null
    }

    fun save(path: String, text: String) {
        try {
            folder.mkdirs()
            val coming = File.createTempFile("coming", null, folder)
            coming.writeText(text)
            if (!coming.renameTo(file(path))) coming.delete()
            val held = folder.listFiles().orEmpty()
            if (held.size > most) held.sortedBy(File::lastModified).take(held.size - most).forEach(File::delete)
        } catch (_: IOException) {
            return
        }
    }

    fun forget(path: String) {
        file(path).delete()
    }

    fun clear() {
        folder.deleteRecursively()
    }
}
