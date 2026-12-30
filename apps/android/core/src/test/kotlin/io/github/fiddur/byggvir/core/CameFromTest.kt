package io.github.fiddur.byggvir.core

import okio.Buffer
import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private const val SIGNATURE = 0x7109871a
private const val CAME_FROM = 0x67726f74

class CameFromTest {
    private val file: File = Files.createTempFile("byggvir", ".apk").toFile()

    @AfterTest
    fun remove() {
        file.delete()
    }

    private fun apk(vararg entries: Pair<Int, String>, comment: String = ""): ByteArray {
        val content = Buffer()
        entries.forEach { (id, text) -> content.writeLongLe(4L + text.length).writeIntLe(id).writeUtf8(text) }
        val size = content.size + 24
        val apk = Buffer().writeUtf8("the files").writeLongLe(size)
        apk.writeAll(content)
        apk.writeLongLe(size).writeUtf8("APK Sig Block 42")
        val directory = apk.size.toInt()
        apk.writeUtf8("the directory").writeIntLe(0x06054b50).write(ByteArray(12)).writeIntLe(directory)

        return apk.writeShortLe(comment.length).writeUtf8(comment).readByteArray()
    }

    private fun from(content: ByteArray, plainHosts: Set<String> = emptySet()): String? {
        file.writeBytes(content)

        return cameFrom(file, plainHosts)
    }

    @Test
    fun `reads the address that the server wrote beside the signature`() {
        val address = CAME_FROM to "https://byggvir.example.org"

        assertEquals("https://byggvir.example.org", from(apk(SIGNATURE to "the signature", address)))
        assertEquals("https://byggvir.example.org", from(apk(address, SIGNATURE to "", comment = "a comment")))
    }

    @Test
    fun `knows no server in an app that came another way`() {
        assertNull(from(apk(SIGNATURE to "the signature")))
        assertNull(from(apk(SIGNATURE to "the signature", CAME_FROM to "not an address")))
        assertNull(cameFrom(File(file.parentFile, "no-such-file.apk")))
    }

    @Test
    fun `takes an address without https only for the hosts that may be reached so`() {
        val written = apk(CAME_FROM to "http://10.0.2.2:3000")

        assertEquals("http://10.0.2.2:3000", from(written, setOf("10.0.2.2")))
        assertEquals("https://10.0.2.2:3000", from(written))
    }

    @Test
    fun `is not upset by a file that is broken anywhere`() {
        val whole = apk(SIGNATURE to "the signature", CAME_FROM to "https://byggvir.example.org")

        for (length in 0 until whole.size) from(whole.copyOf(length))
        for (at in whole.indices) {
            for (value in listOf(0, 1, 0x7f, 0xff)) from(whole.copyOf().also { it[at] = value.toByte() })
        }
    }
}
