package io.github.fiddur.byggvir.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class Allergen(val code: String, val sv: String, val svFree: String, val en: String, val enFree: String) {
    @SerialName("gluten")
    GLUTEN("gluten", "gluten", "Glutenfritt", "gluten", "Gluten-free"),

    @SerialName("milk")
    MILK("milk", "mjölkprotein", "Mjölkproteinfritt", "milk protein", "Milk protein-free"),

    @SerialName("egg")
    EGG("egg", "ägg", "Äggfritt", "egg", "Egg-free"),

    @SerialName("nuts")
    NUTS("nuts", "nötter", "Nötfritt", "nuts", "Nut-free"),

    @SerialName("peanuts")
    PEANUTS("peanuts", "jordnötter", "Jordnötsfritt", "peanuts", "Peanut-free"),

    @SerialName("sesame")
    SESAME("sesame", "sesam", "Sesamfritt", "sesame", "Sesame-free"),

    @SerialName("soy")
    SOY("soy", "soja", "Sojafritt", "soy", "Soy-free"),

    @SerialName("fish")
    FISH("fish", "fisk", "Fiskfritt", "fish", "Fish-free"),

    @SerialName("crustaceans")
    CRUSTACEANS("crustaceans", "kräftdjur", "Kräftdjursfritt", "crustaceans", "Crustacean-free"),

    @SerialName("molluscs")
    MOLLUSCS("molluscs", "blötdjur", "Blötdjursfritt", "molluscs", "Mollusc-free"),

    @SerialName("celery")
    CELERY("celery", "selleri", "Sellerifritt", "celery", "Celery-free"),

    @SerialName("mustard")
    MUSTARD("mustard", "senap", "Senapsfritt", "mustard", "Mustard-free"),

    @SerialName("lupin")
    LUPIN("lupin", "lupin", "Lupinfritt", "lupin", "Lupin-free"),

    @SerialName("sulphites")
    SULPHITES("sulphites", "sulfit", "Sulfitfritt", "sulphites", "Sulphite-free"),
}

val mainFreeFrom = listOf(Allergen.GLUTEN, Allergen.MILK, Allergen.EGG, Allergen.NUTS)

fun Allergen.nameIn(lang: Lang): String = if (lang == Lang.SV) sv else en

fun Allergen.freeIn(lang: Lang): String = if (lang == Lang.SV) svFree else enFree

private val claims: Map<String, Allergen> = Allergen.entries.flatMap { id ->
    listOf(id.svFree, id.enFree).map(::foldText).flatMap { claim ->
        listOf(
            claim to id,
            claim.replaceFirst("-", " ") to id,
            (if (claim.endsWith("fritt")) claim.removeSuffix("fritt") + "fri" else claim) to id,
            (if (claim.endsWith("fritt")) claim.removeSuffix("fritt") + "fria" else claim) to id,
        )
    }
}.toMap()

fun allergenClaim(tag: String): Allergen? = claims[foldText(tag)]
