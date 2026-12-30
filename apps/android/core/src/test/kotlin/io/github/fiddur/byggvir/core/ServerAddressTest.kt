package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ServerAddressTest {
    @Test
    fun `takes the address the way people write it`() {
        val written = listOf(
            "https://byggvir.example.org",
            "byggvir.example.org",
            " Byggvir.Example.org/ ",
            "https://byggvir.example.org/lists/abc?from=mail#top",
            "http://byggvir.example.org",
            "https://elin:secret@byggvir.example.org",
        )

        assertEquals(List(written.size) { "https://byggvir.example.org" }, written.map { serverAddressIn(it) })
    }

    @Test
    fun `keeps a port`() {
        assertEquals("https://byggvir.example.org:8443", serverAddressIn("byggvir.example.org:8443"))
        assertEquals("https://192.168.1.20:3000", serverAddressIn("http://192.168.1.20:3000"))
    }

    @Test
    fun `goes without https only to the hosts that are named`() {
        assertEquals("http://10.0.2.2:3000", serverAddressIn("http://10.0.2.2:3000", setOf("10.0.2.2")))
        assertEquals("https://10.0.2.3:3000", serverAddressIn("http://10.0.2.3:3000", setOf("10.0.2.2")))
    }

    @Test
    fun `refuses what is not an address`() {
        assertEquals(
            listOf(null, null, null, null),
            listOf("", "  ", "min egen server", "ftp://byggvir.example.org").map { serverAddressIn(it) },
        )
        assertNull(serverAddressIn("https://"))
    }

    @Test
    fun `shows the host, with the port only when it is needed`() {
        assertEquals("byggvir.example.org", hostIn("https://byggvir.example.org"))
        assertEquals("byggvir.example.org:8443", hostIn("https://byggvir.example.org:8443"))
    }
}
