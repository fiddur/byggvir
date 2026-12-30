package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals

class MarkdownTest {
    @Test
    fun `reads the usual marks`() {
        assertEquals(
            listOf(
                Block.Heading(1, listOf(Span("Bröd"))),
                Block.Text(
                    listOf(
                        Span("Ett "),
                        Span("gott", bold = true),
                        Span(" och "),
                        Span("enkelt", italic = true),
                        Span(" bröd\nnästa rad"),
                    ),
                ),
                Block.Items(null, listOf(listOf(Block.Text(listOf(Span("a")))), listOf(Block.Text(listOf(Span("b")))))),
                Block.Items(3, listOf(listOf(Block.Text(listOf(Span("c")))))),
            ),
            markdown("# Bröd\n\nEtt **gott** och _enkelt_ bröd\nnästa rad\n\n- a\n- b\n\n3. c"),
        )
    }

    @Test
    fun `shows pictures on their own and only from safe places`() {
        assertEquals(
            listOf(
                Block.Text(listOf(Span("före"))),
                Block.Picture("/img/a.jpg", "kaka"),
                Block.Text(listOf(Span("efter x"))),
            ),
            markdown("före ![kaka](/img/a.jpg) efter ![x](http://example.org/a.jpg)"),
        )
    }

    @Test
    fun `links only where a link may go`() {
        assertEquals(
            listOf(Block.Text(listOf(Span("a", link = "https://example.org"), Span(" b "), Span("/r/x", link = "/r/x")))),
            markdown("[a](https://example.org) [b](javascript:alert(1)) [/r/x](/r/x)"),
        )
        assertEquals("//evil.example", (markdown("[//evil.example](//evil.example)").single() as Block.Text).spans.single().text)
        assertEquals(null, (markdown("[a](//evil.example)").single() as Block.Text).spans.single().link)
    }

    @Test
    fun `shows html as text`() {
        assertEquals("<b>hej</b> du", markdownText("<b>hej</b>\ndu"))
        assertEquals("<div>hej</div>", markdownText("<div>hej</div>"))
    }

    @Test
    fun `tells the plain words`() {
        assertEquals("Bröd Ett gott bröd a b", markdownText("# Bröd\n\nEtt **gott**\nbröd ![x](/img/a.jpg)\n\n* a\n* b"))
        assertEquals("", markdownText(""))
    }

    @Test
    fun `marks and unmarks the chosen words`() {
        val bold = markMarkdown(MarkdownKind.BOLD, Marking("ett gott bröd", 4, 8))
        assertEquals(Marking("ett **gott** bröd", 6, 10), bold)
        assertEquals(Marking("ett gott bröd", 4, 8), markMarkdown(MarkdownKind.BOLD, bold))
        assertEquals(Marking("- a\n- b", 0, 7), markMarkdown(MarkdownKind.LIST, Marking("a\nb", 0, 3)))
        assertEquals(Marking("a\nb", 0, 3), markMarkdown(MarkdownKind.LIST, Marking("- a\n- b", 0, 7)))
        assertEquals(Marking("[a](https://)", 4, 12), markMarkdown(MarkdownKind.LINK, Marking("a", 0, 1)))
        assertEquals(Marking("a\n\n![](/x)\n\nb", 5, 5), insertPictures("a\nb", 1, listOf("/x")))
    }
}
