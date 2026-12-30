package io.github.fiddur.byggvir.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.SuggestionChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import coil3.compose.LocalPlatformContext
import coil3.request.ImageRequest
import io.github.fiddur.byggvir.Page
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.Recipe
import io.github.fiddur.byggvir.core.RecipeFilter
import io.github.fiddur.byggvir.core.RecipeSummary
import io.github.fiddur.byggvir.core.Recipes
import io.github.fiddur.byggvir.core.SiteSettings
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.SourceRelation
import io.github.fiddur.byggvir.core.Step
import io.github.fiddur.byggvir.core.TextPart
import io.github.fiddur.byggvir.core.Wording
import io.github.fiddur.byggvir.core.allergenClaim
import io.github.fiddur.byggvir.core.blocksOf
import io.github.fiddur.byggvir.core.formatMinutes
import io.github.fiddur.byggvir.core.freeIn
import io.github.fiddur.byggvir.core.mainFreeFrom
import io.github.fiddur.byggvir.core.overview
import io.github.fiddur.byggvir.core.shoppingName
import io.github.fiddur.byggvir.core.splitTimes
import io.github.fiddur.byggvir.core.Kitchen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private const val POINTED_FOR = 1_600L

@Composable
private fun pageOf(route: RecipeRoute): Page<Recipe> {
    val site = LocalSite.current
    val isSignedIn = LocalAccount.current != null
    var id by rememberSaveable(route) {
        mutableStateOf(
            route.id ?: site.page<Recipes>(ALL_RECIPES).value?.recipes?.firstOrNull { it.slug == route.slug }?.id,
        )
    }
    val known = id
    if (known != null) return remember(site, known) { site.page("/api/recipes/$known") }

    val bySlug = remember(site, route) {
        site.page<Recipe>("/r/${route.slug}.json${route.key?.let { "?key=$it" }.orEmpty()}")
    }
    val held by bySlug.state.collectAsStateWithLifecycle()
    LaunchedEffect(held.value?.id, isSignedIn) {
        val found = held.value?.id
        if (found != null && isSignedIn) {
            val whole = site.page<Recipe>("/api/recipes/$found")
            whole.visit()
            if (whole.value != null) id = found
        }
    }

    return bySlug
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RecipeScreen(phone: Phone, kitchen: Kitchen, route: RecipeRoute, onFilter: (RecipeFilter) -> Unit) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val page = pageOf(route)
    val held by page.state.collectAsStateWithLifecycle()
    val list = rememberLazyListState()
    val isPast by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
    val isAwake by phone.staysAwake.collectAsStateWithLifecycle()
    val view = LocalView.current
    val summary = remember(route) { site.page<Recipes>(ALL_RECIPES).value?.recipes?.firstOrNull { it.id == route.id } }
    val title = held.value?.title ?: summary?.title.orEmpty()

    DisposableEffect(view, isAwake) {
        view.keepScreenOn = isAwake
        onDispose { view.keepScreenOn = false }
    }

    Scaffold(
        containerColor = colors.page,
        topBar = {
            TopAppBar(
                title = {
                    AnimatedVisibility(isPast, enter = fadeIn(), exit = fadeOut()) {
                        Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
                    }
                },
                navigationIcon = { IconButton(going::back, Modifier.testTag("back")) { Drawing(Icons.back, label = say(PhoneText.BACK)) } },
                actions = { held.value?.let { Actions(phone, it, route) } },
                colors = TopAppBarDefaults.topAppBarColors(colors.page, colors.page),
            )
        },
    ) { padding ->
        Fresh(
            page,
            Modifier.padding(top = padding.calculateTopPadding()),
            waiting = { if (summary == null) Waiting() else Expected(summary) },
        ) { recipe -> Reading(phone, kitchen, recipe, route, list, padding, onFilter) }
    }
}

@Composable
private fun Expected(recipe: RecipeSummary) = Column(
    Modifier.fillMaxSize().padding(horizontal = 16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
) {
    Text(recipe.title, style = MaterialTheme.typography.headlineLarge)
    recipe.imageId?.let { Hero(it, recipe.title, {}) }
    Waiting()
}

@Composable
private fun RowScope.Actions(phone: Phone, recipe: Recipe, route: RecipeRoute) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val context = LocalContext.current
    val isSignedIn = LocalAccount.current != null
    val isAwake by phone.staysAwake.collectAsStateWithLifecycle()
    val isHidden = !recipe.isPublic || recipe.isDraft
    val link = when {
        recipe.shareUrl != null -> recipe.shareUrl
        route.key != null -> "${site.address}/r/${recipe.slug}?key=${route.key}"
        !isHidden -> "${site.address}/r/${recipe.slug}"
        else -> null
    }
    var isOpen by remember { mutableStateOf(false) }
    var isNaming by rememberSaveable { mutableStateOf(false) }
    var isDeleting by rememberSaveable { mutableStateOf(false) }
    val doing = rememberDoing()

    if (link != null) {
        IconButton({ context.shareLink(link, recipe.title) }) {
            Drawing(Icons.share, label = say(if (isHidden) SiteText.SHARE_HIDDEN else SiteText.SHARE))
        }
    }
    if (isSignedIn) {
        IconButton({ going.to(EditorRoute(recipe.id)) }, Modifier.testTag("edit")) { Drawing(Icons.edit, label = say(SiteText.EDIT)) }
    }
    Box {
        IconButton({ isOpen = true }, Modifier.testTag("menu")) { Drawing(Icons.dots, label = say(PhoneText.MENU)) }
        DropdownMenu(isOpen, { isOpen = false }) {
            DropdownMenuItem(
                { Text(say(PhoneText.STAY_AWAKE)) },
                onClick = {
                    phone.stayAwake(!isAwake)
                    isOpen = false
                },
                trailingIcon = if (isAwake) ({ Drawing(Icons.check, size = 20.dp) }) else null,
            )
            if (isSignedIn) {
                DropdownMenuItem(
                    { Text(say(EditorText.NEW_VARIATION)) },
                    onClick = {
                        isOpen = false
                        isNaming = true
                    },
                )
                DropdownMenuItem(
                    { Text(say(EditorText.DELETE), color = colors.error) },
                    onClick = {
                        isOpen = false
                        isDeleting = true
                    },
                )
            }
        }
    }

    if (isNaming) {
        Naming(say(EditorText.NEW_VARIATION), say(EditorText.VARIATION_TITLE), { isNaming = false }) { title ->
            doing.go {
                val made = site.server.send<Recipe>(
                    "POST",
                    "/api/recipes/${recipe.id}/variations",
                    buildJsonObject { put("title", title) },
                )
                site.changed("/api/recipes", "/r/")
                going.to(EditorRoute(made.id))
            }
        }
    }
    if (isDeleting) {
        Sure(say(EditorText.CONFIRM_DELETE), say(EditorText.DELETE), onNo = { isDeleting = false }, onYes = {
            doing.go {
                site.server.tell("DELETE", "/api/recipes/${recipe.id}", null)
                going.back()
                site.changed("/api/recipes", "/r/")
            }
        })
    }
    doing.failure?.let { failure -> Told(textOf(failure, LocalLang.current)) { doing.failure = null } }
}

private class Piece(val key: String, val content: @Composable () -> Unit)

@Composable
private fun Reading(
    phone: Phone,
    kitchen: Kitchen,
    recipe: Recipe,
    route: RecipeRoute,
    list: LazyListState,
    padding: PaddingValues,
    onFilter: (RecipeFilter) -> Unit,
) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val lang = LocalLang.current
    val isSignedIn = LocalAccount.current != null
    val measures by phone.measures.collectAsStateWithLifecycle()
    val known by site.page<Recipes>(ALL_RECIPES).state.collectAsStateWithLifecycle()
    val settings = site.page<SiteSettings>("/api/settings").watched().value
    val base = recipe.servings ?: 1.0
    var chosen by rememberSaveable(recipe.id) { mutableStateOf<Double?>(null) }
    val servings = chosen ?: base
    val overview = remember(recipe) { recipe.overview() }
    val titles = remember(known.value) { known.value?.recipes.orEmpty().map { it.id }.toSet() }
    val shown = remember(servings, base, measures, lang, titles, going) {
        Shown(servings / base, measures, lang, titles, going::toRecipe)
    }
    val scope = rememberCoroutineScope()
    var pointed by remember { mutableStateOf<Int?>(null) }
    var picture by rememberSaveable { mutableStateOf<String?>(null) }
    var isShopping by rememberSaveable { mutableStateOf(false) }
    val stepTops = remember { mutableStateMapOf<Int, Int>() }
    val toFoods = if (isSignedIn) ({ going.to(FoodsRoute(recipe.id)) }) else null

    LaunchedEffect(pointed) {
        if (pointed != null) {
            delay(POINTED_FOR)
            pointed = null
        }
    }

    val controls: @Composable () -> Unit = {
        ServingsControl(recipe, servings, { chosen = it })
        MeasuresControl(recipe, measures, phone::choose, toFoods)
    }
    val nutrition: @Composable () -> Unit = {
        NutritionPanel(recipe, toFoods) { going.toWeb(NUTRITION_SOURCE) }
    }
    val ingredients: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading(say(SiteText.INGREDIENTS))
            if (overview == null) controls()
            if (isSignedIn && recipe.ingredients.any { shoppingName(it) != null }) {
                SideButton(say(SiteText.SHOPPING_TITLE), { isShopping = true }, Modifier.testTag("shopping"))
            }
            Ingredients(recipe, shown)
            AllergensPanel(recipe, toFoods)
        }
    }
    val step: @Composable (Int, Modifier) -> Unit = { index, modifier ->
        StepPart(kitchen, recipe, route, index, shown, pointed == index, modifier) { picture = it }
    }

    BoxWithConstraints {
        val isWide = maxWidth >= 760.dp
        val side = maxOf(16.dp, (maxWidth - 1080.dp) / 2)
        val pieces = buildList {
            add(Piece("title") { Titles(recipe, going) })
            add(Piece("facts") { Facts(recipe, onFilter) })
            recipe.imageId?.let { id -> add(Piece("hero") { Hero(id, recipe.title, { picture = id }, if (isWide) 560.dp else 720.dp) }) }
            if (recipe.description.isNotBlank()) {
                add(Piece("description") { Prose(recipe.description, going::follow, Modifier.widthIn(max = 720.dp)) })
            }
            if (overview == null) {
                if (recipe.nutrition != null) add(Piece("nutrition", nutrition))
            } else {
                add(
                    Piece("overview") {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Heading(say(SiteText.OVERVIEW))
                            controls()
                            nutrition()
                            OverviewTable(
                                overview,
                                summaryOf = { recipe.steps.getOrNull(it)?.summary.orEmpty() },
                                ingredientOf = { index ->
                                    Text(ingredientLine(recipe.ingredients[index], shown), style = MaterialTheme.typography.bodyMedium)
                                },
                                onStep = { index ->
                                    scope.launch {
                                        val keys = list.layoutInfo.totalItemsCount
                                        val from = keys - AFTER_STEPS - recipe.steps.size
                                        if (isWide) {
                                            list.animateScrollToItem(keys - AFTER_STEPS - 1, stepTops[index] ?: 0)
                                        } else {
                                            list.animateScrollToItem(from + index)
                                        }
                                        pointed = index
                                    }
                                },
                            )
                        }
                    },
                )
            }
            if (isWide) {
                add(
                    Piece("columns") {
                        Row(horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                            Box(Modifier.weight(2f)) { ingredients() }
                            Column(Modifier.weight(3f)) {
                                if (recipe.steps.isNotEmpty()) Heading(say(SiteText.STEPS))
                                recipe.steps.indices.forEach { index ->
                                    step(index, Modifier.onPlaced { stepTops[index] = it.positionInParent().y.toInt() })
                                }
                            }
                        }
                    },
                )
            } else {
                add(Piece("ingredients", ingredients))
                if (recipe.steps.isNotEmpty()) add(Piece("steps") { Heading(say(SiteText.STEPS), Modifier.padding(top = 12.dp)) })
                recipe.steps.forEachIndexed { index, held -> add(Piece("step:${held.id}") { step(index, Modifier) }) }
            }
            add(Piece("after") { After(recipe, settings, onFilter) })
        }

        LazyColumn(
            Modifier.fillMaxSize().testTag("recipe"),
            state = list,
            contentPadding = PaddingValues(side, 0.dp, side, padding.calculateBottomPadding() + 32.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            items(pieces, key = { it.key }, contentType = { it.key.substringBefore(':') }) { it.content() }
        }
    }

    picture?.let { id -> PictureViewer(site.picture(id), recipe.title) { picture = null } }
    if (isShopping) ShoppingSheet(phone, recipe, servings) { isShopping = false }
}

private const val AFTER_STEPS = 1

@Composable
private fun Titles(recipe: Recipe, going: Going) {
    val isSignedIn = LocalAccount.current != null
    val accent = colors.accent

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (!recipe.isPublic || recipe.isDraft) {
            Text(
                listOfNotNull(
                    if (recipe.isDraft) "${say(SiteText.DRAFT)}." else null,
                    say(if (isSignedIn) SiteText.NOT_PUBLIC else SiteText.SHARED_WITH_LINK),
                ).joinToString(" "),
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colors.tones[0]).padding(12.dp),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        SelectionContainer {
            Text(recipe.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
        }
        val variationOf = say(SiteText.VARIATION_OF)
        recipe.base?.let { base ->
            Text(
                buildAnnotatedString {
                    append("$variationOf ")
                    withLink(LinkAnnotation.Clickable(base.id, linkStyle(accent)) { going.toRecipe(base.id) }) { append(base.title) }
                },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        SourceLine(recipe, going)
    }
}

@Composable
private fun SourceLine(recipe: Recipe, going: Going) {
    val relation = recipe.sourceRelation ?: return
    val accent = colors.accent
    val name = recipe.sourceName ?: recipe.sourceUrl.orEmpty()
    val url = recipe.sourceUrl?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
    val isCopy = relation == SourceRelation.COPY
    val before = say(if (isCopy) SiteText.COPIED_FROM else SiteText.ADAPTED_FROM)
    val after = if (isCopy) "" else ", ${say(SiteText.ADAPTED_HERE)}"

    Text(
        buildAnnotatedString {
            append("$before ")
            if (url == null) {
                append(name)
            } else {
                withLink(LinkAnnotation.Clickable(url, linkStyle(accent)) { going.toWeb(url) }) { append(name) }
            }
            append(after)
        },
        color = colors.quiet,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun Chip(text: String, onClick: () -> Unit) = SuggestionChip(
    onClick,
    { Text(text) },
    colors = SuggestionChipDefaults.suggestionChipColors(containerColor = colors.surface),
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Facts(recipe: Recipe, onFilter: (RecipeFilter) -> Unit) {
    val going = LocalGoing.current
    val lang = LocalLang.current
    val times = listOfNotNull(
        recipe.prepMinutes?.let { "${say(SiteText.PREP_TIME)} ${formatMinutes(it, lang)}" },
        recipe.cookMinutes?.let { "${say(SiteText.COOK_TIME)} ${formatMinutes(it, lang)}" },
    )
    val free = recipe.freeFrom.filter { it in mainFreeFrom }

    Column {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Stars(recipe.rating, recipe.ratingCount)
            times.forEach { Help(it) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            recipe.categories.forEach { Chip(it.name) { going.to(CategoryRoute(it.slug)) } }
            free.forEach { Chip(it.freeIn(lang)) { onFilter(RecipeFilter(freeFrom = setOf(it))) } }
        }
    }
}

@Composable
private fun Hero(imageId: String, title: String, onClick: () -> Unit, most: Dp = 720.dp) {
    val site = LocalSite.current
    val context = LocalPlatformContext.current
    val small = site.picture(imageId, isSmall = true)
    val whole = remember(site, imageId, context) {
        ImageRequest.Builder(context).data(site.picture(imageId)).placeholderMemoryCacheKey(small).build()
    }

    AsyncImage(
        whole,
        title,
        Modifier
            .widthIn(max = most)
            .fillMaxWidth()
            .aspectRatio(4f / 3)
            .clip(RoundedCornerShape(18.dp))
            .background(colors.tones[0])
            .clickable(onClick = onClick),
        contentScale = ContentScale.Crop,
    )
}

@Composable
private fun Ingredients(recipe: Recipe, shown: Shown) = Column(Modifier.testTag("ingredients")) {
    recipe.ingredients.forEachIndexed { index, row ->
        if (row.isHeader) {
            Text(
                row.food ?: row.text,
                Modifier.padding(top = if (index == 0) 0.dp else 14.dp, bottom = 4.dp).semantics { heading() },
                style = MaterialTheme.typography.titleMedium,
            )
        } else {
            Text(ingredientLine(row, shown), Modifier.padding(vertical = 7.dp), style = MaterialTheme.typography.bodyLarge)
            if (index < recipe.ingredients.lastIndex) HorizontalDivider(color = colors.line)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StepPart(
    kitchen: Kitchen,
    recipe: Recipe,
    route: RecipeRoute,
    index: Int,
    shown: Shown,
    isPointed: Boolean,
    modifier: Modifier,
    onPicture: (String) -> Unit,
) {
    val step = recipe.steps[index]
    val background by animateColorAsState(if (isPointed) colors.tones[0] else Color.Transparent, tween(300), label = "pointed")

    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(background)
            .padding(vertical = 8.dp)
            .testTag("step"),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        StepNumber(index + 1)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            StepIngredients(recipe, step, shown)
            StepText(kitchen, recipe, route, step, index + 1)
            if (step.imageIds.isNotEmpty()) StepPictures(step, index + 1, onPicture)
        }
    }
}

@Composable
private fun StepIngredients(recipe: Recipe, step: Step, shown: Shown) {
    val rows = remember(recipe, step) {
        val all = recipe.ingredients.filter { !it.isHeader }
        all.filter { it.id in step.ingredientIds }.takeIf { it.isNotEmpty() && it.size < all.size }.orEmpty()
    }
    if (rows.isEmpty()) return
    val lines = rows.map { row ->
        val isShared = recipe.steps.count { row.id in it.ingredientIds } > 1
        if (isShared) buildAnnotatedString { append(row.food ?: row.text) } else ingredientLine(row, shown)
    }

    Row(Modifier.height(IntrinsicSize.Min)) {
        Box(Modifier.width(3.dp).fillMaxHeight().background(colors.line))
        Text(
            buildAnnotatedString {
                lines.forEachIndexed { index, line ->
                    if (index > 0) append(" · ")
                    append(line)
                }
            },
            Modifier.padding(start = 10.dp),
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

private data class Paragraph(val parts: List<TextPart>, val timers: List<StepTimer>)

private fun paragraphsOf(step: Step, lang: Lang): List<Paragraph> {
    var count = 0
    fun made(parts: List<TextPart>) = Paragraph(
        parts,
        parts.mapNotNull { part ->
            part.seconds?.let { seconds ->
                count += 1
                StepTimer("${step.id}.$count", part.text, seconds, held = null)
            }
        },
    )
    val written = blocksOf(step.text).map { made(splitTimes(it)) }
    val minutes = step.minutes?.takeIf { it > 0 && count == 0 } ?: return written

    return written + made(listOf(TextPart(formatMinutes(minutes, lang), minutes * 60)))
}

@Composable
private fun StepText(kitchen: Kitchen, recipe: Recipe, route: RecipeRoute, step: Step, number: Int) {
    val lang = LocalLang.current
    val site = LocalSite.current
    val going = LocalGoing.current
    val running by kitchen.timers.collectAsStateWithLifecycle()
    val askToSend = rememberAskingToSend(kitchen)
    val paragraphs = remember(step, lang) { paragraphsOf(step, lang) }

    paragraphs.forEach { paragraph ->
        val timers = paragraph.timers.map { timer -> timer.copy(held = running.firstOrNull { it.timer.id == timer.id }) }
        TimedText(paragraph.parts, timers) { timer ->
            if (timer.held != null) {
                going.toTab(TimersRoute)
            } else {
                kitchen.start(
                    site.address,
                    timer.id,
                    recipe.slug + route.key?.let { "?key=$it" }.orEmpty(),
                    recipe.title,
                    number,
                    timer.label,
                    timer.seconds,
                )
                askToSend()
            }
        }
    }
}

@Composable
private fun StepPictures(step: Step, number: Int, onPicture: (String) -> Unit) = LazyRow(
    horizontalArrangement = Arrangement.spacedBy(8.dp),
) {
    items(step.imageIds) { id ->
        val site = LocalSite.current
        AsyncImage(
            site.picture(id, isSmall = true),
            "${say(SiteText.STEP_PICTURE)} $number",
            Modifier
                .width(220.dp)
                .aspectRatio(4f / 3)
                .clip(RoundedCornerShape(12.dp))
                .background(colors.tones[0])
                .clickable { onPicture(id) },
            contentScale = ContentScale.Crop,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun After(recipe: Recipe, settings: SiteSettings?, onFilter: (RecipeFilter) -> Unit) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val isSignedIn = LocalAccount.current != null
    val tags = recipe.tags.filter { allergenClaim(it.name) == null }
    val hasComments = settings != null && settings.commentsUrl.isNotEmpty() && settings.commentsSite.isNotEmpty() &&
        recipe.isPublic && !recipe.isDraft

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (recipe.variations.isNotEmpty()) {
            Column {
                Heading(say(SiteText.VARIATIONS))
                recipe.variations.forEach { held ->
                    Entry(held.title, onClick = { going.toRecipe(held.id) }, trailing = { Drawing(Icons.next, size = 20.dp, tint = colors.quiet) })
                }
            }
        }
        if (isSignedIn) Rating(recipe)
        if (tags.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                tags.forEach { Chip(it.name) { onFilter(RecipeFilter(tags = setOf(it.slug))) } }
            }
        }
        if (hasComments) {
            SideButton(say(PhoneText.COMMENTS_OPEN), { going.toWeb("${site.address}/r/${recipe.slug}#oratorium") })
        }
    }
}

@Composable
private fun Rating(recipe: Recipe) {
    val site = LocalSite.current
    val doing = rememberDoing()

    Column {
        Text(say(EditorText.MY_RATING), style = MaterialTheme.typography.titleMedium)
        MyRating(recipe.myRating, { score ->
            val page = site.page<Recipe>("/api/recipes/${recipe.id}")
            doing.go {
                page.change { it.copy(myRating = score) }
                try {
                    site.server.tell("PUT", "/api/recipes/${recipe.id}/rating", buildJsonObject { put("score", JsonPrimitive(score)) })
                } finally {
                    site.changed("/api/recipes")
                }
            }
        })
        Failure(doing.failure)
    }
}

@Composable
fun Naming(
    title: String,
    label: String,
    onClose: () -> Unit,
    first: String = "",
    go: Wording = EditorText.ADD,
    onNamed: (String) -> Unit,
) {
    var name by rememberSaveable { mutableStateOf(first) }
    fun done() {
        if (name.isBlank()) return
        onClose()
        onNamed(name.trim())
    }

    AlertDialog(
        onDismissRequest = onClose,
        modifier = tagged,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Field(label, name, { name = it.take(200) }, Modifier.testTag("name"), onDone = ::done) },
        confirmButton = { QuietButton(say(go), ::done) },
        dismissButton = { QuietButton(say(PhoneText.CANCEL), onClose) },
        containerColor = colors.surface,
    )
}
