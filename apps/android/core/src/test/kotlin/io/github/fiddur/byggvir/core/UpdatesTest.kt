package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class UpdatesTest {
    private val app = AndroidApp(size = 10, sha256 = "b".repeat(64))

    private fun server(version: String, oldestApp: String = "0.1.0", carries: AndroidApp? = app) =
        VersionInfo("byggvir", version, oldestApp, carries)

    @Test
    fun `compares versions by their numbers`() {
        assertTrue(isOlder("0.9.0", "0.10.0"))
        assertTrue(isOlder("1.4.9", "2.0.0"))
        assertFalse(isOlder("1.4.0", "1.4.0"))
        assertFalse(isOlder("1.10.0", "1.9.9"))
    }

    @Test
    fun `offers a newer app`() {
        assertEquals(Update.Ready("1.5.0", app), updateFor(InstalledApp("1.4.0"), server("1.5.0")))
    }

    @Test
    fun `offers each new build of develop, also to an app from before builds had their own version`() {
        assertEquals(Update.Ready("0.1.57", app), updateFor(InstalledApp("0.1.0", "a".repeat(64)), server("0.1.57")))
        assertEquals(Update.Ready("0.1.58", app), updateFor(InstalledApp("0.1.57", "a".repeat(64)), server("0.1.58")))
        assertEquals(Update.Ready("0.2.60", app), updateFor(InstalledApp("0.1.58", "a".repeat(64)), server("0.2.60")))
    }

    @Test
    fun `offers nothing when the server is as old or older, or carries no app`() {
        assertEquals(Update.None, updateFor(InstalledApp("1.5.0"), server("1.5.0")))
        assertEquals(Update.None, updateFor(InstalledApp("1.6.0"), server("1.5.0")))
        assertEquals(Update.None, updateFor(InstalledApp("1.4.0"), server("1.5.0", carries = null)))
    }

    @Test
    fun `offers another build of the same version only to an app that knows its own`() {
        assertEquals(Update.Ready("1.5.0", app), updateFor(InstalledApp("1.5.0", "a".repeat(64)), server("1.5.0")))
        assertEquals(Update.None, updateFor(InstalledApp("1.5.0", app.sha256), server("1.5.0")))
        assertEquals(Update.None, updateFor(InstalledApp("1.6.0", "a".repeat(64)), server("1.5.0")))
    }

    @Test
    fun `needs an update when the server has left the version on the phone behind`() {
        val old = InstalledApp("1.4.0")

        assertEquals(Update.Needed("1.5.0", app), updateFor(old, server("1.5.0", oldestApp = "1.5.0")))
        assertEquals(Update.Needed("1.5.0", null), updateFor(old, server("1.5.0", oldestApp = "1.5.0", carries = null)))
    }
}
