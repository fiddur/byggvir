package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class FoodsTest {
    private val flour = Food("f1", "Vetemjöl", gPerDl = 60.0, gPerDlSource = "built_in", energyKcal = 351.456)

    @Test
    fun `reads typed numbers with a comma, a dot or a unit`() {
        assertEquals(Typed(55.5), readTyped(" 55,5 g", gramsPerDl))
        assertEquals(Typed(55.0), readTyped("55", gramsPerDl))
        assertEquals(Typed(null), readTyped("  ", gramsPerDl))
        assertEquals(Typed(null, isWrong = true), readTyped("0", gramsPerDl))
        assertEquals(Typed(null, isWrong = true), readTyped("much", gramsPerDl))
        assertEquals(Typed(null, isWrong = true), readTyped("NaN", gramsPerDl))
    }

    @Test
    fun `writes numbers with at most two decimals`() {
        assertEquals("351,46", numberText(351.456, Lang.SV))
        assertEquals("351.46", numberText(351.456, Lang.EN))
        assertEquals("1200", numberText(1200.0, Lang.SV))
        assertEquals("", numberText(null, Lang.SV))
    }

    @Test
    fun `tells where the values come from`() {
        fun textOf(food: Food) = foodSourceText(food, Lang.EN)

        assertEquals(EditorText.NUTRITION_MISSING.en, textOf(flour))
        assertEquals(EditorText.NUTRITION_NOT_COUNTED.en, textOf(flour.copy(nutritionSource = "not_counted")))
        assertEquals(
            "Wheat · 351.46 kcal",
            textOf(flour.copy(nutritionSource = "built_in", nutritionFood = NutritionFoodHit("n", "Wheat"))),
        )
        assertEquals(
            "${EditorText.NUTRITION_BUILDS_ON.en} Rye · 351.46 kcal",
            textOf(flour.copy(nutritionSource = "base_food", baseFood = FoodRef("f2", "Rye"))),
        )
    }

    @Test
    fun `an ingredient nobody has checked says so`() {
        assertEquals(EditorText.ALLERGENS_UNCHECKED.sv, allergensText(flour, Lang.SV))
        assertEquals(EditorText.ALLERGENS_NONE.sv, allergensText(flour.copy(allergensSource = "own"), Lang.SV))
        assertEquals(
            "gluten",
            allergensText(flour.copy(allergens = listOf(Allergen.GLUTEN), allergensSource = "built_in"), Lang.EN),
        )
    }

    @Test
    fun `finds the line where the cursor is`() {
        val text = "1 egg\n 2 dl milk \nsalt"

        assertEquals("1 egg", lineAt(text, 0))
        assertEquals("1 egg", lineAt(text, 5))
        assertEquals("2 dl milk", lineAt(text, 6))
        assertEquals("salt", lineAt(text, text.length))
        assertEquals("", lineAt("", 0))
    }

    @Test
    fun `leaves the line being written alone`() {
        val check = IngredientCheck(
            listOf(
                IngredientHint(0, "1 dl mjok", "mjok", corrected = "1 dl mjölk"),
                IngredientHint(1, "2 dl Mjok", "Mjok", corrected = "2 dl mjölk"),
                IngredientHint(2, "gone", "gone"),
            ),
        )
        val left = hintsLeft(check, setOf("1 dl mjok", "2 dl Mjok"), writing = null)

        assertEquals(2, left.size)
        assertEquals(1, onePerFood(left).size)
        assertEquals(listOf("2 dl Mjok"), hintsLeft(check, setOf("1 dl mjok", "2 dl Mjok"), "1 dl mjok").map { it.text })
    }

    @Test
    fun `tells if the nutrition can be counted`() {
        fun held(state: NutritionState, portion: Map<String, Double>?) = NutritionCheck(
            available = true,
            nutrition = RecipeNutrition(state, 500.0, "raw", 4.0, mapOf("energy_kcal" to 250.4), portion),
        )

        assertNull(statusText(NutritionCheck(), Lang.EN))
        assertEquals(EditorText.STATUS_INCOMPLETE.en, statusText(held(NutritionState.INCOMPLETE, null), Lang.EN))
        assertEquals(
            "${EditorText.STATUS_COMPLETE.en} 313 kcal ${EditorText.PER_PORTION.en}.",
            statusText(held(NutritionState.COMPLETE, mapOf("energy_kcal" to 312.6)), Lang.EN),
        )
        assertEquals(
            "${EditorText.STATUS_AT_LEAST.en} 250 kcal ${EditorText.PER_100_G.en}.",
            statusText(held(NutritionState.AT_LEAST, null), Lang.EN),
        )
    }

    @Test
    fun `finds the ingredients of a recipe`() {
        val recipe = Recipe(
            "r",
            "r",
            "R",
            ingredients = listOf(Ingredient("a", true, "# Vetemjöl", food = "Vetemjöl"), Ingredient("b", false, "Salt", food = "Salt")),
        )

        assertEquals(setOf("salt"), foodsIn(recipe))
        assertEquals(true, FoodView.NO_NUTRITION.holds(flour))
        assertEquals(false, FoodView.MISSING.holds(flour))
    }
}
