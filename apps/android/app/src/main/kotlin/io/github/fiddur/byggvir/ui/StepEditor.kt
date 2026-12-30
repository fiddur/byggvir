package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.RecipeDraft
import io.github.fiddur.byggvir.core.StepDraft
import io.github.fiddur.byggvir.core.areRelated
import io.github.fiddur.byggvir.core.blocksOf
import io.github.fiddur.byggvir.core.continuing
import io.github.fiddur.byggvir.core.hasOverview
import io.github.fiddur.byggvir.core.linesOf
import io.github.fiddur.byggvir.core.overview
import io.github.fiddur.byggvir.core.rows
import io.github.fiddur.byggvir.core.summaryParts
import io.github.fiddur.byggvir.core.toggled
import io.github.fiddur.byggvir.core.withOverview
import io.github.fiddur.byggvir.core.withStep
import io.github.fiddur.byggvir.core.withoutOverview

private const val LONGEST_SUMMARY = 120

private class StepLine(val index: Int, val text: String)

private fun usable(draft: RecipeDraft): List<StepLine> {
    val lines = linesOf(draft.ingredients)

    return draft.rows.mapIndexedNotNull { index, row -> if (row.isHeader) null else StepLine(index, lines[index]) }
}

@Composable
private fun Label(text: String) =
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)

@Composable
private fun StepRow(draft: RecipeDraft, index: Int, text: String, lines: List<StepLine>, onOpen: () -> Unit) {
    val site = LocalSite.current
    val row = draft.stepRows.getOrNull(index) ?: StepDraft()
    val chosen = lines.filter { it.index in row.ingredients }.joinToString(" · ") { it.text }

    Row(
        Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(vertical = 12.dp).testTag("step_details"),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        StepNumber(index + 1)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(text, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
            if (draft.hasOverview && row.summary.isNotBlank()) {
                Text(row.summary, color = colors.accent, style = MaterialTheme.typography.labelLarge)
            }
            if (lines.isNotEmpty()) Help(chosen.ifEmpty { say(EditorText.STEP_INGREDIENTS_NONE) })
            if (row.imageIds.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.imageIds.take(4).forEach {
                        AsyncImage(
                            site.picture(it, isSmall = true),
                            null,
                            Modifier.size(48.dp).clip(MaterialTheme.shapes.small),
                            contentScale = ContentScale.Crop,
                        )
                    }
                }
            }
        }
        Drawing(Icons.next, size = 20.dp, tint = colors.quiet)
    }
}

@Composable
private fun StepIngredients(editing: Editing, index: Int, lines: List<StepLine>) {
    val rows = editing.draft.stepRows
    val held = rows.getOrNull(index)?.ingredients.orEmpty()
    fun elsewhere(line: Int) = rows.indices.filter { it != index && line in rows[it].ingredients }.map { it + 1 }
    val (near, far) = lines.partition { it.index in held || elsewhere(it.index).isEmpty() }

    @Composable
    fun Choice(line: StepLine) {
        val others = elsewhere(line.index)
        val also = if (others.isEmpty()) "" else " (${say(EditorText.IN_STEP)} ${others.joinToString()})"
        Tick(line.text + also, line.index in held, { isOn ->
            editing.change { draft ->
                draft.withStep(index) { it.copy(ingredients = toggled(it.ingredients, line.index, isOn)) }
            }
        }, Modifier.fillMaxWidth())
    }

    Column {
        Label(say(EditorText.STEP_INGREDIENTS))
        near.forEach { Choice(it) }
        if (near.isEmpty()) Help(say(EditorText.STEP_INGREDIENTS_NONE))
        if (far.isNotEmpty()) {
            Folding("${say(EditorText.STEP_INGREDIENTS_ELSEWHERE)} (${far.size})") {
                Column { far.forEach { Choice(it) } }
            }
        }
    }
}

private data class When(val alongside: Int? = null, val during: Int? = null)

@Composable
private fun StepPlace(editing: Editing, index: Int) {
    val draft = editing.draft
    val rows = draft.stepRows
    val row = rows.getOrNull(index) ?: return
    val shown = rows.indices.filter { rows[it].summary.isNotBlank() }
    val earlier = shown.filter { it < index }
    val beside = shown.filter { it != index && !areRelated(rows, index, it) }
    val running = earlier - row.buildsOn.toSet()
    fun nameOf(at: Int) = "${at + 1}. ${summaryParts(rows[at].summary).main}"

    Field(
        say(EditorText.OVERVIEW_SUMMARY),
        row.summary,
        { text -> editing.change { held -> held.withStep(index) { it.copy(summary = text.take(LONGEST_SUMMARY)) } } },
        Modifier.testTag("step_summary"),
        placeholder = say(EditorText.OVERVIEW_SUMMARY_EXAMPLE),
        onDone = {},
    )
    if (row.summary.isBlank()) return
    if (earlier.isNotEmpty()) {
        Column {
            Label(say(EditorText.OVERVIEW_BUILDS_ON))
            earlier.forEach { at ->
                val user = rows.indices.firstOrNull { it != index && at in rows[it].buildsOn }
                val also = if (user == null) "" else " (${say(EditorText.IN_STEP)} ${user + 1})"
                Tick(
                    nameOf(at) + also,
                    at in row.buildsOn,
                    { isOn -> editing.change { it.continuing(index, at, isOn) } },
                    Modifier.fillMaxWidth(),
                )
            }
        }
    }
    if (beside.isNotEmpty() || running.isNotEmpty()) {
        Chooser(
            say(EditorText.OVERVIEW_WHEN),
            When(row.alongside, row.startsDuring.takeIf { row.alongside == null }),
            listOf(When()) + beside.map { When(alongside = it) } + running.map { When(during = it) },
            { held ->
                when {
                    held.alongside != null -> "${say(EditorText.OVERVIEW_ALONGSIDE)} ${nameOf(held.alongside)}"
                    held.during != null -> "${say(EditorText.OVERVIEW_DURING)} ${nameOf(held.during)}"
                    else -> say(EditorText.OVERVIEW_AT_ONCE)
                }
            },
            { chosen ->
                editing.change { held ->
                    held.withStep(index) { it.copy(alongside = chosen.alongside, startsDuring = chosen.during) }
                }
            },
            Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun StepPictures(editing: Editing, index: Int) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    val site = LocalSite.current
    val context = LocalContext.current
    val images = editing.draft.stepRows.getOrNull(index)?.imageIds.orEmpty()

    Label(say(EditorText.STEP_PICTURES))
    if (images.isNotEmpty()) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            images.forEach { id ->
                Box {
                    AsyncImage(
                        site.picture(id, isSmall = true),
                        null,
                        Modifier.size(104.dp).clip(MaterialTheme.shapes.medium),
                        contentScale = ContentScale.Crop,
                    )
                    FilledTonalIconButton(
                        { editing.change { held -> held.withStep(index) { it.copy(imageIds = it.imageIds - id) } } },
                        Modifier.align(Alignment.TopEnd).padding(4.dp).size(36.dp),
                    ) { Drawing(Icons.cross, label = say(EditorText.REMOVE_IMAGE), size = 18.dp) }
                }
            }
        }
    }
    ChoosePicture(
        say(EditorText.ADD_PICTURE),
        { editing.addToStep(context, index, it) },
        isSeveral = true,
        isBusy = editing.storing.isBusy,
    )
    Failure(editing.storing.failure)
    Help(say(EditorText.STEP_PICTURES_HELP))
}

@Composable
private fun StepSheet(editing: Editing, index: Int, text: String, lines: List<StepLine>, onClose: () -> Unit) =
    FromBelow(onClose) {
        Column(
            Modifier
                .testTag("step_sheet")
                .verticalScroll(rememberScrollState())
                .imePadding()
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                StepNumber(index + 1)
                Text(text, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            }
            if (lines.isNotEmpty()) {
                if (editing.draft.hasOverview) StepPlace(editing, index)
                StepIngredients(editing, index, lines)
            }
            StepPictures(editing, index)
            MainButton(say(PhoneText.DONE), onClose, Modifier.fillMaxWidth().testTag("step_done"))
        }
    }

@Composable
private fun ColumnScope.OverviewPart(editing: Editing, lines: List<String>, onStep: (Int) -> Unit) {
    val draft = editing.draft
    val isStarted = draft.hasOverview
    val made = remember(draft.ingredients, draft.stepRows) { if (isStarted) draft.overview() else null }

    Help(say(if (isStarted) EditorText.OVERVIEW_SPLIT else EditorText.OVERVIEW_HELP))
    if (isStarted && made == null) Help(say(EditorText.OVERVIEW_EMPTY))
    if (made != null) {
        OverviewTable(
            made,
            summaryOf = { draft.stepRows.getOrNull(it)?.summary.orEmpty() },
            ingredientOf = { Text(lines.getOrNull(it).orEmpty(), style = MaterialTheme.typography.bodyMedium) },
            onStep = onStep,
        )
    }
    if (isStarted) {
        QuietButton(say(EditorText.OVERVIEW_REMOVE), { editing.change { it.withoutOverview() } }, isDanger = true)
    } else {
        SideButton(
            say(EditorText.OVERVIEW_START),
            { editing.change { it.withOverview() } },
            Modifier.testTag("make_overview"),
        )
    }
}

@Composable
fun StepParts(editing: Editing) {
    val draft = editing.draft
    val blocks = remember(draft.steps) { blocksOf(draft.steps) }
    val lines = remember(draft.ingredients) { usable(draft) }
    var open by rememberSaveable { mutableStateOf<Int?>(null) }
    if (blocks.isEmpty()) return

    if (blocks.size > 1 && lines.isNotEmpty()) {
        Panel(say(EditorText.OVERVIEW)) { OverviewPart(editing, linesOf(draft.ingredients)) { open = it } }
    }
    Panel(say(PhoneText.STEP_BY_STEP)) {
        Help(say(PhoneText.STEP_BY_STEP_HELP))
        Column {
            blocks.forEachIndexed { index, text ->
                if (index > 0) HorizontalDivider(color = colors.line)
                StepRow(draft, index, text, lines) { open = index }
            }
        }
    }
    val at = open
    val text = at?.let(blocks::getOrNull)
    if (at != null && text != null) StepSheet(editing, at, text, lines) { open = null }
}
