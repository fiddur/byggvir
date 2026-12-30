package io.github.fiddur.byggvir.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.double
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.io.File
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals

private fun json(value: Any?): JsonElement = when (value) {
    null -> JsonNull
    is JsonElement -> value
    is String -> JsonPrimitive(value)
    is Number -> JsonPrimitive(value)
    is Boolean -> JsonPrimitive(value)
    is Lang -> JsonPrimitive(value.code)
    is Allergen -> JsonPrimitive(value.code)
    is List<*> -> JsonArray(value.map(::json))
    is Map<*, *> -> JsonObject(value.entries.associate { (key, held) -> "$key" to json(held) })
    else -> error("Cannot tell $value")
}

private fun differs(expected: JsonElement, actual: JsonElement): Boolean = when {
    expected is JsonObject && actual is JsonObject ->
        expected.keys != actual.keys || expected.any { (key, held) -> differs(held, actual.getValue(key)) }

    expected is JsonArray && actual is JsonArray ->
        expected.size != actual.size || expected.zip(actual).any { (a, b) -> differs(a, b) }

    expected is JsonPrimitive && actual is JsonPrimitive && !expected.isString && expected.doubleOrNull != null ->
        actual.doubleOrNull?.let { abs(it - expected.double) > 1e-9 * maxOf(1.0, abs(it)) } ?: true

    else -> expected != actual
}

private fun read(name: String): List<JsonObject> =
    wire.parseToJsonElement(File(System.getProperty("cases"), "$name.json").readText()).jsonArray.map { it.jsonObject }

private fun each(name: String, compare: (JsonObject) -> Pair<Any?, Any?>) {
    val wrong = read(name).mapNotNull { case ->
        val (expected, actual) = compare(case).let { (a, b) -> json(a) to json(b) }
        if (differs(expected, actual)) "$case\n  expected $expected\n  but was  $actual" else null
    }
    assertEquals("", wrong.joinToString("\n"), "${wrong.size} cases in $name differ from the web")
}

private fun JsonObject.text(key: String): String = getValue(key).jsonPrimitive.content
private fun JsonObject.textOrNull(key: String): String? = getValue(key).jsonPrimitive.contentOrNull
private fun JsonObject.number(key: String): Double = getValue(key).jsonPrimitive.double
private fun JsonObject.numberOrNull(key: String): Double? = getValue(key).jsonPrimitive.doubleOrNull
private fun JsonObject.int(key: String): Int = getValue(key).jsonPrimitive.int
private fun JsonObject.intOrNull(key: String): Int? = getValue(key).jsonPrimitive.intOrNull
private fun JsonObject.list(key: String): List<JsonElement> = getValue(key).jsonArray
private fun JsonObject.ints(key: String): List<Int> = list(key).map { it.jsonPrimitive.int }
private fun JsonObject.lang(): Lang = Lang.entries.single { it.code == text("lang") }
private fun inBoth(show: (Lang) -> String): List<String> = Lang.entries.map(show)

private fun parts(amount: Double?, max: Double?, unit: String?) =
    mapOf("amount" to amount, "amount_max" to max, "unit" to unit)

private fun told(steps: List<OverviewStep>) = steps.map {
    mapOf(
        "summary" to it.summary,
        "ingredients" to it.ingredients,
        "builds_on" to it.buildsOn,
        "starts_during" to it.startsDuring,
        "alongside" to it.alongside,
    )
}

class SharedCasesTest {
    @Test
    fun ingredientLines() = each("lines") { case ->
        val read = parseIngredientLine(case.text("line"))
        case["parsed"] to parts(read.amount, read.amountMax, read.unit) +
            mapOf("is_header" to read.isHeader, "food" to read.food, "note" to read.note)
    }

    @Test
    fun amounts() = each("amounts") { case ->
        case["parsed"] to parseAmount(case.text("text"))?.let { (read, about) ->
            parts(read.amount, read.amountMax, read.unit) + ("about" to about)
        }
    }

    @Test
    fun scaledNotes() = each("notes") { case ->
        case["scaled"] to scaleNote(case.text("note"), case.number("factor"), case.textOrNull("unit"), Lang.SV)
    }

    @Test
    fun measures() = each("measures") { case ->
        val written = case.getValue("row").jsonObject
        val row = MeasuredRow(
            written.numberOrNull("amount"),
            written.numberOrNull("amount_max"),
            written.textOrNull("unit"),
            written.textOrNull("note"),
            written.numberOrNull("g_per_dl"),
        )
        val shown = showMeasures(row, case.number("factor"), readMeasures(case.text("choice")), case.lang())

        listOf(case["shown"], case["conflict"]) to listOf(
            mapOf(
                "quantity" to shown.quantity,
                "also" to shown.also,
                "note" to shown.note,
                "estimated" to shown.estimated,
            ),
            measureConflict(row, case.lang()),
        )
    }

    @Test
    fun measureChoices() = each("choices") { case ->
        val choice = readMeasures(case.text("text"))
        assertEquals(choice, readMeasures(writeMeasures(choice)))
        case["choice"] to mapOf("mode" to choice.mode.code, "limit" to choice.limit)
    }

    @Test
    fun servings() = each("servings") { case ->
        val value = case.number("value")
        val base = case.number("base")
        case to case + mapOf(
            "up" to json(stepServings(value, base, up = true)),
            "down" to json(stepServings(value, base, up = false)),
            "shown" to json(inBoth { formatServings(value, it) }),
            "editable" to json(inBoth { editableServings(value, it) }),
        )
    }

    @Test
    fun typedServings() = each("typed_servings") { it["value"] to parseServings(it.text("text")) }

    @Test
    fun timesInSteps() = each("times") { case ->
        case["parts"] to splitTimes(case.text("text")).map { mapOf("text" to it.text, "seconds" to it.seconds) }
    }

    @Test
    fun timers() = each("timers") { case ->
        var timer = startTimer("a", "a", "A", 1, "x", case.int("seconds"), 1_000_000)
        case["history"] to case.list("history").map { it.jsonObject }.map { moment ->
            val now = moment.getValue("now").jsonPrimitive.long
            val action = moment.text("action")
            timer = when (action) {
                "pause" -> timer.paused(now)
                "resume" -> timer.resumed(now)
                else -> timer.adjusted(action.toInt(), now)
            }
            mapOf(
                "action" to action,
                "now" to now,
                "total_ms" to timer.totalMs,
                "left_ms" to timer.leftMs,
                "ends_at" to timer.endsAt,
                "left" to timer.left(now),
                "done" to timer.isDone(now),
                "ringing" to timer.isRinging(now),
                "forgotten" to timer.isForgotten(now),
                "step" to timer.stepMinutes,
                "clock" to formatClock(timer.left(now)),
            )
        }
    }

    @Test
    fun minutes() = each("minutes") { case ->
        case["shown"] to inBoth { formatMinutes(case.int("total"), it) }
    }

    @Test
    fun overviews() = each("overviews") { case ->
        val steps = case.list("steps").map { it.jsonObject }.map {
            OverviewStep(
                it.textOrNull("summary"),
                it.ints("ingredients"),
                it.ints("builds_on"),
                it.intOrNull("starts_during"),
                it.intOrNull("alongside"),
            )
        }
        val made = overviewOf(case.list("headers").map { it.jsonPrimitive.boolean }, steps)
        case["overview"] to made?.let { (before, columns, rows) ->
            mapOf(
                "before" to before,
                "columns" to columns,
                "rows" to rows.map { row ->
                    mapOf(
                        "ingredient" to row.ingredient,
                        "group_start" to row.groupStart,
                        "cells" to row.cells.map {
                            mapOf(
                                "step" to it.step,
                                "column" to it.column,
                                "colspan" to it.colspan,
                                "rowspan" to it.rowspan,
                                "tone" to it.tone,
                            )
                        },
                    )
                },
            )
        }
    }

    @Test
    fun guessedOverviews() = each("guesses") { case ->
        val rows = case.list("rows").map { it.jsonObject }
            .map { GuessRow(it.getValue("is_header").jsonPrimitive.boolean, it.textOrNull("food")) }
        val steps = case.list("steps").map { it.jsonObject }.map { GuessStep(it.text("text"), it.ints("ingredients")) }
        case["guessed"] to told(guessOverview(rows, steps))
    }

    @Test
    fun carried() = each("carried") { case ->
        fun texts(key: String) = case.list(key).map { it.jsonPrimitive.content }
        case["carried"] to carriedRows(texts("before"), texts("after"))
    }

    @Test
    fun summaries() = each("summaries") { case ->
        case["parts"] to summaryParts(case.text("text")).let { mapOf("main" to it.main, "detail" to it.detail) }
    }

    @Test
    fun whatIsAtHome() = each("at_home") { case ->
        val written = case.getValue("row").jsonObject + mapOf("ingredient_id" to json("a"), "name" to json("a"))
        val row = wire.decodeFromJsonElement<ShoppingRow>(JsonObject(written))
        case["shown"] to inBoth { atHomeText(row, it) }
    }

    @Test
    fun quantities() = each("quantities") { case ->
        val quantity = wire.decodeFromJsonElement<Quantity>(case.getValue("quantity"))
        case["shown"] to inBoth { quantityText(quantity, it) }
    }

    @Test
    fun allergenClaims() = each("claims") { it["claim"] to allergenClaim(it.text("tag")) }

    @Test
    fun nutritionLabels() = each("labels") { case ->
        val recipe = Recipe(
            id = "a",
            slug = "a",
            title = "A",
            servingsText = case.textOrNull("servings_text"),
            nutrition = wire.decodeFromJsonElement(case.getValue("nutrition")),
        )
        val lang = case.lang()
        val label = requireNotNull(nutritionLabel(recipe, lang))
        val portion = label.portionHeading?.inLang(lang)
        val words = listOf(label.summary) +
            listOfNotNull(SiteText.PER_100_G.inLang(lang), portion) +
            label.rows.flatMap { listOfNotNull(it.name, it.perHundred, it.perPortion) } +
            SiteText.NUTRITION_MICROS.inLang(lang) +
            listOf(label.microHeading, SiteText.NUTRITION_DRI).map { it.inLang(lang) } +
            label.micros.flatMap { listOf(it.name, it.amount, it.share) }
        fun plain(text: String) = text.replace('\u00a0', ' ')

        case.list("words").map { plain(it.jsonPrimitive.content) } to
            if (label.micros.isEmpty()) error("The case has no vitamins") else words.map(::plain)
    }
}
