package io.github.fiddur.byggvir.trying

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith

private const val RINGING = "$APP.*timers.RingService"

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

    private fun startTimer(label: String) = phone.does {
        val what = tag("step_timer").hasDescendant(By.textContains(label))
        reach(what, tag("recipe"), times = 24)
        press(what)
        find(tag("timer_dock"))
    }

    private fun isRinging(): Boolean =
        Regex(RINGING).containsMatchIn(phone.shell("dumpsys activity services $APP").substringBefore("Connection bindings"))

    private fun isPlaying(): Boolean = phone.shell("dumpsys audio").lineSequence()
        .any { "AudioPlaybackConfiguration" in it && "state:started" in it && "USAGE_ALARM" in it }

    private fun waitFor(what: String, millis: Long = WAIT, holds: () -> Boolean) {
        val end = System.currentTimeMillis() + millis
        while (!holds()) {
            check(System.currentTimeMillis() < end) { "Never came: $what" }
            Thread.sleep(300)
        }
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
