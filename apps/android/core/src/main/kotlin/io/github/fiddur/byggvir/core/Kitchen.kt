package io.github.fiddur.byggvir.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.Serializable
import kotlin.math.abs

private const val NOTABLE = 1_000L

@Serializable
data class CookTimer(val key: Int, val address: String, val timer: Timer)

data class KeptTimers(val timers: List<CookTimer> = emptyList(), val clock: Long = 0, val boot: Int = -1)

interface TimerShelf {
    fun read(): KeptTimers

    fun save(kept: KeptTimers)
}

interface Bells {
    fun set(held: CookTimer)

    fun unset(held: CookTimer)

    fun ring()

    fun show(timers: List<CookTimer>, now: Long)
}

class Kitchen(
    private val shelf: TimerShelf,
    private val bells: Bells,
    private val now: () -> Long,
    private val sinceStart: () -> Long,
    private val boot: () -> Int,
) {
    private val current = MutableStateFlow(shelf.read().timers)

    val timers: StateFlow<List<CookTimer>> = current

    fun ringing(): List<CookTimer> = now().let { at -> current.value.filter { it.timer.isRinging(at) } }

    fun missed(rang: Set<Int>): List<CookTimer> = now().let { at ->
        current.value.filter { it.key in rang && it.timer.isDone(at) && !it.timer.isRinging(at) }
    }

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
        if (forgotten.isNotEmpty() || shelf.read().boot != boot()) hold(held) else bells.show(held, at)
        held.forEach(::arrange)
        if (held.any { it.timer.isRinging(at) }) bells.ring()
    }

    @Synchronized
    fun clockMoved() {
        val kept = shelf.read()
        val moved = if (kept.boot == boot()) clock() - kept.clock else 0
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

    private fun clock(): Long = now() - sinceStart()

    private fun hold(timers: List<CookTimer>) {
        shelf.save(KeptTimers(timers, clock(), boot()))
        current.value = timers
        bells.show(timers, now())
    }
}
