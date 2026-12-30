package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private fun circle(x: Float, y: Float, radius: Float) =
    "M${x - radius} ${y}a$radius $radius 0 1 0 ${2 * radius} 0a$radius $radius 0 1 0 ${-2 * radius} 0z"

private fun drawing(name: String, lines: String, width: Float = 2f): Lazy<ImageVector> = lazy(LazyThreadSafetyMode.NONE) {
    ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f)
        .addPath(
            pathData = addPathNodes(lines),
            stroke = SolidColor(Color.Black),
            strokeLineWidth = width,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
        .build()
}

object Icons {
    val back by drawing("back", "M19 12H5M11 6l-6 6 6 6")
    val recipes by drawing("recipes", "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6")
    val timer by drawing("timer", circle(12f, 13.5f, 7.5f) + "M12 9.5v4l2.5 1.5M9.5 2.5h5")
    val more by drawing("more", "M4 7h16M4 12h16M4 17h16")
    val dots by drawing("dots", "M12 5.5h.01M12 12h.01M12 18.5h.01", width = 3.5f)
    val search by drawing("search", circle(10.5f, 10.5f, 6.5f) + "M15.5 15.5l5 5")
    val filter by drawing("filter", "M4 6h16M7 12h10M10 18h4")
    val share by drawing(
        "share",
        circle(18f, 5f, 3f) + circle(6f, 12f, 3f) + circle(18f, 19f, 3f) + "M8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
    )
    val edit by drawing("edit", "M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6l3.5 3.5")
    val plus by drawing("plus", "M12 5v14M5 12h14")
    val minus by drawing("minus", "M5 12h14")
    val cross by drawing("cross", "M6 6l12 12M18 6L6 18")
    val check by drawing("check", "M5 12.5l4.5 4.5L19 7.5")
    val down by drawing("down", "M6 9l6 6 6-6")
    val up by drawing("up", "M6 15l6-6 6 6")
    val next by drawing("next", "M9.5 6l6 6-6 6")
    val pause by drawing("pause", "M8.5 6v12M15.5 6v12", width = 3f)
    val play by drawing("play", "M8 5.5l10 6.5-10 6.5z")
    val lock by drawing("lock", "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3")
    val trash by drawing("trash", "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5")
    val cart by drawing(
        "cart",
        "M2.5 4H5l2.6 11.5h10.2L20.5 7.5H6" + circle(9f, 19.5f, 1.4f) + circle(16.5f, 19.5f, 1.4f),
    )
    val download by drawing("download", "M12 4v11M7 10.5l5 5 5-5M5 20h14")
    val link by drawing(
        "link",
        "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
    )
    val list by drawing("list", "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01")
    val picture by drawing("picture", "M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9h.01")
    val camera by drawing("camera", "M4 7.5h3.5L9 5h6l1.5 2.5H20V19H4z" + circle(12f, 13f, 3.5f))
    val people by drawing(
        "people",
        circle(9f, 8f, 3.5f) + "M2.5 20c.6-3.8 3-6 6.5-6s5.9 2.2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4" +
            "M18 14.5c2 .8 3.2 2.7 3.5 5.5",
    )
    val folder by drawing("folder", "M3.5 6h6l2 2.5h9V19h-17z")
    val grain by drawing(
        "grain",
        "M12 21V8M12 12c-3.5 0-5-1.8-5-4.5 3.5 0 5 1.8 5 4.5zM12 12c3.5 0 5-1.8 5-4.5-3.5 0-5 1.8-5 4.5z" +
            "M12 17.5c-3.5 0-5-1.8-5-4.5 3.5 0 5 1.8 5 4.5zM12 17.5c3.5 0 5-1.8 5-4.5-3.5 0-5 1.8-5 4.5z" +
            "M12 8c-1.8-1.5-1.8-3.5 0-5 1.8 1.5 1.8 3.5 0 5z",
    )
    val settings by drawing(
        "settings",
        circle(12f, 12f, 3f) +
            "M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
    )
    val eye by drawing("eye", "M2.5 12c5-8 14-8 19 0c-5 8-14 8-19 0z" + circle(12f, 12f, 3f))
    val news by drawing("news", "M4 10v4h3l8 4V6l-8 4zM18.5 9.5a3.5 3.5 0 0 1 0 5M8 14.5l1 5h2.5l-1-4")
    val leave by drawing("leave", "M14 4H5v16h9M10 12h10M16.5 8.5L20 12l-3.5 3.5")
    val enter by drawing("enter", "M10 4h9v16h-9M4 12h10M10.5 8.5L14 12l-3.5 3.5")
    val phone by drawing("phone", "M8 3h8v18H8zM11 18h2")
    val language by drawing("language", circle(12f, 12f, 8.5f) + "M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17")
    val comment by drawing("comment", "M4 5h16v11h-9l-4 4v-4H4z")
    val copy by drawing("copy", "M9 9h11v11H9zM5 15H4V4h11v1")
    val site by drawing("site", "M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z")
}

@Composable
fun Drawing(
    icon: ImageVector,
    modifier: Modifier = Modifier,
    label: String? = null,
    size: Dp = 24.dp,
    tint: Color = LocalContentColor.current,
) = Icon(icon, contentDescription = label, modifier = modifier.size(size), tint = tint)
