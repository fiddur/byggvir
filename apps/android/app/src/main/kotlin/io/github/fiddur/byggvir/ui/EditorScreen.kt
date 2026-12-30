package io.github.fiddur.byggvir.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.core.Categories
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.RecipeDraft
import io.github.fiddur.byggvir.core.SourceRelation
import io.github.fiddur.byggvir.core.lineAt
import io.github.fiddur.byggvir.core.withIngredients
import io.github.fiddur.byggvir.core.withSteps
import kotlinx.coroutines.delay

private const val AFTER_LEAVING = 300L

private fun Modifier.stillWhen(isStill: Boolean): Modifier = if (!isStill) {
    this
} else {
    pointerInput(Unit) {
        awaitPointerEventScope {
            while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { it.consume() }
        }
    }
}

@Composable
private fun Basics(editing: Editing) {
    val draft = editing.draft
    fun set(how: RecipeDraft.() -> RecipeDraft) = editing.change { it.how() }

    Field(say(EditorText.TITLE), draft.title, { set { copy(title = it) } }, Modifier.testTag("title"))
    MarkdownField(
        say(EditorText.DESCRIPTION),
        draft.description,
        { set { copy(description = it) } },
        Modifier.testTag("description"),
    )
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Field(
            say(EditorText.SERVINGS),
            draft.servings,
            { set { copy(servings = it) } },
            Modifier.weight(1f),
            keys = KeyboardType.Decimal,
        )
        Field(say(EditorText.SERVINGS_TEXT), draft.servingsText, { set { copy(servingsText = it) } }, Modifier.weight(1.4f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Field(
            say(EditorText.PREP_MINUTES),
            draft.prepMinutes,
            { set { copy(prepMinutes = it) } },
            Modifier.weight(1f),
            keys = KeyboardType.Number,
        )
        Field(
            say(EditorText.COOK_MINUTES),
            draft.cookMinutes,
            { set { copy(cookMinutes = it) } },
            Modifier.weight(1f),
            keys = KeyboardType.Number,
        )
    }
    Field(
        say(EditorText.FINISHED_WEIGHT),
        draft.finishedWeight,
        { set { copy(finishedWeight = it) } },
        keys = KeyboardType.Decimal,
    )
}

@Composable
private fun RecipeImage(editing: Editing) {
    val site = LocalSite.current
    val context = LocalContext.current
    val recipe = editing.loaded ?: return

    Panel(say(EditorText.IMAGE)) {
        recipe.imageId?.let {
            AsyncImage(
                site.picture(it),
                null,
                Modifier.fillMaxWidth().height(180.dp).clip(MaterialTheme.shapes.medium),
                contentScale = ContentScale.Crop,
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            ChoosePicture(
                say(EditorText.CHOOSE_IMAGE),
                { files -> editing.setImage(context, files.first()) },
                isBusy = editing.storing.isBusy,
            )
            if (recipe.imageId != null) QuietButton(say(EditorText.REMOVE_IMAGE), editing::removeImage, isDanger = true)
        }
        Failure(editing.storing.failure)
    }
}

@Composable
private fun IngredientsField(editing: Editing) {
    var held by rememberWriting(editing.draft.ingredients)
    var isIn by remember { mutableStateOf(false) }

    LaunchedEffect(isIn, held) {
        if (!isIn) delay(AFTER_LEAVING)
        editing.writing = if (isIn) lineAt(held.text, held.selection.start) else null
    }
    OutlinedTextField(
        held,
        {
            val before = held.text
            held = it
            if (it.text != before) editing.change { draft -> draft.withIngredients(it.text) }
        },
        Modifier.fillMaxWidth().onFocusChanged { isIn = it.isFocused }.testTag("ingredients_text"),
        label = { Text(say(EditorText.INGREDIENTS)) },
        supportingText = { Text(say(EditorText.INGREDIENTS_HELP)) },
        minLines = 8,
    )
    MeasureConflicts(editing)
    IngredientHints(editing)
}

@Composable
private fun Sorting(editing: Editing) {
    val draft = editing.draft
    val known = LocalSite.current.page<Categories>("/api/categories").watched().value?.categories.orEmpty()
    val names = (known.map { it.name } + draft.categories).distinct()
    var added by rememberSaveable { mutableStateOf("") }
    fun add() {
        val name = added.trim()
        if (name.isEmpty()) return
        editing.change { it.copy(categories = (it.categories + name).distinct()) }
        added = ""
    }

    Panel(say(EditorText.CATEGORIES)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            names.forEach { name ->
                val isOn = name in draft.categories
                FilterChip(
                    isOn,
                    { editing.change { it.copy(categories = if (isOn) it.categories - name else it.categories + name) } },
                    { Text(name) },
                    leadingIcon = if (isOn) ({ Drawing(Icons.check, size = 18.dp) }) else null,
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Field(say(EditorText.NEW_CATEGORY), added, { added = it }, Modifier.weight(1f), onDone = ::add)
            SideButton(say(EditorText.ADD), ::add, isEnabled = added.isNotBlank())
        }
        Field(
            say(EditorText.TAGS),
            draft.tags,
            { text -> editing.change { it.copy(tags = text) } },
            Modifier.testTag("tags"),
            help = say(EditorText.TAGS_HELP),
        )
    }
}

@Composable
private fun Source(editing: Editing) = Panel(say(EditorText.SOURCE_NAME)) {
    val draft = editing.draft

    Field(say(EditorText.SOURCE_NAME), draft.sourceName, { text -> editing.change { it.copy(sourceName = text) } })
    Field(
        say(EditorText.SOURCE_URL),
        draft.sourceUrl,
        { text -> editing.change { it.copy(sourceUrl = text) } },
        keys = KeyboardType.Uri,
    )
    if (draft.hasSource) {
        Chooser(
            say(EditorText.SOURCE_RELATION),
            draft.sourceRelation,
            SourceRelation.entries,
            { say(if (it == SourceRelation.COPY) EditorText.SOURCE_COPY else EditorText.SOURCE_ADAPTED) },
            { chosen -> editing.change { it.copy(sourceRelation = chosen) } },
            Modifier.fillMaxWidth(),
        )
        Help(say(EditorText.SOURCE_RELATION_HELP))
    }
}

@Composable
private fun Form(editing: Editing, route: EditorRoute, padding: PaddingValues, onSave: () -> Unit) {
    val going = LocalGoing.current
    val draft = editing.draft

    Sheet(padding, Modifier.stillWhen(editing.saving.isBusy).testTag("editor")) {
        if (route.isUnstructured) Panel { Text(say(EditorText.IMPORT_UNSTRUCTURED), style = MaterialTheme.typography.bodyMedium) }
        editing.loaded?.base?.let { base ->
            QuietButton("${say(EditorText.VARIATION_OF)} ${base.title}", { going.toRecipe(base.id) })
        }
        Basics(editing)
        RecipeImage(editing)
        IngredientsField(editing)
        OutlinedTextField(
            draft.steps,
            { text -> editing.change { it.withSteps(text) } },
            Modifier.fillMaxWidth().testTag("steps_text"),
            label = { Text(say(EditorText.STEPS)) },
            supportingText = { Text(say(EditorText.STEPS_HELP)) },
            minLines = 8,
        )
        StepParts(editing)
        Sorting(editing)
        Source(editing)
        Column {
            Tick(
                say(EditorText.IS_PUBLIC),
                draft.isPublic,
                { isOn -> editing.change { it.copy(isPublic = isOn) } },
                Modifier.fillMaxWidth(),
            )
            Tick(
                say(EditorText.IS_DRAFT),
                draft.isDraft,
                { isOn -> editing.change { it.copy(isDraft = isOn) } },
                Modifier.fillMaxWidth(),
            )
        }
        Failure(editing.saving.failure)
        MainButton(
            say(EditorText.SAVE),
            onSave,
            Modifier.fillMaxWidth().testTag("save"),
            isEnabled = draft.title.isNotBlank(),
            isBusy = editing.saving.isBusy,
        )
    }
}

@Composable
fun EditorScreen(route: EditorRoute) {
    val site = LocalSite.current
    val going = LocalGoing.current
    val focus = LocalFocusManager.current
    val editing = viewModel { Editing(site, createSavedStateHandle(), route.id) }
    var isLeaving by rememberSaveable { mutableStateOf(false) }
    val isUnsaved = editing.isChanged && editing.done == null
    fun leave() {
        if (isUnsaved) isLeaving = true else going.back()
    }

    fun save() {
        focus.clearFocus()
        editing.save()
    }

    BackHandler(isUnsaved) { isLeaving = true }
    LaunchedEffect(editing.done) { editing.done?.let { going.afterSaving(it.id) } }
    if (isLeaving) {
        Sure(
            say(PhoneText.DISCARD),
            say(PhoneText.DISCARD_GO),
            onYes = going::back,
            onNo = { isLeaving = false },
            no = say(PhoneText.KEEP_EDITING),
        )
    }

    Frame(
        say(if (route.id == null) EditorText.NEW_RECIPE else PhoneText.EDIT_RECIPE),
        ::leave,
        isPinned = true,
        actions = {
            if (editing.isReady) {
                TextButton(
                    ::save,
                    Modifier.testTag("save_top"),
                    enabled = editing.draft.title.isNotBlank() && !editing.saving.isBusy,
                ) {
                    if (editing.saving.isBusy) {
                        CircularProgressIndicator(Modifier.padding(end = 8.dp).size(16.dp), strokeWidth = 2.dp)
                    }
                    Text(say(EditorText.SAVE))
                }
            }
        },
    ) { padding ->
        when {
            editing.isReady -> Form(editing, route, padding, ::save)

            editing.loading.failure != null -> Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Failure(editing.loading.failure)
                    SideButton(say(PhoneText.TRY_AGAIN), editing::load)
                }
            }

            else -> Waiting()
        }
    }
}
