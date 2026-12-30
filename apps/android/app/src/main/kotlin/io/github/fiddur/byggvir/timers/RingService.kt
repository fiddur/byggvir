package io.github.fiddur.byggvir.timers

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.ServiceCompat
import androidx.core.content.getSystemService
import androidx.core.net.toUri
import io.github.fiddur.byggvir.core.CookTimer
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.core.RING_FOR
import io.github.fiddur.byggvir.core.isRinging
import io.github.fiddur.byggvir.kitchen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import java.io.IOException

private val BUZZ = longArrayOf(0, 500, 300, 500, 1200)
private const val LOOK_AGAIN = 1_000L

class RingService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val later = Handler(Looper.getMainLooper())
    private val bells by lazy { PhoneBells(this) }
    private var player: MediaPlayer? = null
    private var awake: PowerManager.WakeLock? = null
    private var isStarted = false
    private var told = emptySet<Int>()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val ringing = kitchen.ringing()
        stand(ringing)
        if (ringing.isEmpty()) {
            finish()
        } else if (!isStarted) {
            isStarted = true
            begin()
        }

        return START_NOT_STICKY
    }

    override fun onDestroy() {
        later.removeCallbacksAndMessages(null)
        scope.cancel()
        player?.release()
        getSystemService<Vibrator>()?.cancel()
        awake?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    private fun begin() {
        awake = getSystemService<PowerManager>()?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "byggvir:ring")
            ?.also { it.acquire(RING_FOR + LOOK_AGAIN * 5) }
        player = playerOf(RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM))
            ?: playerOf("android.resource://$packageName/${R.raw.bell}".toUri())
        buzz()
        scope.launch { kitchen.timers.drop(1).collect { lookAround() } }
        later.postDelayed(::watch, LOOK_AGAIN)
    }

    private fun lookAround() {
        val ringing = kitchen.ringing()
        val keys = ringing.map { it.key }.toSet()
        if (ringing.isEmpty()) return finish()
        if (keys != told) stand(ringing)
    }

    private fun stand(ringing: List<CookTimer>) {
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED
        } else {
            0
        }
        told = ringing.map { it.key }.toSet()
        ServiceCompat.startForeground(this, RINGING_NOTICE, bells.ringingNotice(ringing), type)
    }

    private fun watch() {
        lookAround()
        later.postDelayed(::watch, LOOK_AGAIN)
    }

    private fun finish() {
        val now = System.currentTimeMillis()
        val missed = kitchen.timers.value.filter { it.key in told && !it.timer.isRinging(now) }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        bells.tellMissed(missed)
        stopSelf()
    }

    private fun playerOf(sound: Uri?): MediaPlayer? {
        if (sound == null) return null
        val made = MediaPlayer()

        return try {
            made.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
            made.setDataSource(this, sound)
            made.isLooping = true
            made.prepare()
            made.start()
            made
        } catch (failure: IOException) {
            Log.w("Byggvir", "The alarm sound cannot be played", failure)
            made.release()
            null
        } catch (failure: SecurityException) {
            Log.w("Byggvir", "The alarm sound may not be read", failure)
            made.release()
            null
        }
    }

    private fun buzz() {
        val vibrator = getSystemService<Vibrator>()?.takeIf { it.hasVibrator() } ?: return
        val pattern = VibrationEffect.createWaveform(BUZZ, 0)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(pattern, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(pattern, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
    }
}
