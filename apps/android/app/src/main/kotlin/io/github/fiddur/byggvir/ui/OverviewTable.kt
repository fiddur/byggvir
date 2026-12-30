package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import io.github.fiddur.byggvir.core.Overview
import io.github.fiddur.byggvir.core.OverviewCell
import io.github.fiddur.byggvir.core.summaryParts

private val narrow = 42.dp
private val ingredientLeast = 138.dp
private val rowLeast = 38.dp

private val OverviewCell.isTall: Boolean
    get() = column > 0 && rowspan > 3

private fun Modifier.sideways(): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(
        Constraints(maxWidth = constraints.maxHeight, maxHeight = constraints.maxWidth),
    )
    layout(placeable.height, placeable.width) {
        placeable.placeWithLayer(0, placeable.width) {
            transformOrigin = TransformOrigin(0f, 0f)
            rotationZ = -90f
        }
    }
}

private fun spoken(summary: String, isInRow: Boolean, quiet: Color): AnnotatedString = buildAnnotatedString {
    val (main, detail) = summaryParts(summary)
    append(main)
    if (detail.isNotEmpty()) {
        append(if (isInRow) "  " else "\n")
        withStyle(SpanStyle(quiet, fontSize = 0.88.em, fontWeight = FontWeight.Normal)) { append(detail) }
    }
}

private fun widthsIn(overview: Overview, room: Dp): List<Dp> {
    val isWide = room >= 560.dp
    val cells = overview.rows.flatMap { it.cells }.filter { it.step != null }
    val steps = List(overview.columns) { column ->
        val alone = cells.filter { it.column == column && it.colspan == 1 }
        when {
            isWide -> if (alone.all { it.isTall } && alone.isNotEmpty()) 90.dp else 130.dp
            alone.isNotEmpty() && alone.all { it.isTall } -> narrow
            else -> 78.dp
        }
    }
    val taken = steps.fold(0.dp, Dp::plus)
    val first = if (isWide) maxOf(ingredientLeast, room * 0.38f) else maxOf(ingredientLeast, room - taken)
    val stretch = if (isWide) maxOf(1f, (room - first) / taken) else 1f

    return listOf(first) + steps.map { it * stretch }
}

@Composable
fun OverviewTable(
    overview: Overview,
    summaryOf: (Int) -> String,
    ingredientOf: @Composable (Int) -> Unit,
    onStep: (Int) -> Unit,
    modifier: Modifier = Modifier,
) = BoxWithConstraints(modifier) {
    val widths = remember(overview, maxWidth) { widthsIn(overview, maxWidth) }
    val isWide = maxWidth >= 560.dp
    val shape = RoundedCornerShape(14.dp)
    val look = MaterialTheme.typography.bodyMedium.copy(
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp,
        textAlign = TextAlign.Center,
    )
    val rule = colors.rule
    val line = colors.line

    Box(
        Modifier
            .testTag("overview")
            .horizontalScroll(rememberScrollState())
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, rule, shape),
    ) {
        Layout({
            overview.before.forEach { step ->
                Box(
                    Modifier.clickable { onStep(step) }.drawBehind {
                        drawLine(rule, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
                    }.padding(12.dp, 10.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(spoken(summaryOf(step), isInRow = true, colors.quiet), style = look) }
            }
            overview.rows.forEachIndexed { index, row ->
                Box(
                    Modifier.drawBehind {
                        if (index > 0) {
                            drawLine(if (row.groupStart) rule else line, Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
                        }
                    }.padding(start = 10.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                    contentAlignment = Alignment.CenterStart,
                ) { ingredientOf(row.ingredient) }
            }
            overview.rows.forEachIndexed { index, row ->
                row.cells.forEach { cell -> Cell(cell, index > 0, isWide, summaryOf, look, onStep) }
            }
        }) { measurables, constraints ->
            val across = widths.map { it.roundToPx() }
            val lefts = across.runningFold(0, Int::plus)
            val width = lefts.last()
            val before = measurables.take(overview.before.size)
            val names = measurables.drop(before.size).take(overview.rows.size)
            val cells = overview.rows.flatMapIndexed { index, row -> row.cells.map { index to it } }
                .zip(measurables.drop(before.size + names.size))
            val heights = names.map { maxOf(it.maxIntrinsicHeight(across[0]), rowLeast.roundToPx()) }.toMutableList()
            cells.sortedBy { (at) -> at.second.rowspan }.forEach { (at, measurable) ->
                val (index, cell) = at
                val rows = index until (index + cell.rowspan).coerceAtMost(heights.size)
                val room = lefts[cell.column + 1 + cell.colspan] - lefts[cell.column + 1]
                val lacking = when {
                    cell.step == null -> 0
                    cell.isTall && !isWide -> 0
                    else -> measurable.maxIntrinsicHeight(room) - rows.sumOf(heights::get)
                }
                if (lacking > 0) rows.forEach { heights[it] += (lacking + rows.count() - 1) / rows.count() }
            }
            val headers = before.map { it.measure(Constraints.fixedWidth(width)) }
            val from = headers.sumOf { it.height }
            val tops = heights.runningFold(from, Int::plus)
            val placedNames = names.mapIndexed { index, it -> it.measure(Constraints.fixed(across[0], heights[index])) }
            val placedCells = cells.map { (at, measurable) ->
                val (index, cell) = at
                val end = (index + cell.rowspan).coerceAtMost(heights.size)
                val left = lefts[cell.column + 1]
                val room = lefts[cell.column + 1 + cell.colspan] - left
                Triple(measurable.measure(Constraints.fixed(room, tops[end] - tops[index])), left, tops[index])
            }

            layout(constraints.constrainWidth(width), tops.last()) {
                headers.forEachIndexed { index, it -> it.place(0, headers.take(index).sumOf { above -> above.height }) }
                placedNames.forEachIndexed { index, it -> it.place(0, tops[index]) }
                placedCells.forEach { (it, left, top) -> it.place(left, top) }
            }
        }
    }
}

@Composable
private fun Cell(
    cell: OverviewCell,
    hasAbove: Boolean,
    isWide: Boolean,
    summaryOf: (Int) -> String,
    look: TextStyle,
    onStep: (Int) -> Unit,
) {
    val rule = colors.rule
    val step = cell.step
    val edges = Modifier.drawBehind {
        if (step != null) drawLine(rule, Offset.Zero, Offset(0f, size.height), 1.dp.toPx())
        if (hasAbove) drawLine(rule, Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
    }
    if (step == null) {
        Box(edges)
        return
    }
    val isLast = cell.tone >= 4
    val ink = if (isLast) colors.onAccent else colors.onTone
    val isTurned = cell.isTall && !isWide

    Box(
        Modifier
            .fillMaxSize()
            .background(colors.tones[(cell.tone - 1).coerceIn(0, 3)])
            .then(edges)
            .clickable { onStep(step) }
            .padding(if (isTurned) 4.dp else 5.dp, 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            spoken(summaryOf(step), isTurned, if (isLast) ink else colors.quiet),
            if (isTurned) Modifier.sideways() else Modifier,
            color = ink,
            style = look,
        )
    }
}
