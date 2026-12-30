package io.github.fiddur.byggvir.core

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

@Serializable
data class StepDraft(
    val loaded: Int? = null,
    val summary: String = "",
    val ingredients: List<Int> = emptyList(),
    val buildsOn: List<Int> = emptyList(),
    val startsDuring: Int? = null,
    val alongside: Int? = null,
    val imageIds: List<String> = emptyList(),
)

@Serializable
data class RecipeDraft(
    val title: String = "",
    val description: String = "",
    val servings: String = "4",
    val servingsText: String = "",
    val finishedWeight: String = "",
    val prepMinutes: String = "",
    val cookMinutes: String = "",
    val sourceName: String = "",
    val sourceUrl: String = "",
    val sourceRelation: SourceRelation = SourceRelation.COPY,
    val ingredients: String = "",
    val steps: String = "",
    val stepRows: List<StepDraft> = emptyList(),
    val tags: String = "",
    val categories: List<String> = emptyList(),
    val isPublic: Boolean = true,
    val isDraft: Boolean = false,
) {
    val hasSource: Boolean get() = sourceName.isNotBlank() || sourceUrl.isNotBlank()
}

private val betweenSteps = Regex("\n$SPACE*\n")

fun linesOf(text: String): List<String> = text.split("\n").map(String::trim).filter(String::isNotEmpty)

fun blocksOf(text: String): List<String> = text.split(betweenSteps).map(String::trim).filter(String::isNotEmpty)

private fun moved(indexes: List<Int>, origins: List<Int?>): List<Int> =
    origins.mapIndexedNotNull { index, origin -> index.takeIf { origin != null && origin in indexes } }

private fun movedOne(index: Int?, origins: List<Int?>, isAllowed: (Int) -> Boolean): Int? =
    index?.let { moved(listOf(it), origins).firstOrNull(isAllowed) }

fun followIngredients(rows: List<StepDraft>, before: String, after: String): List<StepDraft> {
    val origins = carriedRows(linesOf(before), linesOf(after))

    return rows.map { it.copy(ingredients = moved(it.ingredients, origins)) }
}

fun followSteps(rows: List<StepDraft>, before: String, after: String): List<StepDraft> {
    val origins = carriedRows(blocksOf(before), blocksOf(after))

    return origins.mapIndexed { index, origin ->
        val row = origin?.let(rows::getOrNull) ?: return@mapIndexed StepDraft()
        row.copy(
            buildsOn = moved(row.buildsOn, origins).filter { it < index },
            startsDuring = movedOne(row.startsDuring, origins) { it < index },
            alongside = movedOne(row.alongside, origins) { it != index },
        )
    }
}

fun RecipeDraft.withIngredients(text: String): RecipeDraft =
    copy(ingredients = text, stepRows = followIngredients(stepRows, ingredients, text))

fun RecipeDraft.withSteps(text: String): RecipeDraft =
    copy(steps = text, stepRows = followSteps(stepRows, steps, text))

fun RecipeDraft.withStep(index: Int, change: (StepDraft) -> StepDraft): RecipeDraft =
    copy(stepRows = stepRows.mapIndexed { at, row -> if (at == index) change(row) else row })

fun RecipeDraft.correcting(line: String, corrected: String): RecipeDraft =
    withIngredients(ingredients.split("\n").joinToString("\n") { if (it.trim() == line) corrected else it })

val RecipeDraft.rows: List<GuessRow>
    get() = linesOf(ingredients).map { line -> parseIngredientLine(line).let { GuessRow(it.isHeader, it.food) } }

val RecipeDraft.hasOverview: Boolean
    get() = stepRows.any { it.summary.isNotEmpty() }

fun RecipeDraft.withOverview(): RecipeDraft {
    val guess = guessOverview(
        rows,
        blocksOf(steps).mapIndexed { index, text -> GuessStep(text, stepRows.getOrNull(index)?.ingredients.orEmpty()) },
    )

    return copy(
        stepRows = guess.mapIndexed { index, made ->
            (stepRows.getOrNull(index) ?: StepDraft()).copy(
                summary = made.summary.orEmpty(),
                ingredients = made.ingredients,
                buildsOn = made.buildsOn,
                startsDuring = made.startsDuring,
                alongside = made.alongside,
            )
        },
    )
}

fun RecipeDraft.withoutOverview(): RecipeDraft = copy(stepRows = stepRows.map { it.copy(summary = "") })

fun toggled(held: List<Int>, index: Int, on: Boolean): List<Int> =
    if (on) (held + index).distinct().sorted() else held - index

fun RecipeDraft.continuing(index: Int, source: Int, on: Boolean): RecipeDraft = copy(
    stepRows = stepRows.mapIndexed { at, row ->
        when {
            at == index -> row.copy(
                buildsOn = toggled(row.buildsOn, source, on),
                startsDuring = row.startsDuring.takeUnless { on && it == source },
            )

            on -> row.copy(buildsOn = toggled(row.buildsOn, source, false))

            else -> row
        }
    },
)

private fun leadsTo(rows: List<StepDraft>, from: Int, to: Int): Boolean =
    rows.getOrNull(to)?.buildsOn.orEmpty().any { it == from || (it < to && leadsTo(rows, from, it)) }

fun areRelated(rows: List<StepDraft>, one: Int, other: Int): Boolean =
    leadsTo(rows, one, other) || leadsTo(rows, other, one)

fun RecipeDraft.overview(): Overview? = overviewOf(
    rows.map { it.isHeader },
    stepRows.map { OverviewStep(it.summary, it.ingredients, it.buildsOn, it.startsDuring, it.alongside) },
)

fun Recipe.overview(): Overview? = overviewOf(
    ingredients.map { it.isHeader },
    steps.map { step ->
        OverviewStep(
            step.summary,
            ingredients.indices.filter { ingredients[it].id in step.ingredientIds },
            step.buildsOn.map { it - 1 },
            step.startsDuring?.let { it - 1 },
            step.alongside?.let { it - 1 },
        )
    },
)

private fun lineOf(row: Ingredient): String = if (row.isHeader) "# ${row.food ?: row.text}" else row.text

private fun stepDrafts(recipe: Recipe): List<StepDraft> {
    val firsts = mutableMapOf<Int, Int>()
    var from = 0
    recipe.steps.forEachIndexed { index, step ->
        firsts[index + 1] = from
        from += blocksOf(step.text).size
    }

    return recipe.steps.flatMapIndexed { index, step ->
        blocksOf(step.text).mapIndexed { part, _ ->
            if (part > 0) return@mapIndexed StepDraft()
            StepDraft(
                loaded = index,
                summary = step.summary.orEmpty(),
                ingredients = recipe.ingredients.indices.filter { recipe.ingredients[it].id in step.ingredientIds },
                buildsOn = step.buildsOn.mapNotNull(firsts::get),
                startsDuring = step.startsDuring?.let(firsts::get),
                alongside = step.alongside?.let(firsts::get),
                imageIds = step.imageIds,
            )
        }
    }
}

fun writtenNumber(value: Double?): String = value?.let { plain(it.toBigDecimal()) }.orEmpty()

fun draftOf(recipe: Recipe): RecipeDraft = RecipeDraft(
    title = recipe.title,
    description = recipe.description,
    servings = writtenNumber(recipe.servings),
    servingsText = recipe.servingsText.orEmpty(),
    finishedWeight = writtenNumber(recipe.finishedWeightG),
    prepMinutes = recipe.prepMinutes?.toString().orEmpty(),
    cookMinutes = recipe.cookMinutes?.toString().orEmpty(),
    sourceName = recipe.sourceName.orEmpty(),
    sourceUrl = recipe.sourceUrl.orEmpty(),
    sourceRelation = recipe.sourceRelation ?: SourceRelation.COPY,
    ingredients = recipe.ingredients.joinToString("\n", transform = ::lineOf),
    steps = recipe.steps.joinToString("\n\n") { it.text },
    stepRows = stepDrafts(recipe),
    tags = recipe.tags.joinToString(", ") { it.name },
    categories = recipe.categories.map { it.name },
    isPublic = recipe.isPublic,
    isDraft = recipe.isDraft,
)

fun readNumber(text: String): Double? = text.trim().replace(',', '.').toDoubleOrNull()?.takeIf(Double::isFinite)

private fun JsonObjectBuilder.number(name: String, text: String) =
    put(name, readNumber(text).let { if (it == null) JsonNull else JsonPrimitive(tidyNumber(it)) })

private fun tidyNumber(value: Double): Number =
    if (value == Math.floor(value) && value < Int.MAX_VALUE) value.toInt() else value

private fun written(text: String): String? = text.trim().ifEmpty { null }

private fun JsonObjectBuilder.kept(row: Ingredient) {
    put("id", row.id)
    put("text", row.text)
    put("amount", row.amount)
    put("amount_max", row.amountMax)
    put("unit", row.unit)
    put("food", row.food)
    put("note", row.note)
    put("is_header", row.isHeader)
    put("base_ingredient_id", row.baseIngredientId)
    put("sub_recipe_id", row.subRecipeId)
}

fun ingredientRows(text: String, loaded: List<Ingredient>): List<JsonObject> {
    val free = loaded.toMutableList()

    return linesOf(text).map { line ->
        val kept = free.firstOrNull { lineOf(it) == line }?.also(free::remove)
        buildJsonObject { if (kept == null) put("text", line) else kept(kept) }
    }
}

private fun JsonObjectBuilder.numbers(name: String, indexes: List<Int>) =
    putJsonArray(name) { indexes.forEach { add(it + 1) } }

fun inputOf(draft: RecipeDraft, loaded: Recipe?): JsonObject = buildJsonObject {
    put("title", draft.title.trim())
    put("description", draft.description.trim())
    number("servings", draft.servings)
    put("servings_text", written(draft.servingsText))
    number("finished_weight_g", draft.finishedWeight)
    number("prep_minutes", draft.prepMinutes)
    number("cook_minutes", draft.cookMinutes)
    put("source_name", written(draft.sourceName))
    put("source_url", written(draft.sourceUrl))
    put("source_relation", if (draft.hasSource) draft.sourceRelation.name.lowercase() else null)
    put("is_public", draft.isPublic)
    put("is_draft", draft.isDraft)
    putJsonArray("categories") { draft.categories.forEach { add(it) } }
    putJsonArray("tags") { draft.tags.split(",").map(String::trim).filter(String::isNotEmpty).forEach { add(it) } }
    putJsonArray("ingredients") { ingredientRows(draft.ingredients, loaded?.ingredients.orEmpty()).forEach { add(it) } }
    putJsonArray("steps") {
        blocksOf(draft.steps).forEachIndexed { index, text ->
            val row = draft.stepRows.getOrNull(index) ?: StepDraft()
            val kept = row.loaded?.let { loaded?.steps?.getOrNull(it) }
            addJsonObject {
                put("text", text)
                if (kept != null) {
                    put("id", kept.id)
                    put("minutes", kept.minutes)
                    put("base_step_id", kept.baseStepId)
                }
                put("summary", written(row.summary))
                numbers("ingredient_numbers", row.ingredients)
                numbers("builds_on", row.buildsOn)
                put("starts_during", row.startsDuring?.let { it + 1 })
                put("alongside", row.alongside?.let { it + 1 })
                putJsonArray("image_ids") { row.imageIds.forEach { add(it) } }
            }
        }
    }
}
