package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.IngredientHint
import io.github.fiddur.byggvir.core.NutritionCheckGap
import io.github.fiddur.byggvir.core.correcting
import io.github.fiddur.byggvir.core.gramsPerDl
import io.github.fiddur.byggvir.core.gramsPerPiece
import io.github.fiddur.byggvir.core.hintsLeft
import io.github.fiddur.byggvir.core.linesOf
import io.github.fiddur.byggvir.core.measureConflict
import io.github.fiddur.byggvir.core.numberText
import io.github.fiddur.byggvir.core.onePerFood
import io.github.fiddur.byggvir.core.statusText
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Composable
fun MeasureConflicts(editing: Editing) {
    val lang = LocalLang.current
    val saved = editing.loaded?.ingredients.orEmpty()
    val conflicts = remember(saved, lang) {
        saved.mapNotNull { row -> measureConflict(row.measured, lang)?.let { row.text to it } }
    }
    if (conflicts.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Help(say(EditorText.MEASURES_DISAGREE))
        conflicts.forEach { (text, usual) ->
            Text(
                buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(text) }
                    append(" (${EditorText.MEASURES_USUAL.inLang(lang)} $usual)")
                },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun Misspelled(hint: IngredientHint, onCorrect: () -> Unit, onKeep: () -> Unit) = Panel {
    Text(
        buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(hint.food) }
            append(": ${say(EditorText.DID_YOU_MEAN)} ")
            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(hint.suggestion.orEmpty()) }
            append("?")
        },
        style = MaterialTheme.typography.bodyMedium,
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        MainButton(say(EditorText.CORRECT_IT), onCorrect)
        SideButton(say(EditorText.IT_IS_RIGHT), onKeep)
    }
}

@Composable
private fun WithoutValues(gap: NutritionCheckGap, onTeach: (JsonObject) -> Unit) = Column {
    val lang = LocalLang.current
    val suggestion = gap.suggestion
    val recipe = gap.recipe

    Text(gap.food, style = MaterialTheme.typography.bodyLarge)
    if (gap.inside.isNotEmpty()) Help("${say(EditorText.HINT_INSIDE)} ${gap.inside.joinToString()}")
    if (suggestion != null) {
        val energy = suggestion.energyKcal?.let { " · ${numberText(it, lang)} kcal" }.orEmpty()
        Help("${say(EditorText.SOURCE_SUGGESTION)}: ${suggestion.name}$energy")
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (suggestion != null) {
            SideButton(say(EditorText.SOURCE_USE), { onTeach(buildJsonObject { put("nutrition_food_id", suggestion.id) }) })
        }
        if (recipe != null) {
            SideButton(
                "${say(EditorText.HINT_MADE_WITH)} ${recipe.title}",
                { onTeach(buildJsonObject { put("recipe_id", recipe.id) }) },
            )
        }
        SideButton(say(EditorText.SOURCE_NOT_COUNTED), { onTeach(buildJsonObject { put("not_counted", true) }) })
    }
}

@Composable
fun IngredientHints(editing: Editing) {
    val lang = LocalLang.current
    val check = editing.check ?: return
    val writing = editing.writing
    val written by remember(editing) { derivedStateOf { linesOf(editing.draft.ingredients).toSet() } }
    val current = remember(check, written, writing) { hintsLeft(check, written, writing) }
    val misspelled = remember(current) { onePerFood(current.filter { it.corrected != null }) }
    val added = remember(current) { onePerFood(current.filter { it.isNew }) }
    val unweighed = remember(current) { onePerFood(current.filter { it.needsWeight }) }
    val gaps = if (check.nutrition.available) check.nutrition.gaps.filter { it.text != writing } else emptyList()
    val unvalued = gaps.filter { it.reason == "no_values" }
    val unpieced = gaps.filter { it.reason == "no_weight" }
    val status = if (check.nutrition.available && writing == null) statusText(check.nutrition, lang) else null

    Column(
        Modifier.testTag("hints").semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        misspelled.forEach { hint ->
            Misspelled(
                hint,
                onCorrect = {
                    val same = current.filter { it.food.equals(hint.food, ignoreCase = true) }
                    editing.change { draft ->
                        same.fold(draft) { held, one -> one.corrected?.let { held.correcting(one.text, it) } ?: held }
                    }
                },
                onKeep = { editing.teach(hint.food) },
            )
        }
        if (added.isNotEmpty()) {
            Help("${say(EditorText.NEW_FOODS)} ${added.joinToString { it.food }}. ${say(EditorText.NEW_FOODS_HELP)}")
        }
        if (unweighed.isNotEmpty()) {
            Folding("${say(EditorText.NO_WEIGHT)} ${unweighed.joinToString { it.food }}") {
                Help(say(EditorText.NO_WEIGHT_HELP))
                unweighed.forEach { hint ->
                    Weighing(hint.food, EditorText.WEIGHT_LABEL, "1 dl =") { editing.teach(hint.food, it) }
                }
            }
        }
        if (unvalued.isNotEmpty()) {
            Folding("${say(EditorText.HINT_NO_NUTRITION)} ${unvalued.joinToString { it.food }}") {
                Help(say(EditorText.HINT_NO_NUTRITION_HELP))
                unvalued.forEach { gap -> WithoutValues(gap) { editing.teach(gap.food, it) } }
            }
        }
        if (unpieced.isNotEmpty()) {
            Folding("${say(EditorText.HINT_NO_PIECE)} ${unpieced.joinToString { it.food }}") {
                Help(say(EditorText.HINT_NO_PIECE_HELP))
                unpieced.forEach { gap ->
                    Weighing(gap.food, EditorText.PIECE_LABEL, say(EditorText.PIECE_LABEL)) {
                        editing.teach(gap.food, buildJsonObject { put("g_per_piece", it) })
                    }
                }
            }
        }
        Failure(editing.teaching.failure)
        if (status != null) Help("${say(EditorText.NUTRITION_EDIT)}: $status")
    }
}

@Composable
private fun Weighing(food: String, about: EditorText, label: String, onSet: (Double) -> Unit) = Column {
    val isPerDl = about == EditorText.WEIGHT_LABEL

    Text(food, style = MaterialTheme.typography.bodyLarge)
    NumberField(
        label,
        "$food, ${say(about)}",
        "",
        if (isPerDl) gramsPerDl else gramsPerPiece,
        if (isPerDl) EditorText.WEIGHT_INVALID else EditorText.NUMBER_INVALID,
        { if (it != null) onSet(it) },
    )
}
