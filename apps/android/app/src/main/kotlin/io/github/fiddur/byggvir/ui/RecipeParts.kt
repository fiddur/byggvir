package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.selectAll
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.fiddur.byggvir.core.Allergen
import io.github.fiddur.byggvir.core.Ingredient
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.MeasureChoice
import io.github.fiddur.byggvir.core.MeasureMode
import io.github.fiddur.byggvir.core.NutritionState
import io.github.fiddur.byggvir.core.Recipe
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.TextPart
import io.github.fiddur.byggvir.core.UnitKind
import io.github.fiddur.byggvir.core.Wording
import io.github.fiddur.byggvir.core.allergenClaim
import io.github.fiddur.byggvir.core.editableServings
import io.github.fiddur.byggvir.core.formatClock
import io.github.fiddur.byggvir.core.formatServings
import io.github.fiddur.byggvir.core.gapsIn
import io.github.fiddur.byggvir.core.isDone
import io.github.fiddur.byggvir.core.isPaused
import io.github.fiddur.byggvir.core.left
import io.github.fiddur.byggvir.core.nameIn
import io.github.fiddur.byggvir.core.nutritionLabel
import io.github.fiddur.byggvir.core.parseServings
import io.github.fiddur.byggvir.core.readNumber
import io.github.fiddur.byggvir.core.showMeasures
import io.github.fiddur.byggvir.core.stepServings
import io.github.fiddur.byggvir.core.unitById
import io.github.fiddur.byggvir.core.CookTimer
import kotlinx.coroutines.flow.drop

private const val LONGEST_NUMBER = 8
const val NUTRITION_SOURCE = "https://www.livsmedelsverket.se/livsmedelsdatabasen"

data class Shown(
    val factor: Double,
    val measures: MeasureChoice,
    val lang: Lang,
    val titles: Set<String>,
    val onRecipe: (String) -> Unit,
)

@Composable
fun ingredientLine(row: Ingredient, shown: Shown): AnnotatedString {
    val quiet = colors.quiet
    val accent = colors.accent

    return remember(row, shown, quiet, accent) {
        val measured = showMeasures(row.measured, shown.factor, shown.measures, shown.lang)
        val name = row.food ?: if (row.amount == null) row.text else ""
        val linked = (row.subRecipeId ?: row.madeWithRecipeId)?.takeIf { it in shown.titles }

        buildAnnotatedString {
            if (row.amount != null) {
                withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(measured.quantity) }
                if (measured.also.isNotEmpty()) withStyle(SpanStyle(quiet)) { append(" (${measured.also})") }
                append(" ")
            }
            if (linked == null) {
                append(name)
            } else {
                withLink(LinkAnnotation.Clickable(linked, linkStyle(accent)) { shown.onRecipe(linked) }) { append(name) }
            }
            if (row.note != null && measured.note.isNotEmpty()) withStyle(SpanStyle(quiet)) { append(", ${measured.note}") }
        }
    }
}

@Composable
private fun NumberBox(
    resting: String,
    editable: String,
    label: String,
    onWritten: (String) -> Unit,
    modifier: Modifier,
    look: TextStyle,
) {
    val focus = LocalFocusManager.current
    val written = rememberTextFieldState(resting)
    val hear by rememberUpdatedState(onWritten)
    val shown by rememberUpdatedState(resting)
    var isWriting by remember { mutableStateOf(false) }

    LaunchedEffect(resting, isWriting) {
        if (!isWriting) written.setTextAndPlaceCursorAtEnd(resting)
    }
    LaunchedEffect(written) {
        snapshotFlow { written.text.toString() }.drop(1).collect { if (isWriting || it != shown) hear(it) }
    }

    BasicTextField(
        written,
        modifier.semantics { contentDescription = label }.onFocusChanged { now ->
            if (now.isFocused && !isWriting) {
                written.setTextAndPlaceCursorAtEnd(editable)
                written.edit { selectAll() }
            }
            isWriting = now.isFocused
        },
        inputTransformation = InputTransformation.maxLengthTrim(LONGEST_NUMBER),
        textStyle = look.copy(color = colors.ink, textAlign = TextAlign.Center),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
        onKeyboardAction = { focus.clearFocus() },
        lineLimits = TextFieldLineLimits.SingleLine,
        cursorBrush = SolidColor(colors.accent),
    )
}

@Composable
fun ServingsControl(recipe: Recipe, value: Double, onChange: (Double) -> Unit, modifier: Modifier = Modifier) {
    val lang = LocalLang.current
    val focus = LocalFocusManager.current
    val base = recipe.servings ?: 1.0
    val label = if (recipe.servings == null) say(SiteText.MULTIPLIER) else recipe.servingsText ?: say(SiteText.SERVINGS)
    val told = "${say(SiteText.SERVINGS_AMOUNT)}, $label"
    fun step(isUp: Boolean) {
        focus.clearFocus()
        onChange(stepServings(value, base, isUp))
    }

    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier.clip(CircleShape).background(colors.surface).border(1.dp, colors.rule, CircleShape),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton({ step(false) }, Modifier.testTag("fewer")) { Drawing(Icons.minus, label = say(SiteText.FEWER), size = 20.dp) }
            NumberBox(
                resting = formatServings(value, lang),
                editable = editableServings(value, lang),
                label = told,
                onWritten = { text -> parseServings(text)?.let(onChange) },
                modifier = Modifier.width(52.dp).testTag("servings"),
                look = MaterialTheme.typography.titleLarge,
            )
            IconButton({ step(true) }, Modifier.testTag("more")) { Drawing(Icons.plus, label = say(SiteText.MORE), size = 20.dp) }
        }
        Text(label, Modifier.padding(start = 10.dp), style = MaterialTheme.typography.bodyLarge)
    }
}

private fun nameOf(mode: MeasureMode): Wording = when (mode) {
    MeasureMode.BOTH -> SiteText.MEASURES_BOTH
    MeasureMode.WRITTEN -> SiteText.MEASURES_WRITTEN
    MeasureMode.WEIGHT -> SiteText.MEASURES_WEIGHT
    MeasureMode.OVER -> SiteText.MEASURES_OVER
    MeasureMode.SPOONS -> SiteText.MEASURES_SPOONS
    MeasureMode.ML -> SiteText.MEASURES_ML
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MeasuresControl(recipe: Recipe, choice: MeasureChoice, onChange: (MeasureChoice) -> Unit, onEdit: (() -> Unit)?) {
    val lang = LocalLang.current
    var isOpen by remember { mutableStateOf(false) }
    val isMeasured = remember(recipe) {
        recipe.ingredients.any { row -> unitById(row.unit)?.kind.let { it == UnitKind.WEIGHT || it == UnitKind.VOLUME } }
    }
    val isEstimated = remember(recipe, choice, lang) {
        recipe.ingredients.any { showMeasures(it.measured, 1.0, choice, lang).estimated }
    }
    if (!isMeasured) return

    Column {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Box {
                Row(
                    Modifier
                        .testTag("measures")
                        .clip(CircleShape)
                        .clickable(role = Role.DropdownList) { isOpen = true }
                        .heightIn(min = 44.dp)
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("${say(SiteText.MEASURES)}: ", color = colors.quiet, style = MaterialTheme.typography.bodyMedium)
                    Text(say(nameOf(choice.mode)), style = MaterialTheme.typography.bodyMedium)
                    Drawing(Icons.down, size = 18.dp, tint = colors.quiet)
                }
                DropdownMenu(isOpen, { isOpen = false }) {
                    MeasureMode.entries.forEach { mode ->
                        DropdownMenuItem(
                            { Text(say(nameOf(mode))) },
                            onClick = {
                                isOpen = false
                                onChange(choice.copy(mode = mode))
                            },
                            trailingIcon = if (mode == choice.mode) ({ Drawing(Icons.check, size = 18.dp) }) else null,
                        )
                    }
                }
            }
            if (choice.mode == MeasureMode.OVER) {
                val told = say(SiteText.MEASURES_LIMIT)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val written = choice.limit.toBigDecimal().stripTrailingZeros().toPlainString()
                    NumberBox(
                        resting = written,
                        editable = written,
                        label = told,
                        onWritten = { text -> readNumber(text)?.takeIf { it >= 0 }?.let { onChange(choice.copy(limit = it)) } },
                        modifier = Modifier
                            .width(56.dp)
                            .clip(CircleShape)
                            .background(colors.surface)
                            .border(1.dp, colors.rule, CircleShape)
                            .padding(vertical = 8.dp),
                        look = MaterialTheme.typography.bodyMedium,
                    )
                    Text(" g", style = MaterialTheme.typography.bodyMedium)
                }
            }
            if (onEdit != null) QuietButton(say(SiteText.MEASURES_EDIT), onEdit)
        }
        if (isEstimated) Help(say(SiteText.MEASURES_ESTIMATED))
    }
}

@Composable
private fun Marked(title: String, text: String, modifier: Modifier = Modifier) = Text(
    buildAnnotatedString {
        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(title) }
        append(" $text")
    },
    modifier,
    style = MaterialTheme.typography.bodyMedium,
)

@Composable
fun Table(heads: List<String>, rows: List<Pair<List<String>, Boolean>>) = Column {
    val small = MaterialTheme.typography.bodySmall

    @Composable
    fun Line(cells: List<String>, isPart: Boolean, isHead: Boolean) = Row(
        Modifier.fillMaxWidth().padding(vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        cells.forEachIndexed { index, text ->
            Text(
                text,
                Modifier.weight(if (index == 0) 1.25f else 1f).padding(start = if (index == 0 && isPart) 14.dp else 0.dp),
                color = if (isPart || isHead) colors.quiet else colors.ink,
                style = small,
                textAlign = if (index == 0) TextAlign.Start else TextAlign.End,
            )
        }
    }

    Line(heads, isPart = false, isHead = true)
    rows.forEach { (cells, isPart) ->
        HorizontalDivider(color = colors.line)
        Line(cells, isPart, isHead = false)
    }
}

@Composable
fun NutritionPanel(recipe: Recipe, onFix: (() -> Unit)?, onSource: () -> Unit) {
    val held = recipe.nutrition ?: return
    val lang = LocalLang.current

    if (held.state == NutritionState.INCOMPLETE) {
        if (onFix == null) return
        Panel {
            val gaps = remember(held) { gapsIn(held) }
            Text(say(SiteText.NUTRITION_HIDDEN), style = MaterialTheme.typography.bodyMedium)
            if (gaps.noValues.isNotEmpty()) Marked("${say(SiteText.NUTRITION_NO_VALUES)}:", gaps.noValues.joinToString(", "))
            if (gaps.noWeight.isNotEmpty()) Marked("${say(SiteText.NUTRITION_NO_WEIGHT)}:", gaps.noWeight.joinToString(", "))
            QuietButton(say(SiteText.NUTRITION_FIX), onFix)
        }
        return
    }
    val label = remember(recipe, lang) { nutritionLabel(recipe, lang) } ?: return

    Panel(modifier = Modifier.testTag("nutrition")) {
        Folding(label.summary) {
            if (label.isPartial) {
                Marked(
                    say(SiteText.NUTRITION_PARTIAL_TITLE),
                    "${say(SiteText.NUTRITION_WITHOUT)}: ${label.without.joinToString(", ")}.",
                )
            }
            Table(
                listOfNotNull("", say(SiteText.PER_100_G), label.portionHeading?.let { say(it) }),
                label.rows.map { listOfNotNull(it.name, it.perHundred, it.perPortion) to it.isPart },
            )
            if (label.micros.isNotEmpty()) {
                Folding(say(SiteText.NUTRITION_MICROS)) {
                    Table(
                        listOf("", say(label.microHeading), say(SiteText.NUTRITION_DRI)),
                        label.micros.map { listOf(it.name, it.amount, it.share) to false },
                    )
                    if (label.small.isNotEmpty()) Help("${say(SiteText.NUTRITION_SMALL)}: ${label.small.joinToString(", ")}.")
                }
            }
            if (label.without.isNotEmpty() && !label.isPartial) {
                Help("${say(SiteText.NUTRITION_WITHOUT)}: ${label.without.joinToString(", ")}.")
            }
            val note = "${label.basis} ${say(SiteText.NUTRITION_NOTE)} "
            val accent = colors.accent
            Text(
                buildAnnotatedString {
                    append(note)
                    withLink(LinkAnnotation.Clickable("source", linkStyle(accent)) { onSource() }) {
                        append("Livsmedelsverkets livsmedelsdatabas")
                    }
                    append(", CC BY 4.0.")
                },
                color = colors.quiet,
                style = MaterialTheme.typography.bodySmall,
            )
            if (onFix != null) QuietButton(say(SiteText.NUTRITION_FIX), onFix)
        }
    }
}

@Composable
fun AllergensPanel(recipe: Recipe, onEdit: (() -> Unit)?) {
    val lang = LocalLang.current
    val rows = remember(recipe) { recipe.ingredients.filter { !it.isHeader } }
    if (rows.isEmpty()) return
    fun nameOf(row: Ingredient) = row.food ?: row.text
    val unchecked = rows.filter { !it.allergensAssessed }.map(::nameOf).distinct()
    val unconfirmed = recipe.tags.filter { tag -> allergenClaim(tag.name)?.let { it !in recipe.freeFrom } == true }

    Panel(modifier = Modifier.testTag("allergens")) {
        if (recipe.allergens.isNotEmpty()) {
            Text("${say(SiteText.CONTAINS)}:", style = MaterialTheme.typography.titleSmall)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                recipe.allergens.forEach { id ->
                    val from = rows.filter { id in it.allergens }.map(::nameOf).distinct().joinToString(", ")
                    Marked("•  ${id.nameIn(lang)}", "($from)")
                }
            }
        } else if (unchecked.isEmpty()) {
            Text(say(SiteText.CONTAINS_NONE), style = MaterialTheme.typography.bodyMedium)
        }
        if (unchecked.isNotEmpty()) Marked("${say(SiteText.ALLERGENS_UNCHECKED)}:", unchecked.joinToString(", "))
        if (onEdit != null && unconfirmed.isNotEmpty()) {
            Text(
                "${say(SiteText.ALLERGENS_CLAIM)} ${unconfirmed.joinToString(", ") { it.name }}",
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        val note = MaterialTheme.typography.bodySmall
        if (Allergen.GLUTEN !in recipe.allergens) {
            Text(say(SiteText.GLUTEN_NOTE), color = colors.quiet, style = note)
        }
        Text(say(SiteText.ALLERGENS_NOTE), color = colors.quiet, style = note)
        if (onEdit != null) QuietButton(say(SiteText.ALLERGENS_EDIT), onEdit)
    }
}

data class StepTimer(val id: String, val label: String, val seconds: Int, val held: CookTimer?)

private val pillHeight = 30.sp

@Composable
private fun TimerPill(timer: StepTimer, onClick: () -> Unit) {
    val held = timer.held?.timer
    val now by rememberNow(held)
    val isDone = held?.isDone(now) == true
    val ink = if (held != null) colors.onAccent else colors.accent
    val told = if (held == null) "${say(SiteText.TIMER_START)}, ${timer.label}" else null

    Row(
        Modifier
            .fillMaxSize()
            .padding(horizontal = 2.dp)
            .clip(CircleShape)
            .background(if (held != null) colors.accent else colors.tones[0])
            .border(1.dp, colors.accent, CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .testTag("step_timer")
            .then(if (told == null) Modifier else Modifier.semantics { contentDescription = told })
            .padding(horizontal = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Drawing(
            when {
                isDone -> Icons.check
                held?.isPaused == true -> Icons.pause
                else -> Icons.timer
            },
            size = 16.dp,
            tint = ink,
        )
        Text(
            if (held == null) timer.label else "${timer.label} ${formatClock(held.left(now))}",
            color = ink,
            style = MaterialTheme.typography.bodyMedium.merge(clockFace),
            maxLines = 1,
        )
    }
}

@Composable
fun TimedText(parts: List<TextPart>, timers: List<StepTimer>, onTimer: (StepTimer) -> Unit) {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val face = MaterialTheme.typography.bodyMedium.merge(clockFace)
    val byId = timers.associateBy { it.id }
    val words = remember(parts, timers.map { it.id }) {
        val ids = timers.iterator()
        buildAnnotatedString {
            parts.forEach { part -> if (part.seconds == null) append(part.text) else appendInlineContent(ids.next().id, part.text) }
        }
    }
    val pills = byId.mapValues { (id, timer) ->
        val width = remember(timer.label, timer.held != null, face, density) {
            val text = if (timer.held == null) timer.label else "${timer.label} +00:00:00".take(timer.label.length + 9)
            with(density) { (measurer.measure(text, face, maxLines = 1).size.width + 44.dp.roundToPx()).toSp() }
        }
        InlineTextContent(Placeholder(width, pillHeight, PlaceholderVerticalAlign.Center)) {
            byId[id]?.let { TimerPill(it) { onTimer(it) } }
        }
    }

    Text(words, inlineContent = pills, style = MaterialTheme.typography.bodyLarge.copy(lineHeight = if (timers.isEmpty()) 26.sp else 34.sp))
}

@Composable
fun StepNumber(number: Int) = Box(
    Modifier.size(32.dp).clip(CircleShape).background(colors.tones[1]),
    contentAlignment = Alignment.Center,
) { Text("$number", color = colors.onTone, style = MaterialTheme.typography.titleMedium) }

@Composable
fun MyRating(mine: Int?, onRate: (Int?) -> Unit, modifier: Modifier = Modifier) =
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        (1..5).forEach { score ->
            Text(
                "★",
                Modifier
                    .clip(CircleShape)
                    .clickable(role = Role.RadioButton) { onRate(score.takeIf { it != mine }) }
                    .size(48.dp)
                    .semantics { contentDescription = "$score / 5" }
                    .padding(top = 4.dp),
                color = if (score <= (mine ?: 0)) colors.star else colors.line,
                fontSize = 30.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
