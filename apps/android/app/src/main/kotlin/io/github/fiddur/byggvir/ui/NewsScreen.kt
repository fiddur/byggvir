package io.github.fiddur.byggvir.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.fiddur.byggvir.core.ChangelogView
import io.github.fiddur.byggvir.core.EditorText
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

@Composable
fun NewsScreen() {
    val site = LocalSite.current
    val going = LocalGoing.current
    val lang = LocalLang.current
    val page = site.page<ChangelogView>("/api/changelog")
    val written = remember(lang) { DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(Locale.forLanguageTag(lang.code)) }

    Frame(say(EditorText.CHANGELOG), going::back) { padding ->
        Fresh(page, Modifier.padding(top = padding.calculateTopPadding())) { held ->
            LaunchedEffect(held.unread, held.entries.firstOrNull()?.id) {
                val newest = held.entries.firstOrNull()
                if (newest == null || held.unread == 0) return@LaunchedEffect
                try {
                    site.server.tell("PUT", "/api/changelog/seen", buildJsonObject { put("id", newest.id) })
                    site.me.refresh()
                } catch (stopped: CancellationException) {
                    throw stopped
                } catch (_: Exception) {
                    page.isOld()
                }
            }
            LazyColumn(
                contentPadding = belowBar(padding),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                held.entries.groupBy { it.date }.forEach { (date, entries) ->
                    item("date $date", contentType = "date") {
                        Text(
                            LocalDate.parse(date).format(written),
                            Modifier.padding(top = 8.dp),
                            color = colors.quiet,
                            style = MaterialTheme.typography.titleSmall,
                        )
                    }
                    items(entries, key = { it.id }, contentType = { "entry" }) { entry ->
                        Panel(modifier = Modifier.widthIn(max = 720.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(entry.title.inLang(lang), Modifier.weight(1f, fill = false), style = MaterialTheme.typography.titleMedium)
                                if (entry.isNew) Pill(say(EditorText.CHANGELOG_NEW))
                            }
                            Text(entry.text.inLang(lang), style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}
