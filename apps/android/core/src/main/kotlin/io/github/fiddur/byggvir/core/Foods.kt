package io.github.fiddur.byggvir.core

import java.math.BigDecimal
import java.math.RoundingMode

private val typedUnit = Regex("$SPACE*(?:g|kcal)$", RegexOption.IGNORE_CASE)

val gramsPerDl = 1.0..2500.0
val gramsPerPiece = 0.1..20_000.0
val nutrientRange = 0.0..100_000.0

private val ownIds = setOf("energy_kcal", "fat", "saturated_fat", "carbohydrate", "sugars", "fibre", "protein", "salt")

val ownNutrients: List<Nutrient> = nutrients.filter { it.id in ownIds }

data class Typed(val value: Double?, val isWrong: Boolean = false)

fun readTyped(text: String, range: ClosedFloatingPointRange<Double>): Typed {
    val typed = text.trim().replace(typedUnit, "").replace(',', '.')
    if (typed.isEmpty()) return Typed(null)
    val value = typed.toDoubleOrNull()?.takeIf { it in range }

    return Typed(value, isWrong = value == null)
}

fun numberText(value: Double?, lang: Lang): String {
    if (value == null) return ""
    val rounded = plain(BigDecimal(value.toString()).setScale(2, RoundingMode.HALF_UP))

    return if (lang == Lang.SV) rounded.replace('.', ',') else rounded
}

enum class FoodView(val text: EditorText, val code: String, val holds: (Food) -> Boolean) {
    ALL(EditorText.FOODS_ALL, "all", { true }),
    MISSING(EditorText.FOODS_MISSING, "missing", { it.gPerDlSource == null }),
    UNCHECKED(EditorText.FOODS_UNCHECKED, "unchecked", { it.allergensSource == null }),
    NO_NUTRITION(EditorText.FOODS_NO_NUTRITION, "no_nutrition", { it.nutritionSource == null }),
    OWN(EditorText.FOODS_OWN, "own", { it.gPerDlSource == "own" || it.allergensSource == "own" }),
}

fun foodSourceText(food: Food, lang: Lang): String {
    val energy = food.energyKcal?.let { " · ${numberText(it, lang)} kcal" }.orEmpty()

    return when (food.nutritionSource) {
        "not_counted" -> EditorText.NUTRITION_NOT_COUNTED.inLang(lang)
        "base_food" -> "${EditorText.NUTRITION_BUILDS_ON.inLang(lang)} ${food.baseFood?.name.orEmpty()}$energy"
        "recipe" -> "${EditorText.NUTRITION_MADE_WITH.inLang(lang)} ${food.recipe?.title.orEmpty()}$energy"
        "own" -> "${EditorText.NUTRITION_OWN_ONLY.inLang(lang)}$energy"
        else -> food.nutritionFood?.let { "${it.name}$energy" } ?: EditorText.NUTRITION_MISSING.inLang(lang)
    }
}

fun allergensText(food: Food, lang: Lang): String = (
    food.allergens.map { it.nameIn(lang) } +
        listOfNotNull(EditorText.ALLERGENS_UNCHECKED.inLang(lang).takeIf { food.allergensSource == null })
    ).joinToString().ifEmpty { EditorText.ALLERGENS_NONE.inLang(lang) }

fun foodsIn(recipe: Recipe): Set<String> =
    recipe.ingredients.filterNot(Ingredient::isHeader).mapNotNull { it.food?.lowercase() }.toSet()

fun lineAt(text: String, position: Int): String =
    (text.substring(0, position).substringAfterLast('\n') + text.substring(position).substringBefore('\n')).trim()

fun hintsLeft(check: IngredientCheck, written: Set<String>, writing: String?): List<IngredientHint> =
    check.hints.filter { it.text in written && it.text != writing }

fun onePerFood(hints: List<IngredientHint>): List<IngredientHint> = hints.associateBy { it.food.lowercase() }.values.toList()

fun statusText(check: NutritionCheck, lang: Lang): String? {
    val held = check.nutrition ?: return null
    if (held.state == NutritionState.INCOMPLETE) return EditorText.STATUS_INCOMPLETE.inLang(lang)
    val values = held.perPortion ?: held.perHundred
    val per = if (held.perPortion == null) EditorText.PER_100_G else EditorText.PER_PORTION
    val state = if (held.state == NutritionState.AT_LEAST) EditorText.STATUS_AT_LEAST else EditorText.STATUS_COMPLETE
    val energy = numberText(Math.round(values["energy_kcal"] ?: 0.0).toDouble(), lang)

    return "${state.inLang(lang)} $energy kcal ${per.inLang(lang)}."
}
