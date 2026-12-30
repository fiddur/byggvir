package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.R
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.RecipeSummary
import io.github.fiddur.byggvir.core.SiteText
import io.github.fiddur.byggvir.core.markdownText
import java.util.Locale
import kotlin.math.roundToInt

val recipeCells = GridCells.Adaptive(158.dp)

fun belowBar(padding: PaddingValues, forButton: Boolean = false): PaddingValues =
    PaddingValues(16.dp, 0.dp, 16.dp, padding.calculateBottomPadding() + if (forButton) 96.dp else 24.dp)

@Composable
fun Stars(rating: Double?, count: Int, modifier: Modifier = Modifier) {
    if (rating == null) return
    val full = rating.roundToInt().coerceIn(0, 5)
    val told = "${say(SiteText.RATING)} ${String.format(Locale.ROOT, "%.1f", rating)} / 5 ($count ${say(SiteText.RATINGS)})"
    val star = colors.star
    val dim = colors.line

    Text(
        buildAnnotatedString {
            withStyle(SpanStyle(star)) { append("★".repeat(full)) }
            withStyle(SpanStyle(dim)) { append("★".repeat(5 - full)) }
        },
        modifier.semantics { contentDescription = told },
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
fun Thumb(imageId: String?, modifier: Modifier = Modifier) {
    val site = LocalSite.current

    if (imageId == null) {
        Box(modifier.background(colors.tones[0]), contentAlignment = Alignment.Center) {
            Image(painterResource(R.drawable.bowl), null, Modifier.fillMaxSize(0.5f), alpha = 0.85f)
        }
    } else {
        AsyncImage(
            remember(site, imageId) { site.picture(imageId, isSmall = true) },
            null,
            modifier.background(colors.tones[0]),
            contentScale = ContentScale.Crop,
        )
    }
}

@Composable
fun RecipeCard(recipe: RecipeSummary, modifier: Modifier = Modifier, isDetailed: Boolean = false, onClick: () -> Unit) {
    val description = remember(recipe.description) { markdownText(recipe.description) }

    Column(
        modifier
            .testTag("recipe_card")
            .clip(RoundedCornerShape(16.dp))
            .background(colors.surface)
            .clickable(onClick = onClick),
    ) {
        Box {
            Thumb(recipe.imageId, Modifier.fillMaxWidth().aspectRatio(4f / 3))
            if (!recipe.isPublic || recipe.isDraft) {
                Row(
                    Modifier.padding(8.dp).clip(CircleShape).background(colors.surface).padding(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    if (recipe.isDraft) {
                        Text(say(SiteText.DRAFT), style = MaterialTheme.typography.labelMedium)
                    } else {
                        Drawing(Icons.lock, label = say(EditorText.HIDDEN), size = 16.dp)
                    }
                }
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                recipe.title,
                style = MaterialTheme.typography.titleSmall,
                minLines = if (isDetailed) 1 else 2,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (isDetailed && description.isNotEmpty()) {
                Text(
                    description,
                    color = colors.quiet,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Stars(recipe.rating, recipe.ratingCount)
        }
    }
}

fun LazyGridScope.recipeCards(recipes: List<RecipeSummary>, isDetailed: Boolean = false, onOpen: (RecipeSummary) -> Unit) =
    items(recipes, key = { it.id }, contentType = { "card" }) { recipe ->
        RecipeCard(recipe, Modifier.animateItem(), isDetailed) { onOpen(recipe) }
    }
