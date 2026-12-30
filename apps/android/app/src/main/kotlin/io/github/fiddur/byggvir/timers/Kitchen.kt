package io.github.fiddur.byggvir.timers

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import androidx.core.content.edit
import io.github.fiddur.byggvir.core.Timer
import io.github.fiddur.byggvir.core.adjusted
import io.github.fiddur.byggvir.core.isForgotten
import io.github.fiddur.byggvir.core.isRinging
import io.github.fiddur.byggvir.core.paused
import io.github.fiddur.byggvir.core.resumed
import io.github.fiddur.byggvir.core.startTimer
import io.github.fiddur.byggvir.core.wire
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Serializable
import kotlin.math.abs

private const val TIMERS = "timers"
private const val CLOCK = "clock"
private const val NOTABLE = 1_000L

@Serializable
data class CookTimer(val key: Int, val address: String, val timer: Timer)

interface Bells {
    fun set(held: CookTimer)

    fun unset(held: CookTimer)

    fun ring()

    fun show(timers: List<CookTimer>, now: Long)
}

class Kitchen(
    private val saved: SharedPreferences,
    private val bells: Bells,
    private val now: () -> Long = System::currentTimeMillis,
    private val sinceStart: () -> Long = SystemClock::elapsedRealtime,
) {
    private val current = MutableStateFlow(read())

    val timers: StateFlow<List<CookTimer>> = current

    fun ringing(): List<CookTimer> = now().let { at -> current.value.filter { it.timer.isRinging(at) } }

    @Synchronized
    fun start(address: String, id: String, recipe: String, title: String, step: Int, label: String, seconds: Int) {
        val made = CookTimer(
            key = (current.value.maxOfOrNull { it.key } ?: 0) + 1,
            address = address,
            timer = startTimer(id, recipe, title, step, label, seconds, now()),
        )
        current.value.filter { it.timer.id == id }.forEach(bells::unset)
        hold(current.value.filter { it.timer.id != id } + made)
        bells.set(made)
    }

    fun pause(key: Int) = change(key) { it.paused(now()) }

    fun resume(key: Int) = change(key) { it.resumed(now()) }

    fun adjust(key: Int, minutes: Int) = change(key) { it.adjusted(minutes, now()) }

    @Synchronized
    fun stop(key: Int) {
        current.value.filter { it.key == key }.forEach(bells::unset)
        hold(current.value.filter { it.key != key })
    }

    fun stopRinging() = ringing().forEach { stop(it.key) }

    @Synchronized
    fun catchUp() {
        val at = now()
        val (forgotten, held) = current.value.partition { it.timer.isForgotten(at) }
        forgotten.forEach(bells::unset)
        if (forgotten.isNotEmpty()) hold(held) else bells.show(held, at)
        held.forEach(::arrange)
        if (held.any { it.timer.isRinging(at) }) bells.ring()
    }

    @Synchronized
    fun clockMoved() {
        val moved = now() - sinceStart() - saved.getLong(CLOCK, now() - sinceStart())
        if (abs(moved) >= NOTABLE) {
            hold(current.value.map { held -> held.copy(timer = held.timer.copy(endsAt = held.timer.endsAt?.plus(moved))) })
        }
        catchUp()
    }

    @Synchronized
    private fun change(key: Int, how: (Timer) -> Timer) {
        val changed = current.value.map { if (it.key == key) it.copy(timer = how(it.timer)) else it }
        hold(changed)
        changed.firstOrNull { it.key == key }?.let(::arrange)
    }

    private fun arrange(held: CookTimer) {
        val endsAt = held.timer.endsAt
        if (endsAt != null && endsAt > now()) bells.set(held) else bells.unset(held)
    }

    private fun hold(timers: List<CookTimer>) {
        saved.edit(commit = true) {
            putString(TIMERS, wire.encodeToString(timers))
            putLong(CLOCK, now() - sinceStart())
        }
        current.value = timers
        bells.show(timers, now())
    }

    private fun read(): List<CookTimer> = try {
        saved.getString(TIMERS, null)?.let { wire.decodeFromString(it) } ?: emptyList()
    } catch (_: SerializationException) {
        emptyList()
    }
}

fun kitchenIn(context: Context): Kitchen =
    Kitchen(context.getSharedPreferences("timers", Context.MODE_PRIVATE), PhoneBells(context))
