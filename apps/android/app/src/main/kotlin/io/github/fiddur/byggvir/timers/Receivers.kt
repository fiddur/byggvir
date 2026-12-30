package io.github.fiddur.byggvir.timers

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import io.github.fiddur.byggvir.kitchen

private const val KEY = "key"
private const val MINUTES = "minutes"

class TimerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val kitchen = context.kitchen
        val key = intent.getIntExtra(KEY, 0)
        when (intent.action) {
            RING -> kitchen.catchUp()
            PAUSE -> kitchen.pause(key)
            RESUME -> kitchen.resume(key)
            ADJUST -> kitchen.adjust(key, intent.getIntExtra(MINUTES, 1))
            STOP -> kitchen.stop(key)
            STOP_RINGING -> kitchen.stopRinging()
        }
    }

    companion object {
        const val RING = "ring"
        const val PAUSE = "pause"
        const val RESUME = "resume"
        const val ADJUST = "adjust"
        const val STOP = "stop"
        const val STOP_RINGING = "stop_ringing"

        fun asks(context: Context, what: String, key: Int, minutes: Int = 0): Intent =
            Intent(context, TimerReceiver::class.java).setAction(what).setData(PhoneBells.data(key))
                .putExtra(KEY, key).putExtra(MINUTES, minutes)
    }
}

class WakeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_TIME_CHANGED -> context.kitchen.clockMoved()
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> context.kitchen.catchUp()
        }
    }
}
