package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset
import coil3.compose.AsyncImage
import io.github.fiddur.byggvir.core.Block
import io.github.fiddur.byggvir.core.Span
import io.github.fiddur.byggvir.core.markdown

fun Modifier.outOfBounds(by: Dp): Modifier = layout { measurable, constraints ->
    val extra = by.roundToPx() * 2
    val placeable = measurable.measure(constraints.offset(horizontal = extra))
    layout((placeable.width - extra).coerceAtLeast(0), placeable.height) { placeable.place(-extra / 2, 0) }
}

fun linkStyle(accent: Color) = TextLinkStyles(SpanStyle(accent, textDecoration = TextDecoration.Underline))

private fun words(spans: List<Span>, accent: Color, onLink: (String) -> Unit): AnnotatedString = buildAnnotatedString {
    spans.forEach { span ->
        val look = SpanStyle(
            fontWeight = if (span.bold) FontWeight.Bold else null,
            fontStyle = if (span.italic) FontStyle.Italic else null,
            fontFamily = if (span.code) FontFamily.Monospace else null,
            textDecoration = if (span.struck) TextDecoration.LineThrough else null,
        )
        val link = span.link
        if (link == null) {
            withStyle(look) { append(span.text) }
        } else {
            withLink(LinkAnnotation.Clickable(link, linkStyle(accent)) { onLink(link) }) {
                withStyle(look) { append(span.text) }
            }
        }
    }
}

@Composable
fun Prose(source: String, onLink: (String) -> Unit, modifier: Modifier = Modifier) =
    Blocks(remember(source) { markdown(source) }, onLink, modifier)

@Composable
private fun Blocks(blocks: List<Block>, onLink: (String) -> Unit, modifier: Modifier = Modifier) {
    val accent = colors.accent
    val site = LocalSite.current
    val body = MaterialTheme.typography.bodyLarge

    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        blocks.forEach { block ->
            when (block) {
                is Block.Text -> Text(remember(block, accent) { words(block.spans, accent, onLink) }, style = body)

                is Block.Heading -> Text(
                    remember(block, accent) { words(block.spans, accent, onLink) },
                    Modifier.padding(top = 6.dp).semantics { heading() },
                    style = if (block.level <= 2) MaterialTheme.typography.titleLarge else MaterialTheme.typography.titleMedium,
                )

                is Block.Items -> Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    block.items.forEachIndexed { index, item ->
                        Row {
                            Text(block.first?.let { "${it + index}." } ?: "•", Modifier.width(26.dp), style = body)
                            Blocks(item, onLink, Modifier.weight(1f))
                        }
                    }
                }

                is Block.Quote -> Row(Modifier.height(IntrinsicSize.Min)) {
                    Box(Modifier.width(3.dp).fillMaxHeight().background(colors.rule))
                    Blocks(block.blocks, onLink, Modifier.padding(start = 12.dp))
                }

                is Block.Literal -> Text(
                    block.text,
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(colors.tones[0]).padding(12.dp),
                    style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                )

                is Block.Picture -> AsyncImage(
                    site.whole(block.url),
                    block.alt.ifEmpty { null },
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)),
                    contentScale = ContentScale.FillWidth,
                )

                Block.Line -> HorizontalDivider(color = colors.line)
            }
        }
    }
}
