package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import io.github.fiddur.byggvir.core.Credentials
import io.github.fiddur.byggvir.core.DeviceLink
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.GrottiConnection
import io.github.fiddur.byggvir.core.GrottiSettings
import io.github.fiddur.byggvir.core.LeadsTo
import io.github.fiddur.byggvir.core.MadeToken
import io.github.fiddur.byggvir.core.Role
import io.github.fiddur.byggvir.core.TokenInfo
import kotlinx.coroutines.delay
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant

private const val CREDENTIALS = "/api/credentials"

@Composable
private fun QrCode(text: String) {
    val said = say(EditorText.DEVICE_LINK_QR)
    val code = remember(text) {
        QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 4))
    }

    Canvas(
        Modifier
            .widthIn(max = 260.dp)
            .fillMaxWidth()
            .aspectRatio(1f)
            .background(Color.White)
            .testTag("qr")
            .semantics { contentDescription = said },
    ) {
        val cell = size.width / code.width
        for (y in 0 until code.height) {
            for (x in 0 until code.width) {
                if (code[x, y]) drawRect(Color.Black, Offset(x * cell, y * cell), Size(cell + 0.5f, cell + 0.5f))
            }
        }
    }
}

@Composable
private fun DeviceLinkPanel() = Panel(say(EditorText.DEVICE_LINK)) {
    val site = LocalSite.current
    val doing = rememberDoing()
    var link by remember { mutableStateOf<DeviceLink?>(null) }

    LaunchedEffect(link) {
        val held = link ?: return@LaunchedEffect
        delay(Instant.parse(held.expiresAt).toEpochMilli() - System.currentTimeMillis())
        link = null
    }
    Help(say(EditorText.DEVICE_LINK_HELP))
    link?.let {
        QrCode(it.url)
        Copyable(it.url)
    }
    Failure(doing.failure)
    SideButton(
        say(if (link == null) EditorText.DEVICE_LINK_CREATE else EditorText.DEVICE_LINK_RENEW),
        { doing.go { link = site.server.send("POST", "/api/auth/device-link") } },
        Modifier.testTag("device_link"),
        isEnabled = !doing.isBusy,
    )
}

@Composable
private fun WaysPanel(held: Credentials, onDelete: (String) -> Unit) = Panel(say(EditorText.SIGN_IN_WAYS)) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val me by site.me.state.collectAsStateWithLifecycle()
    val canLinkGoogle = me.value?.googleEnabled == true && !held.googleLinked

    Column {
        held.passkeys.forEach { passkey ->
            Entry(passkey.name, leading = { Drawing(Icons.lock, tint = colors.accent) }) {
                DeleteButton(passkey.name) { onDelete("/passkeys/${passkey.id}") }
            }
        }
        if (held.googleLinked) {
            Entry(say(EditorText.GOOGLE_LINKED)) {
                QuietButton(say(EditorText.GOOGLE_UNLINK), { onDelete("/google") }, isDanger = true)
            }
        }
    }
    Help(say(PhoneText.ACCOUNT_IN_BROWSER))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SideButton(say(EditorText.ADD_PASSKEY), { going.toWeb("/app/settings") })
        if (canLinkGoogle) SideButton(say(EditorText.GOOGLE_LINK), { going.toWeb("/app/settings") })
    }
}

@Composable
private fun Keys(held: List<TokenInfo>, below: @Composable (TokenInfo) -> String, onDelete: (TokenInfo) -> Unit) = Column {
    held.forEachIndexed { index, it ->
        if (index > 0) HorizontalDivider(color = colors.line)
        Entry(it.name, below = below(it)) { DeleteButton(it.name) { onDelete(it) } }
    }
}

private fun lastUsed(held: TokenInfo): String = (held.lastUsedAt ?: held.createdAt).take(10)

@Composable
private fun AppsPanel(held: Credentials, onDelete: (String) -> Unit) = Panel(say(EditorText.APPS)) {
    Help(say(EditorText.APPS_HELP))
    Copyable("${LocalSite.current.address}/mcp")
    Keys(
        held.apps,
        { "${say(if (it.readOnly) EditorText.APP_READS else EditorText.APP_WRITES)} · ${lastUsed(it)}" },
        { onDelete("/apps/${it.id}") },
    )
}

@Composable
private fun TokensPanel(held: Credentials, onDelete: (String) -> Unit) = Panel(say(EditorText.TOKENS)) {
    val site = LocalSite.current
    val doing = rememberDoing()
    var name by rememberSaveable { mutableStateOf("") }
    var token by remember { mutableStateOf<String?>(null) }
    fun create() {
        if (name.isBlank()) return
        doing.go {
            token = site.server.send<MadeToken>(
                "POST",
                "$CREDENTIALS/tokens",
                buildJsonObject { put("name", name.trim()) },
            ).token
            name = ""
            site.changed(CREDENTIALS)
        }
    }

    Help(say(EditorText.TOKENS_HELP))
    Keys(held.tokens, { lastUsed(it) }, { onDelete("/tokens/${it.id}") })
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Field(say(EditorText.TOKEN_NAME), name, { name = it }, Modifier.weight(1f).testTag("token_name"), onDone = ::create)
        SideButton(say(EditorText.CREATE), ::create, Modifier.testTag("create_token"), isEnabled = name.isNotBlank())
    }
    Failure(doing.failure)
    token?.let {
        Help(say(EditorText.TOKEN_ONCE))
        Copyable(it, Modifier.testTag("token"))
    }
}

private val GrottiConnection.lacksSomething: Boolean
    get() = state == "sign_in_again" || !canAdd || !canCompare

@Composable
private fun ColumnScope.GrottiState(held: GrottiConnection) {
    Text(
        "${say(EditorText.GROTTI_CONNECTED_TO)} ${held.address.substringAfter("://")} ${say(EditorText.GROTTI_AS)} ${held.name}",
        style = MaterialTheme.typography.bodyMedium,
    )
    if (held.state == "sign_in_again") {
        Wrong(say(EditorText.GROTTI_SIGN_IN_AGAIN))
    } else {
        if (!held.canAdd) Wrong(say(EditorText.GROTTI_CANNOT_ADD))
        if (!held.canCompare) Help(say(EditorText.GROTTI_CANNOT_COMPARE))
    }
}

@Composable
private fun GrottiPanel(recipe: String?) = Panel("Grotti", Modifier.testTag("grotti")) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val lang = LocalLang.current
    val context = LocalContext.current
    val page = remember(site) { site.page<GrottiSettings>("/api/grotti") }
    val held = page.watched()
    val doing = rememberDoing()
    var address by rememberSaveable { mutableStateOf<String?>(null) }
    val connection = held.value?.connection
    val written = address ?: held.value?.suggestedAddress.orEmpty()

    fun connect() = doing.go {
        val made = site.server.send<LeadsTo>(
            "POST",
            "/api/grotti/connect",
            buildJsonObject {
                put("address", connection?.address ?: written.trim())
                if (recipe != null) put("back", recipe)
            },
        )
        page.isOld()
        context.openPage(made.url, lang)
    }

    fun disconnect() = doing.go {
        site.server.tell("DELETE", "/api/grotti")
        site.changed("/api/grotti")
        page.refresh()
    }

    if (held.value == null) Failure(held.failure)
    if (held.value != null && connection == null) {
        Help(say(EditorText.GROTTI_HELP))
        Field(
            say(EditorText.GROTTI_ADDRESS_LABEL),
            written,
            { address = it.take(300) },
            Modifier.testTag("grotti_address"),
            keys = KeyboardType.Uri,
            placeholder = "https://grotti.example.org",
            onDone = ::connect,
        )
    }
    if (connection != null) GrottiState(connection)
    Failure(doing.failure)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        if (held.value != null && (connection == null || connection.lacksSomething)) {
            MainButton(
                say(if (connection == null) EditorText.GROTTI_CONNECT else EditorText.GROTTI_CONNECT_AGAIN),
                ::connect,
                Modifier.testTag("grotti_connect"),
                isEnabled = connection != null || written.isNotBlank(),
                isBusy = doing.isBusy,
            )
        }
        if (connection != null) QuietButton(say(EditorText.GROTTI_DISCONNECT), ::disconnect, isDanger = true)
        if (recipe != null) QuietButton(say(EditorText.GROTTI_TO_RECIPE), going::back)
    }
}

@Composable
private fun AccountSettings(recipe: String?) {
    val site = LocalSite.current
    val page = remember(site) { site.page<Credentials>(CREDENTIALS) }
    val held = page.watched()
    val doing = rememberDoing()
    fun delete(path: String) = doing.go {
        site.server.tell("DELETE", CREDENTIALS + path)
        page.refresh()
    }

    Failure(doing.failure ?: held.failure)
    if (recipe != null) GrottiPanel(recipe)
    held.value?.let { WaysPanel(it, ::delete) }
    DeviceLinkPanel()
    if (recipe == null) GrottiPanel(null)
    held.value?.let {
        AppsPanel(it, ::delete)
        TokensPanel(it, ::delete)
    }
}

@Composable
fun SettingsScreen(route: SettingsRoute) {
    val going = LocalGoing.current
    val isAdmin = LocalAccount.current?.role == Role.ADMIN
    var isSite by rememberSaveable { mutableStateOf(false) }

    Frame(say(EditorText.SETTINGS), going::back) { padding ->
        Column(Modifier.padding(top = padding.calculateTopPadding())) {
            if (isAdmin) {
                PrimaryTabRow(if (isSite) 1 else 0, containerColor = colors.page) {
                    Tab(
                        !isSite,
                        { isSite = false },
                        text = { Text(say(PhoneText.MY_SETTINGS)) },
                        unselectedContentColor = colors.quiet,
                    )
                    Tab(
                        isSite,
                        { isSite = true },
                        Modifier.testTag("site_settings"),
                        text = { Text(say(PhoneText.SITE_SETTINGS)) },
                        unselectedContentColor = colors.quiet,
                    )
                }
            }
            Sheet(belowBar(padding), Modifier.testTag("settings")) {
                if (isAdmin && isSite) SiteSettingsParts() else AccountSettings(route.recipe)
            }
        }
    }
}
