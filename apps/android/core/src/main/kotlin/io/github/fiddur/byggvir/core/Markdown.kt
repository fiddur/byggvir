package io.github.fiddur.byggvir.core

import org.commonmark.ext.autolink.AutolinkExtension
import org.commonmark.ext.gfm.strikethrough.Strikethrough
import org.commonmark.ext.gfm.strikethrough.StrikethroughExtension
import org.commonmark.node.BlockQuote
import org.commonmark.node.BulletList
import org.commonmark.node.Code
import org.commonmark.node.Emphasis
import org.commonmark.node.FencedCodeBlock
import org.commonmark.node.HardLineBreak
import org.commonmark.node.HtmlBlock
import org.commonmark.node.HtmlInline
import org.commonmark.node.Image
import org.commonmark.node.IndentedCodeBlock
import org.commonmark.node.Link
import org.commonmark.node.Node
import org.commonmark.node.OrderedList
import org.commonmark.node.SoftLineBreak
import org.commonmark.node.StrongEmphasis
import org.commonmark.node.ThematicBreak
import org.commonmark.parser.Parser

data class Span(
    val text: String,
    val bold: Boolean = false,
    val italic: Boolean = false,
    val struck: Boolean = false,
    val code: Boolean = false,
    val link: String? = null,
)

sealed interface Block {
    data class Text(val spans: List<Span>) : Block

    data class Heading(val level: Int, val spans: List<Span>) : Block

    data class Items(val first: Int?, val items: List<List<Block>>) : Block

    data class Quote(val blocks: List<Block>) : Block

    data class Literal(val text: String) : Block

    data class Picture(val url: String, val alt: String) : Block

    data object Line : Block
}

private val extensions = listOf(AutolinkExtension.create(), StrikethroughExtension.create())
private val parser = Parser.builder().extensions(extensions).build()

private val controls = Regex("\\p{Cc}")
private val linkable = Regex("^(?:https?://|mailto:|#|/(?![/\\\\]))", RegexOption.IGNORE_CASE)
private val picture = Regex("^(?:https://|/(?![/\\\\]))", RegexOption.IGNORE_CASE)

private fun cleanUrl(url: String): String = url.trim().replace(controls, "")

private val Node.children: List<Node>
    get() = generateSequence(firstChild) { it.next }.toList()

private fun Node.words(): String = when (this) {
    is org.commonmark.node.Text -> literal
    is Code -> literal
    is SoftLineBreak, is HardLineBreak -> " "
    else -> children.joinToString("") { it.words() }
}

private sealed interface Piece {
    data class Words(val span: Span) : Piece

    data class Shown(val picture: Block.Picture) : Piece
}

private fun pieces(node: Node, style: Span): List<Piece> = when (node) {
    is org.commonmark.node.Text -> listOf(Piece.Words(style.copy(text = node.literal)))

    is Code -> listOf(Piece.Words(style.copy(text = node.literal, code = true)))

    is HtmlInline -> listOf(Piece.Words(style.copy(text = node.literal)))

    is SoftLineBreak, is HardLineBreak -> listOf(Piece.Words(style.copy(text = "\n")))

    is Emphasis -> node.children.flatMap { pieces(it, style.copy(italic = true)) }

    is StrongEmphasis -> node.children.flatMap { pieces(it, style.copy(bold = true)) }

    is Strikethrough -> node.children.flatMap { pieces(it, style.copy(struck = true)) }

    is Link -> {
        val url = cleanUrl(node.destination).takeIf(linkable::containsMatchIn)
        node.children.flatMap { pieces(it, style.copy(link = url ?: style.link)) }
    }

    is Image -> {
        val url = cleanUrl(node.destination)
        val alt = node.words()
        if (picture.containsMatchIn(url)) {
            listOf(Piece.Shown(Block.Picture(url, alt)))
        } else {
            listOf(Piece.Words(style.copy(text = alt)))
        }
    }

    else -> node.children.flatMap { pieces(it, style) }
}

private fun joined(spans: List<Span>): List<Span> = spans.fold(emptyList()) { held, span ->
    val last = held.lastOrNull()
    if (last != null && last.copy(text = "") == span.copy(text = "")) {
        held.dropLast(1) + last.copy(text = last.text + span.text)
    } else {
        held + span
    }
}

private fun trimmed(spans: List<Span>): List<Span> {
    val start = spans.dropWhile { it.text.isBlank() }.mapIndexed { at, span ->
        if (at == 0) span.copy(text = span.text.trimStart()) else span
    }
    val end = start.dropLastWhile { it.text.isBlank() }

    return end.mapIndexed { at, span -> if (at == end.lastIndex) span.copy(text = span.text.trimEnd()) else span }
}

private fun paragraph(node: Node): List<Block> {
    val blocks = mutableListOf<Block>()
    val words = mutableListOf<Span>()
    fun flush() {
        trimmed(joined(words)).takeIf { it.isNotEmpty() }?.let { blocks += Block.Text(it) }
        words.clear()
    }
    pieces(node, Span("")).forEach {
        when (it) {
            is Piece.Words -> words += it.span

            is Piece.Shown -> {
                flush()
                blocks += it.picture
            }
        }
    }
    flush()

    return blocks
}

private fun items(node: Node): List<List<Block>> = node.children.map { blocksIn(it) }

private fun blocksIn(node: Node): List<Block> = node.children.flatMap { child ->
    when (child) {
        is org.commonmark.node.Heading -> paragraph(child).map {
            if (it is Block.Text) Block.Heading(child.level, it.spans) else it
        }

        is BulletList -> listOf(Block.Items(null, items(child)))

        is OrderedList -> listOf(Block.Items(child.markerStartNumber ?: 1, items(child)))

        is BlockQuote -> listOf(Block.Quote(blocksIn(child)))

        is FencedCodeBlock -> listOf(Block.Literal(child.literal.trimEnd()))

        is IndentedCodeBlock -> listOf(Block.Literal(child.literal.trimEnd()))

        is HtmlBlock -> listOf(Block.Text(listOf(Span(child.literal.trim()))))

        is ThematicBreak -> listOf(Block.Line)

        else -> paragraph(child)
    }
}

fun markdown(source: String): List<Block> = blocksIn(parser.parse(source))

private val gapsInText = Regex("$SPACE+")

private fun wordsOf(block: Block): String = when (block) {
    is Block.Text -> block.spans.joinToString("") { it.text }
    is Block.Heading -> block.spans.joinToString("") { it.text }
    is Block.Items -> block.items.joinToString(" ") { item -> item.joinToString(" ", transform = ::wordsOf) }
    is Block.Quote -> block.blocks.joinToString(" ", transform = ::wordsOf)
    is Block.Literal -> block.text
    is Block.Picture, Block.Line -> ""
}

fun markdownText(source: String): String =
    markdown(source).joinToString(" ", transform = ::wordsOf).replace(gapsInText, " ").trim()

data class Marking(val value: String, val start: Int, val end: Int)

enum class MarkdownKind { BOLD, ITALIC, HEADING, LINK, LIST }

private const val LINK_START = "https://"

private fun wrapped(marking: Marking, mark: String): Marking = with(marking) {
    val before = start - mark.length
    if (before >= 0 && value.startsWith(mark, before) && value.startsWith(mark, end)) {
        Marking(
            value.substring(0, before) + value.substring(start, end) + value.substring(end + mark.length),
            before,
            end - mark.length,
        )
    } else {
        Marking(
            value.substring(0, start) + mark + value.substring(start, end) + mark + value.substring(end),
            start + mark.length,
            end + mark.length,
        )
    }
}

private fun linked(marking: Marking): Marking = with(marking) {
    Marking(
        "${value.substring(0, start)}[${value.substring(start, end)}]($LINK_START)${value.substring(end)}",
        end + 3,
        end + 3 + LINK_START.length,
    )
}

private fun prefixed(marking: Marking, prefix: String): Marking = with(marking) {
    val from = if (start == 0) 0 else value.lastIndexOf('\n', start - 1) + 1
    val to = value.indexOf('\n', end).let { if (it == -1) value.length else it }
    val lines = value.substring(from, to).split("\n")
    val held = lines.all { it.startsWith(prefix) }
    val made = lines.joinToString("\n") {
        if (held) it.removePrefix(prefix) else if (it.startsWith(prefix)) it else "$prefix$it"
    }
    val last = from + made.length

    Marking(value.substring(0, from) + made + value.substring(to), if (start == end) last else from, last)
}

fun markMarkdown(kind: MarkdownKind, marking: Marking): Marking = when (kind) {
    MarkdownKind.BOLD -> wrapped(marking, "**")
    MarkdownKind.ITALIC -> wrapped(marking, "_")
    MarkdownKind.LINK -> linked(marking)
    MarkdownKind.HEADING -> prefixed(marking, "# ")
    MarkdownKind.LIST -> prefixed(marking, "- ")
}

fun insertPictures(value: String, at: Int, urls: List<String>): Marking {
    val before = value.substring(0, at)
    val after = value.substring(at)
    val lead = if (before.isEmpty() || before.endsWith("\n\n")) "" else if (before.endsWith("\n")) "\n" else "\n\n"
    val trail = if (after.startsWith("\n\n")) "" else if (after.startsWith("\n")) "\n" else "\n\n"
    val caret = before.length + lead.length + 2
    val pictures = urls.joinToString("\n\n") { "![]($it)" }

    return Marking("$before$lead$pictures$trail$after", caret, caret)
}
