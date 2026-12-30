package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Food
import io.github.fiddur.byggvir.core.FoodView
import io.github.fiddur.byggvir.core.Foods
import io.github.fiddur.byggvir.core.Recipe
import io.github.fiddur.byggvir.core.allergensText
import io.github.fiddur.byggvir.core.foodSourceText
import io.github.fiddur.byggvir.core.foodsIn
import io.github.fiddur.byggvir.core.numberText
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Composable
private fun FoodRow(food: Food, onUse: (String) -> Unit, onOpen: () -> Unit) = Column(
    Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(vertical = 12.dp).testTag("food"),
    verticalArrangement = Arrangement.spacedBy(2.dp),
) {
    val lang = LocalLang.current
    val suggestion = food.nutritionSuggestions.firstOrNull()?.takeIf { food.nutritionSource == null }
    @Composable
    fun Fact(name: EditorText, text: String, isMissing: Boolean) = Text(
        "${say(name)}: $text",
        color = if (isMissing) colors.error else colors.quiet,
        style = MaterialTheme.typography.bodyMedium,
    )

    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(food.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        Text(
            food.gPerDl?.let { "1 dl = ${numberText(it, lang)} g" } ?: "1 dl = ?",
            color = if (food.gPerDl == null) colors.error else colors.quiet,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
    val count = "${food.recipeCount} ${say(if (food.recipeCount == 1) EditorText.RECIPE_ONE else EditorText.RECIPE_MANY)}"
    Help(count + if (food.gPerDlSource == "own") " · ${say(EditorText.WEIGHT_OWN)}" else "")
    Fact(EditorText.ALLERGENS_EDIT, allergensText(food, lang), food.allergensSource == null)
    Fact(EditorText.NUTRITION_EDIT, foodSourceText(food, lang), food.nutritionSource == null)
    if (suggestion != null) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val energy = suggestion.energyKcal?.let { " · ${numberText(it, lang)} kcal" }.orEmpty()
            Help("${say(EditorText.SOURCE_SUGGESTION)}: ${suggestion.name}$energy", Modifier.weight(1f))
            SideButton(say(EditorText.SOURCE_USE), { onUse(suggestion.id) })
        }
    }
}

@Composable
fun FoodsScreen(route: FoodsRoute) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val page = remember(site) { site.page<Foods>("/api/foods") }
    val doing = rememberDoing()
    var recipeId by rememberSaveable { mutableStateOf(route.recipe) }
    var view by rememberSaveable { mutableStateOf(FoodView.entries.firstOrNull { it.code == route.view } ?: FoodView.ALL) }
    var wanted by rememberSaveable { mutableStateOf("") }
    var kept by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val recipe = recipeId?.let { id -> remember(site, id) { site.page<Recipe>("/api/recipes/$id") }.watched().value }

    fun changed(food: Food) {
        kept = kept + food.id
        page.change { held -> Foods(held.foods.map { if (it.id == food.id) food else it }) }
        site.changed("/api/recipes/", "/r/")
    }

    fun use(food: Food, hit: String) = doing.go {
        changed(site.server.send("PATCH", "/api/foods/${food.id}", buildJsonObject { put("nutrition_food_id", hit) }))
    }

    Frame(say(EditorText.FOODS_TITLE), going::back) { padding ->
        Fresh(page, Modifier.padding(top = padding.calculateTopPadding())) { held ->
            val listed = remember(held, recipeId, recipe) {
                val names = recipe?.let(::foodsIn)
                when {
                    recipeId == null -> held.foods
                    names == null -> emptyList()
                    else -> held.foods.filter { it.name.lowercase() in names }
                }
            }
            val counts = remember(listed) { FoodView.entries.associateWith { listed.count(it.holds) } }
            val shown = remember(listed, view, wanted, kept) {
                val part = wanted.trim().lowercase()
                listed.filter { (view.holds(it) || it.id in kept) && part in it.name.lowercase() }
            }
            Column(Modifier.fillMaxSize()) {
                LazyColumn(Modifier.testTag("foods"), contentPadding = belowBar(padding)) {
                    item("top") {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Help(say(EditorText.FOODS_HELP))
                            if (recipe != null) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("${say(EditorText.FOODS_IN)} ${recipe.title}", Modifier.weight(1f))
                                    QuietButton(say(EditorText.FOODS_SHOW_ALL), {
                                        recipeId = null
                                        kept = emptyList()
                                    })
                                }
                            }
                            Field(
                                say(EditorText.FOODS_FILTER),
                                wanted,
                                { wanted = it },
                                Modifier.testTag("food_search"),
                                onDone = {},
                            )
                            Row(
                                Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                FoodView.entries.forEach { choice ->
                                    FilterChip(view == choice, {
                                        view = choice
                                        kept = emptyList()
                                    }, { Text("${say(choice.text)} (${counts[choice]})") })
                                }
                            }
                            Failure(doing.failure)
                            if (shown.isEmpty()) Help(say(EditorText.FOODS_NONE))
                        }
                    }
                    items(shown, key = { it.id }) { food ->
                        Column(Modifier.animateItem()) {
                            FoodRow(food, { use(food, it) }) { open = food.id }
                            HorizontalDivider(color = colors.line)
                        }
                    }
                }
            }
            LaunchedEffect(held) { if (open != null && held.foods.none { it.id == open }) open = null }
            open?.let { id -> FoodSheet(id, held.foods, ::changed) { open = null } }
        }
    }
}
