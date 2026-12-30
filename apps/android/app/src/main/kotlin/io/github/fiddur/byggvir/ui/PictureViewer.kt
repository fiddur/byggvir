package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil3.compose.AsyncImage

private const val CLOSEST = 5f

@Composable
fun PictureViewer(url: String, label: String, onClose: () -> Unit) = Dialog(
    onClose,
    DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
) {
    var scale by remember { mutableFloatStateOf(1f) }
    var moved by remember { mutableStateOf(Offset.Zero) }
    var room by remember { mutableStateOf(IntSize.Zero) }
    fun within(offset: Offset): Offset {
        val x = room.width * (scale - 1) / 2
        val y = room.height * (scale - 1) / 2

        return Offset(offset.x.coerceIn(-x, x), offset.y.coerceIn(-y, y))
    }
    val gestures = rememberTransformableState { _, zoom, pan, _ ->
        scale = (scale * zoom).coerceIn(1f, CLOSEST)
        moved = within(moved + pan)
    }

    Box(
        Modifier.fillMaxSize().background(Color.Black).testTag("picture").onSizeChanged { room = it }.pointerInput(Unit) {
            detectTapGestures(
                onTap = { if (scale == 1f) onClose() },
                onDoubleTap = {
                    scale = if (scale > 1f) 1f else 2.5f
                    moved = within(moved)
                },
            )
        }.transformable(gestures),
    ) {
        AsyncImage(
            url,
            label,
            Modifier.fillMaxSize().graphicsLayer {
                scaleX = scale
                scaleY = scale
                translationX = moved.x
                translationY = moved.y
            },
            contentScale = ContentScale.Fit,
        )
        IconButton(
            onClose,
            Modifier.align(Alignment.TopEnd).safeDrawingPadding().padding(8.dp).clip(CircleShape).background(Color(0x99000000)),
        ) { Drawing(Icons.cross, label = say(PhoneText.CLOSE), tint = Color.White) }
    }
}
