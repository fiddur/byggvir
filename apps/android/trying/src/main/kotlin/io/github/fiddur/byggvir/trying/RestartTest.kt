package io.github.fiddur.byggvir.trying

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith

private val hasRestarted = InstrumentationRegistry.getArguments().getString("restarted") == "yes"

@RunWith(AndroidJUnit4::class)
class RestartTest {
    private val phone = TestPhone(address = if (hasRestarted) null else site, isNew = !hasRestarted, isLeftOpen = true)

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    @Test
    fun ringsAlsoAfterARestart() = phone.does {
        if (hasRestarted) {
            waitFor("the timer's alarm after the restart", WAIT * 3) { hasAlarm() }
            start()
            find(tag("timer_dock"))
            press("tab_timers")
            find(By.text("Mandelbrownies"))
            find(By.textStartsWith("Done at"))
        } else {
            open(site, "/r/mandelbrownies")
            startTimer("20-25")
            waitFor("the timer's alarm") { hasAlarm() }
        }
    }
}
