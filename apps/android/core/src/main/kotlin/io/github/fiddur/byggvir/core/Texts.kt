package io.github.fiddur.byggvir.core

interface Wording {
    val sv: String
    val en: String

    fun inLang(lang: Lang): String = if (lang == Lang.SV) sv else en
}

fun errorText(code: String?): EditorText =
    EditorText.entries.firstOrNull { it.name.lowercase() == code } ?: EditorText.ERROR

fun pickLang(wanted: List<String>, langs: List<Lang>, default: Lang): Lang =
    wanted.firstNotNullOfOrNull { code -> langs.firstOrNull { it.code == code.take(2).lowercase() } } ?: default

fun formatMinutes(total: Int, lang: Lang): String = listOfNotNull(
    (total / 60).takeIf { it > 0 }?.let { "$it ${SiteText.HOURS.inLang(lang)}" },
    (total % 60).takeIf { it > 0 }?.let { "$it ${SiteText.MINUTES.inLang(lang)}" },
).joinToString(" ")
