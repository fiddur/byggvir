package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.Allergen
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Food
import io.github.fiddur.byggvir.core.NutritionFoodHit
import io.github.fiddur.byggvir.core.NutritionFoods
import io.github.fiddur.byggvir.core.Recipes
import io.github.fiddur.byggvir.core.foodSourceText
import io.github.fiddur.byggvir.core.gramsPerDl
import io.github.fiddur.byggvir.core.gramsPerPiece
import io.github.fiddur.byggvir.core.nameIn
import io.github.fiddur.byggvir.core.numberText
import io.github.fiddur.byggvir.core.nutrientRange
import io.github.fiddur.byggvir.core.ownNutrients
import io.github.fiddur.byggvir.core.readTyped
import io.github.fiddur.byggvir.scope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import java.net.URLEncoder

private const val TYPING = 250L
private val linked = setOf("nutrition_food", "base_food", "recipe")

@Composable
private fun Title(text: String) =
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)

@Composable
private fun Allergens(food: Food, onSend: (JsonObject) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    val lang = LocalLang.current
    var chosen by rememberSaveable(food.allergens) { mutableStateOf(food.allergens.map { it.code }) }
    fun send() = onSend(buildJsonObject { putJsonArray("allergens") { chosen.forEach { add(it) } } })

    Title("${say(EditorText.ALLERGENS_EDIT)}: ${say(EditorText.ALLERGENS_QUESTION)}")
    Help(say(EditorText.ALLERGENS_HELP))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Allergen.entries.forEach { allergen ->
            val isOn = allergen.code in chosen
            FilterChip(
                isOn,
                { chosen = if (isOn) chosen - allergen.code else chosen + allergen.code },
                { Text(allergen.nameIn(lang)) },
                leadingIcon = if (isOn) ({ Drawing(Icons.check, size = 18.dp) }) else null,
            )
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        MainButton(say(EditorText.SAVE), ::send, Modifier.testTag("save_allergens"))
        if (food.allergensSource == "own") {
            QuietButton(say(EditorText.WEIGHT_RESET), { onSend(buildJsonObject { put("allergens", JsonNull) }) })
        }
    }
}

@Composable
private fun Hits(food: Food, onSend: (JsonObject) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    val site = LocalSite.current
    val lang = LocalLang.current
    var wanted by rememberSaveable { mutableStateOf(food.name) }
    var hits by remember { mutableStateOf<List<NutritionFoodHit>?>(null) }

    LaunchedEffect(wanted) {
        val asked = wanted.trim()
        if (asked.isEmpty()) {
            hits = null
            return@LaunchedEffect
        }
        delay(TYPING)
        hits = try {
            site.server.send<NutritionFoods>("GET", "/api/nutrition/foods?limit=8&q=${URLEncoder.encode(asked, "UTF-8")}", null).foods
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (_: Exception) {
            emptyList()
        }
    }

    Field(say(EditorText.SOURCE_SEARCH), wanted, { wanted = it }, onDone = {})
    if (hits?.isEmpty() == true) Help(say(EditorText.SOURCE_NO_HITS))
    Column {
        hits.orEmpty().forEach { hit ->
            Entry(
                hit.name,
                below = hit.energyKcal?.let { "${numberText(it, lang)} kcal ${say(EditorText.PER_100_G)}" },
                trailing = {
                    SideButton(say(EditorText.SOURCE_USE), { onSend(buildJsonObject { put("nutrition_food_id", hit.id) }) })
                },
            )
        }
    }
}

@Composable
private fun Picking(title: String, choices: List<Pair<String, String>>, onClose: () -> Unit, onPick: (String?) -> Unit) {
    var wanted by rememberSaveable { mutableStateOf("") }
    val shown = remember(choices, wanted) {
        choices.filter { wanted.trim().lowercase() in it.second.lowercase() }
    }

    AlertDialog(
        onDismissRequest = onClose,
        modifier = tagged,
        title = { Text(title, style = MaterialTheme.typography.titleMedium) },
        text = {
            KeyboardWaits()
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Field(say(PhoneText.SEARCH), wanted, { wanted = it }, Modifier.testTag("pick_search"), onDone = {})
                LazyColumn(Modifier.heightIn(max = 360.dp)) {
                    items(shown, key = { it.first }) { (id, name) ->
                        Text(
                            name,
                            Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onClose()
                                    onPick(id)
                                }
                                .padding(vertical = 14.dp),
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    }
                }
            }
        },
        confirmButton = {
            QuietButton(say(EditorText.SOURCE_BASE_NONE), {
                onClose()
                onPick(null)
            })
        },
        dismissButton = { QuietButton(say(PhoneText.CANCEL), onClose) },
        containerColor = colors.surface,
    )
}

@Composable
private fun Link(
    label: String,
    help: String,
    current: String?,
    choices: List<Pair<String, String>>,
    onPick: (String?) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    var isOpen by rememberSaveable { mutableStateOf(false) }

    Title(label)
    Help(help)
    SideButton(current ?: say(EditorText.SOURCE_CHOOSE), { isOpen = true })
    if (isOpen) Picking(label, choices, { isOpen = false }, onPick)
}

@Composable
private fun OwnValues(food: Food, onSend: (JsonObject) -> Unit) = Folding(say(EditorText.OWN_TITLE)) {
    val lang = LocalLang.current
    var texts by rememberSaveable(food.nutritionOwn) {
        mutableStateOf(ownNutrients.associate { it.id to numberText(food.nutritionOwn[it.id], lang) })
    }
    val typed = remember(texts) { texts.mapValues { readTyped(it.value, nutrientRange) } }

    Help(say(EditorText.OWN_HELP))
    ownNutrients.chunked(2).forEach { pair ->
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            pair.forEach { nutrient ->
                Field(
                    "${nutrient.nameIn(lang)}, ${nutrient.unit}",
                    texts[nutrient.id].orEmpty(),
                    { text -> texts = texts + (nutrient.id to text) },
                    Modifier.weight(1f),
                    keys = KeyboardType.Decimal,
                    placeholder = numberText(food.nutrition[nutrient.id], lang).ifEmpty { null },
                    isWrong = typed[nutrient.id]?.isWrong == true,
                )
            }
        }
    }
    if (typed.values.any { it.isWrong }) Wrong(say(EditorText.NUMBER_INVALID))
    MainButton(
        say(EditorText.SAVE),
        { onSend(buildJsonObject { putJsonObject("nutrition") { typed.forEach { (id, it) -> put(id, it.value) } } }) },
        isEnabled = typed.values.none { it.isWrong },
    )
}

@Composable
private fun Source(food: Food, others: List<Food>, onSend: (JsonObject) -> Unit) {
    val site = LocalSite.current
    val lang = LocalLang.current
    val isCounted = food.nutritionSource != "not_counted"
    val byName = if (food.nutritionSource == "built_in") " (${say(EditorText.SOURCE_BY_NAME)})" else ""

    Title(say(EditorText.SOURCE_QUESTION))
    Text(
        "${say(EditorText.SOURCE_NOW)}: ${foodSourceText(food, lang)}$byName",
        style = MaterialTheme.typography.bodyMedium,
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        FilterChip(
            !isCounted,
            { onSend(buildJsonObject { put("not_counted", isCounted) }) },
            { Text(say(EditorText.SOURCE_NOT_COUNTED)) },
        )
        if (food.nutritionSource in linked) {
            QuietButton(say(EditorText.SOURCE_REMOVE), {
                onSend(
                    buildJsonObject {
                        put("nutrition_food_id", JsonNull)
                        put("base_food_id", JsonNull)
                        put("recipe_id", JsonNull)
                    },
                )
            })
        }
    }
    if (isCounted) {
        val recipes = remember(site) { site.page<Recipes>(ALL_RECIPES) }.watched().value?.recipes.orEmpty()

        Hits(food, onSend)
        Link(
            say(EditorText.SOURCE_BASE),
            say(EditorText.SOURCE_BASE_HELP),
            food.baseFood?.name,
            remember(others) { others.filter { it.id != food.id }.map { it.id to it.name } },
        ) { onSend(buildJsonObject { put("base_food_id", it) }) }
        Link(
            say(EditorText.SOURCE_RECIPE),
            say(EditorText.SOURCE_RECIPE_HELP),
            food.recipe?.title,
            remember(recipes) { recipes.map { it.id to it.title } },
        ) { onSend(buildJsonObject { put("recipe_id", it) }) }
        OwnValues(food, onSend)
    } else {
        Help(say(EditorText.SOURCE_NOT_COUNTED_HELP))
    }
}

@Composable
fun FoodSheet(id: String, others: List<Food>, onChanged: (Food) -> Unit, onClose: () -> Unit) = FromBelow(onClose) {
    val site = LocalSite.current
    val lang = LocalLang.current
    val page = remember(site, id) { site.page<Food>("/api/foods/$id") }
    val held = page.watched()
    val food = held.value ?: others.firstOrNull { it.id == id }
    val outlives = LocalContext.current.scope
    val doing = remember(outlives) { Doing(outlives) }
    val focus = LocalFocusManager.current

    fun send(patch: JsonObject) = doing.go {
        val answer = site.server.send<Food>("PATCH", "/api/foods/$id", patch)
        page.put(answer)
        onChanged(answer)
    }

    Column(
        Modifier
            .testTag("food_sheet")
            .verticalScroll(rememberScrollState())
            .imePadding()
            .navigationBarsPadding()
            .padding(start = 20.dp, end = 20.dp, bottom = 20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (food != null) {
            Heading(food.name)
            Failure(doing.failure ?: held.failure)
            Row(verticalAlignment = Alignment.CenterVertically) {
                NumberField(
                    "1 dl =",
                    "${food.name}, ${say(EditorText.WEIGHT_LABEL)}",
                    numberText(food.gPerDl, lang),
                    gramsPerDl,
                    EditorText.WEIGHT_INVALID,
                    { send(buildJsonObject { put("g_per_dl", it) }) },
                    Modifier.weight(1f).testTag("weight"),
                )
                if (food.gPerDlSource == "own") {
                    QuietButton(say(EditorText.WEIGHT_RESET), { send(buildJsonObject { put("g_per_dl", JsonNull) }) })
                }
            }
            NumberField(
                say(EditorText.PIECE_LABEL),
                "${food.name}, ${say(EditorText.PIECE_LABEL)}",
                numberText(food.gPerPiece, lang),
                gramsPerPiece,
                EditorText.NUMBER_INVALID,
                { send(buildJsonObject { put("g_per_piece", it) }) },
            )
            HorizontalDivider(color = colors.line)
            Allergens(food, ::send)
            HorizontalDivider(color = colors.line)
            Source(food, others, ::send)
        }
        MainButton(say(PhoneText.DONE), {
            focus.clearFocus()
            onClose()
        }, Modifier.fillMaxWidth().testTag("food_done"))
    }
}
