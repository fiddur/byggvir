package io.github.fiddur.byggvir.timers

import android.app.KeyguardManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.content.getSystemService
import io.github.fiddur.byggvir.MainActivity
import io.github.fiddur.byggvir.kitchen
import io.github.fiddur.byggvir.phone
import io.github.fiddur.byggvir.ui.ByggvirTheme
import io.github.fiddur.byggvir.ui.RingScreen

class RingActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
            )
        }
        setContent {
            ByggvirTheme(phone.lang) { RingScreen(kitchen, onOpen = ::openTimers, onDone = ::finish) }
        }
    }

    private fun openTimers() {
        getSystemService<KeyguardManager>()?.requestDismissKeyguard(this, null)
        startActivity(Intent(this, MainActivity::class.java).setAction(OPEN_TIMERS))
        finish()
    }
}
