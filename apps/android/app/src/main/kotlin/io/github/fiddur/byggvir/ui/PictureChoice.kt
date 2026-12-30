package io.github.fiddur.byggvir.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.TakePicture
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import io.github.fiddur.byggvir.BuildConfig
import io.github.fiddur.byggvir.Site
import io.github.fiddur.byggvir.core.EditorText
import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.StoredImage
import io.github.fiddur.byggvir.pictureIn
import java.io.File

private const val AT_ONCE = 10

private val onlyPictures = PickVisualMediaRequest(PickVisualMedia.ImageOnly)

class PictureChoice(val choose: () -> Unit, val photograph: (() -> Unit)?)

private fun Context.placeForPhoto(): Uri {
    val folder = File(cacheDir, "photos").apply { mkdirs() }
    folder.listFiles()?.forEach(File::delete)

    return FileProvider.getUriForFile(this, "${BuildConfig.APPLICATION_ID}.files", File(folder, "${System.nanoTime()}.jpg"))
}

@Composable
fun rememberPictureChoice(isSeveral: Boolean = false, onChosen: (List<Uri>) -> Unit): PictureChoice {
    val context = LocalContext.current
    val noCamera = say(PhoneText.NO_CAMERA)
    val hasCamera = remember(context) { context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) }
    var place by rememberSaveable { mutableStateOf<Uri?>(null) }
    val one = rememberLauncherForActivityResult(PickVisualMedia()) { if (it != null) onChosen(listOf(it)) }
    val several = rememberLauncherForActivityResult(PickMultipleVisualMedia(AT_ONCE)) { if (it.isNotEmpty()) onChosen(it) }
    val camera = rememberLauncherForActivityResult(TakePicture()) { isTaken ->
        val taken = place
        if (isTaken && taken != null) onChosen(listOf(taken))
    }
    fun photograph() {
        try {
            place = context.placeForPhoto().also(camera::launch)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(context, noCamera, Toast.LENGTH_LONG).show()
        } catch (_: SecurityException) {
            Toast.makeText(context, noCamera, Toast.LENGTH_LONG).show()
        }
    }

    return PictureChoice(
        choose = { if (isSeveral) several.launch(onlyPictures) else one.launch(onlyPictures) },
        photograph = if (hasCamera) ::photograph else null,
    )
}

@Composable
fun ChoosePicture(
    text: String,
    onChosen: (List<Uri>) -> Unit,
    modifier: Modifier = Modifier,
    isSeveral: Boolean = false,
    isBusy: Boolean = false,
) {
    val choice = rememberPictureChoice(isSeveral, onChosen)
    val photograph = choice.photograph

    Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        SideButton(if (isBusy) say(EditorText.UPLOADING) else text, choice.choose, isEnabled = !isBusy)
        if (photograph != null) {
            IconButton(photograph, enabled = !isBusy) { Drawing(Icons.camera, label = say(PhoneText.TAKE_PHOTO)) }
        }
    }
}

suspend fun Site.storePicture(context: Context, file: Uri): String {
    val picture = context.pictureIn(file) ?: throw Refused(422, "image_unreadable")

    return server.upload<StoredImage>("POST", "/api/images", picture).imageId
}
