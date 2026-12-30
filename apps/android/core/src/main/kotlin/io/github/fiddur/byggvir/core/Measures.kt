package io.github.fiddur.byggvir.core

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max

enum class MeasureMode(val code: String) {
    BOTH("both"),
    WRITTEN("written"),
    WEIGHT("weight"),
    OVER("over"),
    SPOONS("spoons"),
    ML("ml"),
}

data class MeasureChoice(val mode: MeasureMode, val limit: Double)

val defaultMeasures = MeasureChoice(MeasureMode.BOTH, 50.0)

fun readMeasures(text: String?): MeasureChoice {
    val parts = text.orEmpty().split("-")

    return MeasureChoice(
        MeasureMode.entries.firstOrNull { it.code == parts[0] } ?: defaultMeasures.mode,
        parts.getOrNull(1)?.toDoubleOrNull()?.takeIf { it.isFinite() && it >= 0 } ?: defaultMeasures.limit,
    )
}

fun writeMeasures(choice: MeasureChoice): String = "${choice.mode.code}-${fixed(choice.limit, 6)}"

data class MeasuredRow(
    override val amount: Double?,
    override val amountMax: Double?,
    override val unit: String?,
    val note: String?,
    val gPerDl: Double?,
) : AmountParts

private data class Amount(val low: Double, val high: Double?) {
    val middle: Double get() = if (high == null) low else (low + high) / 2

    operator fun times(factor: Double) = Amount(low * factor, high?.let { it * factor })
}

private fun kindOf(unit: String?): UnitKind? = unitById(unit)?.kind

private fun baseAmount(parts: AmountParts): Amount? {
    val def = unitById(parts.unit)?.takeIf { it.kind != UnitKind.COUNT } ?: return null
    val amount = parts.amount ?: return null

    return Amount(amount * def.base, parts.amountMax?.let { it * def.base })
}

private data class Split(val pair: ReadAmount?, val rest: String?)

private val commas = Regex(",$SPACE+")

private fun splitPair(row: MeasuredRow): Split {
    val wanted = when (kindOf(row.unit)) {
        UnitKind.WEIGHT -> UnitKind.VOLUME
        UnitKind.VOLUME -> UnitKind.WEIGHT
        else -> null
    }
    if (wanted == null || row.amount == null || row.note == null) return Split(null, row.note)

    val parts = row.note.split(commas)
    val found = parts.map(::parseAmount)
    val at = found.indexOfFirst { it != null && kindOf(it.parts.unit) == wanted }
    val rest = parts.filterIndexed { index, _ -> index != at }.joinToString(", ")

    return Split(found.getOrNull(at), rest.ifEmpty { null })
}

private fun pairDensity(row: MeasuredRow, pair: ReadAmount?): Double? {
    val own = baseAmount(row)
    val other = pair?.let { baseAmount(it.parts) }
    if (own == null || other == null || own.middle == 0.0 || other.middle == 0.0) return null
    val ratio = own.middle / other.middle

    return 100 * (if (kindOf(row.unit) == UnitKind.WEIGHT) ratio else 1 / ratio)
}

private fun inKind(row: MeasuredRow, kind: UnitKind, density: Double?): Amount? {
    val own = baseAmount(row)
    if (own == null || kindOf(row.unit) == kind) return own
    if (density == null) return null

    return own * (if (kind == UnitKind.WEIGHT) density / 100 else 100 / density)
}

private data class Shown(val value: String, val unit: String)

private fun rounded(value: Double): Double = floor(value + 0.5)

private fun weightOf(grams: Double, lang: Lang): Shown {
    if (grams >= 1000) return Shown(formatAmount(grams / 1000, "kg", lang), "kg")
    val step = if (grams < 10) 0.1 else if (grams < 200) 1.0 else 5.0

    return Shown(formatAmount(rounded(grams / step) * step, "g", lang), "g")
}

private fun mlOf(ml: Double, lang: Lang): Shown {
    val step = if (ml < 10) 0.1 else if (ml < 50) 0.5 else if (ml < 200) 1.0 else 5.0

    return Shown(formatAmount(rounded(ml / step) * step, "ml", lang), "ml")
}

private data class Spoon(val unit: String, val size: Double, val ml: Double)

private fun thirds(from: Int, to: Int): List<Double> =
    (from..to).flatMap { whole -> listOf(0.0, 1.0 / 4, 1.0 / 3, 1.0 / 2, 2.0 / 3, 3.0 / 4).map { whole + it } }

private fun halves(from: Double, to: Double): List<Double> = List(((to - from) * 2).toInt() + 1) { from + it / 2.0 }

private fun spoons(unit: String, base: Double, sizes: List<Double>): List<Spoon> =
    sizes.map { Spoon(unit, it, it * base) }

private val plainSpoons =
    spoons("dl", 100.0, listOf(1.0 / 2, 2.0 / 3, 3.0 / 4) + thirds(1, 9) + halves(10.0, 20.0)) +
        spoons("msk", 15.0, halves(1.0, 6.0)) +
        spoons("tsk", 5.0, halves(0.5, 2.5)) +
        spoons("krm", 1.0, halves(0.5, 4.0))

private val fineSpoons =
    spoons("msk", 15.0, thirds(1, 6)) +
        spoons("tsk", 5.0, thirds(1, 2)) +
        spoons("krm", 1.0, listOf(1.0 / 8, 1.0 / 4, 1.0 / 3) + halves(0.5, 4.0))

private const val CLOSE = 0.04

private fun spoonsOf(ml: Double, lang: Lang): Shown {
    if (ml >= 2000) return Shown(formatAmount(ml / 1000, "l", lang), "l")
    fun off(spoon: Spoon) = abs(spoon.ml - ml) / ml
    fun nearest(sizes: List<Spoon>) = sizes.reduce { best, spoon -> if (off(spoon) < off(best) - 1e-9) spoon else best }
    val close = listOf("dl", "msk", "tsk", "krm")
        .map { unit -> nearest(plainSpoons.filter { it.unit == unit }) }
        .firstOrNull { off(it) <= CLOSE }
    if (close == null && ml >= 100) return Shown(formatAmount(rounded(ml / 10) / 10, "dl", lang), "dl")
    val spoon = close ?: nearest(plainSpoons + fineSpoons)

    return Shown(formatAmount(spoon.size, spoon.unit, lang), spoon.unit)
}

private fun formatRange(amount: Amount, format: (Double, Lang) -> Shown, lang: Lang): String {
    val from = format(amount.low, lang)
    val to = amount.high?.let { format(it, lang) } ?: from
    val last = "${to.value} ${unitLabel(to.unit, lang)}"

    return when {
        from == to -> last
        from.unit == to.unit -> "${from.value}–$last"
        else -> "${from.value} ${unitLabel(from.unit, lang)}–$last"
    }
}

data class ShownMeasures(val quantity: String, val also: String, val note: String, val estimated: Boolean)

private val metricWeights = setOf("g", "hg", "kg")
private val metricSpoons = setOf("krm", "tsk", "msk", "dl", "l")

private class Reading(
    val row: MeasuredRow,
    val pair: ReadAmount?,
    val density: Double?,
    val factor: Double,
    val lang: Lang,
) {
    fun held(units: Set<String>): AmountParts? = listOfNotNull(row, pair?.parts).firstOrNull { it.unit in units }
}

private fun asWeight(reading: Reading): String? = with(reading) {
    held(metricWeights)?.let { return formatQuantity(it, factor, lang) }
    inKind(row, UnitKind.WEIGHT, density)?.let { formatRange(it * factor, ::weightOf, lang) }
}

private fun asSpoons(reading: Reading): String? = with(reading) {
    held(metricSpoons)?.takeIf { factor == 1.0 }?.let { return formatQuantity(it, factor, lang) }
    inKind(row, UnitKind.VOLUME, density)?.let { formatRange(it * factor, ::spoonsOf, lang) }
}

private fun asMl(reading: Reading): String? = with(reading) {
    inKind(row, UnitKind.VOLUME, density)?.let { formatRange(it * factor, ::mlOf, lang) }
}

private fun aboveOrBelow(reading: Reading, limit: Double): String? {
    val grams = inKind(reading.row, UnitKind.WEIGHT, reading.density) ?: return null

    return if (grams.middle * reading.factor > limit) asWeight(reading) else asSpoons(reading)
}

private fun otherMeasure(reading: Reading): String? = with(reading) {
    if (pair != null) {
        val about = if (pair.about) (if (lang == Lang.SV) "ca " else "about ") else ""
        return "$about${formatQuantity(pair.parts, factor, lang)}"
    }
    if (density == null) return null
    if (kindOf(row.unit) == UnitKind.WEIGHT) asSpoons(this) else asWeight(this)
}

private fun chosen(reading: Reading, choice: MeasureChoice): String? = when (choice.mode) {
    MeasureMode.WEIGHT -> asWeight(reading)
    MeasureMode.OVER -> aboveOrBelow(reading, choice.limit)
    MeasureMode.ML -> asMl(reading)
    else -> asSpoons(reading)
}

private val MeasuredRow.isMeasured: Boolean
    get() = (amount ?: 0.0) > 0 && kindOf(unit).let { it == UnitKind.WEIGHT || it == UnitKind.VOLUME }

fun showMeasures(row: MeasuredRow, factor: Double, choice: MeasureChoice, lang: Lang): ShownMeasures {
    fun scaled(note: String?) = note?.let { scaleNote(it, factor, row.unit, lang) }.orEmpty()
    val quantity = formatQuantity(row, factor, lang)
    val written = ShownMeasures(quantity, "", scaled(row.note), false)
    if (choice.mode == MeasureMode.WRITTEN || !row.isMeasured) return written

    val (pair, rest) = splitPair(row)
    val known = pairDensity(row, pair)
    val reading = Reading(row, pair, known ?: row.gPerDl, factor, lang)
    val guessed = known == null && reading.density != null
    if (choice.mode == MeasureMode.BOTH) {
        val also = otherMeasure(reading).orEmpty()

        return ShownMeasures(quantity, also, scaled(rest), guessed && also.isNotEmpty())
    }

    val shown = chosen(reading, choice) ?: return written
    val own = kindOf(parseAmount(shown)?.parts?.unit) == kindOf(row.unit)

    return ShownMeasures(shown, "", scaled(rest), guessed && !own)
}

private const val FAR = 1.4

fun measureConflict(row: MeasuredRow, lang: Lang): String? {
    val (pair) = splitPair(row)
    val written = pairDensity(row, pair)
    val usual = row.gPerDl
    if (pair == null || written == null || usual == null || max(written / usual, usual / written) < FAR) return null
    val volume = if (kindOf(row.unit) == UnitKind.VOLUME) row else pair.parts
    val amount = baseAmount(volume) ?: return null

    return "${formatQuantity(volume, 1.0, lang)} ≈ ${formatRange(amount * (usual / 100), ::weightOf, lang)}"
}
