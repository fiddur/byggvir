package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.core.Added
import io.github.fiddur.byggvir.core.GrottiConnection
import io.github.fiddur.byggvir.core.GrottiSettings
import io.github.fiddur.byggvir.core.Recipe
import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.Server
import io.github.fiddur.byggvir.core.ShoppingComparison
import io.github.fiddur.byggvir.core.ShoppingList
import io.github.fiddur.byggvir.core.ShoppingLists
import io.github.fiddur.byggvir.core.ShoppingRow
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.atHomeText
import io.github.fiddur.byggvir.core.formatServings
import io.github.fiddur.byggvir.core.quantityText
import io.github.fiddur.byggvir.core.startsOnList
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.net.URI
import java.util.UUID

private val problems = mapOf(
    "not_signed_in" to SiteText.SHOPPING_SIGNED_OUT,
    "grotti_not_connected" to SiteText.SHOPPING_CONNECT_AGAIN,
    "grotti_sign_in_again" to SiteText.SHOPPING_CONNECT_AGAIN,
    "grotti_not_allowed" to SiteText.SHOPPING_NOT_ALLOWED,
    "grotti_list_gone" to SiteText.SHOPPING_LIST_GONE,
    "grotti_recipe_changed" to SiteText.SHOPPING_RECIPE_CHANGED,
    "not_found" to SiteText.SHOPPING_RECIPE_CHANGED,
)

private val reasons = mapOf(
    "no_household" to SiteText.SHOPPING_NO_HOUSEHOLD,
    "no_right" to SiteText.SHOPPING_NO_RIGHT,
    "household_not_chosen" to SiteText.SHOPPING_HOUSEHOLD_NOT_CHOSEN,
)

private val inSettings = setOf("not_signed_in", "grotti_not_connected", "grotti_sign_in_again", "grotti_not_allowed")
private val leadsAway = setOf("grotti_not_connected", "grotti_sign_in_again")

private fun codeOf(failure: Exception): String = if (failure is Refused) failure.code else "failed"

private data class Problem(val code: String, val again: (() -> Unit)?)

private data class Finished(val list: ShoppingList, val added: Int)

@Stable
private class Shopping(
    private val server: Server,
    private val recipe: String,
    private val servings: Double,
    private val phone: Phone,
    private val scope: CoroutineScope,
    private val onConnect: () -> Unit,
) {
    var connection by mutableStateOf<GrottiConnection?>(null)
        private set
    var lists by mutableStateOf<List<ShoppingList>?>(null)
        private set
    var chosen by mutableStateOf<ShoppingList?>(null)
        private set
    var comparison by mutableStateOf<ShoppingComparison?>(null)
        private set
    var ticked by mutableStateOf(emptySet<String>())
        private set
    var news by mutableStateOf<SiteText?>(SiteText.SHOPPING_LOOKING)
        private set
    var problem by mutableStateOf<Problem?>(null)
        private set
    var isSending by mutableStateOf(false)
        private set
    var finished by mutableStateOf<Finished?>(null)
        private set
    private var asking: Job? = null
    private val changes = mutableMapOf<String, String>()

    val picked: List<ShoppingRow> get() = comparison?.rows.orEmpty().filter { it.ingredientId in ticked }

    fun load() = ask(::load) {
        val settings = server.get<GrottiSettings>("/api/grotti")
        val held = settings.connection
        if (held == null || held.state == "sign_in_again") return@ask onConnect()
        connection = held
        readLists()
        compare()
    }

    fun choose(list: ShoppingList) {
        val before = chosen
        chosen = list
        if (before?.householdId != list.householdId || comparison == null) ask({ choose(list) }) { compare() }
    }

    fun toggle(id: String) {
        ticked = if (id in ticked) ticked - id else ticked + id
    }

    fun send() {
        val list = chosen ?: return
        val rows = picked
        if (isSending || rows.isEmpty()) return
        val items = buildJsonObject {
            putJsonArray("items") {
                rows.forEach { row ->
                    addJsonObject {
                        put("ingredient_id", row.ingredientId)
                        put("amount", row.toAdd?.amount)
                        put("unit", row.toAdd?.unit)
                        put("thing_id", row.thingId)
                    }
                }
            }
        }
        val change = changes.getOrPut("${list.id} $items") { UUID.randomUUID().toString() }
        isSending = true
        news = SiteText.SHOPPING_SENDING
        problem = null
        scope.launch {
            try {
                val answer = server.send<Added>(
                    "POST",
                    "/api/grotti/add",
                    buildJsonObject {
                        put("recipe_id", recipe)
                        put("list_id", list.id)
                        put("change_id", change)
                        items.forEach { (name, value) -> put(name, value) }
                    },
                )
                phone.lastList = list.id
                finished = Finished(list, answer.added)
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (failure: Exception) {
                news = null
                if (codeOf(failure) == "grotti_list_gone") pickAnother(failure) else problem = Problem(codeOf(failure), null)
            } finally {
                isSending = false
            }
        }
    }

    private suspend fun pickAnother(gone: Exception) {
        try {
            readLists()
            compare()
            problem = Problem(codeOf(gone), null)
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (failure: Exception) {
            problem = Problem(codeOf(failure), ::load)
        }
    }

    private suspend fun readLists() {
        val before = chosen?.id ?: phone.lastList
        val found = server.get<ShoppingLists>("/api/grotti/lists").lists
        lists = found
        chosen = found.firstOrNull { it.id == before } ?: found.firstOrNull()
    }

    private suspend fun compare() {
        val list = chosen ?: return
        comparison = null
        val made = server.send<ShoppingComparison>(
            "POST",
            "/api/grotti/compare",
            buildJsonObject {
                put("recipe_id", recipe)
                put("servings", servings)
                put("household_id", list.householdId)
            },
        )
        ticked = made.rows.filter { it.startsOnList }.map { it.ingredientId }.toSet()
        comparison = made
    }

    private fun ask(again: () -> Unit, work: suspend () -> Unit) {
        asking?.cancel()
        news = SiteText.SHOPPING_LOOKING
        problem = null
        asking = scope.launch {
            try {
                work()
                news = null
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (failure: Exception) {
                news = null
                if (codeOf(failure) in leadsAway && lists == null) onConnect() else problem = Problem(codeOf(failure), again)
            }
        }
    }
}

@Composable
fun ShoppingSheet(phone: Phone, recipe: Recipe, servings: Double, onClose: () -> Unit) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val scope = rememberCoroutineScope()
    val settings = {
        onClose()
        going.to(SettingsRoute(recipe.slug))
    }
    val shopping = remember(recipe.id, servings) { Shopping(site.server, recipe.id, servings, phone, scope, settings) }
    LaunchedEffect(shopping) { shopping.load() }

    FromBelow(onClose) {
        Column(
            Modifier.padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 16.dp).testTag("shopping_sheet"),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(say(SiteText.SHOPPING_TITLE), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            val done = shopping.finished
            if (done == null) Choosing(shopping, recipe, servings, settings) else Done(shopping, done, onClose)
            shopping.connection?.let { held ->
                Help("${say(SiteText.SHOPPING_CONNECTED_TO)} ${URI(held.address).authority} ${say(SiteText.SHOPPING_AS)} ${held.name}")
            }
        }
    }
}

@Composable
private fun counted(number: Int): String =
    "$number ${say(if (number == 1) SiteText.SHOPPING_THING else SiteText.SHOPPING_THINGS)}"

@Composable
private fun Done(shopping: Shopping, done: Finished, onClose: () -> Unit) {
    val going = LocalGoing.current
    val verb = say(if (done.added == 1) SiteText.SHOPPING_IS_ON else SiteText.SHOPPING_ARE_ON)

    Text(
        "${say(SiteText.SHOPPING_DONE)} ${counted(done.added)} $verb ${done.list.name}.",
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = MaterialTheme.typography.bodyLarge,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        SideButton(
            say(SiteText.SHOPPING_OPEN_LIST),
            { shopping.connection?.let { going.toWeb("${it.address}/lists/${done.list.id}") } },
            Modifier.weight(1f),
        )
        MainButton(say(SiteText.SHOPPING_CLOSE), onClose, Modifier.weight(1f))
    }
}

@Composable
private fun ColumnScope.Choosing(shopping: Shopping, recipe: Recipe, servings: Double, onSettings: () -> Unit) {
    val lang = LocalLang.current
    val lists = shopping.lists
    val label = if (recipe.servings == null) say(SiteText.MULTIPLIER) else recipe.servingsText ?: say(SiteText.SERVINGS)

    if (lists != null && lists.isEmpty()) {
        Text(say(SiteText.SHOPPING_NO_LISTS), style = MaterialTheme.typography.bodyLarge)
        MainButton(say(SiteText.SHOPPING_TO_SETTINGS), onSettings)
        return
    }
    shopping.chosen?.let { chosen ->
        Chooser(
            say(SiteText.SHOPPING_LIST),
            chosen,
            lists.orEmpty(),
            { list -> list.householdName?.let { "${list.name} ($it)" } ?: list.name },
            shopping::choose,
        )
    }
    Help("$label: ${formatServings(servings, lang)}")
    shopping.comparison?.let { made ->
        made.why?.let(reasons::get)?.let { Help(say(it)) }
        LazyColumn(Modifier.weight(1f, fill = false)) {
            items(made.rows, key = { it.ingredientId }) { row ->
                Thing(row, row.ingredientId in shopping.ticked, !shopping.isSending) { shopping.toggle(row.ingredientId) }
            }
        }
    }
    shopping.news?.let { Help(say(it), Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
    shopping.problem?.let { problem ->
        Wrong(say(problems[problem.code] ?: SiteText.SHOPPING_NO_ANSWER))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (problem.code in inSettings) SideButton(say(SiteText.SHOPPING_TO_SETTINGS), onSettings)
            problem.again?.let { SideButton(say(SiteText.SHOPPING_AGAIN), it) }
        }
    }
    val number = shopping.picked.size
    MainButton(
        "${say(SiteText.SHOPPING_PUT)} ${counted(number)} ${say(SiteText.SHOPPING_ON_LIST)}",
        shopping::send,
        Modifier.fillMaxWidth().testTag("shopping_send"),
        isEnabled = number > 0 && shopping.chosen != null,
        isBusy = shopping.isSending,
    )
}

@Composable
private fun Thing(row: ShoppingRow, isOn: Boolean, isEnabled: Boolean, onToggle: () -> Unit) {
    val lang = LocalLang.current
    val state = atHomeText(row, lang)

    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(isOn, enabled = isEnabled, role = Role.Checkbox, onValueChange = { onToggle() })
            .heightIn(min = 52.dp)
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(isOn, onCheckedChange = null, enabled = isEnabled)
        Column(Modifier.weight(1f)) {
            Text(row.name, style = MaterialTheme.typography.bodyLarge)
            if (state.isNotEmpty()) Help(state)
        }
        row.toAdd?.let { Text(quantityText(it, lang), style = MaterialTheme.typography.bodyMedium) }
    }
}
