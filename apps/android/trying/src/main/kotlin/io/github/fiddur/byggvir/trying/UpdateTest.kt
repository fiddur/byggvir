package io.github.fiddur.byggvir.trying

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.StaleObjectException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

@RunWith(AndroidJUnit4::class)
class UpdateTest {
    private val phone = TestPhone()
    private val context = InstrumentationRegistry.getInstrumentation().context
    private val arguments = InstrumentationRegistry.getArguments()

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    private fun version(): String? = try {
        context.packageManager.getPackageInfo(APP, 0).versionName
    } catch (_: PackageManager.NameNotFoundException) {
        null
    }

    private fun whenReplaced(): CountDownLatch {
        val replaced = CountDownLatch(1)
        val hears = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (intent.data?.schemeSpecificPart == APP) replaced.countDown()
            }
        }
        context.registerReceiver(hears, IntentFilter(Intent.ACTION_PACKAGE_REPLACED).apply { addDataScheme("package") })

        return replaced
    }

    private fun pressWhenAsked(newVersion: String) = phone.does {
        val yes = By.clickable(true).text(Pattern.compile("update|install", Pattern.CASE_INSENSITIVE))
        val end = System.currentTimeMillis() + WAIT * 6
        while (version() != newVersion && System.currentTimeMillis() < end) {
            try {
                if (device.currentPackageName != APP) device.findObject(yes)?.click()
            } catch (_: StaleObjectException) {
                continue
            }
            Thread.sleep(1_000)
        }
    }

    @Test
    fun updatesFromTheSiteAndKeepsSignInAndTimers() = phone.does {
        val newVersion = checkNotNull(arguments.getString("newVersion"))
        assertEquals(arguments.getString("oldVersion"), version())
        signIn()
        open(site, "/r/mandelbrownies")
        val timer = tag("step_timer").hasDescendant(By.textContains("20-25"))
        reach(timer, tag("recipe"), times = 24)
        press(timer)
        find(tag("timer_dock"))
        press("tab_recipes")
        find(tag("update_notice"))
        shoot("update-waiting")

        pressText("Update")
        shoot("update")
        press("update")
        find(By.text("Let Byggvir update itself"))
        shoot("update-allow")
        pressText("Open the setting")
        find(By.checkable(true)).click()
        find(By.checked(true))
        val replaced = whenReplaced()
        device.pressBack()
        pressWhenAsked(newVersion)
        assertEquals(newVersion, version())
        assertTrue("Android never finished the update", replaced.await(WAIT, TimeUnit.MILLISECONDS))
        val wake = shell("dumpsys alarm").lineSequence().any { APP in it && "RTC_WAKEUP" in it }
        assertTrue("The timer has no alarm after the update", wake)

        device.pressHome()
        start()
        find(tag("timer_dock"))
        assertFalse(has(tag("update_notice"), 2_000))
        shoot("update-done")
        press("tab_more")
        find(By.text("Settings"))
    }
}
