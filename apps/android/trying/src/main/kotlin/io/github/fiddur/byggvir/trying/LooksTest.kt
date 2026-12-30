package io.github.fiddur.byggvir.trying

import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LooksTest {
    private val phone = TestPhone(address = null)

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    @Before
    fun speak() = phone.does {
        val language = InstrumentationRegistry.getArguments().getString("language")
        if (language != null && Build.VERSION.SDK_INT >= 33) shell("cmd locale set-app-locales $APP --locales $language")
        start()
        shoot("look-connect")
        open(site)
        signIn()
    }

    @Test
    fun showsEveryPage() = phone.does {
        shoot("look-front")
        press("filter")
        find(tag("filters"))
        shoot("look-filters")
        device.pressBack()

        open(site, "/r/mandelbrownies")
        find(tag("recipe"))
        device.waitForIdle()
        shoot("look-recipe")
        reach(tag("overview"), tag("recipe"))
        shoot("look-overview")
        reach(tag("step_timer"), tag("recipe"), times = 24)
        press("step_timer")
        find(tag("timer_dock"))
        shoot("look-steps")
        press("tab_timers")
        find(tag("timer"))
        shoot("look-timers")

        open(site, "/r/mandelbrownies")
        press("edit")
        find(tag("editor"))
        shoot("look-editor")
        reach(tag("step_details"), tag("editor"), times = 24)
        shoot("look-editor-steps")
        press("step_details")
        find(tag("step_sheet"))
        shoot("look-step")
        device.pressBack()
        device.pressBack()

        for (page in listOf("categories", "foods", "people", "settings", "changelog")) {
            press("tab_more")
            press("to_$page")
            find(By.res("back"))
            Thread.sleep(1_500)
            device.waitForIdle()
            shoot("look-$page")
            device.pressBack()
            find(tag("to_$page"))
        }
        shoot("look-more")
    }
}
