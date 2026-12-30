package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.Account
import io.github.fiddur.byggvir.core.Accounts
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.InviteInfo
import io.github.fiddur.byggvir.core.Invites
import io.github.fiddur.byggvir.core.MadeInvite
import io.github.fiddur.byggvir.core.Role
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private fun nameOf(role: Role): EditorText = if (role == Role.ADMIN) EditorText.ROLE_ADMIN else EditorText.ROLE_EDITOR

@Composable
fun DeleteButton(what: String, onDelete: () -> Unit) {
    var isSure by rememberSaveable { mutableStateOf(false) }

    IconButton({ isSure = true }) { Drawing(Icons.trash, label = "${say(EditorText.DELETE)}: $what", tint = colors.error) }
    if (isSure) Sure("${say(EditorText.DELETE)}: $what?", say(EditorText.DELETE), onDelete, { isSure = false })
}

@Composable
private fun AccountRow(account: Account, isMe: Boolean, onDelete: () -> Unit) = Entry(
    account.name,
    below = account.email,
    leading = { Drawing(Icons.people, tint = colors.accent) },
) {
    Pill(say(nameOf(account.role)))
    if (!isMe) DeleteButton(account.name, onDelete)
}

@Composable
private fun InviteRow(invite: InviteInfo, onDelete: () -> Unit) = Entry(
    invite.note.ifEmpty { "—" },
    below = "${invite.createdAt.take(10)} · ${say(EditorText.VALID_UNTIL)} ${invite.expiresAt.take(10)}",
    trailing = { DeleteButton(invite.note.ifEmpty { say(EditorText.INVITE) }, onDelete) },
)

@Composable
fun PeopleScreen() {
    val site = LocalSite.current
    val going = LocalGoing.current
    val me = LocalAccount.current
    val accounts = remember(site) { site.page<Accounts>("/api/accounts") }
    val invites = remember(site) { site.page<Invites>("/api/invites") }
    val doing = rememberDoing()
    var note by rememberSaveable { mutableStateOf("") }
    var role by rememberSaveable { mutableStateOf(Role.EDITOR) }
    var isMultiUse by rememberSaveable { mutableStateOf(true) }
    var madeId by rememberSaveable { mutableStateOf<String?>(null) }
    var madeUrl by rememberSaveable { mutableStateOf("") }
    var madeIsMultiUse by rememberSaveable { mutableStateOf(true) }

    fun act(work: suspend () -> Unit) = doing.go {
        try {
            work()
        } finally {
            site.changed("/api/accounts", "/api/invites")
        }
    }

    fun invite() = act {
        val made = site.server.send<MadeInvite>(
            "POST",
            "/api/invites",
            buildJsonObject {
                put("note", note.trim())
                put("role", role.name.lowercase())
                put("multi_use", isMultiUse)
            },
        )
        madeId = made.id
        madeUrl = made.url
        madeIsMultiUse = made.multiUse
        note = ""
    }

    Frame(say(EditorText.PEOPLE), going::back) { padding ->
        Sheet(padding) {
            Failure(doing.failure)
            Panel(say(EditorText.ACCOUNTS)) {
                val held = accounts.watched()
                Failure(held.failure)
                Column {
                    held.value?.accounts.orEmpty().forEachIndexed { index, account ->
                        if (index > 0) HorizontalDivider(color = colors.line)
                        AccountRow(account, account.id == me?.id) {
                            act { site.server.tell("DELETE", "/api/accounts/${account.id}") }
                        }
                    }
                }
            }
            Panel(say(EditorText.INVITE)) {
                Field(say(EditorText.INVITE_NOTE), note, { note = it }, Modifier.testTag("invite_note"), onDone = {})
                Chooser(say(PhoneText.ROLE), role, listOf(Role.EDITOR, Role.ADMIN), { say(nameOf(it)) }, {
                    role = it
                    isMultiUse = it == Role.EDITOR
                }, Modifier.fillMaxWidth())
                Tick(say(EditorText.INVITE_MULTI_USE), isMultiUse, { isMultiUse = it }, Modifier.fillMaxWidth())
                MainButton(say(EditorText.INVITE), ::invite, Modifier.fillMaxWidth().testTag("invite"), isBusy = doing.isBusy)
                if (madeId != null) {
                    Help(say(if (madeIsMultiUse) EditorText.INVITE_LINK_MULTI else EditorText.INVITE_LINK_ONCE))
                    Copyable(madeUrl, Modifier.testTag("invite_link"))
                }
            }
            Panel(say(EditorText.INVITES)) {
                val held = invites.watched().value?.invites
                if (held?.isEmpty() == true) Help(say(EditorText.NONE_YET))
                Column {
                    held.orEmpty().forEachIndexed { index, invite ->
                        if (index > 0) HorizontalDivider(color = colors.line)
                        InviteRow(invite) {
                            act {
                                site.server.tell("DELETE", "/api/invites/${invite.id}")
                                if (madeId == invite.id) madeId = null
                            }
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Pill(say(nameOf(invite.role)))
                            Pill(say(if (invite.multiUse) EditorText.SEVERAL_PEOPLE else EditorText.ONE_PERSON))
                            if (invite.useCount > 0) {
                                Pill(say(EditorText.USED) + if (invite.multiUse) " ${invite.useCount}×" else "")
                            }
                        }
                        Text("", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
    }
}
