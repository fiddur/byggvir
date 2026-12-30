package io.github.fiddur.byggvir.trying

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith
import java.util.regex.Pattern

@RunWith(AndroidJUnit4::class)
class TimersTest {
    private val phone = TestPhone()

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    @Before
    fun openTheRecipe() = phone.does {
        open(site, "/r/mandelbrownies")
        find(tag("recipe"))
    }

    private fun processes(): List<String> = phone.shell("pidof $APP").trim().split(" ").filter { it.isNotEmpty() }

    @Test
    fun countsDownPausesAndGoesOn() = phone.does {
        startTimer("5 minuter")
        shoot("timer-in-step")
        press("tab_timers")
        find(tag("timer"))
        find(By.text("Mandelbrownies"))
        shoot("timers")
        pressText("Pause")
        find(By.text("Paused"))
        pressText("+1")
        val held = find(By.textContains(":")).text
        Thread.sleep(2_500)
        assertEquals(held, find(By.textContains(":")).text)
        pressText("Resume")
        find(By.textStartsWith("Done at"))
        press(By.desc("Remove the timer"))
        find(By.text("No timers are running."))
        assertTrue(isGone(tag("timer_dock")))
    }

    @Test
    fun ringsInTheAppUntilItIsStopped() = phone.does {
        startTimer("10 sekunder")
        waitFor("the bell") { isRinging() }
        find(By.text("Stop"))
        shoot("ringing-in-the-app")
        waitFor("the sound") { isPlaying() }
        pressText("Stop")
        waitFor("silence") { !isRinging() && !isPlaying() }
        assertTrue(isGone(tag("timer_dock")))
    }

    @Test
    fun ringsWhenTheAppIsClosedAndTheScreenIsOff() = phone.does {
        startTimer("10 sekunder")
        device.pressHome()
        val before = processes()
        shell("am kill $APP")
        device.sleep()
        waitFor("the bell") { isRinging() }
        waitFor("the sound") { isPlaying() }
        if (processes() != before) shell("log -t Trying The app had been closed")

        wake()
        start()
        find(By.text("Stop"))
        pressText("Stop")
        waitFor("silence") { !isRinging() && !isPlaying() }
    }

    @Test
    fun ringsOnTheLockedScreen() = phone.does {
        assumeTrue("The phone has no lock screen", "com.android.systemui" in shell("pm list packages com.android.systemui"))
        withPin {
            startTimer("10 sekunder")
            device.pressHome()
            device.sleep()
            waitFor("the lock") { isLocked() }
            waitFor("the bell") { isRinging() }
            waitFor("the screen") { device.isScreenOn }
            find(By.textContains("+1 min"))
            find(By.text("Mandelbrownies\nStep 3"))
            shoot("ringing-on-the-locked-screen")
            assertTrue(isLocked())
            pressText("+1 min")
            waitFor("silence") { !isRinging() && !isPlaying() }
            assertTrue(hasAlarm())
        }
    }

    @Test
    fun isStoppedAndChangedFromTheNotification() = phone.does {
        assumeTrue("The phone has no notifications to open", "com.android.systemui" in shell("pm list packages com.android.systemui"))
        startTimer("5 minuter")
        device.pressHome()
        device.openNotification()
        find(By.textContains("5 minuter"))
        shoot("notification")
        if (!has(By.desc("Pause")) && !has(By.text("Pause"))) press(By.res("android:id/expand_button"))
        press(By.text(Pattern.compile("Pause", Pattern.CASE_INSENSITIVE)))
        find(By.textContains("Paused"))
        waitFor("no alarm") { !hasAlarm() }
        if (!has(By.text(Pattern.compile("Resume", Pattern.CASE_INSENSITIVE)))) press(By.res("android:id/expand_button"))
        press(By.text(Pattern.compile("Resume", Pattern.CASE_INSENSITIVE)))
        waitFor("the alarm") { hasAlarm() }
        press(By.text(Pattern.compile("Stop", Pattern.CASE_INSENSITIVE)))
        waitFor("no alarm") { !hasAlarm() }
        assertTrue(isGone(By.textContains("5 minuter")))
    }

    @Test
    fun keepsTimersWhenTheAppIsStartedAgain() = phone.does {
        startTimer("5 minuter")
        device.pressHome()
        shell("am kill $APP")
        start()
        find(tag("timer_dock"))
        press("tab_timers")
        find(By.text("Mandelbrownies"))
        assertFalse(isRinging())
    }
}
