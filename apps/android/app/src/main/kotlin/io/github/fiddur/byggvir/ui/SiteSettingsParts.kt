package io.github.fiddur.byggvir.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Foods
import io.github.fiddur.byggvir.core.GoogleSettings
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.NutritionImport
import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.SiteSettings
import io.github.fiddur.byggvir.core.numberText
import io.github.fiddur.byggvir.core.wire
import io.github.fiddur.byggvir.fileIn
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

private const val POLL = 2_000L
private const val SETTINGS = "/api/settings"
private const val IMPORT = "/api/nutrition/import"
private const val LIVSMEDELSVERKET = "https://www.livsmedelsverket.se/livsmedelsdatabasen"
private const val GOOGLE_CONSOLE = "https://console.cloud.google.com/auth/clients"
private val pictureKinds = arrayOf("image/png", "image/webp", "image/svg+xml", "image/jpeg")

private val settingsSaver = Saver<SiteSettings?, String>(
    save = { it?.let(wire::encodeToString) },
    restore = { wire.decodeFromString<SiteSettings>(it) },
)

private fun bodyOf(settings: SiteSettings) =
    JsonObject(wire.encodeToJsonElement(settings).jsonObject - setOf("logo_url", "icon_url"))

@Composable
private fun Part(title: String, help: String? = null) {
    HorizontalDivider(color = colors.line)
    Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
    if (help != null) Help(help)
}

@Composable
private fun Languages(held: SiteSettings, onChange: (SiteSettings) -> Unit) {
    Part(say(EditorText.LANGS), say(EditorText.LANGS_HELP))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
        Lang.entries.forEach { lang ->
            val isOn = lang in held.langs
            Tick(lang.ownName, isOn, { isWanted ->
                val used = Lang.entries.filter { if (it == lang) isWanted else it in held.langs }
                onChange(held.copy(langs = used, defaultLang = held.defaultLang.takeIf { it in used } ?: used.first()))
            }, isEnabled = !(isOn && held.langs.size == 1))
        }
    }
    if (held.langs.size > 1) {
        Help(say(EditorText.DEFAULT_LANG))
        Chooser(
            null,
            held.defaultLang,
            held.langs,
            { it.ownName },
            { onChange(held.copy(defaultLang = it)) },
            Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun Emblem(
    title: EditorText,
    help: EditorText,
    choose: EditorText,
    remove: EditorText,
    url: String?,
    isBusy: Boolean,
    onChosen: (Uri) -> Unit,
    onRemove: () -> Unit,
) {
    val site = LocalSite.current
    val chooser = rememberLauncherForActivityResult(OpenDocument()) { if (it != null) onChosen(it) }

    Part(say(title), say(help))
    if (url != null) AsyncImage(site.whole(url), null, Modifier.heightIn(max = 96.dp))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        SideButton(say(if (isBusy) EditorText.UPLOADING else choose), { chooser.launch(pictureKinds) }, isEnabled = !isBusy)
        if (url != null) QuietButton(say(remove), onRemove, isDanger = true)
    }
}

@Composable
private fun SitePanel() = Panel(say(EditorText.SITE)) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val context = LocalContext.current
    val page = remember(site) { site.page<SiteSettings>(SETTINGS) }
    val held = page.watched()
    val saving = rememberDoing()
    val storing = rememberDoing()
    var written by rememberSaveable(stateSaver = settingsSaver) { mutableStateOf<SiteSettings?>(null) }
    var isSaved by remember { mutableStateOf(false) }
    val stored = held.value
    val settings = written ?: stored
    fun change(how: SiteSettings.() -> SiteSettings) {
        isSaved = false
        written = (written ?: page.value)?.how()
    }

    suspend fun read() {
        page.refresh()
        site.changed("/api/grotti")
        site.me.refresh()
    }

    fun save() = saving.go {
        site.server.tell("PATCH", SETTINGS, bodyOf(written ?: return@go))
        read()
        written = null
        isSaved = true
    }

    fun put(kind: String, file: Uri) = storing.go {
        val bytes = context.fileIn(file) ?: throw Refused(415, "image_unreadable")
        site.server.upload<JsonElement>("PUT", "$SETTINGS/$kind", bytes)
        read()
    }

    fun remove(kind: String) = storing.go {
        site.server.tell("DELETE", "$SETTINGS/$kind")
        read()
    }

    if (settings == null || stored == null) {
        Failure(held.failure)
        return@Panel
    }
    Field(say(EditorText.SITE_NAME), settings.siteName, { change { copy(siteName = it) } }, Modifier.testTag("site_name"))
    MarkdownField(say(EditorText.INTRO), settings.intro, { change { copy(intro = it) } })
    Languages(settings) { chosen -> change { copy(langs = chosen.langs, defaultLang = chosen.defaultLang) } }
    Part(say(EditorText.COMMENTS), say(EditorText.COMMENTS_HELP))
    Field(
        say(EditorText.COMMENTS_URL),
        settings.commentsUrl,
        { change { copy(commentsUrl = it) } },
        keys = KeyboardType.Uri,
        placeholder = "https://oratorium.example.org",
    )
    Field(say(EditorText.COMMENTS_SITE), settings.commentsSite, { change { copy(commentsSite = it) } })
    Part("Grotti", say(EditorText.GROTTI_SITE_HELP))
    Field(
        say(EditorText.GROTTI_SITE_ADDRESS),
        settings.grottiUrl,
        { change { copy(grottiUrl = it) } },
        keys = KeyboardType.Uri,
        placeholder = "https://grotti.example.org",
    )
    Part(say(EditorText.CONTACT), say(EditorText.CONTACT_HELP))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QuietButton(say(EditorText.PRIVACY), { going.toWeb("/privacy") })
        QuietButton(say(EditorText.TERMS), { going.toWeb("/terms") })
    }
    Field(say(EditorText.CONTACT_NAME), settings.contactName, { change { copy(contactName = it.take(100)) } })
    Field(
        say(EditorText.CONTACT_EMAIL),
        settings.contactEmail,
        { change { copy(contactEmail = it.trim().take(200)) } },
        keys = KeyboardType.Email,
        onDone = {},
    )
    Failure(saving.failure)
    MainButton(
        say(EditorText.SAVE),
        ::save,
        Modifier.fillMaxWidth().testTag("save_site"),
        isEnabled = written != null,
        isBusy = saving.isBusy,
    )
    if (isSaved) Help(say(EditorText.SAVED))
    Emblem(
        EditorText.LOGO,
        EditorText.LOGO_HELP,
        EditorText.CHOOSE_LOGO,
        EditorText.REMOVE_LOGO,
        stored.logoUrl,
        storing.isBusy,
        { put("logo", it) },
        { remove("logo") },
    )
    Emblem(
        EditorText.ICON,
        EditorText.ICON_HELP,
        EditorText.CHOOSE_ICON,
        EditorText.REMOVE_ICON,
        stored.iconUrl,
        storing.isBusy,
        { put("icon", it) },
        { remove("icon") },
    )
    Failure(storing.failure)
}

@Composable
private fun GooglePanel() = Panel(say(EditorText.GOOGLE_SETTINGS)) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val page = remember(site) { site.page<GoogleSettings>("$SETTINGS/google") }
    val held = page.watched()
    val doing = rememberDoing()
    var written by rememberSaveable { mutableStateOf<String?>(null) }
    val secret = remember { TextFieldState() }
    var isSaved by remember { mutableStateOf(false) }
    val settings = held.value
    val clientId = written ?: settings?.clientId.orEmpty()
    val isKept = settings?.clientId != null && settings.clientId == clientId.trim()

    fun act(isSaving: Boolean, ask: suspend () -> GoogleSettings) = doing.go {
        isSaved = false
        page.put(ask())
        written = null
        secret.clearText()
        isSaved = isSaving
        site.me.refresh()
    }

    fun save() = act(isSaving = true) {
        site.server.send(
            "PUT",
            "$SETTINGS/google",
            buildJsonObject {
                put("client_id", clientId.trim())
                if (secret.text.isNotBlank()) put("client_secret", secret.text.toString())
            },
        )
    }

    if (settings == null) {
        Failure(held.failure)
        return@Panel
    }
    Help(say(EditorText.GOOGLE_SETTINGS_HELP))
    QuietButton("Google Cloud Console", { going.toWeb(GOOGLE_CONSOLE) })
    Text(say(EditorText.GOOGLE_REDIRECT), style = MaterialTheme.typography.bodyMedium)
    Copyable(settings.redirectUri)
    if (settings.source == "environment") Help(say(EditorText.GOOGLE_FROM_ENV))
    Field(
        say(EditorText.GOOGLE_CLIENT_ID),
        clientId,
        {
            isSaved = false
            written = it
        },
        keys = KeyboardType.Uri,
        placeholder = "….apps.googleusercontent.com",
    )
    OutlinedSecureTextField(
        secret,
        Modifier.fillMaxWidth(),
        label = { Text(say(EditorText.GOOGLE_CLIENT_SECRET)) },
        supportingText = if (isKept) ({ Text(say(EditorText.GOOGLE_SECRET_KEPT)) }) else null,
    )
    Failure(doing.failure)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        MainButton(
            say(EditorText.SAVE),
            ::save,
            isEnabled = clientId.isNotBlank() && (isKept || secret.text.isNotBlank()),
            isBusy = doing.isBusy,
        )
        if (settings.source == "settings") {
            QuietButton(
                say(EditorText.DELETE),
                { act(isSaving = false) { site.server.send("DELETE", "$SETTINGS/google", null) } },
                isDanger = true,
            )
        }
        if (isSaved) Help(say(EditorText.SAVED))
    }
}

private fun heldText(held: NutritionImport, lang: Lang): String {
    if (held.foodCount == 0) return EditorText.NUTRITION_NEVER.inLang(lang)
    val isDone = held.state == "done"
    val finished = held.finishedAt
    val day = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(Locale.forLanguageTag(lang.code))
        .withZone(ZoneId.systemDefault())
    val fetched = if (isDone && finished != null) {
        ", ${EditorText.NUTRITION_FETCHED.inLang(lang)} ${day.format(Instant.parse(finished))}"
    } else {
        ""
    }
    val skipped = if (isDone && held.skipped > 0) " ${held.skipped} ${EditorText.NUTRITION_SKIPPED.inLang(lang)}" else ""

    return "${numberText(held.foodCount.toDouble(), lang)} ${EditorText.NUTRITION_FOODS.inLang(lang)}$fetched.$skipped"
}

@Composable
private fun NutritionPanel() = Panel(say(EditorText.NUTRITION_TITLE), Modifier.testTag("nutrition_import")) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val lang = LocalLang.current
    val page = remember(site) { site.page<NutritionImport>(IMPORT) }
    val foods = remember(site) { site.page<Foods>("/api/foods?without_nutrition=true") }
    val held = page.watched()
    val doing = rememberDoing()
    val state = held.value
    val isRunning = state?.state == "running"
    val isEmpty = state?.foodCount == 0
    val unlinked = foods.watched().value?.foods.orEmpty().size
    fun act(method: String) = doing.go {
        page.put(site.server.send(method, IMPORT, if (method == "DELETE") null else buildJsonObject {}))
    }

    LaunchedEffect(isRunning) {
        while (isRunning) {
            delay(POLL)
            page.refresh()
        }
    }
    LaunchedEffect(isRunning, state?.foodCount) { if (!isRunning && state != null) foods.refresh() }

    Help(say(EditorText.NUTRITION_HELP))
    if (state == null) {
        Failure(held.failure)
    } else if (isRunning) {
        val done = state.done + state.skipped
        Text(
            "${say(EditorText.NUTRITION_FETCHING)} $done ${say(EditorText.NUTRITION_OF)} ${state.total}. " +
                say(EditorText.NUTRITION_FEW_MINUTES),
            style = MaterialTheme.typography.bodyMedium,
        )
        if (state.total > 0) LinearProgressIndicator({ done.toFloat() / state.total }, Modifier.fillMaxWidth())
    } else {
        Text(heldText(state, lang), style = MaterialTheme.typography.bodyMedium)
        if (state.error != null) {
            val isStopped = state.error == "interrupted"
            Wrong(say(if (isStopped) EditorText.NUTRITION_INTERRUPTED else EditorText.NUTRITION_UNREACHABLE))
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            SideButton(
                say(if (isEmpty) EditorText.NUTRITION_FETCH else EditorText.NUTRITION_REFETCH),
                { act("POST") },
                Modifier.testTag("fetch_nutrition"),
                isEnabled = !doing.isBusy,
            )
            if (!isEmpty) QuietButton(say(EditorText.DELETE), { act("DELETE") }, isDanger = true)
        }
    }
    if (unlinked > 0 && !isEmpty) {
        Text("${say(EditorText.NUTRITION_UNLINKED)}: $unlinked.", style = MaterialTheme.typography.bodyMedium)
        SideButton(say(EditorText.NUTRITION_LINK_THEM), { going.to(FoodsRoute(view = "no_nutrition")) })
    }
    Failure(doing.failure)
    Column {
        Help(say(EditorText.NUTRITION_CREDIT))
        QuietButton("Livsmedelsverkets livsmedelsdatabas, CC BY 4.0", { going.toWeb(LIVSMEDELSVERKET) })
    }
}

@Composable
fun SiteSettingsParts() {
    SitePanel()
    GooglePanel()
    NutritionPanel()
}
