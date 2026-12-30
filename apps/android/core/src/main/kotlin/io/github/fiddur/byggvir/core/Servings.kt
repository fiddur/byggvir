package io.github.fiddur.byggvir.core

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import kotlin.math.ceil
import kotlin.math.floor

private val small = listOf(1.0 / 4, 1.0 / 2, 1.0)
private const val EVEN = 1e-6

fun stepServings(current: Double, base: Double, up: Boolean): Double {
    val size = if (base >= 8) 2 else 1
    val steps = (current - base) / size
    val near = if (up) floor(steps + EVEN) + 1 else ceil(steps - EVEN) - 1
    val grid = base + near * size

    return when {
        up -> small.firstOrNull { it > current + EVEN } ?: grid
        grid > 1 -> grid
        else -> small.lastOrNull { it < current - EVEN } ?: current
    }
}

fun editableServings(value: Double, lang: Lang): String =
    inLang(plain(BigDecimal(value).round(MathContext(6, RoundingMode.HALF_UP))), lang)

fun formatServings(value: Double, lang: Lang): String = formatFraction(value) ?: editableServings(value, lang)

fun parseServings(text: String): Double? =
    text.takeIf { it.isNotBlank() }?.let(::parseNumber)?.takeIf { it > 0 }
