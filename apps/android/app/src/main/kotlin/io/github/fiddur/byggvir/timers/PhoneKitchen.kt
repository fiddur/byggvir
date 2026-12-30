package io.github.fiddur.byggvir.timers

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import android.provider.Settings
import androidx.core.content.edit
import io.github.fiddur.byggvir.core.CookTimer
import io.github.fiddur.byggvir.core.KeptTimers
import io.github.fiddur.byggvir.core.Kitchen
import io.github.fiddur.byggvir.core.TimerShelf
import io.github.fiddur.byggvir.core.wire
import kotlinx.serialization.SerializationException

private const val TIMERS = "timers"
private const val CLOCK = "clock"
private const val BOOT = "boot"

private class SavedTimers(private val saved: SharedPreferences) : TimerShelf {
    override fun read(): KeptTimers = KeptTimers(timers(), saved.getLong(CLOCK, 0), saved.getInt(BOOT, -1))

    override fun save(kept: KeptTimers) = saved.edit(commit = true) {
        putString(TIMERS, wire.encodeToString(kept.timers))
        putLong(CLOCK, kept.clock)
        putInt(BOOT, kept.boot)
    }

    private fun timers(): List<CookTimer> = try {
        saved.getString(TIMERS, null)?.let { wire.decodeFromString(it) } ?: emptyList()
    } catch (_: SerializationException) {
        emptyList()
    }
}

fun kitchenIn(context: Context): Kitchen = Kitchen(
    SavedTimers(context.getSharedPreferences("timers", Context.MODE_PRIVATE)),
    PhoneBells(context),
    System::currentTimeMillis,
    SystemClock::elapsedRealtime,
    { Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0) },
)
