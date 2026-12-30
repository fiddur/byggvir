package io.github.fiddur.byggvir.core

data class InstalledApp(val version: String, val sha256: String? = null)

sealed interface Update {
    data object None : Update

    data class Ready(val version: String, val app: AndroidApp) : Update

    data class Needed(val version: String, val app: AndroidApp?) : Update
}

private fun numbersIn(version: String): List<Int> = version.split(".").map { it.toIntOrNull() ?: 0 }

fun isOlder(version: String, other: String): Boolean =
    numbersIn(version).zip(numbersIn(other)).firstOrNull { (a, b) -> a != b }?.let { (a, b) -> a < b } ?: false

fun updateFor(installed: InstalledApp, server: VersionInfo): Update {
    val offered = server.androidApp?.takeIf {
        isOlder(installed.version, server.version) ||
            (installed.version == server.version && installed.sha256 != null && installed.sha256 != it.sha256)
    }

    return when {
        isOlder(installed.version, server.oldestApp) -> Update.Needed(server.version, offered)
        offered != null -> Update.Ready(server.version, offered)
        else -> Update.None
    }
}
