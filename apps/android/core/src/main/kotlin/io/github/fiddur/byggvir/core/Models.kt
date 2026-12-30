package io.github.fiddur.byggvir.core

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNamingStrategy

@OptIn(ExperimentalSerializationApi::class)
val wire = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    coerceInputValues = true
    namingStrategy = JsonNamingStrategy.SnakeCase
}

@Serializable
data class Ingredient(
    val id: String,
    val isHeader: Boolean,
    val text: String,
    val amount: Double? = null,
    val amountMax: Double? = null,
    val unit: String? = null,
    val food: String? = null,
    val note: String? = null,
    val gPerDl: Double? = null,
    val allergens: List<Allergen> = emptyList(),
    val allergensAssessed: Boolean = false,
    val baseIngredientId: String? = null,
    val subRecipeId: String? = null,
    val madeWithRecipeId: String? = null,
) {
    val measured: MeasuredRow get() = MeasuredRow(amount, amountMax, unit, note, gPerDl)
}

@Serializable
data class Step(
    val id: String,
    val text: String,
    val minutes: Int? = null,
    val ingredientIds: List<String> = emptyList(),
    val baseStepId: String? = null,
    val summary: String? = null,
    val buildsOn: List<Int> = emptyList(),
    val startsDuring: Int? = null,
    val alongside: Int? = null,
    val imageIds: List<String> = emptyList(),
)

@Serializable
data class Named(val id: String, val name: String, val slug: String)

@Serializable
data class Category(
    val id: String,
    val name: String,
    val slug: String,
    val description: String = "",
    val showOnFront: Boolean = true,
    val position: Int = 0,
)

@Serializable
data class RecipeRef(val id: String, val slug: String, val title: String)

@Serializable
data class RecipeSummary(
    val id: String,
    val slug: String,
    val title: String,
    val description: String = "",
    val imageId: String? = null,
    val isPublic: Boolean = false,
    val isDraft: Boolean = false,
    val variantOf: String? = null,
    val rating: Double? = null,
    val ratingCount: Int = 0,
    val categories: List<Named> = emptyList(),
    val tags: List<Named> = emptyList(),
    val allergens: List<Allergen> = emptyList(),
    val freeFrom: List<Allergen> = emptyList(),
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
enum class SourceRelation {
    @SerialName("copy")
    COPY,

    @SerialName("adapted")
    ADAPTED,
}

@Serializable
enum class NutritionState {
    @SerialName("complete")
    COMPLETE,

    @SerialName("nearly")
    NEARLY,

    @SerialName("at_least")
    AT_LEAST,

    @SerialName("incomplete")
    INCOMPLETE,
}

@Serializable
data class NutritionGap(val name: String, val reason: String, val share: Double? = null)

@Serializable
data class RecipeNutrition(
    val state: NutritionState,
    val weightG: Double,
    val weightBasis: String,
    val portions: Double? = null,
    @SerialName("per_100_g") val perHundred: Map<String, Double> = emptyMap(),
    val perPortion: Map<String, Double>? = null,
    val atLeast: List<String> = emptyList(),
    val missing: List<NutritionGap> = emptyList(),
)

@Serializable
data class Recipe(
    val id: String,
    val slug: String,
    val title: String,
    val description: String = "",
    val imageId: String? = null,
    val isPublic: Boolean = false,
    val isDraft: Boolean = false,
    val variantOf: String? = null,
    val rating: Double? = null,
    val ratingCount: Int = 0,
    val categories: List<Named> = emptyList(),
    val tags: List<Named> = emptyList(),
    val allergens: List<Allergen> = emptyList(),
    val freeFrom: List<Allergen> = emptyList(),
    val createdAt: String = "",
    val updatedAt: String = "",
    val servings: Double? = null,
    val servingsText: String? = null,
    val finishedWeightG: Double? = null,
    val nutrition: RecipeNutrition? = null,
    val prepMinutes: Int? = null,
    val cookMinutes: Int? = null,
    val sourceUrl: String? = null,
    val sourceName: String? = null,
    val sourceRelation: SourceRelation? = null,
    val ingredients: List<Ingredient> = emptyList(),
    val steps: List<Step> = emptyList(),
    val base: RecipeRef? = null,
    val variations: List<RecipeRef> = emptyList(),
    val myRating: Int? = null,
    val shareUrl: String? = null,
)

@Serializable
enum class Role {
    @SerialName("admin")
    ADMIN,

    @SerialName("editor")
    EDITOR,
}

@Serializable
data class Account(val id: String, val name: String, val email: String? = null, val role: Role, val createdAt: String)

@Serializable
data class Me(
    val account: Account? = null,
    val needsSetup: Boolean = false,
    val googleEnabled: Boolean = false,
    val siteName: String = "Byggvir",
    val langs: List<Lang> = listOf(Lang.SV, Lang.EN),
    val defaultLang: Lang = Lang.SV,
    val changelogUnread: Int = 0,
)

@Serializable
data class SiteSettings(
    val siteName: String = "Byggvir",
    val intro: String = "",
    val langs: List<Lang> = listOf(Lang.SV, Lang.EN),
    val defaultLang: Lang = Lang.SV,
    val commentsUrl: String = "",
    val commentsSite: String = "",
    val grottiUrl: String = "",
    val contactName: String = "",
    val contactEmail: String = "",
    val logoUrl: String? = null,
    val iconUrl: String? = null,
)

@Serializable
data class InBothLanguages(val sv: String, val en: String) {
    fun inLang(lang: Lang): String = if (lang == Lang.SV) sv else en
}

@Serializable
data class ChangelogEntry(
    val id: Int,
    val date: String,
    val title: InBothLanguages,
    val text: InBothLanguages,
    val isNew: Boolean = false,
)

@Serializable
data class ChangelogView(val entries: List<ChangelogEntry> = emptyList(), val unread: Int = 0)

@Serializable
data class GoogleSettings(val clientId: String? = null, val source: String? = null, val redirectUri: String = "")

@Serializable
data class GrottiConnection(
    val address: String,
    val name: String,
    val state: String,
    val canAdd: Boolean = false,
    val canCompare: Boolean = false,
    val connectedAt: String = "",
)

@Serializable
data class GrottiSettings(val connection: GrottiConnection? = null, val suggestedAddress: String? = null)

@Serializable
data class ShoppingList(
    val id: String,
    val name: String,
    val householdId: String? = null,
    val householdName: String? = null,
)

@Serializable
data class ShoppingComparison(
    val compared: Boolean,
    val why: String? = null,
    val rows: List<ShoppingRow> = emptyList(),
)

@Serializable
data class PasskeyInfo(val id: String, val name: String, val createdAt: String)

@Serializable
data class TokenInfo(
    val id: String,
    val name: String,
    val createdAt: String,
    val lastUsedAt: String? = null,
    val readOnly: Boolean = false,
)

@Serializable
data class Credentials(
    val passkeys: List<PasskeyInfo> = emptyList(),
    val googleLinked: Boolean = false,
    val tokens: List<TokenInfo> = emptyList(),
    val apps: List<TokenInfo> = emptyList(),
)

@Serializable
data class InviteInfo(
    val id: String,
    val role: Role,
    val note: String = "",
    val createdAt: String,
    val expiresAt: String,
    val usedAt: String? = null,
    val multiUse: Boolean = false,
    val useCount: Int = 0,
)

@Serializable
data class DeviceLink(val url: String, val expiresAt: String)

@Serializable
data class NutritionFoodHit(
    val id: String,
    val name: String,
    val nameEn: String? = null,
    val source: String = "",
    val energyKcal: Double? = null,
    val fat: Double? = null,
    val carbohydrate: Double? = null,
    val protein: Double? = null,
)

@Serializable
data class FoodRef(val id: String, val name: String)

@Serializable
data class Food(
    val id: String,
    val name: String,
    val gPerDl: Double? = null,
    val gPerDlSource: String? = null,
    val gPerPiece: Double? = null,
    val gPerPieceSource: String? = null,
    val allergens: List<Allergen> = emptyList(),
    val allergensSource: String? = null,
    val nutritionSource: String? = null,
    val nutritionFood: NutritionFoodHit? = null,
    val baseFood: FoodRef? = null,
    val recipe: RecipeRef? = null,
    val energyKcal: Double? = null,
    val nutritionSuggestions: List<NutritionFoodHit> = emptyList(),
    val recipeCount: Int = 0,
    val nutrition: Map<String, Double> = emptyMap(),
    val nutritionOwn: Map<String, Double> = emptyMap(),
)

@Serializable
data class IngredientHint(
    val row: Int,
    val text: String,
    val food: String,
    val suggestion: String? = null,
    val corrected: String? = null,
    val isNew: Boolean = false,
    val needsWeight: Boolean = false,
)

@Serializable
data class NutritionCheckGap(
    val food: String,
    val text: String,
    val reason: String,
    val suggestion: NutritionFoodHit? = null,
    val recipe: RecipeRef? = null,
    val inside: List<String> = emptyList(),
)

@Serializable
data class NutritionCheck(
    val available: Boolean = false,
    val nutrition: RecipeNutrition? = null,
    val gaps: List<NutritionCheckGap> = emptyList(),
)

@Serializable
data class IngredientCheck(val hints: List<IngredientHint> = emptyList(), val nutrition: NutritionCheck = NutritionCheck())

@Serializable
data class NutritionImport(
    val state: String,
    val total: Int = 0,
    val done: Int = 0,
    val skipped: Int = 0,
    val startedAt: String? = null,
    val finishedAt: String? = null,
    val error: String? = null,
    val foodCount: Int = 0,
)

@Serializable
data class AndroidApp(val size: Long, val sha256: String)

@Serializable
data class VersionInfo(
    val name: String,
    val version: String,
    val oldestApp: String = "0.0.0",
    val androidApp: AndroidApp? = null,
)

@Serializable
data class Recipes(val recipes: List<RecipeSummary> = emptyList())

@Serializable
data class Categories(val categories: List<Category> = emptyList())

@Serializable
data class Foods(val foods: List<Food> = emptyList())

@Serializable
data class NutritionFoods(val foods: List<NutritionFoodHit> = emptyList())

@Serializable
data class Accounts(val accounts: List<Account> = emptyList())

@Serializable
data class Invites(val invites: List<InviteInfo> = emptyList())

@Serializable
data class ShoppingLists(val lists: List<ShoppingList> = emptyList())

@Serializable
data class Imported(val recipe: Recipe, val structured: Boolean = true)

@Serializable
data class StoredImage(val imageId: String)

@Serializable
data class MadeToken(val token: String)

@Serializable
data class LeadsTo(val url: String)

@Serializable
data class Added(val added: Int)

@Serializable
data class MadeInvite(val id: String, val url: String, val multiUse: Boolean = false)
