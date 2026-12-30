package io.github.fiddur.byggvir.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RecipeDraftTest {
    private val butter = Ingredient("i1", false, "100 g butter", 100.0, unit = "g", food = "butter", baseIngredientId = "b1")
    private val head = Ingredient("i2", true, "# Dough", food = "Dough")
    private val flour = Ingredient("i3", false, "3 dl flour", 3.0, unit = "dl", food = "flour")
    private val recipe = Recipe(
        id = "r1",
        slug = "cake",
        title = "Cake",
        servings = 8.0,
        servingsText = "pieces",
        prepMinutes = 15,
        sourceName = "Grandma",
        sourceRelation = SourceRelation.ADAPTED,
        ingredients = listOf(butter, head, flour),
        steps = listOf(
            Step("s1", "Melt.\n\nCool.", minutes = 5, ingredientIds = listOf("i1"), summary = "Melt"),
            Step("s2", "Stir.", ingredientIds = listOf("i3"), summary = "Stir", buildsOn = listOf(1), imageIds = listOf("p1")),
        ),
        tags = listOf(Named("t1", "sweet", "sweet"), Named("t2", "fast", "fast")),
        categories = listOf(Named("c1", "Baking", "baking")),
        isPublic = true,
    )

    private fun rowsIn(body: JsonObject, name: String) = checkNotNull(body[name]).jsonArray.map { it.jsonObject }

    private fun numbers(row: JsonObject, name: String) =
        checkNotNull(row[name]).jsonArray.map { it.jsonPrimitive.content.toInt() }

    @Test
    fun `reads a recipe as text`() {
        val draft = draftOf(recipe)

        assertEquals("100 g butter\n# Dough\n3 dl flour", draft.ingredients)
        assertEquals("Melt.\n\nCool.\n\nStir.", draft.steps)
        assertEquals("8", draft.servings)
        assertEquals("sweet, fast", draft.tags)
        assertEquals(listOf(0), draft.stepRows[2].buildsOn)
        assertTrue(draft.hasOverview)
    }

    @Test
    fun `keeps what belongs to rows that were not touched`() {
        val draft = draftOf(recipe).let { it.withIngredients(it.ingredients.replace("3 dl", "4 dl")) }
        val body = inputOf(draft, recipe)
        val (first, second, third) = rowsIn(body, "ingredients")

        assertEquals("i1", first["id"]?.jsonPrimitive?.content)
        assertEquals("b1", first["base_ingredient_id"]?.jsonPrimitive?.content)
        assertEquals("i2", second["id"]?.jsonPrimitive?.content)
        assertEquals(setOf("text"), third.keys)
        assertEquals("4 dl flour", third["text"]?.jsonPrimitive?.content)
    }

    @Test
    fun `steps keep their ingredients, order and pictures when a step is put in between`() {
        val before = draftOf(recipe)
        val draft = before.withSteps("Heat the oven.\n\n" + before.steps)
        val steps = rowsIn(inputOf(draft, recipe), "steps")

        assertEquals(listOf("Heat the oven.", "Melt.", "Cool.", "Stir."), steps.map { it["text"]?.jsonPrimitive?.content })
        assertEquals(listOf(1), numbers(steps[1], "ingredient_numbers"))
        assertEquals("s1", steps[1]["id"]?.jsonPrimitive?.content)
        assertEquals("5", steps[1]["minutes"]?.jsonPrimitive?.content)
        assertEquals(listOf(3), numbers(steps[3], "ingredient_numbers"))
        assertEquals(listOf(2), numbers(steps[3], "builds_on"))
        assertEquals("p1", (steps[3]["image_ids"] as JsonArray).single().jsonPrimitive.content)
        assertNull(steps[0]["id"])
    }

    @Test
    fun `steps follow their ingredients when a line is put first`() {
        val before = draftOf(recipe)
        val draft = before.withIngredients("2 eggs\n" + before.ingredients)

        assertEquals(listOf(1), draft.stepRows[0].ingredients)
        assertEquals(listOf(3), draft.stepRows[2].ingredients)
    }

    @Test
    fun `reads numbers the way they are written`() {
        val body = inputOf(RecipeDraft(title = " Bread ", servings = "1,5", finishedWeight = "", prepMinutes = "x"), null)

        assertEquals("Bread", body["title"]?.jsonPrimitive?.content)
        assertEquals("1.5", body["servings"]?.jsonPrimitive?.content)
        assertEquals(JsonNull, body["finished_weight_g"])
        assertEquals(JsonNull, body["prep_minutes"])
        assertEquals(JsonNull, body["source_relation"])
        assertEquals("4", inputOf(RecipeDraft(title = "x"), null)["servings"]?.jsonPrimitive?.content)
    }

    @Test
    fun `makes an overview and takes it away without losing what goes into the steps`() {
        val draft = RecipeDraft(
            title = "Cake",
            ingredients = "100 g butter\n3 dl flour\n2 eggs",
            steps = "Melt the butter.\n\nWhisk the eggs.\n\nStir in the flour.",
        ).let { it.withSteps(it.steps).copy(stepRows = List(3) { StepDraft() }) }.withOverview()

        assertTrue(draft.hasOverview)
        assertNotNull(draft.overview())
        val without = draft.withoutOverview()
        assertFalse(without.hasOverview)
        assertEquals(draft.stepRows.map { it.ingredients }, without.stepRows.map { it.ingredients })
    }

    @Test
    fun `only one step continues with the result of another`() {
        val draft = RecipeDraft(stepRows = List(4) { StepDraft(summary = "$it") })
            .continuing(1, 0, on = true)
            .continuing(3, 0, on = true)

        assertEquals(emptyList(), draft.stepRows[1].buildsOn)
        assertEquals(listOf(0), draft.stepRows[3].buildsOn)
        assertTrue(areRelated(draft.stepRows, 3, 0))
        assertFalse(areRelated(draft.stepRows, 1, 0))
    }

    @Test
    fun `corrects a misspelled line where it stands`() {
        val draft = RecipeDraft(ingredients = "100 g buter\n3 dl flour").correcting("100 g buter", "100 g butter")

        assertEquals("100 g butter\n3 dl flour", draft.ingredients)
    }

    @Test
    fun `goes to text and back`() {
        val draft = draftOf(recipe)

        assertEquals(draft, wire.decodeFromString<RecipeDraft>(wire.encodeToString(draft)))
    }
}
