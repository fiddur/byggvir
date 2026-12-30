package io.github.fiddur.byggvir.core

import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val BLOCK_NAME = "APK Sig Block 42"
private const val END_OF_ARCHIVE = 0x06054b50
private const val END_SIZE = 22
private const val LONGEST_COMMENT = 0xffff
private const val LARGEST_BLOCK = 4L * 1024 * 1024
private const val CAME_FROM = 0x62796776

private fun RandomAccessFile.bytes(from: Long, until: Long): ByteBuffer {
    val read = ByteArray(Math.toIntExact(until - from))
    seek(from)
    readFully(read)

    return ByteBuffer.wrap(read).order(ByteOrder.LITTLE_ENDIAN)
}

private fun RandomAccessFile.directory(): Long? {
    val tail = bytes((length() - END_SIZE - LONGEST_COMMENT).coerceAtLeast(0), length())
    val last = tail.limit() - END_SIZE
    val end = (last downTo 0).firstOrNull {
        tail.getInt(it) == END_OF_ARCHIVE && tail.getShort(it + 20).toUShort().toInt() == last - it
    }

    return end?.let { tail.getInt(it + 16).toUInt().toLong() }
}

private fun RandomAccessFile.signingBlock(): ByteBuffer? {
    val directory = directory()?.takeIf { it in 32..length() } ?: return null
    val footer = bytes(directory - 24, directory)
    val size = footer.getLong(0)
    if (String(footer.array(), 8, BLOCK_NAME.length, Charsets.ISO_8859_1) != BLOCK_NAME) return null
    if (size !in 24..LARGEST_BLOCK || size + 8 > directory) return null

    return bytes(directory - size, directory - 24)
}

private fun ByteBuffer.entry(wanted: Int): String? {
    while (remaining() >= 12) {
        val size = getLong()
        if (size !in 4..remaining()) return null
        val id = getInt()
        val content = ByteArray(size.toInt() - 4).also(::get)
        if (id == wanted) return content.decodeToString()
    }

    return null
}

fun cameFrom(apk: File, plainHosts: Set<String> = emptySet()): String? = try {
    RandomAccessFile(apk, "r").use { it.signingBlock()?.entry(CAME_FROM) }?.let { serverAddressIn(it, plainHosts) }
} catch (_: IOException) {
    null
}
