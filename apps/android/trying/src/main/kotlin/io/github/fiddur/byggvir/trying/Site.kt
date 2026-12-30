package io.github.fiddur.byggvir.trying

import androidx.test.platform.app.InstrumentationRegistry
import okhttp3.FormBody
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

private val arguments = InstrumentationRegistry.getArguments()

val site: String = arguments.getString("site", "http://10.0.2.2:3000")
private val control: String = arguments.getString("control", "http://10.0.2.2:3100")

private val client = OkHttpClient.Builder().followRedirects(false).readTimeout(1, TimeUnit.MINUTES).build()
private val hidden = Regex("name=\"request\" value=\"([^\"]+)\"")

private fun read(asked: Request): String = client.newCall(asked).execute().use { answer ->
    val text = answer.body.string()
    check(answer.isSuccessful) { "${asked.method} ${asked.url} gave ${answer.code}: $text" }
    text
}

private val cookie: String by lazy { read(Request.Builder().url(control).build()) }

fun tellServer(what: String): String = read(Request.Builder().url("$control/$what").build())

fun ask(path: String, method: String = "GET", body: JSONObject? = null): JSONObject = JSONObject(
    read(
        Request.Builder().url("$site$path").header("cookie", cookie).header("origin", site)
            .method(method, body?.toString()?.toRequestBody("application/json".toMediaType())).build(),
    ),
)

fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }

fun recipe(title: String): JSONObject {
    val held = ask("/api/recipes?limit=500").getJSONArray("recipes").objects().first { it.getString("title") == title }

    return ask("/api/recipes/${held.getString("id")}")
}

fun allow(address: String): String {
    val page = read(Request.Builder().url(address).header("cookie", cookie).build())
    val asked = FormBody.Builder().add("request", checkNotNull(hidden.find(page)).groupValues[1]).add("decision", "allow").build()
    val answered = Request.Builder().url("$site/oauth/authorize").header("cookie", cookie).header("origin", site).post(asked).build()

    return client.newCall(answered).execute().use { checkNotNull(it.header("location")) { "No way back: ${it.code}" } }
}
