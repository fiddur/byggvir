package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class FrontTest {
    private val baking = Named("c1", "Bröd", "brod")
    private val everyday = Named("c2", "Vardagsmat", "vardagsmat")
    private val fast = Named("t1", "snabbt", "snabbt")

    private fun recipe(id: String, title: String, vararg into: Named, tags: List<Named> = emptyList(), free: List<Allergen> = emptyList(), has: List<Allergen> = emptyList()) =
        RecipeSummary(id, id, title, categories = into.toList(), tags = tags, freeFrom = free, allergens = has)

    private val recipes = listOf(
        recipe("1", "Limpa", baking, has = listOf(Allergen.GLUTEN)),
        recipe("2", "Ärtsoppa", everyday, tags = listOf(fast), free = listOf(Allergen.GLUTEN, Allergen.EGG)),
        recipe("3", "Pannkakor", everyday, has = listOf(Allergen.GLUTEN, Allergen.EGG)),
    )
    private val categories = listOf(
        Category("c2", "Vardagsmat", "vardagsmat"),
        Category("c1", "Bröd", "brod", showOnFront = false),
        Category("c3", "Dryck", "dryck"),
    )

    @Test
    fun `shows the chosen categories that have something in them`() {
        val front = frontOf(recipes, categories)

        assertTrue(front.showsAll)
        assertEquals(listOf("Vardagsmat"), front.rows.map { it.category.name })
        assertEquals(listOf(fast), front.tags)
        assertEquals(setOf(Allergen.GLUTEN, Allergen.EGG), front.freeFrom.toSet())
        assertFalse(frontOf(List(13) { recipes[0].copy(id = "$it") }, categories).showsAll)
    }

    @Test
    fun `finds by words in any order, in capitals or not`() {
        fun titles(filter: RecipeFilter, byWords: Set<String>? = null) = found(recipes, filter, byWords).map { it.title }

        assertEquals(listOf("Ärtsoppa"), titles(RecipeFilter("vardagsmat ÄRTsoppa")))
        assertEquals(listOf("Limpa"), titles(RecipeFilter("BRÖD")))
        assertEquals(listOf("Pannkakor"), titles(RecipeFilter("mjölk"), byWords = setOf("3")))
        assertEquals(emptyList(), titles(RecipeFilter("soppa", categories = setOf("brod"))))
        assertEquals(listOf("Ärtsoppa"), titles(RecipeFilter(freeFrom = setOf(Allergen.EGG))))
        assertEquals(3, titles(RecipeFilter()).size)
    }
}
