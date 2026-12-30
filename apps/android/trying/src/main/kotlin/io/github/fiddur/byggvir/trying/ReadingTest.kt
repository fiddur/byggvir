package io.github.fiddur.byggvir.trying

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ReadingTest {
    private val phone = TestPhone(address = null)

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    @Test
    fun opensTheSiteWhoseAddressIsWritten() = phone.does {
        start()
        write("address", "recipes.invalid")
        press("connect")
        find(By.textStartsWith("Nothing answers"))
        shoot("connect")

        write("address", site)
        assertTrue(isGone(By.textStartsWith("Nothing answers")))
        press("connect")
        find(tag("front"))
        find(By.text("Ekbackens recept"))
        device.waitForIdle()
        shoot("front")

        shell("am force-stop $APP")
        start()
        find(tag("front"))
        assertFalse(has(tag("address")))
    }

    @Test
    fun findsARecipeAndReadsIt() = phone.does {
        open(site)
        write("search", "mandel")
        find(By.text("Mandelbrownies"))
        assertTrue(isGone(By.text("Lasagne")))
        shoot("search")

        pressText("Mandelbrownies")
        find(tag("recipe"))
        shoot("recipe")
        reach(tag("overview"), tag("recipe"))
        shoot("overview")
        find(By.text("150 g (1½ dl) smör"))
        write("servings", "32")
        find(By.text("300 g (3 dl) smör"))
        device.pressEnter()
        reach(tag("ingredients"), tag("recipe"))
        shoot("ingredients")
        reach(tag("step_timer"), tag("recipe"))
        shoot("steps")

        device.pressBack()
        find(tag("search"))
        find(By.text("Mandelbrownies"))
        assertEquals("mandel", find(tag("search")).text)
    }

    @Test
    fun picksRecipesByCategoryAndTag() = phone.does {
        open(site)
        press("filter")
        find(tag("filters"))
        shoot("filters")
        pressText("choklad")
        device.pressBack()
        find(By.text("Chokladmousse"))
        assertTrue(isGone(By.text("Lasagne")))
    }

    @Test
    fun showsWhatWasReadWhenTheServerIsSilent() = phone.does {
        BetweenServer().use { between ->
            open(between.address)
            write("search", "brownies")
            find(By.text("1 recipe"))
            pressText("Mandelbrownies")
            find(tag("recipe"))
            device.pressBack()
            find(tag("front"))
            between.isCut = true

            shell("am force-stop $APP")
            start()
            find(tag("front"))
            find(tag("tab_recipes"))
            write("search", "brownies")
            find(By.text("1 recipe"))
            pressText("Mandelbrownies")
            find(tag("recipe"))
            find(By.textStartsWith("No contact with the server"))
            shoot("no-contact")
        }
    }

    @Test
    fun opensALinkToARecipe() = phone.does {
        open(site, "/r/pannkakor")
        find(tag("recipe"))
        find(By.text("Pannkakor"))
        device.pressBack()
        find(tag("front"))
        shoot("back-from-link")
    }
}
