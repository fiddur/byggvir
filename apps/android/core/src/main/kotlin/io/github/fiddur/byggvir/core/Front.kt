package io.github.fiddur.byggvir.core

data class RecipeFilter(
    val words: String = "",
    val categories: Set<String> = emptySet(),
    val tags: Set<String> = emptySet(),
    val freeFrom: Set<Allergen> = emptySet(),
) {
    val isOn: Boolean get() = words.isNotBlank() || hasChoices

    val hasChoices: Boolean get() = categories.isNotEmpty() || tags.isNotEmpty() || freeFrom.isNotEmpty()
}

data class FrontRow(val category: Category, val recipes: List<RecipeSummary>)

data class Front(
    val latest: List<RecipeSummary>,
    val showsAll: Boolean,
    val rows: List<FrontRow>,
    val tags: List<Named>,
    val freeFrom: List<Allergen>,
)

private const val ACROSS = 12

fun frontOf(recipes: List<RecipeSummary>, categories: List<Category>): Front = Front(
    latest = recipes.take(ACROSS),
    showsAll = recipes.size <= ACROSS,
    rows = categories.filter { it.showOnFront }
        .map { category -> FrontRow(category, recipes.filter { it.isIn(category.slug) }.take(ACROSS)) }
        .filter { it.recipes.isNotEmpty() },
    tags = recipes.flatMap { it.tags }.distinctBy { it.slug }.filter { allergenClaim(it.name) == null }
        .sortedBy { foldText(it.name) },
    freeFrom = Allergen.entries.filter { id -> recipes.any { id in it.freeFrom } && recipes.any { id in it.allergens } },
)

fun RecipeSummary.isIn(category: String): Boolean = categories.any { it.slug == category }

private val gap = Regex("$SPACE+")

private fun RecipeSummary.says(word: String): Boolean =
    word in foldText(title) ||
        word in foldText(description) ||
        tags.any { allergenClaim(it.name) == null && word in foldText(it.name) } ||
        categories.any { word in foldText(it.name) }

fun RecipeSummary.passes(filter: RecipeFilter): Boolean =
    filter.categories.all(::isIn) &&
        filter.tags.all { slug -> tags.any { it.slug == slug } } &&
        freeFrom.containsAll(filter.freeFrom)

fun found(recipes: List<RecipeSummary>, filter: RecipeFilter, byWords: Set<String>?): List<RecipeSummary> {
    val words = foldText(filter.words).split(gap).filter(String::isNotEmpty)

    return recipes.filter { recipe ->
        recipe.passes(filter) &&
            (words.isEmpty() || (byWords?.contains(recipe.id) ?: words.all(recipe::says)))
    }
}
