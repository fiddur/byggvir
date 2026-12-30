package io.github.fiddur.byggvir

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import io.github.fiddur.byggvir.timers.OPEN_TIMERS
import io.github.fiddur.byggvir.ui.ByggvirScreens
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) comeBack(intent)
        setContent { ByggvirScreens(phone, updater, kitchen) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        comeBack(intent)
    }

    private fun comeBack(intent: Intent) {
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        when (intent.action) {
            OPEN_TIMERS -> phone.opening.value = Opening.Timers
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)?.let(phone::takeShared)
            else -> intent.dataString?.let { link -> scope.launch { phone.comeBack(link) } }
        }
    }
}
