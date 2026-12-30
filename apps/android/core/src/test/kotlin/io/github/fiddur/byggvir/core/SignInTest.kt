package io.github.fiddur.byggvir.core

import okhttp3.HttpUrl.Companion.toHttpUrl
import okio.ByteString.Companion.encodeUtf8
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNull

private const val BACK = "io.github.fiddur.byggvir:/signed-in"

class SignInTest {
    private val started = startSignIn("https://byggvir.example.org")

    @Test
    fun `opens the page where the person says yes`() {
        val page = signInPage(started, BACK, "Ådas Pixel 9").toHttpUrl()

        assertEquals("https://byggvir.example.org/oauth/authorize", page.newBuilder().query(null).build().toString())
        assertEquals(
            mapOf(
                "response_type" to "code",
                "client_id" to "byggvir-android",
                "redirect_uri" to BACK,
                "code_challenge" to started.verifier.encodeUtf8().sha256().base64Url().trimEnd('='),
                "code_challenge_method" to "S256",
                "state" to started.state,
                "device_name" to "Ådas Pixel 9",
            ),
            page.queryParameterNames.associateWith(page::queryParameter),
        )
    }

    @Test
    fun `makes new secrets each time`() {
        val again = startSignIn(started.address)

        assertEquals(43, started.verifier.length)
        assertNotEquals(started.state, again.state)
        assertNotEquals(started.verifier, again.verifier)
        assertNotEquals(started.state, started.verifier)
    }

    @Test
    fun `reads what the browser came back with`() {
        val ours = "state=${started.state}&iss=https%3A%2F%2Fbyggvir.example.org"

        assertEquals(SignInAnswer.Code("a+b"), readSignIn(started, "$BACK?code=a%2Bb&$ours"))
        assertEquals(SignInAnswer.Declined, readSignIn(started, "$BACK?error=access_denied&$ours"))
    }

    @Test
    fun `takes no answer that belongs to something else`() {
        val state = "state=${started.state}"
        val answers = listOf(
            BACK,
            "$BACK?code=a&state=other&iss=https%3A%2F%2Fbyggvir.example.org",
            "$BACK?code=a&$state",
            "$BACK?code=%zz&$state",
        )

        assertEquals(answers.map { SignInAnswer.NotOurs }, answers.map { readSignIn(started, it) })
    }

    @Test
    fun `tells when the server goes by another address, and never uses its code`() {
        val back = "$BACK?code=a&state=${started.state}&iss=https%3A%2F%2Fother.example.org"

        assertEquals(SignInAnswer.OtherAddress, readSignIn(started, back))
    }

    @Test
    fun `finds the page that the website wants to open`() {
        val home = setOf("10.0.2.2")
        fun opened(address: String, path: String = "") =
            openingIn("byggvir://open?address=$address&path=$path", home)

        assertEquals(Opening("https://byggvir.example.org", ""), opened("https%3A%2F%2Fbyggvir.example.org"))
        assertEquals(
            Opening("http://10.0.2.2:3000", "/r/kaka?key=a-b_c"),
            opened("http%3A%2F%2F10.0.2.2%3A3000", "%2Fr%2Fkaka%3Fkey%3Da-b_c"),
        )
        assertNull(opened(""))
        assertNull(opened("%zz"))
        assertNull(openingIn("byggvir://other?address=https%3A%2F%2Fbyggvir.example.org"))
    }

    @Test
    fun `finds the recipe in an address`() {
        assertEquals(RecipeLink("vort-brod", null), recipeIn("/r/vort-brod"))
        assertEquals(RecipeLink("kaka", "a-b_c"), recipeIn("/r/kaka?key=a-b_c"))
        assertEquals(RecipeLink("kaka", "abc"), recipeIn("/r/kaka?x=1&key=abc#steg"))
        assertNull(recipeIn("/r/"))
        assertNull(recipeIn("/recipes"))
    }

    @Test
    fun `finds the address in what another app shares`() {
        assertEquals("https://example.org/kaka", webAddressIn("Kaka! https://example.org/kaka"))
        assertEquals("https://example.org/kaka", webAddressIn("(https://example.org/kaka)."))
        assertNull(webAddressIn("mjölk"))
    }
}
