package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.core.Allergen
import io.github.fiddur.byggvir.core.Categories
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Front
import io.github.fiddur.byggvir.core.RecipeFilter
import io.github.fiddur.byggvir.core.RecipeSummary
import io.github.fiddur.byggvir.core.Recipes
import io.github.fiddur.byggvir.core.SiteSettings
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.found
import io.github.fiddur.byggvir.core.freeIn
import io.github.fiddur.byggvir.core.frontOf
import io.github.fiddur.byggvir.core.mainFreeFrom
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.net.URLEncoder

const val ALL_RECIPES = "/api/recipes?limit=500"
private const val TYPING = 150L

@Stable
class FrontState(filter: RecipeFilter = RecipeFilter(), val scroll: LazyGridState = LazyGridState()) {
    var filter by mutableStateOf(filter)

    companion object {
        val Saver = listSaver<FrontState, Any>(
            save = { held ->
                with(held.filter) {
                    listOf(
                        words,
                        ArrayList(categories),
                        ArrayList(tags),
                        ArrayList(freeFrom.map { it.code }),
                        held.scroll.firstVisibleItemIndex,
                        held.scroll.firstVisibleItemScrollOffset,
                    )
                }
            },
            restore = { (words, categories, tags, freeFrom, index) ->
                FrontState(
                    RecipeFilter(
                        words as String,
                        (categories as List<*>).filterIsInstance<String>().toSet(),
                        (tags as List<*>).filterIsInstance<String>().toSet(),
                        (freeFrom as List<*>).mapNotNull { code -> Allergen.entries.firstOrNull { it.code == code } }.toSet(),
                    ),
                    LazyGridState(index as Int),
                )
            },
        )
    }
}

private fun <T> Set<T>.toggled(item: T): Set<T> = if (item in this) this - item else this + item

@Composable
private fun foundByServer(words: String): Set<String>? {
    val server = LocalSite.current.server
    val wanted = words.trim().take(100)

    return produceState<Pair<String, Set<String>>?>(null, wanted) {
        if (wanted.isEmpty()) return@produceState
        delay(TYPING)
        value = try {
            wanted to server.send<Recipes>("GET", "$ALL_RECIPES&q=${URLEncoder.encode(wanted, "UTF-8")}", null).recipes.map { it.id }.toSet()
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (_: Exception) {
            null
        }
    }.value?.takeIf { it.first == wanted }?.second
}

@Composable
fun FrontScreen(phone: Phone, state: FrontState) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val isSignedIn = LocalAccount.current != null
    val recipes = site.page<Recipes>(ALL_RECIPES)
    val categories = site.page<Categories>("/api/categories").watched()
    val settings = site.page<SiteSettings>("/api/settings").watched()
    var isChoosing by rememberSaveable { mutableStateOf(false) }

    Scaffold(
        containerColor = colors.page,
        topBar = { SearchBar(state, settings.value) { isChoosing = true } },
        floatingActionButton = {
            if (isSignedIn) {
                val isFar by remember { derivedStateOf { state.scroll.firstVisibleItemIndex > 1 } }
                ExtendedFloatingActionButton(
                    onClick = { going.to(ImportRoute()) },
                    expanded = !isFar,
                    icon = { Drawing(Icons.plus, label = say(EditorText.NEW_RECIPE)) },
                    text = { Text(say(EditorText.NEW_RECIPE)) },
                    containerColor = colors.accent,
                    contentColor = colors.onAccent,
                )
            }
        },
    ) { padding ->
        Fresh(recipes, Modifier.padding(top = padding.calculateTopPadding())) { held ->
            val byWords = foundByServer(state.filter.words)
            val front by produceState<Front?>(null, held, categories.value) {
                value = withContext(Dispatchers.Default) { frontOf(held.recipes, categories.value?.categories.orEmpty()) }
            }
            val shown = remember(held, state.filter, byWords) {
                if (state.filter.isOn) found(held.recipes, state.filter, byWords) else null
            }
            val made = front

            if (made == null) {
                Waiting()
            } else {
                Contents(phone, state, made, settings.value, shown, padding, going::toRecipe) { going.to(CategoryRoute(it)) }
                if (isChoosing) FilterSheet(state, made, shown ?: held.recipes) { isChoosing = false }
            }
        }
    }
}

@Composable
private fun Contents(
    phone: Phone,
    state: FrontState,
    front: Front,
    settings: SiteSettings?,
    shown: List<RecipeSummary>?,
    padding: PaddingValues,
    onOpen: (String) -> Unit,
    onCategory: (String) -> Unit,
) {
    val asked by phone.asked.collectAsStateWithLifecycle()
    val notNow by phone.notNow.collectAsStateWithLifecycle()
    val going = LocalGoing.current
    val isEmpty = front.latest.isEmpty()

    LazyVerticalGrid(
        recipeCells,
        Modifier.testTag("front"),
        state = state.scroll,
        contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, padding.calculateBottomPadding() + 96.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        wide("update") {
            UpdateNotice(asked?.update, notNow, onUpdate = { going.to(UpdateRoute) }, onNotNow = phone::notNow)
        }
        if (!isEmpty) wide("chips") { Chips(state, front, shown) }
        if (shown == null) {
            wide("welcome") { Welcome(settings, isEmpty) }
            if (!isEmpty) sections(front, onOpen, onCategory)
        } else {
            wide("count") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Heading(
                        when (shown.size) {
                            0 -> say(SiteText.NO_RESULTS)
                            1 -> "1 ${say(SiteText.RECIPE_FOUND)}"
                            else -> "${shown.size} ${say(SiteText.RECIPES_FOUND)}"
                        },
                        Modifier.weight(1f),
                    )
                    QuietButton(say(SiteText.CLEAR_FILTER), { state.filter = RecipeFilter() })
                }
            }
            recipeCards(shown) { onOpen(it.id) }
        }
    }
}

private fun LazyGridScope.wide(key: String, content: @Composable () -> Unit) =
    item(key, span = { GridItemSpan(maxLineSpan) }, contentType = key.substringBefore(':')) { content() }

private fun LazyGridScope.sections(front: Front, onOpen: (String) -> Unit, onCategory: (String) -> Unit) {
    if (front.showsAll) {
        wide("title:recipes") { Heading(say(SiteText.RECIPES)) }
        recipeCards(front.latest, isDetailed = true) { onOpen(it.id) }
        return
    }
    wide("title:latest") { Heading(say(SiteText.LATEST), Modifier.padding(top = 8.dp)) }
    wide("strip:latest") { Strip(front.latest, onOpen) }
    front.rows.forEach { (category, recipes) ->
        wide("title:${category.id}") {
            Row(
                Modifier.fillMaxWidth().clip(CircleShape).clickable(role = Role.Button) { onCategory(category.slug) }
                    .padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Heading(category.name, Modifier.weight(1f))
                Text(say(SiteText.SHOW_ALL), color = colors.accent, style = MaterialTheme.typography.labelLarge)
                Drawing(Icons.next, size = 20.dp, tint = colors.accent)
            }
        }
        wide("strip:${category.id}") { Strip(recipes, onOpen) }
    }
}

@Composable
private fun Strip(recipes: List<RecipeSummary>, onOpen: (String) -> Unit) = LazyRow(
    Modifier.outOfBounds(16.dp),
    contentPadding = PaddingValues(horizontal = 16.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
) {
    items(recipes, key = { it.id }, contentType = { "card" }) { recipe ->
        RecipeCard(recipe, Modifier.width(166.dp)) { onOpen(recipe.id) }
    }
}

@Composable
private fun Welcome(settings: SiteSettings?, isEmpty: Boolean) {
    val site = LocalSite.current
    val going = LocalGoing.current

    Column(Modifier.padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            settings?.logoUrl?.let { AsyncImage(site.whole(it), null, Modifier.size(84.dp)) }
            Column(Modifier.weight(1f)) {
                if (settings != null && settings.logoUrl == null && !isEmpty) {
                    Text(settings.siteName, color = colors.accent, style = MaterialTheme.typography.titleMedium)
                }
                Text(
                    if (isEmpty) settings?.siteName.orEmpty() else say(SiteText.WELCOME),
                    Modifier.semantics { heading() },
                    style = MaterialTheme.typography.headlineLarge,
                )
            }
        }
        settings?.intro?.takeIf { it.isNotBlank() }?.let { Prose(it, going::follow) }
        if (isEmpty) Help(say(SiteText.EMPTY_SITE))
    }
}

@Composable
private fun SearchBar(state: FrontState, settings: SiteSettings?, onFilter: () -> Unit) {
    val focus = LocalFocusManager.current
    val site = LocalSite.current
    val icon = settings?.iconUrl

    Row(
        Modifier.fillMaxWidth().background(colors.page).windowInsetsPadding(TopAppBarDefaults.windowInsets).padding(16.dp, 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextField(
            state.filter.words,
            { state.filter = state.filter.copy(words = it.take(100)) },
            Modifier.weight(1f).testTag("search"),
            placeholder = { Text(say(SiteText.SEARCH_PLACEHOLDER)) },
            leadingIcon = {
                if (icon == null) {
                    Image(painterResource(R.drawable.bowl), null, Modifier.size(28.dp))
                } else {
                    AsyncImage(site.whole(icon), null, Modifier.size(28.dp))
                }
            },
            trailingIcon = {
                if (state.filter.words.isEmpty()) {
                    Drawing(Icons.search, tint = colors.quiet)
                } else {
                    IconButton({ state.filter = state.filter.copy(words = "") }) {
                        Drawing(Icons.cross, label = say(SiteText.CLEAR_FILTER), size = 20.dp)
                    }
                }
            },
            singleLine = true,
            shape = CircleShape,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
            colors = TextFieldDefaults.colors(
                focusedContainerColor = colors.surface,
                unfocusedContainerColor = colors.surface,
                focusedIndicatorColor = Color.Transparent,
                unfocusedIndicatorColor = Color.Transparent,
            ),
        )
        IconButton(onFilter, Modifier.testTag("filter")) {
            Drawing(
                Icons.filter,
                label = say(PhoneText.ALL_FILTERS),
                tint = if (state.filter.hasChoices) colors.accent else colors.ink,
            )
        }
    }
}

@Composable
fun Choice(text: String, isOn: Boolean, isDead: Boolean = false, onClick: () -> Unit) = FilterChip(
    selected = isOn,
    onClick = onClick,
    label = { Text(text) },
    enabled = isOn || !isDead,
    leadingIcon = if (isOn) ({ Drawing(Icons.check, size = 16.dp) }) else null,
    colors = FilterChipDefaults.filterChipColors(
        containerColor = colors.surface,
        selectedContainerColor = colors.accent,
        selectedLabelColor = colors.onAccent,
        selectedLeadingIconColor = colors.onAccent,
    ),
)

@Composable
private fun Chips(state: FrontState, front: Front, shown: List<RecipeSummary>?) {
    val filter = state.filter
    val lang = LocalLang.current
    val tags = front.tags.filter { it.slug in filter.tags }
    val free = front.freeFrom.filter { it in mainFreeFrom || it in filter.freeFrom }

    LazyRow(
        Modifier.outOfBounds(16.dp).testTag("chips"),
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(tags, key = { "tag ${it.slug}" }) { tag ->
            Choice(tag.name, isOn = true) { state.filter = filter.copy(tags = filter.tags - tag.slug) }
        }
        items(front.rows, key = { "category ${it.category.slug}" }) { (category) ->
            Choice(
                category.name,
                category.slug in filter.categories,
                shown != null && shown.none { recipe -> recipe.categories.any { it.slug == category.slug } },
            ) { state.filter = filter.copy(categories = filter.categories.toggled(category.slug)) }
        }
        items(free, key = { "free ${it.code}" }) { id ->
            Choice(id.freeIn(lang), id in filter.freeFrom, shown != null && shown.none { id in it.freeFrom }) {
                state.filter = filter.copy(freeFrom = filter.freeFrom.toggled(id))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FilterSheet(state: FrontState, front: Front, left: List<RecipeSummary>, onClose: () -> Unit) {
    val filter = state.filter
    val lang = LocalLang.current

    @Composable
    fun Group(title: String, content: @Composable () -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }

    FromBelow(onClose) {
        Column(
            Modifier
                .testTag("filters")
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(WindowInsets.navigationBars.asPaddingValues())
                .padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            if (front.rows.isNotEmpty()) {
                Group(say(SiteText.CATEGORIES)) {
                    front.rows.forEach { (category) ->
                        val isDead = left.none { recipe -> recipe.categories.any { it.slug == category.slug } }
                        Choice(category.name, category.slug in filter.categories, isDead) {
                            state.filter = filter.copy(categories = filter.categories.toggled(category.slug))
                        }
                    }
                }
            }
            if (front.freeFrom.isNotEmpty()) {
                Group(say(SiteText.FREE_FROM)) {
                    front.freeFrom.sortedBy { it !in mainFreeFrom }.forEach { id ->
                        Choice(id.freeIn(lang), id in filter.freeFrom, left.none { id in it.freeFrom }) {
                            state.filter = filter.copy(freeFrom = filter.freeFrom.toggled(id))
                        }
                    }
                }
                if (Allergen.GLUTEN in front.freeFrom) Help(say(SiteText.GLUTEN_NOTE))
            }
            if (front.tags.isNotEmpty()) {
                Group(say(SiteText.TAGS)) {
                    front.tags.forEach { tag ->
                        val isDead = left.none { recipe -> recipe.tags.any { it.slug == tag.slug } }
                        Choice(tag.name, tag.slug in filter.tags, isDead) {
                            state.filter = filter.copy(tags = filter.tags.toggled(tag.slug))
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (filter.hasChoices) {
                    SideButton(say(SiteText.CLEAR_FILTER), { state.filter = RecipeFilter(filter.words) }, Modifier.weight(1f))
                }
                MainButton(
                    "${say(PhoneText.SHOW_FOUND)} ${left.size} ${say(SiteText.RECIPES_FOUND)}",
                    onClose,
                    Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
fun CategoryScreen(slug: String) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val recipes = site.page<Recipes>(ALL_RECIPES)
    val category = site.page<Categories>("/api/categories").watched().value?.categories?.firstOrNull { it.slug == slug }

    Frame(category?.name.orEmpty(), going::back) { padding ->
        Fresh(recipes, Modifier.padding(top = padding.calculateTopPadding())) { held ->
            val shown = remember(held, slug) { held.recipes.filter { recipe -> recipe.categories.any { it.slug == slug } } }
            LazyVerticalGrid(
                recipeCells,
                contentPadding = belowBar(padding),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                category?.description?.takeIf { it.isNotBlank() }?.let { wide("about") { Prose(it, going::follow) } }
                if (shown.isEmpty()) wide("none") { Help(say(SiteText.NO_RESULTS)) }
                recipeCards(shown) { going.toRecipe(it.id) }
            }
        }
    }
}
