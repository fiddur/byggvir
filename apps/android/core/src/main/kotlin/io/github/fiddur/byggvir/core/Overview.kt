package io.github.fiddur.byggvir.core

import java.text.Normalizer
import java.util.Locale
import kotlin.math.max

fun foldText(text: String): String =
    Normalizer.normalize(text.trim(), Normalizer.Form.NFC).lowercase(Locale.ROOT)

data class OverviewStep(
    val summary: String?,
    val ingredients: List<Int> = emptyList(),
    val buildsOn: List<Int> = emptyList(),
    val startsDuring: Int? = null,
    val alongside: Int? = null,
)

data class OverviewCell(val step: Int?, val column: Int, val colspan: Int, val rowspan: Int, val tone: Int)

data class OverviewRow(val ingredient: Int, val groupStart: Boolean, val cells: List<OverviewCell>)

data class Overview(val before: List<Int>, val columns: Int, val rows: List<OverviewRow>)

data class SummaryParts(val main: String, val detail: String)

private val commaSpace = Regex(",$SPACE")

fun summaryParts(summary: String): SummaryParts {
    val at = commaSpace.find(summary)?.range?.first ?: return SummaryParts(summary, "")

    return SummaryParts(summary.substring(0, at).trim(), summary.substring(at + 1).trim())
}

private class Node(val step: Int, val sources: List<Node>, val own: List<Int>, val waitsFor: List<Int>) {
    val overlaps = mutableListOf<Int>()
}

private class Columns(private val nodes: Map<Int, Node>, steps: List<OverviewStep>) {
    private val groups = nodes.keys.associateWith { listOf(it) }.toMutableMap()
    private val found = mutableMapOf<Int, Int>()

    init {
        for (step in nodes.keys) {
            val other = steps[step].alongside ?: continue
            val group = groups[step] ?: continue
            val joined = groups[other] ?: continue
            if (other in group || comesAfter(step, other) || comesAfter(other, step)) continue
            val together = group + joined
            together.forEach { groups[it] = together }
        }
    }

    private fun waitsOf(step: Int): List<Int> =
        groups[step].orEmpty().flatMap { nodes[it]?.waitsFor.orEmpty() }

    private fun comesAfter(step: Int, other: Int, seen: MutableSet<Int> = mutableSetOf()): Boolean =
        seen.add(step) &&
            waitsOf(step).any { other in groups[it].orEmpty() || comesAfter(it, other, seen) }

    fun at(step: Int): Int = found[step]
        ?: (waitsOf(step).maxOfOrNull { at(it) + 1 } ?: 0).also { found[step] = it }
}

fun overviewOf(isHeader: List<Boolean>, steps: List<OverviewStep>): Overview? {
    val used = mutableSetOf<Int>()
    val placed = linkedMapOf<Int, Node>()
    val loose = linkedMapOf<Int, Node>()
    val consumers = mutableMapOf<Int, Int>()
    val before = mutableListOf<Int>()

    steps.forEachIndexed { step, entry ->
        if (entry.summary.isNullOrBlank()) return@forEachIndexed
        val own = entry.ingredients.distinct().filter { isHeader.getOrNull(it) == false && it !in used }.sorted()
        val sources = loose.values.filter { it.step in entry.buildsOn }
        if (own.isEmpty() && sources.isEmpty()) {
            before += step
            return@forEachIndexed
        }
        used += own
        sources.forEach { loose.remove(it.step) }
        val running = entry.startsDuring?.takeIf { it !in entry.buildsOn }?.let(placed::get)
        if (running != null && running.step in loose) running.overlaps += step
        val waits = sources.flatMap { listOf(it.step) + it.overlaps } + listOfNotNull(running?.step)
        val node = Node(step, sources, own, waits)
        sources.forEach { consumers[it.step] = step }
        placed[step] = node
        loose[step] = node
    }
    if (placed.size < 2) return null

    val column = Columns(placed, steps)
    fun endOf(node: Node): Int {
        if (node.overlaps.isEmpty()) return column.at(node.step)
        val consumer = consumers[node.step] ?: return max(column.at(node.step), node.overlaps.maxOf(column::at))

        return column.at(consumer) - 1
    }
    fun startOf(node: Node): Int = minOf(column.at(node.step), node.sources.minOfOrNull(::startOf) ?: Int.MAX_VALUE)
    fun inOrder(nodes: Collection<Node>) = nodes.sortedBy(::startOf)
    val roots = inOrder(loose.values)
    val columns = roots.maxOf(::endOf) + 1
    fun toneOf(node: Node) = when {
        column.at(node.step) == 0 -> 1
        endOf(node) == columns - 1 -> 4
        column.at(node.step) == 1 -> 2
        else -> 3
    }
    fun withCell(rows: List<OverviewRow>, step: Int?, from: Int, colspan: Int, tone: Int) =
        if (colspan == 0) {
            rows
        } else {
            rows.mapIndexed { index, row ->
                val cell = OverviewCell(step, from, colspan, rows.size, tone)
                if (index == 0) row.copy(cells = row.cells + cell) else row
            }
        }
    fun upTo(rows: List<OverviewRow>, from: Int, to: Int) = withCell(rows, null, from, to - from, 1)
    fun plainRows(indexes: List<Int>) = indexes.mapIndexed { at, index -> OverviewRow(index, at == 0, emptyList()) }
    fun rowsOf(node: Node): List<OverviewRow> {
        val at = column.at(node.step)
        val rows = inOrder(node.sources).flatMap { upTo(rowsOf(it), endOf(it) + 1, at) } +
            upTo(plainRows(node.own), 0, at)

        return withCell(rows, node.step, at, endOf(node) - at + 1, toneOf(node))
    }
    val unused = isHeader.indices.filter { !isHeader[it] && it !in used }

    return Overview(
        before,
        columns,
        roots.flatMap { upTo(rowsOf(it), endOf(it) + 1, columns) } + upTo(plainRows(unused), 0, columns),
    )
}

private val joins = Regex(
    "(^|[^\\p{L}])(allt|alla|ovanstående|tillsätt|häll i|rör i|rör ner|vänd ner|vänd i|smeten|degen|all|" +
        "everything|add|stir in|fold in|dough|batter)(?!\\p{L})",
    RegexOption.IGNORE_CASE,
)
private val sentenceEnd = Regex("[.!?](?:$SPACE|$)|\n")
private val listed = Regex("^$SPACE*[*•-]$SPACE", RegexOption.MULTILINE)
private val meanwhileWords = Regex("under tiden|meanwhile", RegexOption.IGNORE_CASE)

private fun shortened(text: String): String {
    val sentence = text.trim().split(sentenceEnd, 2).first()
    if (sentence.length <= 40) return sentence.trim()
    val cut = sentence.take(41)
    val comma = cut.indexOf(", ")
    val at = if (comma > 8) comma else cut.lastIndexOf(' ')

    return (if (at < 0) cut.dropLast(1) else cut.take(at)).trim()
}

private fun mentions(text: String, food: String?): Boolean =
    foldText(food.orEmpty()).let { it.length > 2 && it in foldText(text) }

data class GuessRow(val isHeader: Boolean, val food: String?)

data class GuessStep(val text: String, val ingredients: List<Int>)

fun guessOverview(ingredients: List<GuessRow>, steps: List<GuessStep>): List<OverviewStep> {
    val linked = steps.any { it.ingredients.isNotEmpty() }
    val taken = mutableSetOf<Int>()
    var loose = emptyList<Int>()

    return steps.mapIndexed { step, entry ->
        if (listed.containsMatchIn(entry.text)) return@mapIndexed OverviewStep(null, entry.ingredients)
        val own = if (linked) {
            entry.ingredients
        } else {
            ingredients.indices.filter {
                !ingredients[it].isHeader && it !in taken && mentions(entry.text, ingredients[it].food)
            }
        }
        taken += own
        val buildsOn = if (own.isEmpty() || joins.containsMatchIn(entry.text)) loose else emptyList()
        if (own.isNotEmpty() || buildsOn.isNotEmpty()) loose = loose.filter { it !in buildsOn } + step
        val meanwhile = step > 0 && buildsOn.isEmpty() && meanwhileWords.containsMatchIn(entry.text)

        OverviewStep(shortened(entry.text), own, buildsOn, if (meanwhile) step - 1 else null)
    }
}

fun carriedRows(before: List<String>, after: List<String>): List<Int?> {
    val free = before.indices.toMutableList()
    val found = after.map { text -> free.firstOrNull { before[it] == text }?.also { free.remove(it) } }

    return found.mapIndexed { index, at ->
        if (at != null) return@mapIndexed at
        val previous = found.take(index).lastOrNull { it != null } ?: -1
        val next = found.drop(index).firstOrNull { it != null } ?: before.size

        free.firstOrNull { it in (previous + 1) until next }?.also { free.remove(it) }
    }
}
