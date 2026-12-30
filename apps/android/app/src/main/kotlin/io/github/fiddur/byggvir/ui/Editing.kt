package io.github.fiddur.byggvir.ui

import android.content.Context
import android.net.Uri
import android.os.Bundle
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.core.Food
import io.github.fiddur.byggvir.core.IngredientCheck
import io.github.fiddur.byggvir.core.Recipe
import io.github.fiddur.byggvir.core.RecipeDraft
import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.StoredImage
import io.github.fiddur.byggvir.core.draftOf
import io.github.fiddur.byggvir.core.ingredientRows
import io.github.fiddur.byggvir.core.inputOf
import io.github.fiddur.byggvir.core.readNumber
import io.github.fiddur.byggvir.core.wire
import io.github.fiddur.byggvir.core.withStep
import io.github.fiddur.byggvir.pictureIn
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private const val PAUSE = 500L
private const val KEPT = "editing"
private const val TEXT = "text"

@Serializable
private data class Kept(val draft: RecipeDraft, val original: RecipeDraft, val loaded: Recipe?)

@Stable
class Editing(private val site: Site, private val saved: SavedStateHandle, private val id: String?) : ViewModel() {
    private val kept = saved.get<Bundle>(KEPT)?.getString(TEXT)?.let { wire.decodeFromString<Kept>(it) }

    var loaded by mutableStateOf(kept?.loaded)
        private set

    var draft by mutableStateOf(kept?.draft ?: RecipeDraft())
        private set

    private var original by mutableStateOf(kept?.original ?: RecipeDraft())

    var isReady by mutableStateOf(kept != null || id == null)
        private set

    var done by mutableStateOf<Recipe?>(null)
        private set

    var check by mutableStateOf<IngredientCheck?>(null)
        private set

    var writing by mutableStateOf<String?>(null)

    private var round by mutableIntStateOf(0)

    val isChanged by derivedStateOf { draft != original }

    val loading = Doing(viewModelScope)
    val saving = Doing(viewModelScope)
    val storing = Doing(viewModelScope)
    val teaching = Doing(viewModelScope)

    init {
        saved.setSavedStateProvider(KEPT) {
            Bundle().apply { if (isReady) putString(TEXT, wire.encodeToString(Kept(draft, original, loaded))) }
        }
        if (!isReady) load()
        viewModelScope.launch {
            snapshotFlow { if (isReady) asked() to round else null }.distinctUntilChanged().collectLatest { asking ->
                if (asking != null) look(asking.first)
            }
        }
    }

    fun load() = loading.go {
        val recipe = site.server.get<Recipe>("/api/recipes/$id")
        loaded = recipe
        original = draftOf(recipe)
        draft = original
        isReady = true
    }

    fun change(how: (RecipeDraft) -> RecipeDraft) {
        if (!saving.isBusy) draft = how(draft)
    }

    fun save() = saving.go {
        val before = loaded
        val body = inputOf(draft, before)
        val answer = if (before == null) {
            site.server.send<Recipe>("POST", "/api/recipes", body)
        } else {
            site.server.send<Recipe>("PATCH", "/api/recipes/${before.id}", body)
        }
        site.page<Recipe>("/api/recipes/${answer.id}").put(answer)
        changed()
        done = answer
    }

    fun addToStep(context: Context, index: Int, files: List<Uri>) = storing.go {
        files.forEach { file ->
            val made = site.storePicture(context, file)
            change { held -> held.withStep(index) { it.copy(imageIds = it.imageIds + made) } }
        }
    }

    fun setImage(context: Context, file: Uri) = storing.go {
        val held = loaded ?: return@go
        val picture = context.pictureIn(file) ?: throw Refused(422, "image_unreadable")
        val made = site.server.upload<StoredImage>("PUT", "/api/recipes/${held.id}/image", picture)
        loaded = held.copy(imageId = made.imageId)
        changed()
    }

    fun removeImage() = storing.go {
        val held = loaded ?: return@go
        site.server.tell("DELETE", "/api/recipes/${held.id}/image")
        loaded = held.copy(imageId = null)
        changed()
    }

    fun teach(name: String, gPerDl: Double? = null) = teaching.go {
        site.server.tell(
            "POST",
            "/api/foods",
            buildJsonObject {
                put("name", name)
                if (gPerDl != null) put("g_per_dl", gPerDl)
            },
        )
        taught()
    }

    fun teach(name: String, patch: JsonObject) = teaching.go {
        val food = site.server.send<Food>("POST", "/api/foods", buildJsonObject { put("name", name) })
        site.server.tell("PATCH", "/api/foods/${food.id}", patch)
        taught()
    }

    private fun taught() {
        site.changed("/api/foods", "/api/recipes/")
        round += 1
    }

    private fun changed() = site.changed("/api/recipes", "/r/", "/api/categories", "/api/tags")

    private fun asked(): JsonObject = buildJsonObject {
        put("ingredients", JsonArray(ingredientRows(draft.ingredients, loaded?.ingredients.orEmpty())))
        loaded?.let { put("recipe_id", it.id) }
        put("servings", JsonPrimitive(readNumber(draft.servings)))
        put("finished_weight_g", JsonPrimitive(readNumber(draft.finishedWeight)))
    }

    private suspend fun look(asking: JsonObject) {
        if ((asking["ingredients"] as? JsonArray).isNullOrEmpty()) {
            check = null
            return
        }
        delay(PAUSE)
        try {
            check = site.server.send<IngredientCheck>("POST", "/api/foods/check", asking)
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (_: Exception) {
            check = check?.copy(hints = emptyList())
        }
    }
}
