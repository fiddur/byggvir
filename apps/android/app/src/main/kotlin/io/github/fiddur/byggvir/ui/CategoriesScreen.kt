package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExtendedFloatingActionButton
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.Categories
import io.github.fiddur.byggvir.core.Category
import io.github.fiddur.byggvir.core.EditorText
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

fun <T> moved(list: List<T>, from: Int, to: Int): List<T> = list.toMutableList().apply { add(to, removeAt(from)) }

@Composable
private fun CategoryRow(
    category: Category,
    isFirst: Boolean,
    isLast: Boolean,
    onMove: (Int) -> Unit,
    onPatch: (JsonObject) -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val going = LocalGoing.current
    var isOpen by remember { mutableStateOf(false) }
    var isNaming by rememberSaveable { mutableStateOf(false) }
    var isDeleting by rememberSaveable { mutableStateOf(false) }

    Row(modifier.fillMaxWidth().padding(vertical = 6.dp).testTag("category"), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(category.name, style = MaterialTheme.typography.titleMedium)
            Tick(
                say(EditorText.SHOW_ON_FRONT),
                category.showOnFront,
                { isOn -> onPatch(buildJsonObject { put("show_on_front", isOn) }) },
            )
        }
        IconButton({ onMove(-1) }, enabled = !isFirst) { Drawing(Icons.up, label = say(PhoneText.MOVE_UP)) }
        IconButton({ onMove(1) }, enabled = !isLast) { Drawing(Icons.down, label = say(PhoneText.MOVE_DOWN)) }
        Box {
            IconButton({ isOpen = true }) { Drawing(Icons.dots, label = say(PhoneText.MENU)) }
            DropdownMenu(isOpen, { isOpen = false }) {
                DropdownMenuItem({ Text(say(EditorText.VIEW)) }, {
                    isOpen = false
                    going.to(CategoryRoute(category.slug))
                })
                DropdownMenuItem({ Text(say(PhoneText.RENAME)) }, {
                    isOpen = false
                    isNaming = true
                })
                DropdownMenuItem({ Text(say(EditorText.DELETE), color = colors.error) }, {
                    isOpen = false
                    isDeleting = true
                })
            }
        }
    }
    if (isNaming) {
        Naming(
            say(PhoneText.RENAME),
            say(EditorText.NAME),
            { isNaming = false },
            first = category.name,
            go = EditorText.SAVE,
        ) { name -> onPatch(buildJsonObject { put("name", name) }) }
    }
    if (isDeleting) {
        Sure("${say(EditorText.DELETE)}: ${category.name}?", say(EditorText.DELETE), onDelete, { isDeleting = false })
    }
}

@Composable
fun CategoriesScreen() {
    val site = LocalSite.current
    val going = LocalGoing.current
    val page = remember(site) { site.page<Categories>("/api/categories") }
    val doing = rememberDoing()
    var isAdding by rememberSaveable { mutableStateOf(false) }

    fun act(work: suspend () -> Unit) = doing.go {
        try {
            work()
        } finally {
            site.changed("/api/categories", "/api/recipes")
        }
    }

    fun patch(id: String, body: JsonObject) = act { site.server.tell("PATCH", "/api/categories/$id", body) }

    fun move(held: List<Category>, from: Int, by: Int) = act {
        val order = moved(held, from, from + by)
        page.put(Categories(order))
        order.forEachIndexed { position, category ->
            if (category.position != position) {
                site.server.tell("PATCH", "/api/categories/${category.id}", buildJsonObject { put("position", position) })
            }
        }
    }

    Frame(
        say(EditorText.CATEGORIES),
        going::back,
        floating = {
            ExtendedFloatingActionButton(
                { Text(say(EditorText.NEW_CATEGORY)) },
                { Drawing(Icons.plus) },
                { isAdding = true },
                Modifier.testTag("add_category"),
            )
        },
    ) { padding ->
        Fresh(page, Modifier.padding(top = padding.calculateTopPadding())) { held ->
            val categories = held.categories
            Column(Modifier.fillMaxSize()) {
                Failure(doing.failure, Modifier.padding(16.dp, 8.dp))
                if (categories.isEmpty()) Help(say(EditorText.NONE_YET), Modifier.padding(16.dp))
                LazyColumn(contentPadding = belowBar(padding, forButton = true)) {
                    itemsIndexed(categories, key = { _, it -> it.id }) { index, category ->
                        Column(Modifier.animateItem()) {
                            if (index > 0) HorizontalDivider(color = colors.line)
                            CategoryRow(
                                category,
                                index == 0,
                                index == categories.lastIndex,
                                onMove = { move(categories, index, it) },
                                onPatch = { patch(category.id, it) },
                                onDelete = { act { site.server.tell("DELETE", "/api/categories/${category.id}") } },
                            )
                        }
                    }
                }
            }
        }
    }
    if (isAdding) {
        val size = page.value?.categories.orEmpty().size
        Naming(say(EditorText.NEW_CATEGORY), say(EditorText.NAME), { isAdding = false }) { name ->
            act {
                site.server.tell("POST", "/api/categories", buildJsonObject {
                    put("name", name)
                    put("position", size)
                })
            }
        }
    }
}
