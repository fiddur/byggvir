package io.github.fiddur.byggvir.ui

import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import io.github.fiddur.byggvir.Opening
import io.github.fiddur.byggvir.Phone
import io.github.fiddur.byggvir.SigningIn
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.Updater
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.Wording
import io.github.fiddur.byggvir.core.Kitchen
import kotlinx.coroutines.launch

private const val SLIDE = 260

private data class Tab(val route: Any, val name: Wording, val icon: ImageVector, val tag: String)

private val tabs = listOf(
    Tab(FrontRoute, SiteText.RECIPES, Icons.recipes, "tab_recipes"),
    Tab(TimersRoute, SiteText.TIMERS, Icons.timer, "tab_timers"),
    Tab(MoreRoute, PhoneText.MORE, Icons.more, "tab_more"),
)

@Composable
fun ByggvirScreens(phone: Phone, updater: Updater, kitchen: Kitchen) = ByggvirTheme(phone.lang) {
    val site by phone.site.collectAsStateWithLifecycle()
    val here = site

    KeyboardWaits()
    Box(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) {
        if (here == null) {
            ConnectScreen(phone, onBack = null)
        } else {
            key(here) { SiteScreens(phone, here, updater, kitchen) }
        }
    }
}

private fun isTab(entry: NavBackStackEntry?): Boolean =
    entry?.destination?.let { held -> tabs.any { held.hasRoute(it.route::class) } } == true

private inline fun <reified Route : Any> NavGraphBuilder.page(noinline content: @Composable (Route) -> Unit) =
    composable<Route> { entry -> Box(Modifier.fillMaxSize().background(colors.page)) { content(entry.toRoute<Route>()) } }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SiteScreens(phone: Phone, site: Site, updater: Updater, kitchen: Kitchen) {
    val navigation = rememberNavController()
    val context = LocalActivity.current ?: LocalContext.current
    val going = remember(navigation, site) { Going(navigation, context, site) }
    val me = site.me.watched(site)
    val front = rememberSaveable(saver = FrontState.Saver) { FrontState() }
    val entry by navigation.currentBackStackEntryAsState()
    val isWide = with(LocalWindowInfo.current.containerDpSize) { width >= 600.dp && height >= 480.dp || width >= 840.dp }
    val isWriting = entry?.destination?.let { it.hasRoute<EditorRoute>() || it.hasRoute<UpdateRoute>() } == true

    LaunchedEffect(me.value) { phone.hear(me.value) }

    CompositionLocalProvider(
        LocalSite provides site,
        LocalGoing provides going,
        LocalAccount provides me.value?.account.takeIf { site.hasTokens },
    ) {
        Openings(phone, going)
        Row(Modifier.fillMaxSize()) {
            if (isWide && !isWriting) Rail(entry, going, kitchen)
            Column(Modifier.weight(1f)) {
                val hasBar = !isWide && !isWriting && !WindowInsets.isImeVisible
                Box(
                    Modifier.weight(1f).then(
                        if (hasBar) Modifier.consumeWindowInsets(WindowInsets.navigationBars) else Modifier,
                    ),
                ) {
                    NavHost(
                        navigation,
                        startDestination = FrontRoute,
                        enterTransition = {
                            if (isTab(targetState)) fadeIn(tween(SLIDE / 2)) else slideInHorizontally(tween(SLIDE)) { it }
                        },
                        exitTransition = {
                            if (isTab(targetState)) fadeOut(tween(SLIDE / 2)) else ExitTransition.KeepUntilTransitionsFinished
                        },
                        popEnterTransition = {
                            if (isTab(initialState)) fadeIn(tween(SLIDE / 2)) else EnterTransition.None
                        },
                        popExitTransition = {
                            if (isTab(initialState)) fadeOut(tween(SLIDE / 2)) else slideOutHorizontally(tween(SLIDE)) { it }
                        },
                    ) { pages(phone, site, updater, kitchen, front, going) }
                }
                AnimatedVisibility(
                    entry?.destination?.hasRoute<TimersRoute>() == false && !isWriting,
                    enter = expandVertically() + fadeIn(),
                    exit = shrinkVertically() + fadeOut(),
                ) { TimerDock(kitchen, isLast = !hasBar) { going.toTab(TimersRoute) } }
                if (hasBar) Bar(entry, going, kitchen)
            }
        }
    }
}

private fun NavGraphBuilder.pages(
    phone: Phone,
    site: Site,
    updater: Updater,
    kitchen: Kitchen,
    front: FrontState,
    going: Going,
) {
    page<FrontRoute> { FrontScreen(phone, front) }
    page<TimersRoute> { TimersScreen(kitchen) }
    page<MoreRoute> { MoreScreen(phone, site) }
    page<RecipeRoute> { route ->
        RecipeScreen(phone, kitchen, route) { filter ->
            front.filter = filter
            going.toTab(FrontRoute)
        }
    }
    page<CategoryRoute> { CategoryScreen(it.slug) }
    page<EditorRoute> { EditorScreen(it) }
    page<ImportRoute> { ImportScreen(it.url) }
    page<CategoriesRoute> { CategoriesScreen() }
    page<FoodsRoute> { FoodsScreen(it) }
    page<PeopleRoute> { PeopleScreen() }
    page<SettingsRoute> { SettingsScreen(it) }
    page<NewsRoute> { NewsScreen() }
    page<UpdateRoute> { UpdateScreen(phone, updater, site.address) }
}

@Composable
private fun TabIcon(tab: Tab, kitchen: Kitchen) {
    val timers by kitchen.timers.collectAsStateWithLifecycle()

    BadgedBox({
        if (tab.route == TimersRoute && timers.isNotEmpty()) {
            Badge(containerColor = colors.accent, contentColor = colors.onAccent) { Text("${timers.size}") }
        }
    }) { Drawing(tab.icon) }
}

private fun isAt(entry: NavBackStackEntry?, tab: Tab): Boolean {
    val held = entry?.destination ?: return tab.route == FrontRoute

    return if (tab.route == FrontRoute) {
        tabs.none { it != tab && held.hasRoute(it.route::class) } && fromMore.none { held.hasRoute(it) }
    } else {
        held.hasRoute(tab.route::class) || (tab.route == MoreRoute && fromMore.any { held.hasRoute(it) })
    }
}

private val fromMore = listOf(
    CategoriesRoute::class,
    FoodsRoute::class,
    PeopleRoute::class,
    SettingsRoute::class,
    NewsRoute::class,
    UpdateRoute::class,
)

@Composable
private fun Bar(entry: NavBackStackEntry?, going: Going, kitchen: Kitchen) = NavigationBar(containerColor = colors.surface) {
    tabs.forEach { tab ->
        NavigationBarItem(
            selected = isAt(entry, tab),
            onClick = { going.toTab(tab.route) },
            modifier = Modifier.testTag(tab.tag),
            icon = { TabIcon(tab, kitchen) },
            label = { Text(say(tab.name)) },
            colors = NavigationBarItemDefaults.colors(indicatorColor = colors.tones[1]),
        )
    }
}

@Composable
private fun Rail(entry: NavBackStackEntry?, going: Going, kitchen: Kitchen) = NavigationRail(containerColor = colors.surface) {
    tabs.forEach { tab ->
        NavigationRailItem(
            selected = isAt(entry, tab),
            onClick = { going.toTab(tab.route) },
            modifier = Modifier.testTag(tab.tag),
            icon = { TabIcon(tab, kitchen) },
            label = { Text(say(tab.name)) },
        )
    }
}

private fun textOf(how: SigningIn): PhoneText = when (how) {
    SigningIn.DECLINED -> PhoneText.SIGN_IN_DECLINED
    SigningIn.NO_ANSWER -> PhoneText.NO_ANSWER
    else -> PhoneText.SIGN_IN_FAILED
}

@Composable
private fun Openings(phone: Phone, going: Going) {
    val opening by phone.opening.collectAsStateWithLifecycle()
    var wrong by remember { mutableStateOf<PhoneText?>(null) }
    var other by remember { mutableStateOf<Opening.OtherServer?>(null) }
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current

    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) { phone.askServerNowAndThen() }
    }
    LaunchedEffect(opening) {
        val asked = opening ?: return@LaunchedEffect
        phone.opening.value = null
        when (asked) {
            is Opening.Recipe -> going.to(RecipeRoute(slug = asked.slug, key = asked.key))
            is Opening.Import -> going.to(ImportRoute(asked.url))
            is Opening.OtherServer -> other = asked
            is Opening.SignedIn -> if (asked.how != SigningIn.DONE) wrong = textOf(asked.how)
            Opening.Timers -> going.toTab(TimersRoute)
        }
    }

    wrong?.let { Told(say(it)) { wrong = null } }
    other?.let { asked ->
        Sure(
            "${say(PhoneText.OTHER_SITE)} ${asked.address}",
            say(PhoneText.CHANGE_SITE),
            onYes = {
                scope.launch {
                    phone.connect(asked.address)
                    phone.opening.value = asked.recipe
                }
            },
            onNo = { other = null },
        )
    }
}
