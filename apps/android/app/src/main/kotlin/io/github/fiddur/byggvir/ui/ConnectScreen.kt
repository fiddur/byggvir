package io.github.fiddur.byggvir.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.core.Answer

private fun problemIn(answer: Answer): PhoneText? = when (answer) {
    is Answer.Found -> null
    Answer.NotByggvir -> PhoneText.CONNECT_NOT_BYGGVIR
    Answer.NotSafe -> PhoneText.CONNECT_NOT_SAFE
    Answer.NoAnswer -> PhoneText.CONNECT_SILENT
}

@Composable
fun ConnectScreen(phone: Phone, onBack: (() -> Unit)?) {
    var written by rememberSaveable { mutableStateOf("") }
    var problem by remember { mutableStateOf<PhoneText?>(null) }
    val doing = rememberDoing()
    fun connect() {
        if (written.isBlank()) return
        val address = phone.addressIn(written)
        problem = if (address == null) PhoneText.CONNECT_WRONG else null
        if (address != null) doing.go { problem = problemIn(phone.connect(address)) }
    }
    BackHandler(onBack != null) { onBack?.invoke() }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Image(painterResource(R.drawable.bowl), null, Modifier.size(144.dp))
        Text(
            say(PhoneText.CONNECT_TITLE),
            Modifier.widthIn(max = 480.dp).semantics { heading() },
            style = MaterialTheme.typography.headlineSmall,
            textAlign = TextAlign.Center,
        )
        Column(Modifier.widthIn(max = 480.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Field(
                say(PhoneText.CONNECT_LABEL),
                written,
                {
                    written = it
                    problem = null
                },
                Modifier.testTag("address"),
                keys = KeyboardType.Uri,
                help = say(PhoneText.CONNECT_HELP),
                isWrong = problem != null,
                onDone = ::connect,
            )
            problem?.let { Wrong(say(it)) }
            MainButton(
                say(PhoneText.CONNECT_GO),
                ::connect,
                Modifier.fillMaxWidth().testTag("connect"),
                isEnabled = written.isNotBlank(),
                isBusy = doing.isBusy,
            )
            if (onBack != null) QuietButton(say(PhoneText.CANCEL), onBack, Modifier.fillMaxWidth())
        }
    }
}
