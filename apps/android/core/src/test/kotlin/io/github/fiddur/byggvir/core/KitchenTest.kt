package io.github.fiddur.byggvir.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val SECOND = 1_000L
private const val MINUTE = 60 * SECOND
private const val HOUR = 60 * MINUTE
private const val NOON = 1_800_000_000_000L

private class MadeUpPhone : TimerShelf, Bells {
    var now = NOON
    var sinceStart = 5 * HOUR
    var boot = 7
    var kept = KeptTimers()
    val alarms = mutableMapOf<Int, Long>()
    var rings = 0
    var shown = emptyList<CookTimer>()

    override fun read() = kept

    override fun save(kept: KeptTimers) {
        this.kept = kept
    }

    override fun set(held: CookTimer) {
        alarms[held.key] = checkNotNull(held.timer.endsAt)
    }

    override fun unset(held: CookTimer) {
        alarms -= held.key
    }

    override fun ring() {
        rings += 1
    }

    override fun show(timers: List<CookTimer>, now: Long) {
        shown = timers
    }

    fun kitchen() = Kitchen(this, this, { now }, { sinceStart }, { boot })

    fun pass(time: Long) {
        now += time
        sinceStart += time
    }

    fun restart(downFor: Long) {
        now += downFor
        sinceStart = 20 * SECOND
        boot += 1
        alarms.clear()
        shown = emptyList()
    }
}

class KitchenTest {
    private val phone = MadeUpPhone()

    private fun Kitchen.boil(id: String = "eggs", seconds: Int = 600) =
        start("https://recipes.example.org", id, "eggs", "Eggs", 1, "10 minutes", seconds)

    private val Kitchen.only get() = timers.value.single()

    @Test
    fun `sets an alarm for when the timer ends`() {
        phone.kitchen().boil()

        assertEquals(mapOf(1 to NOON + 10 * MINUTE), phone.alarms)
        assertEquals(1, phone.shown.size)
    }

    @Test
    fun `starting the same step again replaces its timer`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        kitchen.boil("pasta", 60)
        phone.pass(MINUTE / 2)
        kitchen.boil()

        assertEquals(listOf("pasta", "eggs"), kitchen.timers.value.map { it.timer.id })
        assertEquals(setOf(NOON + MINUTE, NOON + MINUTE / 2 + 10 * MINUTE), phone.alarms.values.toSet())
    }

    @Test
    fun `a paused timer has no alarm until it goes on`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        phone.pass(4 * MINUTE)
        kitchen.pause(kitchen.only.key)
        assertTrue(phone.alarms.isEmpty())

        phone.pass(HOUR)
        kitchen.resume(kitchen.only.key)
        assertEquals(listOf(phone.now + 6 * MINUTE), phone.alarms.values.toList())
    }

    @Test
    fun `more and less time move the alarm`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        kitchen.adjust(kitchen.only.key, 5)
        assertEquals(listOf(NOON + 15 * MINUTE), phone.alarms.values.toList())
        kitchen.adjust(kitchen.only.key, -10)
        assertEquals(listOf(NOON + 5 * MINUTE), phone.alarms.values.toList())
        kitchen.adjust(kitchen.only.key, -10)
        assertEquals(listOf(NOON + 5 * MINUTE), phone.alarms.values.toList())
    }

    @Test
    fun `rings when it ends, and can get more time while it rings`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        kitchen.catchUp()
        assertEquals(0, phone.rings)

        phone.pass(10 * MINUTE)
        kitchen.catchUp()
        assertEquals(1, phone.rings)
        assertEquals(1, kitchen.ringing().size)

        kitchen.adjust(kitchen.only.key, 1)
        assertTrue(kitchen.ringing().isEmpty())
        assertEquals(listOf(phone.now + MINUTE), phone.alarms.values.toList())
    }

    @Test
    fun `only a timer that rang until it gave up is missed`() {
        val kitchen = phone.kitchen()
        kitchen.boil("eggs")
        kitchen.boil("rice")
        phone.pass(10 * MINUTE)
        val rang = kitchen.ringing().map { it.key }.toSet()

        kitchen.adjust(1, 20)
        assertEquals(emptyList(), kitchen.missed(rang))

        phone.pass(RING_FOR)
        assertEquals(listOf("rice"), kitchen.missed(rang).map { it.timer.id })
    }

    @Test
    fun `stopping what rings leaves the others running`() {
        val kitchen = phone.kitchen()
        kitchen.boil("eggs", 60)
        kitchen.boil("bread", 3600)
        phone.pass(2 * MINUTE)
        kitchen.stopRinging()

        assertEquals("bread", kitchen.only.timer.id)
        assertEquals(1, phone.alarms.size)
    }

    @Test
    fun `is remembered when the app has been closed`() {
        phone.kitchen().boil()

        assertEquals("eggs", phone.kitchen().only.timer.id)
    }

    @Test
    fun `gets its alarm back after a restart`() {
        phone.kitchen().boil(seconds = 3600)
        phone.restart(downFor = 2 * MINUTE)
        phone.kitchen().catchUp()

        assertEquals(listOf(NOON + HOUR), phone.alarms.values.toList())
        assertEquals(0, phone.rings)
    }

    @Test
    fun `rings at once when it ended while the phone was off`() {
        phone.kitchen().boil()
        phone.restart(downFor = 12 * MINUTE)
        phone.kitchen().catchUp()

        assertEquals(1, phone.rings)
    }

    @Test
    fun `is not moved by the clock being set during a restart`() {
        listOf(true, false).forEach { clockFirst ->
            val fresh = MadeUpPhone()
            fresh.kitchen().boil(seconds = 3600)
            fresh.restart(downFor = 2 * MINUTE)
            val kitchen = fresh.kitchen()
            if (clockFirst) kitchen.clockMoved()
            kitchen.catchUp()
            kitchen.clockMoved()

            assertEquals(NOON + HOUR, kitchen.only.timer.endsAt)
        }
    }

    @Test
    fun `follows when the clock is changed`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        phone.pass(MINUTE)
        phone.now += HOUR
        kitchen.clockMoved()
        kitchen.clockMoved()

        assertEquals(9 * MINUTE, kitchen.only.timer.left(phone.now))
        assertEquals(listOf(phone.now + 9 * MINUTE), phone.alarms.values.toList())
    }

    @Test
    fun `a timer that nobody stopped is forgotten after half a day`() {
        val kitchen = phone.kitchen()
        kitchen.boil()
        phone.pass(11 * HOUR)
        kitchen.catchUp()
        assertFalse(kitchen.timers.value.isEmpty())

        phone.pass(2 * HOUR)
        kitchen.catchUp()
        assertTrue(kitchen.timers.value.isEmpty())
        assertTrue(phone.kept.timers.isEmpty())
    }
}
