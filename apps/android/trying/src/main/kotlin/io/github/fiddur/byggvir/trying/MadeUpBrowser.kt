package io.github.fiddur.byggvir.trying

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.TextView
import androidx.core.net.toUri
import kotlin.concurrent.thread

class MadeUpBrowser : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val address = intent.dataString.orEmpty()
        visited += address
        setContentView(TextView(this).apply { text = address })
        if ("/oauth/authorize?" !in address) return
        thread {
            val back = allow(address)
            runOnUiThread {
                startActivity(Intent(Intent.ACTION_VIEW, back.toUri()))
                finish()
            }
        }
    }

    companion object {
        val visited = mutableListOf<String>()
    }
}
