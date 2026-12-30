package io.github.fiddur.byggvir.core

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val SCHEME = Regex("^[a-z][a-z0-9+.-]*://", RegexOption.IGNORE_CASE)

private fun originOf(url: HttpUrl, scheme: String, port: Int): String =
    HttpUrl.Builder().scheme(scheme).host(url.host).port(port).build().toString().trimEnd('/')

fun serverAddressIn(written: String, plainHosts: Set<String> = emptySet()): String? {
    val text = written.trim()
    if (text.isEmpty() || text.any { it.isWhitespace() }) return null

    val url = (if (SCHEME.containsMatchIn(text)) text else "https://$text").toHttpUrlOrNull() ?: return null
    if (url.isHttps) return originOf(url, "https", url.port)
    if (url.host in plainHosts) return originOf(url, "http", url.port)

    return originOf(url, "https", if (url.port == HttpUrl.defaultPort("http")) 443 else url.port)
}

fun hostIn(address: String): String =
    address.toHttpUrlOrNull()?.let { url ->
        if (url.port == HttpUrl.defaultPort(url.scheme)) url.host else "${url.host}:${url.port}"
    } ?: address
