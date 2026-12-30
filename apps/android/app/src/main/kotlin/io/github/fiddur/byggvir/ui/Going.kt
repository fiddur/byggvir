package io.github.fiddur.byggvir.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.core.Account
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.recipeIn
import io.github.fiddur.byggvir.phone
import kotlinx.serialization.Serializable

@Serializable
data object FrontRoute

@Serializable
data object TimersRoute

@Serializable
data object MoreRoute

@Serializable
data class RecipeRoute(val id: String? = null, val slug: String? = null, val key: String? = null)

@Serializable
data class CategoryRoute(val slug: String)

@Serializable
data class EditorRoute(val id: String? = null, val isUnstructured: Boolean = false)

@Serializable
data class ImportRoute(val url: String = "")

@Serializable
data object CategoriesRoute

@Serializable
data class FoodsRoute(val recipe: String? = null, val view: String? = null)

@Serializable
data object PeopleRoute

@Serializable
data class SettingsRoute(val recipe: String? = null)

@Serializable
data object NewsRoute

@Serializable
data object UpdateRoute

val LocalSite = staticCompositionLocalOf<Site> { error("No site is chosen") }
val LocalAccount = staticCompositionLocalOf<Account?> { null }
val LocalGoing = staticCompositionLocalOf<Going> { error("Nowhere to go") }

fun Context.openPage(address: String, lang: Lang) {
    val look = CustomTabColorSchemeParams.Builder().setToolbarColor(getColor(R.color.page)).build()
    try {
        CustomTabsIntent.Builder().setShowTitle(true).setDefaultColorSchemeParams(look).build()
            .launchUrl(this, address.toUri())
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, PhoneText.NO_BROWSER.inLang(lang), Toast.LENGTH_LONG).show()
    }
}

fun Context.shareLink(address: String, title: String) {
    val sent = Intent(Intent.ACTION_SEND).setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, address)
        .putExtra(Intent.EXTRA_SUBJECT, title)
        .putExtra(Intent.EXTRA_TITLE, title)
    startActivity(Intent.createChooser(sent, null))
}

class Going(private val navigation: NavHostController, private val context: Context, private val site: Site) {
    private val isStill: Boolean
        get() = navigation.currentBackStackEntry?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) ?: true

    fun to(route: Any) {
        if (isStill) navigation.navigate(route) { launchSingleTop = true }
    }

    fun instead(route: Any) {
        navigation.popBackStack()
        navigation.navigate(route) { launchSingleTop = true }
    }

    fun back() {
        if (isStill && navigation.previousBackStackEntry != null) navigation.popBackStack()
    }

    fun toTab(route: Any) {
        val isHere = navigation.currentDestination?.hierarchy?.any { it.hasRoute(route::class) } == true
        if (isHere) return
        val start = navigation.graph.findStartDestination().id
        if (route == FrontRoute) {
            navigation.popBackStack(start, inclusive = false)
        } else {
            navigation.navigate(route) {
                popUpTo(start)
                launchSingleTop = true
            }
        }
    }

    fun afterSaving(id: String) {
        if (navigation.previousBackStackEntry?.destination?.hasRoute<RecipeRoute>() == true) {
            navigation.popBackStack()
        } else {
            instead(RecipeRoute(id = id))
        }
    }

    fun toRecipe(id: String) = to(RecipeRoute(id = id))

    fun toWeb(path: String) = context.openPage(site.whole(path), context.phone.lang.value)

    fun follow(link: String) {
        val path = link.removePrefix(site.address)
        val recipe = recipeIn(path)
        when {
            recipe != null -> to(RecipeRoute(slug = recipe.slug, key = recipe.key))

            link.startsWith("#") -> Unit

            link.startsWith("mailto:") -> try {
                context.startActivity(Intent(Intent.ACTION_SENDTO, link.toUri()))
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(context, link.removePrefix("mailto:"), Toast.LENGTH_LONG).show()
            }

            else -> toWeb(link)
        }
    }
}
