package io.github.fiddur.byggvir.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.floor

@Serializable
enum class Lang(val code: String) {
    @SerialName("sv")
    SV("sv"),

    @SerialName("en")
    EN("en"),
}

enum class UnitKind { VOLUME, WEIGHT, COUNT }

data class UnitDef(
    val id: String,
    val kind: UnitKind,
    val base: Double,
    val sv: String,
    val en: String,
    val aliases: List<String>,
    val fractions: Boolean,
)

private fun unit(
    id: String,
    kind: UnitKind,
    base: Double,
    sv: String,
    en: String,
    aliases: List<String>,
    fractions: Boolean = false,
) = UnitDef(id, kind, base, sv, en, aliases, fractions)

val units: List<UnitDef> = listOf(
    unit("krm", UnitKind.VOLUME, 1.0, "krm", "ml", listOf("krm", "kryddmått"), true),
    unit("tsk", UnitKind.VOLUME, 5.0, "tsk", "tsp", listOf("tsk", "tesked", "teskedar"), true),
    unit("msk", UnitKind.VOLUME, 15.0, "msk", "tbsp", listOf("msk", "matsked", "matskedar"), true),
    unit("ml", UnitKind.VOLUME, 1.0, "ml", "ml", listOf("ml", "milliliter")),
    unit("cl", UnitKind.VOLUME, 10.0, "cl", "cl", listOf("cl", "centiliter")),
    unit("dl", UnitKind.VOLUME, 100.0, "dl", "dl", listOf("dl", "deciliter"), true),
    unit("l", UnitKind.VOLUME, 1000.0, "l", "l", listOf("l", "liter", "litre", "liters", "litres"), true),
    unit("tsp", UnitKind.VOLUME, 4.93, "tsp", "tsp", listOf("tsp", "teaspoon", "teaspoons"), true),
    unit("tbsp", UnitKind.VOLUME, 14.79, "tbsp", "tbsp", listOf("tbsp", "tbs", "tablespoon", "tablespoons"), true),
    unit("cup", UnitKind.VOLUME, 236.6, "cup", "cup", listOf("cup", "cups"), true),
    unit("floz", UnitKind.VOLUME, 29.57, "fl oz", "fl oz", listOf("floz", "fl oz", "fluid ounce", "fluid ounces")),
    unit("g", UnitKind.WEIGHT, 1.0, "g", "g", listOf("g", "gram", "grams", "gr")),
    unit("hg", UnitKind.WEIGHT, 100.0, "hg", "hg", listOf("hg", "hekto")),
    unit("kg", UnitKind.WEIGHT, 1000.0, "kg", "kg", listOf("kg", "kilo", "kilogram", "kilograms")),
    unit("oz", UnitKind.WEIGHT, 28.35, "oz", "oz", listOf("oz", "ounce", "ounces")),
    unit("lb", UnitKind.WEIGHT, 453.6, "lb", "lb", listOf("lb", "lbs", "pound", "pounds")),
    unit("st", UnitKind.COUNT, 1.0, "st", "pcs", listOf("st", "styck", "stycken", "pc", "pcs", "piece", "pieces")),
    unit("nypa", UnitKind.COUNT, 1.0, "nypa", "pinch", listOf("nypa", "nypor", "pinch", "pinches")),
    unit("klyfta", UnitKind.COUNT, 1.0, "klyfta", "clove", listOf("klyfta", "klyftor", "clove", "cloves")),
    unit("burk", UnitKind.COUNT, 1.0, "burk", "can", listOf("burk", "burkar", "can", "cans", "tin", "tins")),
    unit(
        "paket",
        UnitKind.COUNT,
        1.0,
        "paket",
        "packet",
        listOf("paket", "pkt", "förp", "förpackning", "packet", "packets"),
    ),
    unit("knippe", UnitKind.COUNT, 1.0, "knippe", "bunch", listOf("knippe", "knippa", "bunch", "bunches")),
    unit("skiva", UnitKind.COUNT, 1.0, "skiva", "slice", listOf("skiva", "skivor", "slice", "slices")),
    unit("sats", UnitKind.COUNT, 1.0, "sats", "batch", listOf("sats", "satser", "batch", "batches")),
    unit("portion", UnitKind.COUNT, 1.0, "port", "serving", listOf("portion", "portioner", "serving", "servings")),
)

private val byAlias = units.flatMap { def -> def.aliases.map { it to def } }.toMap()
private val byId = units.associateBy { it.id }

fun unitById(id: String?): UnitDef? = id?.let(byId::get)

fun unitByAlias(word: String): UnitDef? = byAlias[word.lowercase().removeSuffix(".")]

fun unitLabel(id: String?, lang: Lang): String =
    unitById(id)?.let { if (lang == Lang.SV) it.sv else it.en } ?: id ?: ""

private val glyphs = mapOf(
    '½' to 1.0 / 2,
    '⅓' to 1.0 / 3,
    '⅔' to 2.0 / 3,
    '¼' to 1.0 / 4,
    '¾' to 3.0 / 4,
    '⅛' to 1.0 / 8,
)

internal const val SPACE = "[\\s\\u00a0\\u2007\\u2009\\u202f]"

private const val WORD = "[^\\s\\u00a0\\u2007\\u2009\\u202f]+"

internal const val NUMBER =
    "(?:\\d+/\\d+|\\d+(?:[.,]\\d+)?(?:$SPACE+\\d+/\\d+|$SPACE*[½⅓⅔¼¾⅛])?|[½⅓⅔¼¾⅛])"

private val AMOUNT = Regex(
    "^(?:ca\\.?$SPACE+|about$SPACE+)?($NUMBER)(?:$SPACE*(?:-|–|—|to|till)$SPACE*($NUMBER))?$SPACE*",
    RegexOption.IGNORE_CASE,
)

private val SPACES = Regex("$SPACE+")

private val plainNumber = Regex("[+-]?(?:\\d+\\.?\\d*|\\.\\d+)")

private fun number(text: String): Double? =
    if (text.isEmpty()) 0.0 else text.takeIf(plainNumber::matches)?.toDouble()

private fun fraction(text: String): Double? {
    val parts = text.split("/").map(::number)
    val over = parts.getOrNull(0)
    val under = parts.getOrNull(1)

    return if (over == null || under == null || under == 0.0) null else over / under
}

private fun sumOf(parts: List<Double?>): Double? =
    if (parts.any { it == null }) null else parts.filterNotNull().sum()

fun parseNumber(text: String): Double? {
    val trimmed = text.trim()
    val glyph = trimmed.firstOrNull { it in glyphs }

    return when {
        glyph != null -> number(trimmed.replaceFirst(glyph.toString(), "").trim().replace(',', '.'))
            ?.plus(glyphs.getValue(glyph))

        SPACES.containsMatchIn(trimmed) ->
            sumOf(trimmed.split(SPACES).map { if ("/" in it) fraction(it) else number(it) })

        "/" in trimmed -> fraction(trimmed)

        else -> number(trimmed.replaceFirst(',', '.'))
    }?.takeIf(Double::isFinite)
}

data class ParsedIngredient(
    val isHeader: Boolean,
    val amount: Double? = null,
    val amountMax: Double? = null,
    val unit: String? = null,
    val food: String? = null,
    val note: String? = null,
)

private val noteStart = Regex(",|$SPACE\\(")
private val bracketed = Regex("^$SPACE*\\((.*)\\)$SPACE*$")
private val twoWords = Regex("^($WORD$SPACE+$WORD)$SPACE*(.*)$")
private val oneWord = Regex("^($WORD)$SPACE+(.*)$")
private val hashes = Regex("^#+$SPACE*")
private val commaFirst = Regex("^,$SPACE*")

private fun String.orNull(): String? = ifEmpty { null }

private fun splitNote(rest: String): Pair<String?, String?> {
    val at = noteStart.find(rest)?.range?.first ?: return rest.orNull() to null
    val note = rest.substring(at).replace(commaFirst, "").replace(bracketed, "$1").trim()

    return rest.substring(0, at).trim().orNull() to note.orNull()
}

private fun unitIn(rest: String, words: Regex): Pair<UnitDef, String>? {
    val (word, after) = words.find(rest)?.destructured ?: return null

    return unitByAlias(word)?.let { it to after }
}

private fun MatchResult.group(at: Int): String? = groups[at]?.value

fun parseIngredientLine(line: String): ParsedIngredient {
    val text = line.trim()
    if (text.startsWith("#")) return ParsedIngredient(isHeader = true, food = text.replace(hashes, ""))
    if (text.endsWith(":") && text.none { it in '0'..'9' }) {
        return ParsedIngredient(isHeader = true, food = text.dropLast(1).trim())
    }

    val amounts = AMOUNT.find(text)
    val amount = amounts?.group(1)?.let(::parseNumber)
    if (amounts == null || amount == null) {
        val (food, note) = splitNote(text)

        return ParsedIngredient(isHeader = false, food = food, note = note)
    }

    val rest = text.substring(amounts.value.length)
    val found = unitIn(rest, twoWords) ?: unitIn(rest, oneWord)
    val (food, note) = splitNote(found?.second ?: rest)

    return ParsedIngredient(
        isHeader = false,
        amount = amount,
        amountMax = amounts.group(2)?.let(::parseNumber),
        unit = found?.first?.id,
        food = food,
        note = note,
    )
}

interface AmountParts {
    val amount: Double?
    val amountMax: Double?
    val unit: String?
}

data class Parts(override val amount: Double?, override val amountMax: Double?, override val unit: String?) :
    AmountParts

data class ReadAmount(val parts: Parts, val about: Boolean)

private val aboutWord = Regex("^(?:ca|about)", RegexOption.IGNORE_CASE)

fun parseAmount(text: String): ReadAmount? {
    val trimmed = text.trim()
    val match = AMOUNT.find(trimmed) ?: return null
    val amount = match.group(1)?.let(::parseNumber) ?: return null
    val def = unitByAlias(trimmed.substring(match.value.length)) ?: return null

    return ReadAmount(
        Parts(amount, match.group(2)?.let(::parseNumber), def.id),
        aboutWord.containsMatchIn(match.value),
    )
}

private val shown = listOf(
    1.0 / 8 to "⅛",
    1.0 / 4 to "¼",
    1.0 / 3 to "⅓",
    1.0 / 2 to "½",
    2.0 / 3 to "⅔",
    3.0 / 4 to "¾",
)

internal fun plain(value: BigDecimal): String =
    if (value.signum() == 0) "0" else value.stripTrailingZeros().toPlainString()

internal fun fixed(value: Double, digits: Int): String =
    plain(BigDecimal(value).setScale(digits, RoundingMode.HALF_UP))

internal fun inLang(number: String, lang: Lang): String = if (lang == Lang.SV) number.replace('.', ',') else number

private fun decimal(value: Double, lang: Lang): String =
    inLang(fixed(value, if (value >= 100) 0 else if (value >= 10) 1 else 2), lang)

private fun mixed(whole: Long, glyph: String): String = if (whole == 0L) glyph else "$whole$glyph"

private fun asFraction(value: Double): String? {
    val whole = floor(value + 1e-9)
    val part = value - whole
    val count = whole.toLong()
    if (part < 0.04) return if (count == 0L) null else "$count"
    if (part > 0.96) return "${count + 1}"

    return shown.firstOrNull { (size) -> abs(size - part) < 0.035 }?.let { mixed(count, it.second) }
}

fun formatFraction(value: Double): String? {
    val whole = floor(value + 1e-6)
    val part = value - whole
    if (abs(part) < 1e-6) return "${whole.toLong()}"

    return shown.firstOrNull { (size) -> abs(size - part) < 1e-6 }?.let { mixed(whole.toLong(), it.second) }
}

fun formatAmount(value: Double, unitId: String?, lang: Lang): String {
    val fractions = unitById(unitId)?.fractions ?: (value < 20)

    return (if (fractions) asFraction(value) else null) ?: decimal(value, lang)
}

fun formatQuantity(parts: AmountParts, factor: Double, lang: Lang): String {
    val low = formatAmount((parts.amount ?: return "") * factor, parts.unit, lang)
    val range = parts.amountMax?.let { "$low–${formatAmount(it * factor, parts.unit, lang)}" } ?: low
    val label = unitLabel(parts.unit, lang)

    return if (label.isEmpty()) range else "$range $label"
}

private val measureWords = units.filter { it.kind != UnitKind.COUNT }.flatMap { it.aliases }
    .sortedByDescending { it.length }.joinToString("|")

private val MEASURE = Regex(
    "(?<![\\p{L}\\d.,/]|\\d$SPACE|(?:^|[^\\p{L}])(?:à|á|a|per|varje|each)$SPACE{1,4})" +
        "($NUMBER)(?:($SPACE*(?:-|–|—|to|till)$SPACE*)($NUMBER))?($SPACE*)($measureWords)" +
        "(?![\\p{L}\\d/]|-\\p{L}|\\.?$SPACE*(?:/|per|vardera|styck|st|each)(?!\\p{L}))",
    RegexOption.IGNORE_CASE,
)

private val packages = setOf("burk", "paket")

fun scaleNote(note: String, factor: Double, unitId: String?, lang: Lang): String {
    if (factor == 1.0 || unitId in packages) return note

    return MEASURE.replace(note) { match ->
        val word = match.group(5).orEmpty()
        val id = unitByAlias(word)?.id
        val from = match.group(1)?.let(::parseNumber)
        val high = match.group(3)
        val to = high?.let(::parseNumber)
        if (from == null || (high != null && to == null)) {
            match.value
        } else {
            val upper = to?.let { "${match.group(2) ?: "–"}${formatAmount(it * factor, id, lang)}" }.orEmpty()
            "${formatAmount(from * factor, id, lang)}$upper${match.group(4).orEmpty()}$word"
        }
    }
}
