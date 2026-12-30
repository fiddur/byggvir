package io.github.fiddur.byggvir

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log
import androidx.core.content.IntentCompat
import androidx.core.content.pm.PackageInfoCompat
import io.github.fiddur.byggvir.core.AndroidApp
import io.github.fiddur.byggvir.core.Download
import io.github.fiddur.byggvir.core.downloadApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import java.io.File
import java.io.IOException

enum class UpdateProblem { NO_ANSWER, BROKEN, NO_ROOM, OTHER_APP, REFUSED }

sealed interface Updating {
    data object No : Updating

    data class Downloading(val part: Float) : Updating

    data object Installing : Updating

    data class Asking(val question: Intent, val shown: Boolean) : Updating

    data class Stopped(val problem: UpdateProblem) : Updating
}

class Updater(private val context: Context, private val scope: CoroutineScope, private val client: OkHttpClient) {
    private val current = MutableStateFlow<Updating>(Updating.No)
    private var work: Job? = null

    @Volatile
    private var session: Int? = null

    val state: StateFlow<Updating> = current

    fun isAllowed(): Boolean = context.packageManager.canRequestPackageInstalls()

    fun start(address: String, app: AndroidApp) {
        if (work?.isActive == true) return
        current.value = Updating.Downloading(0f)
        work = scope.launch {
            val folder = File(context.cacheDir, "updates")
            val problem = when (val download = downloadApp(client, address, app, folder, ::tellPart)) {
                is Download.Done -> install(download.file)
                Download.NoAnswer -> UpdateProblem.NO_ANSWER
                Download.Broken -> UpdateProblem.BROKEN
                Download.NoRoom -> UpdateProblem.NO_ROOM
            }
            if (problem != null) current.value = Updating.Stopped(problem)
        }
    }

    fun questionShown() {
        val asking = current.value
        if (asking is Updating.Asking) current.value = asking.copy(shown = true)
    }

    fun hear(answer: Intent) {
        if (answer.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != session) return

        val question = IntentCompat.getParcelableExtra(answer, Intent.EXTRA_INTENT, Intent::class.java)
        current.value = when (answer.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION ->
                if (question == null) Updating.Stopped(UpdateProblem.REFUSED) else Updating.Asking(question, shown = false)

            PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> Updating.No

            PackageInstaller.STATUS_FAILURE_STORAGE -> Updating.Stopped(UpdateProblem.NO_ROOM)

            else -> Updating.Stopped(UpdateProblem.REFUSED)
        }
    }

    private fun tellPart(part: Float) {
        current.value = Updating.Downloading(part)
    }

    private suspend fun install(file: File): UpdateProblem? = withContext(Dispatchers.IO) {
        val packages = context.packageManager
        val packed = packages.getPackageArchiveInfo(file.path, 0)
        val installed = packages.getPackageInfo(context.packageName, 0)
        if (
            packed == null ||
            packed.packageName != context.packageName ||
            PackageInfoCompat.getLongVersionCode(packed) < PackageInfoCompat.getLongVersionCode(installed)
        ) {
            return@withContext UpdateProblem.OTHER_APP
        }

        current.value = Updating.Installing
        try {
            handToAndroid(file)
            null
        } catch (_: IOException) {
            UpdateProblem.NO_ROOM
        } catch (_: SecurityException) {
            UpdateProblem.REFUSED
        }
    }

    private fun handToAndroid(file: File) {
        val installer = context.packageManager.packageInstaller
        installer.mySessions.forEach {
            try {
                installer.abandonSession(it.sessionId)
            } catch (_: SecurityException) {
                Log.i("Byggvir", "Android 8 also lists what an earlier installation left behind")
            }
        }

        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(context.packageName)
        params.setSize(file.length())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }

        val id = installer.createSession(params)
        session = id
        installer.openSession(id).use { session ->
            session.openWrite("byggvir.apk", 0, file.length()).use { to ->
                file.inputStream().use { it.copyTo(to) }
                session.fsync(to)
            }
            val changeable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            val answer = PendingIntent.getBroadcast(
                context,
                id,
                Intent(context, InstallReceiver::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or changeable,
            )
            session.commit(answer.intentSender)
        }
    }
}

class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = context.updater.hear(intent)
}
