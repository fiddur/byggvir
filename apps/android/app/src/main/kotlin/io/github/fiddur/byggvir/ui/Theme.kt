package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Surface
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.fiddur.byggvir.core.Lang
import io.github.fiddur.byggvir.core.Wording
import kotlinx.coroutines.flow.StateFlow

@Immutable
data class Colors(
    val page: Color,
    val surface: Color,
    val ink: Color,
    val quiet: Color,
    val line: Color,
    val accent: Color,
    val onAccent: Color,
    val star: Color,
    val rule: Color,
    val tones: List<Color>,
    val onTone: Color,
    val error: Color,
)

private val light = Colors(
    page = Color(0xFFF7F3EA),
    surface = Color(0xFFFFFDF8),
    ink = Color(0xFF26221B),
    quiet = Color(0xFF6C6455),
    line = Color(0xFFE2DAC8),
    accent = Color(0xFF9A5B13),
    onAccent = Color(0xFFFFFDF8),
    star = Color(0xFFC98A1B),
    rule = Color(0xFFCBBFA5),
    tones = listOf(Color(0xFFF6EAD8), Color(0xFFEEDABD), Color(0xFFE4C79D), Color(0xFF9A5B13)),
    onTone = Color(0xFF26221B),
    error = Color(0xFFA3341B),
)

private val dark = Colors(
    page = Color(0xFF1B1A17),
    surface = Color(0xFF24221E),
    ink = Color(0xFFECE6D8),
    quiet = Color(0xFFA59C8A),
    line = Color(0xFF38342D),
    accent = Color(0xFFE0A458),
    onAccent = Color(0xFF1B1A17),
    star = Color(0xFFE0A458),
    rule = Color(0xFF5A5244),
    tones = listOf(Color(0xFF332B20), Color(0xFF443623), Color(0xFF594427), Color(0xFFE0A458)),
    onTone = Color(0xFFECE6D8),
    error = Color(0xFFF0927A),
)

private val LocalColors = staticCompositionLocalOf { light }
val LocalLang = staticCompositionLocalOf { Lang.SV }

val colors: Colors
    @Composable get() = LocalColors.current

@Composable
fun say(text: Wording): String = text.inLang(LocalLang.current)

private val shapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(26.dp),
)

private val plain = Typography()

private val type = plain.copy(
    headlineLarge = plain.headlineLarge.copy(fontWeight = FontWeight.Bold, fontSize = 30.sp, lineHeight = 36.sp),
    headlineSmall = plain.headlineSmall.copy(fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 28.sp),
    titleLarge = plain.titleLarge.copy(fontWeight = FontWeight.SemiBold, fontSize = 20.sp),
    titleMedium = plain.titleMedium.copy(fontWeight = FontWeight.SemiBold),
    bodyLarge = plain.bodyLarge.copy(fontSize = 17.sp, lineHeight = 26.sp, letterSpacing = 0.sp),
    bodyMedium = plain.bodyMedium.copy(fontSize = 15.sp, lineHeight = 21.sp, letterSpacing = 0.sp),
    bodySmall = plain.bodySmall.copy(fontSize = 13.sp, lineHeight = 18.sp, letterSpacing = 0.sp),
)

@Composable
fun ByggvirTheme(lang: StateFlow<Lang>, content: @Composable () -> Unit) {
    val isDark = isSystemInDarkTheme()
    val chosen = if (isDark) dark else light
    val spoken by lang.collectAsStateWithLifecycle()
    val scheme = (if (isDark) darkColorScheme() else lightColorScheme()).copy(
        primary = chosen.accent,
        onPrimary = chosen.onAccent,
        primaryContainer = chosen.tones[1],
        onPrimaryContainer = chosen.onTone,
        secondary = chosen.accent,
        onSecondary = chosen.onAccent,
        secondaryContainer = chosen.tones[1],
        onSecondaryContainer = chosen.onTone,
        tertiary = chosen.accent,
        onTertiary = chosen.onAccent,
        tertiaryContainer = chosen.tones[2],
        onTertiaryContainer = chosen.onTone,
        background = chosen.page,
        onBackground = chosen.ink,
        surface = chosen.page,
        onSurface = chosen.ink,
        onSurfaceVariant = chosen.quiet,
        surfaceVariant = chosen.tones[0],
        surfaceTint = Color.Transparent,
        surfaceBright = chosen.surface,
        surfaceDim = chosen.page,
        surfaceContainerLowest = chosen.surface,
        surfaceContainerLow = chosen.surface,
        surfaceContainer = chosen.surface,
        surfaceContainerHigh = chosen.surface,
        surfaceContainerHighest = chosen.tones[0],
        outline = chosen.rule,
        outlineVariant = chosen.line,
        error = chosen.error,
        onError = chosen.page,
    )

    MaterialTheme(colorScheme = scheme, typography = type, shapes = shapes) {
        CompositionLocalProvider(LocalColors provides chosen, LocalLang provides spoken) {
            Surface(color = chosen.page, contentColor = chosen.ink, content = content)
        }
    }
}
