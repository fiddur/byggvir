package io.github.fiddur.byggvir.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Quantity(val amount: Double, val unit: String? = null)

@Serializable
enum class AtHome {
    @SerialName("missing")
    MISSING,

    @SerialName("short")
    SHORT,

    @SerialName("some")
    SOME,

    @SerialName("enough")
    ENOUGH,

    @SerialName("always")
    ALWAYS,
}

@Serializable
data class ShoppingRow(
    val ingredientId: String,
    val name: String,
    val state: AtHome? = null,
    val atHome: List<Quantity> = emptyList(),
    val places: List<String> = emptyList(),
    val toAdd: Quantity? = null,
    val thingId: String? = null,
)

fun batchesFor(servings: Double, base: Double?): Double = servings / (if (base == null || base == 0.0) 1.0 else base)

private fun tidy(amount: Double): Double = fixed(amount, 6).toDouble()

fun shoppingName(row: Ingredient): String? =
    if (row.isHeader) null else (row.food?.trim()?.ifEmpty { null } ?: row.text).trim().take(200).trim().ifEmpty { null }

fun wholeAmount(row: Ingredient, batches: Double): Quantity? =
    (row.amountMax ?: row.amount)?.let { Quantity(tidy(it * batches), row.unit?.trim()?.ifEmpty { null }) }

val ShoppingRow.startsOnList: Boolean
    get() = state == null || state == AtHome.MISSING || state == AtHome.SHORT

fun quantityText(quantity: Quantity, lang: Lang): String {
    val known = quantity.unit?.let { unitById(it) ?: unitByAlias(it) }
    val label = if (known == null) quantity.unit.orEmpty() else unitLabel(known.id, lang)
    val number = formatAmount(quantity.amount, known?.id ?: quantity.unit, lang)

    return if (label.isEmpty()) number else "$number $label"
}

private class HomeWords(
    val missing: String,
    val short: String,
    val notEnough: String,
    val some: String,
    val enough: String,
    val always: String,
    val home: String,
)

private val homeWords = mapOf(
    Lang.SV to HomeWords(
        missing = "Finns inte hemma",
        short = "fattas",
        notEnough = "Räcker inte",
        some = "Finns hemma, oklart hur mycket",
        enough = "Räcker",
        always = "Finns alltid hemma",
        home = "hemma",
    ),
    Lang.EN to HomeWords(
        missing = "Not at home",
        short = "short",
        notEnough = "Not enough",
        some = "At home, but not how much",
        enough = "Enough",
        always = "Always at home",
        home = "at home",
    ),
)

fun atHomeText(row: ShoppingRow, lang: Lang): String {
    val words = homeWords.getValue(lang)
    val home = row.atHome.joinToString(" + ") { quantityText(it, lang) }.let { if (it.isEmpty()) "" else "$it ${words.home}" }
    val parts = when (row.state) {
        null -> return ""
        AtHome.MISSING -> listOf(words.missing)
        AtHome.SHORT -> listOf(row.toAdd?.let { "${quantityText(it, lang)} ${words.short}" } ?: words.notEnough, home)
        AtHome.SOME -> listOf(home.ifEmpty { words.some })
        AtHome.ENOUGH -> listOf(words.enough, home)
        AtHome.ALWAYS -> listOf(words.always)
    }
    val text = parts.filter(String::isNotEmpty).joinToString(", ")

    return if (row.places.isEmpty()) text else "$text (${row.places.joinToString(", ")})"
}
