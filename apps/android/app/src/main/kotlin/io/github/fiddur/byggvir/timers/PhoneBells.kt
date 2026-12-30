package io.github.fiddur.byggvir.timers

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.getSystemService
import androidx.core.net.toUri
import io.github.fiddur.byggvir.core.CookTimer
import io.github.fiddur.byggvir.core.Bells
import io.github.fiddur.byggvir.MainActivity
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.Timer
import io.github.fiddur.byggvir.core.formatClock
import io.github.fiddur.byggvir.core.isDone
import io.github.fiddur.byggvir.core.isPaused
import io.github.fiddur.byggvir.core.isRinging
import io.github.fiddur.byggvir.core.left
import io.github.fiddur.byggvir.core.stepMinutes
import io.github.fiddur.byggvir.kitchen
import io.github.fiddur.byggvir.phone
import io.github.fiddur.byggvir.ui.PhoneText

const val OPEN_TIMERS = "io.github.fiddur.byggvir.OPEN_TIMERS"
const val RINGING_NOTICE = 1

private const val RUNNING = "running"
private const val RINGING = "ringing"
private const val FIRST_NOTICE = 100
private const val ALL_TIMERS = "timers"

private const val FIXED = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

class PhoneBells(private val context: Context) : Bells {
    private val alarms: AlarmManager? get() = context.getSystemService()
    private val notices get() = NotificationManagerCompat.from(context)

    private fun <T> asked(how: (Lang) -> T): T = how(context.phone.lang.value)

    override fun set(held: CookTimer) {
        val endsAt = held.timer.endsAt ?: return
        val desk = alarms ?: return
        try {
            desk.setAlarmClock(AlarmManager.AlarmClockInfo(endsAt, openTimers()), bell(held.key))
        } catch (refused: SecurityException) {
            Log.w("Byggvir", "Exact alarms are turned off for the app", refused)
            desk.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, bell(held.key))
        }
    }

    override fun unset(held: CookTimer) {
        alarms?.cancel(bell(held.key))
    }

    override fun ring() {
        try {
            ContextCompat.startForegroundService(context, Intent(context, RingService::class.java))
        } catch (refused: IllegalStateException) {
            Log.w("Byggvir", "The bell may not start now", refused)
            tell(RINGING_NOTICE, ringingNotice(context.kitchen.timers.value.filter { it.timer.isDone(System.currentTimeMillis()) }))
        }
    }

    override fun show(timers: List<CookTimer>, now: Long) {
        val (waiting, done) = timers.partition { !it.timer.isDone(now) }
        val told = (waiting + done.filter { !it.timer.isRinging(now) }).map { FIRST_NOTICE + it.key }.toSet()
        notices.activeNotifications.map { it.id }.filter { it >= FIRST_NOTICE && it !in told }.forEach(notices::cancel)
        waiting.forEach { tell(FIRST_NOTICE + it.key, waitingNotice(it, now)) }
        if (timers.none { it.timer.isRinging(now) }) context.stopService(Intent(context, RingService::class.java))
    }

    private fun tell(id: Int, notice: Notification) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        notices.notify(id, notice)
    }

    private fun openTimers(): PendingIntent = PendingIntent.getActivity(
        context,
        0,
        Intent(context, MainActivity::class.java).setAction(OPEN_TIMERS),
        FIXED,
    )

    private fun bell(key: Int): PendingIntent = PendingIntent.getBroadcast(
        context,
        key,
        TimerReceiver.asks(context, TimerReceiver.RING, key),
        FIXED,
    )

    private fun doing(what: String, key: Int, minutes: Int = 0): PendingIntent = PendingIntent.getBroadcast(
        context,
        key,
        TimerReceiver.asks(context, what, key, minutes),
        FIXED,
    )

    private fun channels() = asked { lang ->
        notices.createNotificationChannelsCompat(
            listOf(
                NotificationChannelCompat.Builder(RUNNING, NotificationManagerCompat.IMPORTANCE_LOW)
                    .setName(PhoneText.CHANNEL_RUNNING.inLang(lang))
                    .setShowBadge(false)
                    .build(),
                NotificationChannelCompat.Builder(RINGING, NotificationManagerCompat.IMPORTANCE_HIGH)
                    .setName(PhoneText.CHANNEL_RINGING.inLang(lang))
                    .setSound(null, null)
                    .setVibrationEnabled(false)
                    .build(),
            ),
        )
    }

    private fun waitingNotice(held: CookTimer, now: Long): Notification = asked { lang ->
        channels()
        val timer = held.timer
        val left = timer.left(now)
        val minutes = timer.stepMinutes
        NotificationCompat.Builder(context, RUNNING)
            .setSmallIcon(R.drawable.ic_notice)
            .setColor(ContextCompat.getColor(context, R.color.accent))
            .setContentTitle(
                if (timer.isPaused) "${timer.label} · ${SiteText.TIMER_PAUSED.inLang(lang)} ${formatClock(left)}" else timer.label,
            )
            .setContentText("${timer.title} · ${SiteText.STEP.inLang(lang).lowercase()} ${timer.step}")
            .setContentIntent(openTimers())
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setGroup("$ALL_TIMERS.${held.key}")
            .setRequestPromotedOngoing(!timer.isPaused)
            .setWhen(now + left)
            .setShowWhen(!timer.isPaused)
            .setUsesChronometer(!timer.isPaused)
            .setChronometerCountDown(!timer.isPaused)
            .addAction(
                if (timer.isPaused) {
                    NotificationCompat.Action(0, SiteText.TIMER_RESUME.inLang(lang), doing(TimerReceiver.RESUME, held.key))
                } else {
                    NotificationCompat.Action(0, SiteText.TIMER_PAUSE.inLang(lang), doing(TimerReceiver.PAUSE, held.key))
                },
            )
            .addAction(0, "+$minutes min", doing(TimerReceiver.ADJUST, held.key, minutes))
            .addAction(0, PhoneText.STOP.inLang(lang), doing(TimerReceiver.STOP, held.key))
            .build()
    }

    @SuppressLint("FullScreenIntentPolicy")
    fun ringingNotice(done: List<CookTimer>): Notification = asked { lang ->
        channels()
        val first = done.firstOrNull()
        val full = PendingIntent.getActivity(
            context,
            0,
            Intent(context, RingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            FIXED,
        )
        val built = NotificationCompat.Builder(context, RINGING)
            .setSmallIcon(R.drawable.ic_notice)
            .setColor(ContextCompat.getColor(context, R.color.accent))
            .setContentTitle(
                "${SiteText.TIMER_DONE.inLang(lang)}: ${done.joinToString(", ") { it.timer.label }}",
            )
            .setContentText(
                first?.let { "${it.timer.title} · ${SiteText.STEP.inLang(lang).lowercase()} ${it.timer.step}" }.orEmpty(),
            )
            .setContentIntent(full)
            .setFullScreenIntent(full, true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setOngoing(true)
            .setOnlyAlertOnce(false)
            .addAction(0, PhoneText.STOP.inLang(lang), doing(TimerReceiver.STOP_RINGING, 0))
        if (first != null && done.size == 1) {
            val minutes = first.timer.stepMinutes
            built.addAction(0, "+$minutes min", doing(TimerReceiver.ADJUST, first.key, minutes))
        }
        built.build()
    }

    fun missedNotice(missed: CookTimer): Notification = asked { lang ->
        channels()
        NotificationCompat.Builder(context, RUNNING)
            .setSmallIcon(R.drawable.ic_notice)
            .setColor(ContextCompat.getColor(context, R.color.accent))
            .setContentTitle("${SiteText.TIMER_DONE.inLang(lang)}: ${missed.timer.label}")
            .setContentText("${missed.timer.title} · ${SiteText.STEP.inLang(lang).lowercase()} ${missed.timer.step}")
            .setContentIntent(openTimers())
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setWhen(missed.timer.endsAt ?: 0)
            .build()
    }

    fun tellMissed(missed: List<CookTimer>) = missed.forEach { tell(FIRST_NOTICE + it.key, missedNotice(it)) }

    companion object {
        fun data(key: Int) = "byggvir-timer:$key".toUri()
    }
}
