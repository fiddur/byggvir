package io.github.fiddur.byggvir

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.net.Uri
import androidx.core.graphics.createBitmap
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import kotlin.math.roundToInt

private const val LONGEST = 2400
private const val QUALITY = 90

private fun turnedAs(orientation: Int) = Matrix().apply {
    when (orientation) {
        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> setScale(-1f, 1f)
        ExifInterface.ORIENTATION_ROTATE_180 -> setRotate(180f)
        ExifInterface.ORIENTATION_FLIP_VERTICAL -> setScale(1f, -1f)
        ExifInterface.ORIENTATION_ROTATE_90 -> setRotate(90f)
        ExifInterface.ORIENTATION_ROTATE_270 -> setRotate(270f)

        ExifInterface.ORIENTATION_TRANSPOSE -> {
            setRotate(90f)
            postScale(-1f, 1f)
        }

        ExifInterface.ORIENTATION_TRANSVERSE -> {
            setRotate(270f)
            postScale(-1f, 1f)
        }
    }
}

private val sideways = setOf(
    ExifInterface.ORIENTATION_ROTATE_90,
    ExifInterface.ORIENTATION_ROTATE_270,
    ExifInterface.ORIENTATION_TRANSPOSE,
    ExifInterface.ORIENTATION_TRANSVERSE,
)

private fun smallerOf(open: () -> InputStream): ByteArray? {
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, size) }
    val longest = maxOf(size.outWidth, size.outHeight)
    val sample = generateSequence(1) { it * 2 }.takeWhile { longest / it >= LONGEST }.lastOrNull() ?: 1
    val whole = open().use {
        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
    } ?: return null
    val orientation = try {
        open().use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
    } catch (_: IOException) {
        ExifInterface.ORIENTATION_NORMAL
    }
    val scale = minOf(1f, LONGEST.toFloat() / maxOf(whole.width, whole.height))
    val width = (whole.width * scale).roundToInt()
    val height = (whole.height * scale).roundToInt()
    val made = if (orientation in sideways) createBitmap(height, width) else createBitmap(width, height)
    Canvas(made).apply {
        drawColor(Color.WHITE)
        translate(made.width / 2f, made.height / 2f)
        concat(turnedAs(orientation))
        scale(scale, scale)
        drawBitmap(whole, -whole.width / 2f, -whole.height / 2f, Paint(Paint.FILTER_BITMAP_FLAG))
    }

    return ByteArrayOutputStream().also { made.compress(Bitmap.CompressFormat.JPEG, QUALITY, it) }.toByteArray()
}

suspend fun Context.pictureIn(file: Uri): ByteArray? = withContext(Dispatchers.IO) {
    try {
        smallerOf { contentResolver.openInputStream(file) ?: throw IOException("Nothing to read") }
    } catch (_: IOException) {
        null
    } catch (_: SecurityException) {
        null
    }
}

suspend fun Context.fileIn(file: Uri): ByteArray? = withContext(Dispatchers.IO) {
    try {
        contentResolver.openInputStream(file)?.use(InputStream::readBytes)
    } catch (_: IOException) {
        null
    } catch (_: SecurityException) {
        null
    }
}
