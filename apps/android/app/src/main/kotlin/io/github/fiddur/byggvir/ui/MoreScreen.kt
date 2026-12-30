package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Badge
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.fiddur.byggvir.BuildConfig
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.Role
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.Update
import kotlinx.coroutines.launch

val Lang.ownName: String
    get() = if (this == Lang.SV) "Svenska" else "English"

@Composable
private fun Way(
    icon: ImageVector,
    title: String,
    below: String? = null,
    count: Int = 0,
    tag: String = "",
    onClick: () -> Unit,
) = Entry(
    title,
    if (tag.isEmpty()) Modifier else Modifier.testTag(tag),
    below = below,
    onClick = onClick,
    leading = { Drawing(icon, tint = colors.accent) },
    trailing = {
        if (count > 0) {
            val told = "$count ${say(EditorText.CHANGELOG_UNREAD)}"
            Badge(Modifier.semantics { contentDescription = told }, colors.accent, colors.onAccent) { Text("$count") }
        }
        Drawing(Icons.next, size = 20.dp, tint = colors.quiet)
    },
)

@Composable
fun MoreScreen(phone: Phone, site: Site) {
    val going = LocalGoing.current
    val context = LocalContext.current
    val lang = LocalLang.current
    val account = LocalAccount.current
    val me by site.me.state.collectAsStateWithLifecycle()
    val asked by phone.asked.collectAsStateWithLifecycle()
    val isAwake by phone.staysAwake.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var isLeaving by rememberSaveable { mutableStateOf(false) }
    var isMoving by rememberSaveable { mutableStateOf(false) }
    var chosen by remember { mutableStateOf(phone.chosenLang) }
    val langs = me.value?.langs.orEmpty()

    if (isMoving) {
        ConnectScreen(phone) { isMoving = false }
        return
    }

    Frame(say(PhoneText.MORE), onBack = null) { padding ->
        Sheet(padding, Modifier.testTag("more_page")) {
            if (account == null) {
                Panel {
                    Text(say(PhoneText.SIGN_IN_HELP), style = MaterialTheme.typography.bodyMedium)
                    MainButton(
                        say(EditorText.SIGN_IN),
                        { context.openPage(site.startSignIn(), lang) },
                        Modifier.fillMaxWidth().testTag("sign_in"),
                    )
                }
            } else {
                Panel {
                    Way(Icons.folder, say(EditorText.CATEGORIES), tag = "to_categories") { going.to(CategoriesRoute) }
                    HorizontalDivider(color = colors.line)
                    Way(Icons.grain, say(EditorText.FOODS), tag = "to_foods") { going.to(FoodsRoute()) }
                    if (account.role == Role.ADMIN) {
                        HorizontalDivider(color = colors.line)
                        Way(Icons.people, say(EditorText.PEOPLE), tag = "to_people") { going.to(PeopleRoute) }
                    }
                    HorizontalDivider(color = colors.line)
                    Way(Icons.settings, say(EditorText.SETTINGS), tag = "to_settings") { going.to(SettingsRoute()) }
                    HorizontalDivider(color = colors.line)
                    Way(Icons.news, say(EditorText.CHANGELOG), count = me.value?.changelogUnread ?: 0, tag = "to_changelog") { going.to(NewsRoute) }
                }
            }
            Panel(say(PhoneText.APP)) {
                Tick(say(PhoneText.STAY_AWAKE), isAwake, phone::stayAwake, Modifier.fillMaxWidth())
                if (langs.size > 1) {
                    Chooser(
                        say(PhoneText.LANGUAGE),
                        chosen,
                        listOf(null) + langs,
                        { it?.ownName ?: say(PhoneText.LANGUAGE_PHONE) },
                        {
                            chosen = it
                            phone.chooseLang(it)
                        },
                        Modifier.fillMaxWidth(),
                    )
                }
                Way(
                    Icons.download,
                    say(if (asked?.update is Update.Ready || asked?.update is Update.Needed) PhoneText.UPDATE_READY else PhoneText.CHECK_UPDATE),
                    "${say(PhoneText.VERSION)} ${BuildConfig.VERSION_NAME}",
                ) {
                    scope.launch { phone.askServer() }
                    going.to(UpdateRoute)
                }
                HorizontalDivider(color = colors.line)
                Way(Icons.site, say(PhoneText.SITE_NOW), site.address.substringAfter("://")) { isMoving = true }
            }
            if (account != null) {
                Panel {
                    Entry(account.name, below = account.email, leading = { Drawing(Icons.people, tint = colors.accent) })
                    SideButton(say(EditorText.SIGN_OUT), { isLeaving = true }, Modifier.fillMaxWidth().testTag("sign_out"))
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QuietButton(say(SiteText.PRIVACY), { going.toWeb("/privacy") })
                QuietButton(say(SiteText.TERMS), { going.toWeb("/terms") })
            }
        }
    }

    if (isLeaving) {
        Sure(say(PhoneText.SIGN_OUT_SURE), say(EditorText.SIGN_OUT), onNo = { isLeaving = false }, onYes = {
            scope.launch { site.signOut() }
        })
    }
}
