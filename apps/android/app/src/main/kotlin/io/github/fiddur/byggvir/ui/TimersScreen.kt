package io.github.fiddur.byggvir.ui

import android.Manifest
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.text.format.DateFormat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.getSystemService
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.Timer
import io.github.fiddur.byggvir.core.formatClock
import io.github.fiddur.byggvir.core.isDone
import io.github.fiddur.byggvir.core.isPaused
import io.github.fiddur.byggvir.core.isRinging
import io.github.fiddur.byggvir.core.left
import io.github.fiddur.byggvir.core.stepMinutes
import io.github.fiddur.byggvir.core.CookTimer
import io.github.fiddur.byggvir.core.Kitchen
import kotlinx.coroutines.delay
import java.util.Date

private const val SECOND = 1_000L

@Composable
fun rememberNow(timer: Timer?): State<Long> = produceState(System.currentTimeMillis(), timer) {
    value = System.currentTimeMillis()
    val endsAt = timer?.endsAt ?: return@produceState
    while (true) {
        delay(Math.floorMod(endsAt - System.currentTimeMillis(), SECOND) + 5)
        value = System.currentTimeMillis()
    }
}

val clockFace = TextStyle(fontFeatureSettings = "tnum", fontWeight = FontWeight.SemiBold)

@Composable
fun Left(timer: Timer, style: TextStyle = MaterialTheme.typography.titleMedium) {
    val now by rememberNow(timer)

    Text(
        formatClock(timer.left(now)),
        color = if (timer.isDone(now)) colors.accent else colors.ink,
        style = style.merge(clockFace),
        maxLines = 1,
    )
}

@Composable
fun TimerDock(kitchen: Kitchen, isLast: Boolean, onOpen: () -> Unit) {
    val timers by kitchen.timers.collectAsStateWithLifecycle()
    if (timers.isEmpty()) return

    Row(
        Modifier
            .fillMaxWidth()
            .background(colors.tones[0])
            .testTag("timer_dock")
            .then(if (isLast) Modifier.navigationBarsPadding() else Modifier)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        timers.sortedBy { it.timer.endsAt ?: Long.MAX_VALUE }.forEach { held -> key(held.key) { Docked(held, kitchen, onOpen) } }
    }
}

@Composable
private fun Docked(held: CookTimer, kitchen: Kitchen, onOpen: () -> Unit) {
    val now by rememberNow(held.timer)
    val isDone = held.timer.isDone(now)

    Row(
        Modifier
            .heightIn(min = 44.dp)
            .clip(CircleShape)
            .background(if (isDone) colors.accent else colors.surface)
            .clickable(onClick = onOpen)
            .padding(start = 14.dp, end = if (isDone) 4.dp else 14.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val ink = if (isDone) colors.onAccent else colors.ink
        Drawing(if (held.timer.isPaused) Icons.pause else Icons.timer, size = 18.dp, tint = ink)
        Text(
            held.timer.label,
            Modifier.widthIn(max = 160.dp),
            color = ink,
            style = MaterialTheme.typography.bodyMedium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(formatClock(held.timer.left(now)), color = ink, style = MaterialTheme.typography.titleMedium.merge(clockFace))
        if (isDone) {
            Text(
                say(PhoneText.STOP),
                Modifier
                    .clip(CircleShape)
                    .background(colors.onAccent)
                    .clickable { kitchen.stop(held.key) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                color = colors.accent,
                style = MaterialTheme.typography.titleSmall,
            )
        }
    }
}

@Composable
private fun TimerCard(held: CookTimer, kitchen: Kitchen, onOpen: () -> Unit) {
    val timer = held.timer
    val now by rememberNow(timer)
    val left = timer.left(now)
    val isDone = timer.isDone(now)
    val minutes = timer.stepMinutes
    val context = LocalContext.current

    Card(
        Modifier.fillMaxWidth().testTag("timer"),
        colors = CardDefaults.cardColors(if (isDone) colors.tones[1] else colors.surface, colors.ink),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                Modifier.fillMaxWidth().clickable(onClick = onOpen, onClickLabel = say(PhoneText.OPEN_RECIPE)),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(timer.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Help("${say(SiteText.STEP)} ${timer.step} · ${timer.label}")
                }
                Drawing(Icons.next, size = 20.dp, tint = colors.quiet)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    formatClock(left),
                    Modifier.weight(1f).semantics { if (isDone) liveRegion = LiveRegionMode.Assertive },
                    style = MaterialTheme.typography.displayMedium.merge(clockFace),
                )
                Help(
                    when {
                        isDone -> say(SiteText.TIMER_DONE)
                        timer.isPaused -> say(SiteText.TIMER_PAUSED)
                        else -> "${say(SiteText.TIMER_UNTIL)} ${DateFormat.getTimeFormat(context).format(Date(now + left))}"
                    },
                )
            }
            if (!isDone) {
                LinearProgressIndicator(
                    { (left.toFloat() / timer.totalMs.coerceAtLeast(1)).coerceIn(0f, 1f) },
                    Modifier.fillMaxWidth(),
                    color = colors.accent,
                    trackColor = colors.line,
                    drawStopIndicator = {},
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (isDone) {
                    MainButton(say(PhoneText.STOP), { kitchen.stop(held.key) }, Modifier.weight(1f))
                } else {
                    SideButton(
                        say(if (timer.isPaused) SiteText.TIMER_RESUME else SiteText.TIMER_PAUSE),
                        { if (timer.isPaused) kitchen.resume(held.key) else kitchen.pause(held.key) },
                        Modifier.weight(1f),
                    )
                    val less = "${say(SiteText.TIMER_LESS)} $minutes min"
                    SideButton(
                        "−$minutes",
                        { kitchen.adjust(held.key, -minutes) },
                        Modifier.semantics { contentDescription = less },
                    )
                }
                val more = "${say(SiteText.TIMER_MORE)} $minutes min"
                SideButton(
                    "+$minutes",
                    { kitchen.adjust(held.key, minutes) },
                    Modifier.semantics { contentDescription = more },
                )
                if (!isDone) {
                    IconButton({ kitchen.stop(held.key) }) {
                        Drawing(Icons.trash, label = say(SiteText.TIMER_STOP), tint = colors.quiet)
                    }
                }
            }
        }
    }
}

@Composable
fun TimersScreen(kitchen: Kitchen) {
    val timers by kitchen.timers.collectAsStateWithLifecycle()
    val going = LocalGoing.current
    val here = LocalSite.current.address

    Frame(say(SiteText.TIMERS), onBack = null) { padding ->
        Sheet(padding) {
            if (timers.isEmpty()) {
                Panel(say(PhoneText.NO_TIMERS)) { Help(say(PhoneText.NO_TIMERS_HELP)) }
            }
            timers.sortedBy { it.timer.endsAt ?: Long.MAX_VALUE }.forEach { held ->
                key(held.key) {
                    TimerCard(held, kitchen) {
                        if (held.address == here) going.follow("/r/${held.timer.recipe}")
                    }
                }
            }
            Allowances()
        }
    }
}

private fun Context.maySend(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

private fun Context.mayFill(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE ||
    getSystemService<NotificationManager>()?.canUseFullScreenIntent() != false

private fun Context.openSetting(vararg intents: Intent) {
    for (intent in intents) {
        try {
            return startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            continue
        }
    }
}

@Composable
private fun Allowances() {
    val context = LocalContext.current
    var maySend by remember { mutableStateOf(context.maySend()) }
    var mayFill by remember { mutableStateOf(context.mayFill()) }

    LifecycleResumeEffect(Unit) {
        maySend = context.maySend()
        mayFill = context.mayFill()
        onPauseOrDispose { }
    }

    if (!maySend) {
        Panel(say(PhoneText.ALLOW_NOTICES)) {
            Help(say(PhoneText.ALLOW_NOTICES_HELP))
            MainButton(say(PhoneText.ALLOW), {
                context.openSetting(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
                )
            })
        }
    }
    if (!mayFill && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        Panel(say(PhoneText.ALLOW_FULL)) {
            Help(say(PhoneText.ALLOW_FULL_HELP))
            MainButton(say(PhoneText.ALLOW), {
                val here = "package:${context.packageName}".toUri()
                context.openSetting(
                    Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, here),
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, here),
                )
            })
        }
    }
}

@Composable
fun rememberAskingToSend(kitchen: Kitchen): () -> Unit {
    val context = LocalContext.current
    val asking = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { isGiven ->
        if (isGiven) kitchen.catchUp()
    }

    return {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !context.maySend()) {
            asking.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}

@Composable
fun RingScreen(kitchen: Kitchen, onOpen: () -> Unit, onDone: () -> Unit) {
    val timers by kitchen.timers.collectAsStateWithLifecycle()
    val now by rememberNow(timers.firstOrNull { it.timer.endsAt != null }?.timer)
    val ringing = timers.filter { it.timer.isRinging(now) }

    LaunchedEffect(ringing.isEmpty()) {
        if (ringing.isEmpty()) onDone()
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(28.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ringing.forEach { held ->
            val minutes = held.timer.stepMinutes
            Column(
                Modifier.widthIn(max = 480.dp).fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Drawing(Icons.timer, size = 48.dp, tint = colors.accent)
                Text(held.timer.label, style = MaterialTheme.typography.headlineLarge, textAlign = TextAlign.Center)
                Text(
                    "${held.timer.title}\n${say(SiteText.STEP)} ${held.timer.step}",
                    color = colors.quiet,
                    style = MaterialTheme.typography.bodyLarge,
                    textAlign = TextAlign.Center,
                )
                Left(held.timer, MaterialTheme.typography.displayLarge.copy(fontSize = 64.sp))
                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    SideButton("+$minutes min", { kitchen.adjust(held.key, minutes) }, Modifier.weight(1f).heightIn(min = 64.dp))
                    MainButton(say(PhoneText.STOP), { kitchen.stop(held.key) }, Modifier.weight(1f).heightIn(min = 64.dp))
                }
            }
        }
        if (ringing.isNotEmpty()) QuietButton(say(PhoneText.OPEN_RECIPE), onOpen)
    }
}
