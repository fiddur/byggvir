package io.github.fiddur.byggvir.core

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.roundToInt

private const val NBSP = '\u00a0'
private const val SMALL_SHARE = 0.01

data class Nutrient(val id: String, val unit: String, val sv: String, val en: String, val dailyReference: Double?) {
    fun nameIn(lang: Lang): String = if (lang == Lang.SV) sv else en
}

fun labelAmount(value: Double, lang: Lang): String {
    val digits = if (value >= 10) 0 else if (value >= 1) 1 else 2
    val symbols = DecimalFormatSymbols(Locale.ROOT).apply {
        decimalSeparator = if (lang == Lang.SV) ',' else '.'
        groupingSeparator = if (lang == Lang.SV) NBSP else ','
    }
    val format = DecimalFormat(if (value >= 10_000) "#,##0" else "0", symbols).apply {
        minimumFractionDigits = 0
        maximumFractionDigits = digits
    }

    return format.format(BigDecimal(value.toString()).setScale(digits, RoundingMode.HALF_UP))
}

private val labelRows = listOf(
    "fat" to false,
    "saturated_fat" to true,
    "monounsaturated_fat" to true,
    "polyunsaturated_fat" to true,
    "carbohydrate" to false,
    "sugars" to true,
    "fibre" to false,
    "protein" to false,
    "salt" to false,
)

private val byId = nutrients.associateBy { it.id }

data class LabelRow(val name: String, val isPart: Boolean, val perHundred: String, val perPortion: String?)

data class MicroRow(val name: String, val amount: String, val share: String)

data class NutritionLabel(
    val summary: String,
    val isPartial: Boolean,
    val without: List<String>,
    val portionHeading: SiteText?,
    val microHeading: SiteText,
    val rows: List<LabelRow>,
    val micros: List<MicroRow>,
    val small: List<String>,
    val basis: String,
)

data class NutritionGaps(val noValues: List<String>, val noWeight: List<String>)

fun gapsIn(held: RecipeNutrition): NutritionGaps {
    fun named(reason: String) = held.missing.filter { it.reason == reason }.map { it.name }.distinct()

    return NutritionGaps(named("no_values"), named("no_weight"))
}

fun nutritionLabel(recipe: Recipe, lang: Lang): NutritionLabel? {
    val held = recipe.nutrition?.takeIf { it.state != NutritionState.INCOMPLETE } ?: return null
    val pieces = recipe.servingsText?.trim()?.lowercase() == "st"
    val without = held.missing.map { it.name }.distinct()
    val values = held.perPortion ?: held.perHundred
    val partial = held.state == NutritionState.AT_LEAST
    fun least(id: String) = if (id in held.atLeast) "${SiteText.NUTRITION_AT_LEAST.inLang(lang)} " else ""
    fun grams(from: Map<String, Double>, id: String) =
        from[id]?.let { "${least(id)}${labelAmount(it, lang)}${NBSP}g" } ?: "–"
    fun energy(from: Map<String, Double>): String {
        val kcal = from["energy_kcal"] ?: 0.0

        return "${labelAmount(from["energy_kj"] ?: (kcal * 4.184), lang)}${NBSP}kJ$NBSP/ ${labelAmount(kcal, lang)}${NBSP}kcal"
    }
    val portion = held.perPortion
    val rows = listOf(
        LabelRow(byId.getValue("energy_kcal").nameIn(lang), false, energy(held.perHundred), portion?.let(::energy)),
    ) + labelRows.map { (id, isPart) ->
        val name = byId.getValue(id).nameIn(lang)
        LabelRow(
            if (isPart) "${SiteText.OF_WHICH.inLang(lang)} ${name.lowercase()}" else name,
            isPart,
            grams(held.perHundred, id),
            portion?.let { grams(it, id) },
        )
    }
    val shares = nutrients.mapNotNull { entry ->
        val value = values[entry.id]
        if (entry.dailyReference == null || value == null) null else Triple(entry, value, value / entry.dailyReference)
    }
    val (listed, small) = shares.partition { it.third >= SMALL_SHARE }
    val heading = when {
        portion == null -> SiteText.NUTRITION_FOR_100
        pieces -> SiteText.NUTRITION_FOR_PIECE
        else -> SiteText.NUTRITION_FOR_PORTION
    }
    val lacking = if (without.size > 3) {
        SiteText.NUTRITION_PARTIAL_SOME.inLang(lang)
    } else {
        "${without.joinToString(", ")} ${SiteText.NUTRITION_PARTIAL_LACKS.inLang(lang)}"
    }
    fun part(id: String, unit: String) = "${labelAmount(values[id] ?: 0.0, lang)} $unit"
    val facts = listOf(
        part("energy_kcal", "kcal"),
        part("fat", SiteText.NUTRITION_FAT.inLang(lang)),
        part("protein", SiteText.NUTRITION_PROTEIN.inLang(lang)),
        part("carbohydrate", SiteText.NUTRITION_CARBOHYDRATE.inLang(lang)),
    ).joinToString(" · ")
    val marked = if (partial) " (${SiteText.NUTRITION_PARTIAL.inLang(lang)}, $lacking)" else ""
    val atLeast = if (partial) "${SiteText.NUTRITION_AT_LEAST.inLang(lang)} " else ""
    val basis = if (held.weightBasis == "finished") {
        SiteText.NUTRITION_BASIS_FINISHED
    } else {
        SiteText.NUTRITION_BASIS_INGREDIENTS
    }
    val portionHeading = if (pieces) SiteText.PER_PIECE else SiteText.PER_PORTION

    return NutritionLabel(
        summary = "${heading.inLang(lang)}$marked: $atLeast$facts",
        isPartial = partial,
        without = without,
        portionHeading = portionHeading.takeIf { portion != null },
        microHeading = if (portion == null) SiteText.PER_100_G else portionHeading,
        rows = rows,
        micros = listed.map { (entry, value, share) ->
            MicroRow(
                entry.nameIn(lang),
                "${least(entry.id)}${labelAmount(value, lang)}$NBSP${entry.unit}",
                "${(share * 100).roundToInt()}$NBSP%",
            )
        },
        small = if (listed.isEmpty()) emptyList() else small.map { it.first.nameIn(lang) },
        basis = "${basis.inLang(lang)}, ${labelAmount(held.weightG.roundToInt().toDouble(), lang)} g.",
    )
}
