package io.github.fiddur.byggvir.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.text.format.Formatter
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.fiddur.byggvir.BuildConfig
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.UpdateProblem
import io.github.fiddur.byggvir.Updater
import io.github.fiddur.byggvir.Updating
import io.github.fiddur.byggvir.core.AndroidApp
import io.github.fiddur.byggvir.core.Answer
import io.github.fiddur.byggvir.core.Update

@Composable
fun UpdateNotice(update: Update?, notNow: String?, onUpdate: () -> Unit, onNotNow: (Update.Ready) -> Unit) = when (update) {
    null, Update.None -> Unit

    is Update.Ready -> if (update.app.sha256 == notNow) {
        Unit
    } else {
        Panel(say(PhoneText.UPDATE_READY), Modifier.testTag("update_notice")) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MainButton(say(PhoneText.UPDATE), onUpdate, Modifier.weight(1f))
                SideButton(say(PhoneText.UPDATE_NOT_NOW), { onNotNow(update) }, Modifier.weight(1f))
            }
        }
    }

    is Update.Needed -> Panel(say(PhoneText.UPDATE_NEEDED), Modifier.testTag("update_notice")) {
        Help(say(PhoneText.UPDATE_NEEDED_TEXT))
        if (update.app == null) {
            Text(say(PhoneText.UPDATE_MISSING), style = MaterialTheme.typography.bodyMedium)
        } else {
            MainButton(say(PhoneText.UPDATE), onUpdate, Modifier.fillMaxWidth())
        }
    }
}

private fun textOf(problem: UpdateProblem): PhoneText = when (problem) {
    UpdateProblem.NO_ANSWER -> PhoneText.UPDATE_NO_ANSWER
    UpdateProblem.BROKEN -> PhoneText.UPDATE_BROKEN
    UpdateProblem.NO_ROOM -> PhoneText.UPDATE_NO_ROOM
    UpdateProblem.OTHER_APP -> PhoneText.UPDATE_OTHER_APP
    UpdateProblem.REFUSED -> PhoneText.UPDATE_REFUSED
}

@Composable
private fun Progress(text: String, part: Float?) = Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Text(text, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.titleSmall)
    if (part == null) {
        LinearProgressIndicator(Modifier.fillMaxWidth(), color = colors.accent, trackColor = colors.line)
    } else {
        LinearProgressIndicator({ part }, Modifier.fillMaxWidth(), color = colors.accent, trackColor = colors.line)
    }
}

@Composable
private fun Installing(app: AndroidApp, updating: Updating, onStart: () -> Unit, onAnswer: (Intent) -> Unit) = when (updating) {
    is Updating.Downloading -> Progress(say(PhoneText.UPDATE_DOWNLOADING), updating.part)

    Updating.Installing -> Progress(say(PhoneText.UPDATE_INSTALLING), null)

    is Updating.Asking -> {
        Text(say(PhoneText.UPDATE_CONFIRM), style = MaterialTheme.typography.bodyMedium)
        MainButton(say(PhoneText.CONTINUE), { onAnswer(updating.question) }, Modifier.fillMaxWidth())
    }

    Updating.No, is Updating.Stopped -> {
        if (updating is Updating.Stopped) Wrong(say(textOf(updating.problem)))
        MainButton(say(PhoneText.UPDATE_DOWNLOAD), onStart, Modifier.fillMaxWidth().testTag("update"))
        Help("${Formatter.formatShortFileSize(LocalContext.current, app.size)}. ${say(PhoneText.UPDATE_KEEPS)}")
    }
}

private fun Context.openInstallSetting() {
    val here = "package:$packageName".toUri()
    try {
        startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, here))
    } catch (_: ActivityNotFoundException) {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, here))
    }
}

@Composable
private fun Fact(name: String, value: String) = Row(Modifier.fillMaxWidth()) {
    Text(name, Modifier.weight(1f), color = colors.quiet, style = MaterialTheme.typography.bodyMedium)
    Text(value, style = MaterialTheme.typography.bodyMedium)
}

@Composable
fun UpdateScreen(phone: Phone, updater: Updater, address: String) {
    val context = LocalContext.current
    val going = LocalGoing.current
    val asked by phone.asked.collectAsStateWithLifecycle()
    val updating by updater.state.collectAsStateWithLifecycle()
    val doing = rememberDoing()
    var isWanted by rememberSaveable { mutableStateOf(false) }
    var isAllowed by remember { mutableStateOf(updater.isAllowed()) }
    val app = when (val update = asked?.update) {
        is Update.Ready -> update.app
        is Update.Needed -> update.app
        else -> null
    }
    val isStuck = isWanted && !isAllowed

    LifecycleResumeEffect(updater) {
        isAllowed = updater.isAllowed()
        onPauseOrDispose { }
    }
    LaunchedEffect(isWanted, isAllowed, app) {
        if (isWanted && isAllowed && app != null) {
            isWanted = false
            updater.start(address, app)
        }
    }
    LaunchedEffect(updating) {
        val now = updating
        if (now == Updating.Stopped(UpdateProblem.BROKEN)) phone.askServer()
        if (now is Updating.Asking && !now.shown) {
            updater.questionShown()
            context.startActivity(now.question)
        }
    }
    BackHandler(isStuck) { isWanted = false }

    Frame(say(PhoneText.UPDATE_TITLE), { if (isStuck) isWanted = false else going.back() }) { padding ->
        Sheet(padding) {
            if (isStuck) {
                Panel(say(PhoneText.ALLOW_INSTALL)) {
                    Text(say(PhoneText.ALLOW_INSTALL_TEXT), style = MaterialTheme.typography.bodyMedium)
                    Text(say(PhoneText.ALLOW_INSTALL_STEP), style = MaterialTheme.typography.bodyMedium)
                    MainButton(say(PhoneText.OPEN_SETTINGS), context::openInstallSetting, Modifier.fillMaxWidth())
                    SideButton(say(PhoneText.UPDATE_NOT_NOW), { isWanted = false }, Modifier.fillMaxWidth())
                }
                return@Sheet
            }
            Panel {
                Fact(say(PhoneText.UPDATE_FROM), address.substringAfter("://"))
                Fact(say(PhoneText.UPDATE_HERE), BuildConfig.VERSION_NAME)
                (asked?.answer as? Answer.Found)?.let { Fact(say(PhoneText.UPDATE_THERE), it.version.version) }
            }
            Column(Modifier.padding(horizontal = 4.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val known = asked
                when {
                    app != null -> Installing(app, updating, { isWanted = true }, context::startActivity)

                    known == null || doing.isBusy -> Progress(say(PhoneText.CHECK_UPDATE), null)

                    known.answer is Answer.Found && known.answer.version.androidApp == null -> Help(say(PhoneText.UPDATE_MISSING))

                    known.answer is Answer.Found -> Text(say(PhoneText.UPDATE_LATEST), style = MaterialTheme.typography.bodyLarge)

                    else -> {
                        Wrong(say(PhoneText.NO_ANSWER))
                        SideButton(say(PhoneText.TRY_AGAIN), { doing.go(phone::askServer) }, Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}
