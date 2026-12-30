package io.github.fiddur.byggvir.core

import kotlin.math.min
import kotlin.math.roundToInt

private val words = linkedMapOf(
    "en och en halv" to 1.5,
    "en halv" to 0.5,
    "half an" to 0.5,
    "en" to 1.0,
    "ett" to 1.0,
    "an" to 1.0,
    "one" to 1.0,
    "två" to 2.0,
    "two" to 2.0,
    "tre" to 3.0,
    "three" to 3.0,
    "fyra" to 4.0,
    "four" to 4.0,
    "fem" to 5.0,
    "five" to 5.0,
    "sex" to 6.0,
    "six" to 6.0,
    "åtta" to 8.0,
    "eight" to 8.0,
    "tio" to 10.0,
    "ten" to 10.0,
    "tolv" to 12.0,
    "twelve" to 12.0,
    "femton" to 15.0,
    "fifteen" to 15.0,
    "tjugo" to 20.0,
    "twenty" to 20.0,
    "trettio" to 30.0,
    "thirty" to 30.0,
)

private const val HALF_HOUR = "halvtimm(?:es?|ar)"
private const val QUARTER = "kvart(?!$SPACE+(?:liter|l|dl|kilo|kg)(?!\\p{L}))"
private const val HOUR = "timm(?:es?|ars?)|tim|hours?|hrs?|h"
private const val MINUTE = "minut(?:ers|er|s)?|minutes?|mins?"
private const val SECOND = "sekund(?:ers|er)?|sek|seconds?|secs?"
private const val END = "(?!\\p{L}|\\d)"
private val COUNT = "(?:$NUMBER|(?:${words.keys.joinToString("|")})(?=$SPACE))"

private val TIME = Regex(
    "(?<![\\p{L}\\d.,:/])($COUNT)(?:$SPACE*(?:-|–|—|till|to|eller|or)$SPACE*($COUNT))?\\??$SPACE*-?$SPACE*" +
        "($HALF_HOUR|$QUARTER|$HOUR|$MINUTE|$SECOND)$END" +
        "(?:$SPACE*(?:och$SPACE+|and$SPACE+)?($COUNT)$SPACE*($QUARTER|$MINUTE|$SECOND)$END)?",
    RegexOption.IGNORE_CASE,
)

private val unitSeconds = listOf(HALF_HOUR to 1800, "kvart" to 900, HOUR to 3600, MINUTE to 60, SECOND to 1)
    .map { (names, seconds) -> Regex("(?:$names)", RegexOption.IGNORE_CASE) to seconds }

private val andLast = Regex("$SPACE*(?:och|and)?$SPACE*$", RegexOption.IGNORE_CASE)
private val gaps = Regex("$SPACE+")

private fun secondsPer(unit: String): Int = unitSeconds.firstOrNull { (names) -> names.matches(unit) }?.second ?: 0

private fun countOf(text: String): Double = words[text.lowercase().replace(gaps, " ")] ?: parseNumber(text) ?: 0.0

const val LONGEST_TIMER = 24 * 3600

data class TextPart(val text: String, val seconds: Int?)

fun splitTimes(text: String): List<TextPart> {
    val parts = mutableListOf<TextPart>()
    var from = 0
    var match = TIME.find(text)

    while (match != null) {
        val whole = match.value
        val second = match.groups[2]?.value
        val extra = match.groups[4]?.value
        val size = secondsPer(match.groups[3]?.value.orEmpty())
        val extraSize = match.groups[5]?.value?.let(::secondsPer) ?: 0
        val joined = extra != null && extraSize < size
        val shown = if (extra == null || joined) {
            whole
        } else {
            whole.substring(0, whole.lastIndexOf(extra)).replaceFirst(andLast, "")
        }
        val start = match.range.first
        val first = countOf(match.groups[1]?.value.orEmpty())
        val least = second?.let { min(first, countOf(it)) } ?: first
        val seconds = (least * size + if (joined) countOf(extra.orEmpty()) * extraSize else 0.0).roundToInt()
        if (seconds in 1..LONGEST_TIMER) {
            if (start > from) parts += TextPart(text.substring(from, start), null)
            parts += TextPart(shown, seconds)
            from = start + shown.length
        }
        match = TIME.find(text, start + shown.length)
    }
    if (from < text.length) parts += TextPart(text.substring(from), null)

    return parts
}
