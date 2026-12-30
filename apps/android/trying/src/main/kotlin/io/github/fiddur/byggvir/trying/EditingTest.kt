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

@RunWith(AndroidJUnit4::class)
class EditingTest {
    private val phone = TestPhone()

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(phone).around(PictureOfFailure(phone))

    @Before
    fun signIn() = phone.signIn()

    private fun goTo(name: String) = phone.does {
        press("tab_more")
        pressText(name)
    }

    @Test
    fun writesARecipeAndChangesIt() = phone.does {
        val title = "Rågsmörgås ${System.currentTimeMillis() % 100_000}"
        press(By.desc("New recipe"))
        press("write")
        find(tag("editor"))
        write("title", title)
        write("description", "Med **ost**.")
        reach(tag("ingredients_text"), tag("editor"))
        write("ingredients_text", "2 skivor rågbröd\n50 g smör\n1 dl riven ost")
        reach(tag("steps_text"), tag("editor"))
        write("steps_text", "Bred smöret på brödet.\n\nGratinera i 8 minuter.")
        shoot("editor")
        reach(tag("make_overview"), tag("editor"))
        press("make_overview")
        reach(tag("step_details"), tag("editor"))
        press("step_details")
        find(tag("step_sheet"))
        write("step_summary", "Bred")
        find(By.checked(true).hasDescendant(By.text("50 g smör")))
        pressText("2 skivor rågbröd")
        find(By.checked(true).hasDescendant(By.text("2 skivor rågbröd")))
        shoot("step-sheet")
        reach(tag("step_done"), tag("step_sheet"))
        press("step_done")
        press("save_top")

        find(tag("recipe"))
        find(By.text(title))
        shoot("saved")
        val stored = recipe(title)
        assertEquals("Med **ost**.", stored.getString("description"))
        assertEquals(3, stored.getJSONArray("ingredients").length())
        assertEquals("Bred", stored.getJSONArray("steps").getJSONObject(0).getString("summary"))
        assertEquals(2, stored.getJSONArray("steps").getJSONObject(0).getJSONArray("ingredient_ids").length())

        press("edit")
        find(tag("editor"))
        write("title", "$title igen")
        find(By.text("$title igen"))
        device.waitForIdle()
        device.pressBack()
        if (!has(By.text("Your changes are not saved."), 3_000)) device.pressBack()
        find(By.text("Your changes are not saved."))
        pressText("Keep editing")
        press("save_top")
        find(By.text("$title igen"))
        assertEquals(stored.getString("id"), recipe("$title igen").getString("id"))

        press("menu")
        pressText("Delete")
        find(By.text("Delete the recipe?"))
        press("yes")
        find(tag("front"))
        assertTrue(isGone(By.text("$title igen")))
    }

    @Test
    fun putsIngredientsOnTheShoppingList() = phone.does {
        tellServer("grotti")
        open(site, "/r/mandelbrownies")
        reach(tag("shopping"), tag("recipe"))
        press("shopping")
        find(By.textContains("Veckohandling"))
        shoot("shopping")
        press("shopping_send")
        find(By.textStartsWith("Done,"))
        shoot("shopping-done")
        pressText("Close")
        assertTrue(isGone(tag("shopping_sheet")))
    }

    @Test
    fun sortsCategoriesAndTeachesTheCollectionAnIngredient() = phone.does {
        val name = "Picknick ${System.currentTimeMillis() % 100_000}"
        goTo("Categories")
        find(tag("category"))
        press("add_category")
        write("name", name)
        pressText("Add")
        find(By.text(name), WAIT)
        shoot("categories")
        assertTrue(name in ask("/api/categories").getJSONArray("categories").objects().map { it.getString("name") })
        device.pressBack()

        goTo("Ingredients")
        write("food_search", "linfrö")
        assertTrue(isGone(By.text("smör")))
        shoot("foods")
        press("food")
        find(tag("food_sheet"))
        repeatedly { find(tag("weight")).findObject(By.clazz("android.widget.EditText")).click() }
        write("weight", "71")
        shoot("food")
        reach(tag("food_done"), tag("food_sheet"))
        press("food_done")
        find(By.text("1 dl = 71 g"))
        device.pressBack()
    }

    @Test
    fun invitesPeopleAndChangesTheSettings() = phone.does {
        goTo("People")
        find(By.text("elin@example.org"))
        write("invite_note", "Moster")
        press("invite")
        find(tag("invite_link"))
        shoot("people")
        device.pressBack()
        if (has(tag("invite"), 1_000)) device.pressBack()

        goTo("Settings")
        find(By.text("Add a passkey"))
        shoot("settings")
        press("site_settings")
        find(tag("site_name"))
        shoot("site-settings")
        write("site_name", "Ekbackens kök")
        reach(tag("save_site"), tag("settings"))
        press("save_site")
        find(By.text("Saved"))
        assertEquals("Ekbackens kök", ask("/api/settings").getString("site_name"))
        device.pressBack()
        press("tab_recipes")
        find(By.text("Ekbackens kök"))
    }

    @Test
    fun signsOut() = phone.does {
        press("tab_more")
        reach(tag("sign_out"), tag("more_page"))
        press("sign_out")
        press("yes")
        find(tag("sign_in"))
        press("tab_recipes")
        assertFalse(has(By.desc("New recipe"), 1_000))
    }
}
