package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Wording
import io.github.fiddur.byggvir.core.readTyped

@Composable
fun NumberField(
    label: String,
    spoken: String,
    held: String,
    range: ClosedFloatingPointRange<Double>,
    wrong: Wording,
    onSet: (Double?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val focus = LocalFocusManager.current
    var text by rememberSaveable(held) { mutableStateOf(held) }
    var isWrong by rememberSaveable(held) { mutableStateOf(false) }

    var told by remember(held) { mutableStateOf(held) }
    var isIn by remember { mutableStateOf(false) }

    fun leave() {
        val typed = readTyped(text, range)
        isWrong = typed.isWrong
        if (typed.isWrong || text.trim() == told) return
        told = text.trim()
        onSet(typed.value)
    }

    fun set() {
        told = held
        leave()
        if (!isWrong) focus.clearFocus()
    }

    Column(modifier) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, style = MaterialTheme.typography.bodyMedium)
            OutlinedTextField(
                text,
                {
                    text = it
                    isWrong = false
                },
                Modifier
                    .width(128.dp)
                    .onFocusChanged {
                        if (isIn && !it.isFocused) leave()
                        isIn = it.isFocused
                    }
                    .semantics { contentDescription = spoken },
                placeholder = { Text("?") },
                suffix = { Text("g") },
                isError = isWrong,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions { set() },
            )
            if (text.trim() != held) IconButton(::set) { Drawing(Icons.check, label = say(EditorText.SAVE), tint = colors.accent) }
        }
        if (isWrong) Wrong(say(wrong))
    }
}
