package io.github.fiddur.byggvir

import android.app.Application
import android.content.Context
import android.os.Build
import android.provider.Settings
import androidx.core.os.ConfigurationCompat
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import io.github.fiddur.byggvir.core.InstalledApp
import io.github.fiddur.byggvir.core.cameFrom
import io.github.fiddur.byggvir.core.hashOf
import io.github.fiddur.byggvir.core.tryingToConnectAgain
import io.github.fiddur.byggvir.timers.Kitchen
import io.github.fiddur.byggvir.timers.kitchenIn
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import okhttp3.OkHttpClient
import okio.ByteString.Companion.encodeUtf8
import java.io.File
import java.time.Duration

private const val PICTURES = 150L * 1024 * 1024

class ByggvirApp : Application(), SingletonImageLoader.Factory {
    private val client by lazy {
        OkHttpClient.Builder().addInterceptor { chain ->
            val named = chain.request().newBuilder().header("User-Agent", "Byggvir-Android/${BuildConfig.VERSION_NAME}")
            chain.proceed(named.build())
        }.build().tryingToConnectAgain()
    }

    private val questions by lazy { client.newBuilder().callTimeout(Duration.ofSeconds(60)).build() }

    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    val updater by lazy { Updater(this, scope, client) }

    val kitchen: Kitchen by lazy { kitchenIn(this) }

    private val name by lazy {
        Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME)?.ifBlank { null } ?: Build.MODEL
    }

    private val plainHosts = BuildConfig.PLAIN_HOSTS.split(",").filter(String::isNotEmpty).toSet()

    private val ownFile get() = File(applicationInfo.sourceDir)

    private val ownServer by lazy { cameFrom(ownFile, plainHosts) }

    private val ownHash by lazy { if (ownServer == null) null else hashOf(ownFile) }

    val phone by lazy {
        Phone(
            saved = getSharedPreferences("phone", MODE_PRIVATE),
            plainHosts = plainHosts,
            installed = {
                InstalledApp(BuildConfig.VERSION_NAME, if (BuildConfig.CHANGES_WITHIN_VERSION) ownHash else null)
            },
            siteAt = { address ->
                val folder = File(filesDir, "pages/${address.encodeUtf8().sha256().hex().take(16)}")
                Site(address, getSharedPreferences("account", MODE_PRIVATE), questions, folder, name, scope)
            },
            languages = {
                ConfigurationCompat.getLocales(resources.configuration).let { all ->
                    List(all.size()) { all[it]?.language.orEmpty() }
                }
            },
            cameFrom = { ownServer },
        )
    }

    override fun onCreate() {
        super.onCreate()
        kitchen.catchUp()
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader = ImageLoader.Builder(context)
        .components { add(OkHttpNetworkFetcherFactory(callFactory = { client })) }
        .diskCache { DiskCache.Builder().directory(File(cacheDir, "pictures")).maxSizeBytes(PICTURES).build() }
        .crossfade(150)
        .build()
}

private val Context.app: ByggvirApp get() = applicationContext as ByggvirApp

val Context.phone: Phone get() = app.phone

val Context.scope: CoroutineScope get() = app.scope

val Context.updater: Updater get() = app.updater

val Context.kitchen: Kitchen get() = app.kitchen
