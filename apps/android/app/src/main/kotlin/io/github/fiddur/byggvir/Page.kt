package io.github.fiddur.byggvir

import io.github.fiddur.byggvir.core.Refused
import io.github.fiddur.byggvir.core.Server
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer

data class Loaded<out T>(val value: T? = null, val failure: Exception? = null, val isAsking: Boolean = false)

private const val FRESH_FOR = 3_000L

class Page<T>(private val server: Server, val path: String, private val how: KSerializer<T>, private val now: () -> Long) {
    private val current = MutableStateFlow(Loaded<T>())
    private val one = Mutex()

    @Volatile
    private var askedAt = -FRESH_FOR

    val state: StateFlow<Loaded<T>> = current

    val value: T? get() = current.value.value

    suspend fun visit() = one.withLock {
        if (now() - askedAt >= FRESH_FOR) ask()
    }

    suspend fun refresh() = one.withLock { ask() }

    fun put(value: T) {
        current.value = Loaded(value)
    }

    fun change(how: (T) -> T) = current.update { held -> held.copy(value = held.value?.let(how)) }

    fun isOld() {
        askedAt = -FRESH_FOR
    }

    fun empty() {
        isOld()
        current.value = Loaded()
    }

    suspend fun readKept() {
        if (current.value.value != null) return
        val kept = withContext(Dispatchers.IO) { server.keptAs(path, how) } ?: return
        current.update { if (it.value == null) it.copy(value = kept) else it }
    }

    private suspend fun ask() {
        current.update { it.copy(isAsking = true) }
        readKept()
        try {
            current.value = Loaded(server.read(path, how))
            askedAt = now()
        } catch (stopped: CancellationException) {
            current.update { it.copy(isAsking = false) }
            throw stopped
        } catch (failure: Exception) {
            val isGone = failure is Refused && failure.status in setOf(403, 404)
            if (isGone) withContext(Dispatchers.IO) { server.forget(path) }
            current.update { Loaded(it.value.takeUnless { isGone }, failure) }
        }
    }
}
