package io.github.fiddur.byggvir.ui

import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.MarkdownKind
import io.github.fiddur.byggvir.core.Marking
import io.github.fiddur.byggvir.core.Wording
import io.github.fiddur.byggvir.core.insertPictures
import io.github.fiddur.byggvir.core.markMarkdown

private const val LONGEST = 20_000

@Composable
fun rememberWriting(value: String): MutableState<TextFieldValue> {
    val held = remember { mutableStateOf(TextFieldValue(value)) }
    if (held.value.text != value) {
        held.value = TextFieldValue(value, TextRange(held.value.selection.end.coerceIn(0, value.length)))
    }

    return held
}

@Composable
private fun Tool(name: Wording, onClick: () -> Unit, face: @Composable () -> Unit) {
    val said = say(name)

    IconButton(onClick, Modifier.size(41.dp, 44.dp).semantics { contentDescription = said }) { face() }
}

@Composable
private fun Letter(text: String, weight: FontWeight = FontWeight.Bold, style: FontStyle = FontStyle.Normal) = Text(
    text,
    fontFamily = FontFamily.Serif,
    fontWeight = weight,
    fontStyle = style,
    style = MaterialTheme.typography.titleMedium,
)

@Composable
fun MarkdownField(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    minLines: Int = 3,
) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val context = LocalContext.current
    val storing = rememberDoing()
    val focus = remember { FocusRequester() }
    var held by rememberWriting(value)
    var isShown by rememberSaveable { mutableStateOf(false) }

    fun take(marking: Marking) {
        if (marking.value.length > LONGEST) return
        held = TextFieldValue(marking.value, TextRange(marking.start, marking.end))
        onChange(marking.value)
    }

    fun mark(kind: MarkdownKind) {
        take(markMarkdown(kind, Marking(held.text, held.selection.min, held.selection.max)))
        focus.requestFocus()
    }

    fun add(files: List<Uri>) = storing.go {
        val urls = mutableListOf<String>()
        try {
            files.forEach { urls += "/img/${site.storePicture(context, it)}.jpg" }
        } finally {
            if (urls.isNotEmpty()) take(insertPictures(held.text, held.selection.max, urls))
        }
    }

    val pictures = rememberPictureChoice(isSeveral = true, ::add)

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (isShown) {
                Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            } else {
                Row(Modifier.weight(1f).horizontalScroll(rememberScrollState())) {
                    Tool(EditorText.MARKDOWN_BOLD, { mark(MarkdownKind.BOLD) }) { Letter("B") }
                    Tool(EditorText.MARKDOWN_ITALIC, { mark(MarkdownKind.ITALIC) }) {
                        Letter("I", FontWeight.Normal, FontStyle.Italic)
                    }
                    Tool(EditorText.MARKDOWN_HEADING, { mark(MarkdownKind.HEADING) }) { Letter("H") }
                    Tool(EditorText.MARKDOWN_LINK, { mark(MarkdownKind.LINK) }) { Drawing(Icons.link, size = 20.dp) }
                    Tool(EditorText.MARKDOWN_LIST, { mark(MarkdownKind.LIST) }) { Drawing(Icons.list, size = 20.dp) }
                    Tool(EditorText.ADD_PICTURE, { if (!storing.isBusy) pictures.choose() }) {
                        Drawing(Icons.picture, size = 20.dp)
                    }
                    pictures.photograph?.let {
                        Tool(PhoneText.TAKE_PHOTO, { if (!storing.isBusy) it() }) { Drawing(Icons.camera, size = 20.dp) }
                    }
                }
            }
            IconToggleButton(isShown, { isShown = it }, Modifier.size(44.dp).testTag("preview")) {
                Drawing(Icons.eye, label = say(EditorText.MARKDOWN_PREVIEW), tint = if (isShown) colors.accent else colors.ink)
            }
        }
        if (isShown) {
            Surface(
                Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.small,
                color = colors.surface,
                border = BorderStroke(1.dp, colors.line),
            ) {
                Box(Modifier.defaultMinSize(minHeight = 96.dp).padding(16.dp, 12.dp)) {
                    if (value.isBlank()) Help(say(EditorText.MARKDOWN_EMPTY)) else Prose(value, going::follow)
                }
            }
        } else {
            OutlinedTextField(
                held,
                {
                    if (it.text.length <= LONGEST) {
                        held = it
                        if (it.text != value) onChange(it.text)
                    }
                },
                modifier.fillMaxWidth().focusRequester(focus),
                label = { Text(label) },
                supportingText = { Text(say(if (storing.isBusy) EditorText.UPLOADING else PhoneText.MARKDOWN_HELP)) },
                minLines = minLines,
            )
        }
        Failure(storing.failure)
    }
}
