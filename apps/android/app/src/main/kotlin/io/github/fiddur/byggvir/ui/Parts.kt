package io.github.fiddur.byggvir.ui

import android.content.ClipData
import android.os.Build
import android.view.View
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import io.github.fiddur.byggvir.Loaded
import io.github.fiddur.byggvir.Page
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.errorText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.io.IOException

fun textOf(failure: Exception, lang: Lang): String = when (failure) {
    is Refused -> when (failure.status) {
        401 -> PhoneText.SIGNED_OUT.inLang(lang)
        404 -> errorText(failure.code).takeIf { it != EditorText.ERROR }?.inLang(lang) ?: SiteText.NOT_FOUND_TEXT.inLang(lang)
        else -> errorText(failure.code).inLang(lang)
    }

    is IOException -> PhoneText.NO_ANSWER.inLang(lang)
    else -> EditorText.ERROR.inLang(lang)
}

@Composable
fun <T : Any> Page<T>.watched(site: Site = LocalSite.current): Loaded<T> {
    val era by site.era.collectAsStateWithLifecycle()
    val owner = LocalLifecycleOwner.current
    val held by state.collectAsStateWithLifecycle()
    LaunchedEffect(this, era) { owner.repeatOnLifecycle(Lifecycle.State.STARTED) { visit() } }

    return held
}

@Stable
class Doing(private val scope: CoroutineScope) {
    var isBusy by mutableStateOf(false)
        private set

    var failure by mutableStateOf<Exception?>(null)

    fun go(work: suspend () -> Unit) {
        if (isBusy) return
        failure = null
        isBusy = true
        scope.launch {
            try {
                work()
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (caught: Exception) {
                failure = caught
            } finally {
                isBusy = false
            }
        }
    }
}

@Composable
fun rememberDoing(): Doing {
    val scope = rememberCoroutineScope()

    return remember(scope) { Doing(scope) }
}

@Composable
fun Failure(failure: Exception?, modifier: Modifier = Modifier) {
    if (failure != null) Wrong(textOf(failure, LocalLang.current), modifier)
}

@Composable
fun Wrong(text: String, modifier: Modifier = Modifier) = Text(
    text,
    modifier.semantics { liveRegion = LiveRegionMode.Polite },
    color = colors.error,
    style = MaterialTheme.typography.bodyMedium,
)

@Composable
fun Help(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier, color = colors.quiet, style = MaterialTheme.typography.bodyMedium)

@Composable
fun Heading(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)

@Composable
fun Waiting(modifier: Modifier = Modifier) =
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Frame(
    title: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    actions: @Composable RowScope.() -> Unit = {},
    floating: @Composable () -> Unit = {},
    isPinned: Boolean = false,
    content: @Composable (PaddingValues) -> Unit,
) {
    val behavior = if (isPinned) TopAppBarDefaults.pinnedScrollBehavior() else TopAppBarDefaults.enterAlwaysScrollBehavior()

    Scaffold(
        modifier.nestedScroll(behavior.nestedScrollConnection),
        containerColor = colors.page,
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    if (onBack != null) IconButton(onBack, Modifier.testTag("back")) { Drawing(Icons.back, label = say(PhoneText.BACK)) }
                },
                actions = actions,
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = colors.page,
                    scrolledContainerColor = colors.page,
                ),
                scrollBehavior = behavior,
            )
        },
        floatingActionButton = floating,
        content = content,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T : Any> Fresh(
    page: Page<T>,
    modifier: Modifier = Modifier,
    waiting: @Composable () -> Unit = { Waiting() },
    content: @Composable (T) -> Unit,
) {
    val held = page.watched()
    val scope = rememberCoroutineScope()
    var pulled by remember { mutableStateOf(false) }

    PullToRefreshBox(
        isRefreshing = pulled,
        onRefresh = {
            pulled = true
            scope.launch {
                page.refresh()
                pulled = false
            }
        },
        modifier = modifier.fillMaxSize(),
    ) {
        val value = held.value
        when {
            value != null -> Column {
                AnimatedVisibility(held.failure != null) {
                    Help(say(PhoneText.SHOWING_KEPT), Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp))
                }
                content(value)
            }

            held.failure != null -> Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Failure(held.failure)
                OutlinedButton({ scope.launch { page.refresh() } }) { Text(say(PhoneText.TRY_AGAIN)) }
            }

            else -> waiting()
        }
    }
}

@Composable
fun Sheet(padding: PaddingValues, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Box(
    modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(padding),
    contentAlignment = Alignment.TopCenter,
) {
    Column(
        Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        content = content,
    )
}

@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Panel(null, modifier, content)

@Composable
fun Panel(title: String?, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Card(
    modifier.fillMaxWidth(),
    colors = CardDefaults.cardColors(containerColor = colors.surface, contentColor = colors.ink),
) {
    Column(Modifier.padding(16.dp).animateContentSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (title != null) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        }
        content()
    }
}

@Composable
fun Folding(
    title: String,
    modifier: Modifier = Modifier,
    isOpenAtFirst: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(isOpenAtFirst) }

    Column(modifier.fillMaxWidth().animateContentSize()) {
        Row(
            Modifier.fillMaxWidth().clickable(role = Role.Button) { isOpen = !isOpen }.heightIn(min = 48.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Drawing(if (isOpen) Icons.up else Icons.down, size = 20.dp, tint = colors.quiet)
        }
        if (isOpen) Column(verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
    }
}

@Composable
fun MainButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    isBusy: Boolean = false,
) = Button(onClick, modifier.heightIn(min = 48.dp), enabled = isEnabled && !isBusy) {
    if (isBusy) {
        CircularProgressIndicator(
            Modifier.padding(end = 10.dp).size(18.dp),
            color = LocalContentColor.current,
            strokeWidth = 2.dp,
        )
    }
    Text(text)
}

@Composable
fun SideButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, isEnabled: Boolean = true) =
    OutlinedButton(onClick, modifier.heightIn(min = 44.dp), enabled = isEnabled) { Text(text) }

@Composable
fun QuietButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, isDanger: Boolean = false) = TextButton(
    onClick,
    modifier,
    colors = ButtonDefaults.textButtonColors(contentColor = if (isDanger) colors.error else colors.accent),
) { Text(text) }

private val withAside = Regex("^(.+) \\((.{8,})\\)$")

@Composable
fun Field(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    keys: KeyboardType = KeyboardType.Text,
    help: String? = null,
    placeholder: String? = null,
    isWrong: Boolean = false,
    isSingle: Boolean = true,
    minLines: Int = 1,
    onDone: (() -> Unit)? = null,
) {
    val parts = withAside.find(label)?.groupValues
    val told = help ?: parts?.get(2)?.replaceFirstChar(Char::uppercase)

    OutlinedTextField(
        value,
        onChange,
        modifier.fillMaxWidth(),
        label = { Text(parts?.get(1) ?: label) },
        placeholder = placeholder?.let { { Text(it, color = colors.quiet) } },
        supportingText = told?.let { { Text(it) } },
        isError = isWrong,
        singleLine = isSingle,
        minLines = minLines,
        keyboardOptions = KeyboardOptions(
            keyboardType = keys,
            imeAction = if (onDone != null) ImeAction.Done else if (isSingle) ImeAction.Next else ImeAction.Default,
            autoCorrectEnabled = if (keys == KeyboardType.Uri || keys == KeyboardType.Email) false else null,
        ),
        keyboardActions = KeyboardActions(onDone = onDone?.let { { it() } }),
    )
}

@Composable
fun Tick(text: String, isOn: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, isEnabled: Boolean = true) =
    Row(
        modifier
            .toggleable(isOn, enabled = isEnabled, role = Role.Checkbox, onValueChange = onChange)
            .heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(isOn, onCheckedChange = null, Modifier.padding(end = 12.dp), enabled = isEnabled)
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> Chooser(
    label: String?,
    value: T,
    choices: List<T>,
    nameOf: @Composable (T) -> String,
    onChange: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    var isOpen by remember { mutableStateOf(false) }

    ExposedDropdownMenuBox(isOpen, { isOpen = it }, modifier) {
        OutlinedTextField(
            nameOf(value),
            {},
            Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
            readOnly = true,
            singleLine = true,
            label = label?.let { { Text(it) } },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(isOpen) },
        )
        ExposedDropdownMenu(isOpen, { isOpen = false }) {
            choices.forEach { choice ->
                DropdownMenuItem(
                    { Text(nameOf(choice)) },
                    onClick = {
                        isOpen = false
                        onChange(choice)
                    },
                    contentPadding = ExposedDropdownMenuDefaults.ItemContentPadding,
                )
            }
        }
    }
}

val tagged = Modifier.semantics { testTagsAsResourceId = true }

@Composable
fun KeyboardWaits() {
    val view = LocalView.current
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
        DisposableEffect(view) {
            view.rootView.findViewById<View>(android.R.id.content)?.apply {
                isFocusableInTouchMode = true
                defaultFocusHighlightEnabled = false
            }
            onDispose {}
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FromBelow(onClose: () -> Unit, content: @Composable ColumnScope.() -> Unit) = ModalBottomSheet(
    onDismissRequest = onClose,
    modifier = tagged,
    sheetState = rememberBottomSheetState(SheetValue.Hidden, setOf(SheetValue.Hidden, SheetValue.Expanded)),
    containerColor = colors.page,
    contentColor = colors.ink,
) {
    KeyboardWaits()
    content()
}

@Composable
fun Told(text: String, onRead: () -> Unit) = AlertDialog(
    onDismissRequest = onRead,
    modifier = tagged,
    confirmButton = { QuietButton(say(PhoneText.OK), onRead) },
    text = { Text(text, style = MaterialTheme.typography.bodyLarge) },
    containerColor = colors.surface,
)

@Composable
fun Sure(question: String, yes: String, onYes: () -> Unit, onNo: () -> Unit, no: String = say(PhoneText.CANCEL)) =
    AlertDialog(
        onDismissRequest = onNo,
        modifier = tagged,
        confirmButton = {
            QuietButton(yes, {
                onNo()
                onYes()
            }, Modifier.testTag("yes"), isDanger = true)
        },
        dismissButton = { QuietButton(no, onNo) },
        text = { Text(question, style = MaterialTheme.typography.bodyLarge) },
        containerColor = colors.surface,
    )

@Composable
fun Copyable(text: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val copied = say(PhoneText.COPIED)

    Row(
        modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .background(colors.tones[0])
            .clickable(onClickLabel = say(PhoneText.COPY)) {
                scope.launch {
                    clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(text, text)))
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                        Toast.makeText(context, copied, Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .padding(start = 14.dp, top = 6.dp, bottom = 6.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace))
        Drawing(Icons.copy, modifier = Modifier.padding(horizontal = 10.dp), size = 20.dp, tint = colors.quiet)
        if (text.startsWith("https://")) {
            IconButton({ context.shareLink(text, "") }) { Drawing(Icons.share, label = say(SiteText.SHARE), size = 20.dp) }
        }
    }
}

@Composable
fun Pill(text: String) = Text(
    text,
    Modifier.clip(CircleShape).background(colors.tones[0]).padding(horizontal = 10.dp, vertical = 3.dp),
    color = colors.onTone,
    style = MaterialTheme.typography.labelMedium,
)

@Composable
fun Entry(
    title: String,
    modifier: Modifier = Modifier,
    below: String? = null,
    onClick: (() -> Unit)? = null,
    leading: (@Composable () -> Unit)? = null,
    trailing: @Composable RowScope.() -> Unit = {},
) = Row(
    modifier
        .fillMaxWidth()
        .then(if (onClick == null) Modifier else Modifier.clickable(onClick = onClick))
        .heightIn(min = 56.dp)
        .padding(vertical = 6.dp),
    horizontalArrangement = Arrangement.spacedBy(14.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    leading?.invoke()
    Column(Modifier.weight(1f)) {
        Text(title, style = MaterialTheme.typography.bodyLarge)
        if (!below.isNullOrEmpty()) Text(below, color = colors.quiet, style = MaterialTheme.typography.bodySmall)
    }
    trailing()
}
