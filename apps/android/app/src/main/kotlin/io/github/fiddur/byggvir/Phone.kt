package io.github.fiddur.byggvir

import android.content.SharedPreferences
import android.os.SystemClock
import androidx.core.content.edit
import io.github.fiddur.byggvir.core.Answer
import io.github.fiddur.byggvir.core.InstalledApp
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.Me
import io.github.fiddur.byggvir.core.MeasureChoice
import io.github.fiddur.byggvir.core.Update
import io.github.fiddur.byggvir.core.askVersion
import io.github.fiddur.byggvir.core.openingIn
import io.github.fiddur.byggvir.core.pickLang
import io.github.fiddur.byggvir.core.readMeasures
import io.github.fiddur.byggvir.core.recipeIn
import io.github.fiddur.byggvir.core.serverAddressIn
import io.github.fiddur.byggvir.core.updateFor
import io.github.fiddur.byggvir.core.webAddressIn
import io.github.fiddur.byggvir.core.writeMeasures
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext

private const val ADDRESS = "address"
private const val LANG = "lang"
private const val MEASURES = "measures"
private const val AWAKE = "awake"
private const val NOT_NOW = "not_now"
private const val LAST_LIST = "last_list"
private const val ASK_AGAIN_AFTER = 30 * 60_000L

sealed interface Opening {
    data class Recipe(val slug: String, val key: String?) : Opening

    data class Import(val url: String) : Opening

    data class OtherServer(val address: String, val recipe: Recipe?) : Opening

    data class SignedIn(val how: SigningIn) : Opening

    data object Timers : Opening
}

data class Asked(val answer: Answer, val update: Update)

class Phone(
    private val saved: SharedPreferences,
    private val plainHosts: Set<String>,
    private val installed: () -> InstalledApp,
    private val siteAt: (String) -> Site,
    private val languages: () -> List<String>,
    cameFrom: () -> String?,
) {
    private val theSite = MutableStateFlow(
        (saved.getString(ADDRESS, null) ?: cameFrom())?.let(siteAt)?.also { runBlocking { it.me.readKept() } },
    )
    private val theLang = MutableStateFlow(langFor(theSite.value?.me?.value))
    private val theMeasures = MutableStateFlow(readMeasures(saved.getString(MEASURES, null)))
    private val isAwake = MutableStateFlow(saved.getBoolean(AWAKE, true))
    private val theAsked = MutableStateFlow<Asked?>(null)
    private val theNotNow = MutableStateFlow(saved.getString(NOT_NOW, null))
    private var askedAt = -ASK_AGAIN_AFTER

    val site: StateFlow<Site?> = theSite
    val lang: StateFlow<Lang> = theLang
    val measures: StateFlow<MeasureChoice> = theMeasures
    val staysAwake: StateFlow<Boolean> = isAwake
    val asked: StateFlow<Asked?> = theAsked
    val notNow: StateFlow<String?> = theNotNow
    val opening = MutableStateFlow<Opening?>(null)

    var lastList: String?
        get() = saved.getString(LAST_LIST, null)
        set(id) = saved.edit { putString(LAST_LIST, id) }

    val chosenLang: Lang? get() = saved.getString(LANG, null)?.let { held -> Lang.entries.firstOrNull { it.code == held } }

    fun choose(measures: MeasureChoice) {
        saved.edit { putString(MEASURES, writeMeasures(measures)) }
        theMeasures.value = measures
    }

    fun chooseLang(lang: Lang?) {
        saved.edit { if (lang == null) remove(LANG) else putString(LANG, lang.code) }
        hear(theSite.value?.me?.value)
    }

    fun stayAwake(isOn: Boolean) {
        saved.edit { putBoolean(AWAKE, isOn) }
        isAwake.value = isOn
    }

    fun hear(me: Me?) {
        theLang.value = langFor(me)
    }

    fun addressIn(written: String): String? = serverAddressIn(written, plainHosts)

    suspend fun connect(address: String): Answer {
        val site = siteAt(address)
        val answer = askVersion(site.server)
        if (answer is Answer.Found) move(site)

        return answer
    }

    private suspend fun move(site: Site) {
        theSite.value?.signOut()
        saved.edit { putString(ADDRESS, site.address) }
        askedAt = -ASK_AGAIN_AFTER
        theAsked.value = null
        theSite.value = site
    }

    suspend fun askServer() {
        val site = theSite.value ?: return
        val answer = askVersion(site.server)
        askedAt = SystemClock.elapsedRealtime()
        if (theSite.value != site) return
        val update = if (answer is Answer.Found) {
            withContext(Dispatchers.IO) { updateFor(installed(), answer.version) }
        } else {
            theAsked.value?.update ?: Update.None
        }
        theAsked.value = Asked(answer, update)
    }

    suspend fun askServerNowAndThen() {
        if (SystemClock.elapsedRealtime() - askedAt >= ASK_AGAIN_AFTER) askServer()
    }

    fun notNow(update: Update.Ready) {
        saved.edit { putString(NOT_NOW, update.app.sha256) }
        theNotNow.value = update.app.sha256
    }

    suspend fun comeBack(link: String) {
        if (link.startsWith(Site.SIGNED_IN)) {
            opening.value = theSite.value?.let { Opening.SignedIn(it.finishSignIn(link)) }
            return
        }
        val asked = openingIn(link, plainHosts) ?: return
        val recipe = recipeIn(asked.path)?.let { Opening.Recipe(it.slug, it.key) }
        when (theSite.value?.address) {
            asked.address -> opening.value = recipe
            null -> if (connect(asked.address) is Answer.Found) opening.value = recipe
            else -> opening.value = Opening.OtherServer(asked.address, recipe)
        }
    }

    fun takeShared(text: String) {
        val url = webAddressIn(text) ?: return
        val here = theSite.value?.address
        val recipe = if (here != null && url.startsWith("$here/")) recipeIn(url.removePrefix(here)) else null
        opening.value = if (recipe == null) Opening.Import(url) else Opening.Recipe(recipe.slug, recipe.key)
    }

    private fun langFor(me: Me?): Lang {
        val used = me?.langs ?: Lang.entries

        return chosenLang?.takeIf { it in used } ?: pickLang(languages(), used, me?.defaultLang ?: Lang.SV)
    }
}
