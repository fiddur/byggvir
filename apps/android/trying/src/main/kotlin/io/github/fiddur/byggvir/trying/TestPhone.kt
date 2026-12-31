package io.github.fiddur.byggvir.trying

import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Bitmap
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import androidx.core.net.toUri
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Configurator
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import org.junit.rules.ExternalResource
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import java.io.File
import java.net.URLEncoder

const val APP = "io.github.fiddur.byggvir.develop"

private val slowness = InstrumentationRegistry.getArguments().getString("slowness", "1").toLong()
val WAIT = 20_000L * slowness

private val setAlarm = Regex("RTC_WAKEUP #\\d+: Alarm\\{[^}]* ${Regex.escape(APP)}\\}")
private const val PIN = "2580"
private const val BROWSER_ROLE = "android.app.role.BROWSER"

class TestPhone(
    private val address: String? = site,
    private val isNew: Boolean = true,
    private val isLeftOpen: Boolean = false,
) : ExternalResource() {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val arguments = InstrumentationRegistry.getArguments()
    val device: UiDevice = UiDevice.getInstance(instrumentation)

    override fun before() {
        Configurator.getInstance().setWaitForIdleTimeout(2_000L * slowness)
        if (isNew) shell("pm clear $APP")
        if (Build.VERSION.SDK_INT >= 33) shell("pm grant $APP android.permission.POST_NOTIFICATIONS")
        wake()
        device.pressHome()
        MadeUpBrowser.visited.clear()
        if (address != null) openOrShoot(address)
    }

    private fun openOrShoot(address: String) = runCatching { open(address) }.getOrElse {
        shoot("failed-to-open-${System.currentTimeMillis()}")
        throw it
    }

    override fun after() {
        if (!isLeftOpen) shell("am force-stop $APP")
    }

    fun does(work: TestPhone.() -> Unit) = work()

    fun shell(command: String): String = device.executeShellCommand(command)

    fun waitFor(what: String, millis: Long = WAIT, holds: () -> Boolean) {
        val end = System.currentTimeMillis() + millis
        while (!holds()) {
            check(System.currentTimeMillis() < end) { "Never came: $what" }
            Thread.sleep(300)
        }
    }

    fun startTimer(label: String) {
        val what = tag("step_timer").hasDescendant(By.textContains(label))
        reach(what, tag("recipe"), times = 24)
        press(what)
        find(tag("timer_dock"))
    }

    fun isRinging(): Boolean = "RingService" in shell("dumpsys activity services $APP")

    fun isPlaying(): Boolean = service(AudioManager::class.java).activePlaybackConfigurations
        .any { it.audioAttributes.usage == AudioAttributes.USAGE_ALARM }

    fun hasAlarm(): Boolean = setAlarm.containsMatchIn(shell("dumpsys alarm"))

    fun wake() {
        device.wakeUp()
        waitFor("an unlocked phone") {
            shell("wm dismiss-keyguard")
            !isLocked()
        }
    }

    private fun <Service : Any> service(kind: Class<Service>): Service =
        checkNotNull(instrumentation.context.getSystemService(kind)) { "The phone has no $kind" }

    fun isLocked(): Boolean = service(KeyguardManager::class.java).isKeyguardLocked

    fun withPin(work: () -> Unit) {
        shell("locksettings set-pin $PIN")
        try {
            work()
        } finally {
            repeat(3) { if (isLocked()) writePin() }
            shell("locksettings clear --old $PIN")
            if (isLocked()) device.sleep()
            wake()
        }
    }

    private fun writePin() {
        device.wakeUp()
        shell("wm dismiss-keyguard")
        Thread.sleep(1_500)
        shell("input text $PIN")
        device.pressEnter()
        Thread.sleep(1_500)
    }

    fun start() {
        shell("am start -W -n $APP/io.github.fiddur.byggvir.MainActivity")
        check(device.wait(Until.hasObject(By.pkg(APP)), WAIT)) { "The app did not start" }
    }

    fun open(address: String, path: String = "/") {
        val link = "byggvir://open?address=${URLEncoder.encode(address, "UTF-8")}&path=${URLEncoder.encode(path, "UTF-8")}"
        instrumentation.context.startActivity(
            Intent(Intent.ACTION_VIEW, link.toUri()).setPackage(APP).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        if (path == "/") find(tag("front"))
    }

    fun tag(name: String): BySelector = By.res(name)

    fun find(what: BySelector, wait: Long = WAIT): UiObject2 =
        checkNotNull(device.wait(Until.findObject(what), wait)) { "Found no $what" }

    fun isGone(what: BySelector): Boolean = device.wait(Until.gone(what), WAIT) == true

    fun has(what: BySelector, wait: Long = 0): Boolean = device.wait(Until.hasObject(what), wait) == true

    fun press(what: BySelector) = repeatedly { still(what).click() }

    private fun still(what: BySelector): UiObject2 {
        repeat(10) {
            val before = find(what).visibleBounds
            Thread.sleep(150)
            val found = find(what)
            if (found.visibleBounds == before) return found
        }

        return find(what)
    }

    fun press(name: String) = press(tag(name))

    fun pressText(text: String) = press(By.text(text))

    fun write(name: String, text: String) = repeatedly {
        val field = find(tag(name))
        val box = if (field.className.endsWith("EditText")) field else field.findObject(By.clazz("android.widget.EditText"))
        checkNotNull(box) { "Nowhere to write in $name" }.text = text
    }

    fun reach(what: BySelector, inside: BySelector, times: Int = 14): UiObject2 {
        var stops = 0
        repeat(times) {
            val found = device.findObject(what)
            if (found != null && isInside(found, inside)) return found
            var isMore = false
            repeatedly {
                isMore = find(inside).apply { setGestureMargins(20, 160, 20, 220) }.scroll(Direction.DOWN, 0.5f)
            }
            stops = if (isMore) 0 else stops + 1
            if (stops >= 3 && found != null) return find(what)
        }

        return find(what)
    }

    private fun isInside(found: UiObject2, inside: BySelector): Boolean = try {
        val end = find(inside).visibleBounds.bottom
        val seen = found.visibleBounds
        val isWhole = seen.bottom < end || seen.height() > device.displayHeight / 6
        isWhole && seen.height() > 20 && seen.centerY() < device.displayHeight * 0.86
    } catch (_: StaleObjectException) {
        false
    }

    fun repeatedly(work: () -> Unit) {
        repeat(4) {
            try {
                return work()
            } catch (_: StaleObjectException) {
                Thread.sleep(300)
            }
        }
        work()
    }

    fun signIn() {
        beTheBrowser()
        press("tab_more")
        press("sign_in")
        find(tag("to_settings"), WAIT * 2)
        press("tab_recipes")
        find(tag("front"))
    }

    private fun beTheBrowser() {
        val me = instrumentation.context.packageName
        if (Build.VERSION.SDK_INT >= 29) {
            shell("cmd role add-role-holder $BROWSER_ROLE $me")
        } else {
            val others = instrumentation.context.packageManager
                .queryIntentActivities(Intent(Intent.ACTION_VIEW, "http://example.org".toUri()), 0)
                .map { it.activityInfo.packageName }.filter { it != me }
            others.forEach { shell("pm disable-user --user 0 $it") }
        }
    }

    fun shoot(name: String) {
        val folder = File(arguments.getString("additionalTestOutputDir") ?: return)
        device.waitForIdle()
        val picture = instrumentation.uiAutomation.takeScreenshot() ?: return
        instrumentation.context.externalMediaDirs
        folder.mkdirs()
        File(folder, "$name.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}

class PictureOfFailure(private val phone: TestPhone) : TestWatcher() {
    override fun failed(e: Throwable, description: Description) =
        phone.shoot("failed-${description.testClass.simpleName}-${description.methodName}")
}
