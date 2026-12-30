package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Imported
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Composable
fun ImportScreen(url: String) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val context = LocalContext.current
    val lang = LocalLang.current
    val doing = rememberDoing()
    var written by rememberSaveable(url) { mutableStateOf(url) }
    val isSignedIn = LocalAccount.current != null
    fun import() {
        if (written.isBlank()) return
        doing.go {
            val made = site.server.send<Imported>("POST", "/api/import/url", buildJsonObject { put("url", written.trim()) })
            site.changed("/api/recipes")
            going.instead(EditorRoute(made.recipe.id, isUnstructured = !made.structured))
        }
    }

    Frame(say(EditorText.NEW_RECIPE), going::back) { padding ->
        Sheet(padding) {
            if (!isSignedIn) {
                Panel {
                    Text(say(PhoneText.IMPORT_SIGN_IN), style = MaterialTheme.typography.bodyMedium)
                    MainButton(say(EditorText.SIGN_IN), { context.openPage(site.startSignIn(), lang) }, Modifier.fillMaxWidth())
                }
                return@Sheet
            }
            Panel(say(EditorText.IMPORT_URL)) {
                Help(say(PhoneText.IMPORT_HELP))
                Field(
                    say(EditorText.SOURCE_URL),
                    written,
                    { written = it },
                    Modifier.testTag("import_url"),
                    keys = KeyboardType.Uri,
                    placeholder = say(EditorText.IMPORT_PLACEHOLDER),
                    onDone = ::import,
                )
                Failure(doing.failure)
                MainButton(
                    say(EditorText.IMPORT_GO),
                    ::import,
                    Modifier.fillMaxWidth().testTag("import"),
                    isEnabled = written.isNotBlank(),
                    isBusy = doing.isBusy,
                )
            }
            SideButton(
                say(PhoneText.WRITE_YOURSELF),
                { going.instead(EditorRoute()) },
                Modifier.fillMaxWidth().testTag("write"),
                isEnabled = !doing.isBusy,
            )
        }
    }
}
