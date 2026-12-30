package io.github.fiddur.byggvir.core

import kotlinx.serialization.Serializable
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max

@Serializable
data class Timer(
    val id: String,
    val recipe: String,
    val title: String,
    val step: Int,
    val label: String,
    val totalMs: Long,
    val leftMs: Long,
    val endsAt: Long?,
)

private const val MINUTE = 60_000L
const val RING_FOR = 5 * MINUTE
private const val FORGET_AFTER = 12 * 60 * MINUTE

fun startTimer(id: String, recipe: String, title: String, step: Int, label: String, seconds: Int, now: Long): Timer =
    Timer(id, recipe, title, step, label, seconds * 1000L, seconds * 1000L, now + seconds * 1000L)

fun Timer.left(now: Long): Long = endsAt?.let { it - now } ?: leftMs

val Timer.isPaused: Boolean
    get() = endsAt == null

fun Timer.isDone(now: Long): Boolean = left(now) <= 0

fun Timer.isRinging(now: Long): Boolean = isDone(now) && left(now) > -RING_FOR

fun Timer.isForgotten(now: Long): Boolean = left(now) < -FORGET_AFTER

fun Timer.paused(now: Long): Timer = if (isPaused || isDone(now)) this else copy(leftMs = left(now), endsAt = null)

fun Timer.resumed(now: Long): Timer = if (isPaused) copy(endsAt = now + leftMs) else this

val Timer.stepMinutes: Int
    get() = if (totalMs <= 30 * MINUTE) 1 else if (totalMs <= 180 * MINUTE) 5 else 15

fun Timer.adjusted(minutes: Int, now: Long): Timer {
    val before = left(now)
    val left = max(0, before) + minutes * MINUTE
    if (left <= 0) return this

    return copy(
        totalMs = if (before <= 0) left else max(left, totalMs + minutes * MINUTE),
        leftMs = left,
        endsAt = endsAt?.let { now + left },
    )
}

private fun two(value: Long): String = value.toString().padStart(2, '0')

fun formatClock(ms: Long): String {
    val seconds = if (ms > 0) ceil(ms / 1000.0).toLong() else floor(-ms / 1000.0).toLong()
    val hours = seconds / 3600
    val minutes = seconds % 3600 / 60
    val clock = if (hours > 0) "$hours:${two(minutes)}:${two(seconds % 60)}" else "$minutes:${two(seconds % 60)}"

    return if (ms > 0) clock else "+$clock"
}
