package io.github.fiddur.byggvir.core

enum class SiteText(override val sv: String, override val en: String) : Wording {
    WELCOME(
        "Vad är du sugen på?",
        "What are you hungry for?",
    ),
    RECIPES(
        "Recept",
        "Recipes",
    ),
    CATEGORIES(
        "Kategorier",
        "Categories",
    ),
    TAGS(
        "Taggar",
        "Tags",
    ),
    INGREDIENTS(
        "Ingredienser",
        "Ingredients",
    ),
    STEPS(
        "Gör så här",
        "Method",
    ),
    STEP(
        "Steg",
        "Step",
    ),
    TIMERS(
        "Timrar",
        "Timers",
    ),
    TIMERS_HELP(
        "Låt sidan vara öppen och telefonen olåst, annars hörs inget larm.",
        "Keep this page open and the phone unlocked, or you will not hear the alarm.",
    ),
    TIMER_START(
        "Starta timer",
        "Start timer",
    ),
    TIMER_STOP(
        "Ta bort timern",
        "Remove the timer",
    ),
    TIMER_PAUSE(
        "Pausa",
        "Pause",
    ),
    TIMER_RESUME(
        "Fortsätt",
        "Resume",
    ),
    TIMER_PAUSED(
        "Pausad",
        "Paused",
    ),
    TIMER_DONE(
        "Klar",
        "Done",
    ),
    TIMER_UNTIL(
        "Klar kl.",
        "Done at",
    ),
    TIMER_LESS(
        "Minska med",
        "Take off",
    ),
    TIMER_MORE(
        "Öka med",
        "Add",
    ),
    OVERVIEW(
        "Översikt",
        "Overview",
    ),
    SERVINGS(
        "Portioner",
        "Servings",
    ),
    SERVINGS_AMOUNT(
        "Antal",
        "Amount",
    ),
    FEWER(
        "Färre",
        "Fewer",
    ),
    MORE(
        "Fler",
        "More",
    ),
    MULTIPLIER(
        "Sats",
        "Batch",
    ),
    MEASURES(
        "Mått",
        "Measures",
    ),
    MEASURES_BOTH(
        "Vikt och volym",
        "Weight and volume",
    ),
    MEASURES_WRITTEN(
        "Som receptet är skrivet",
        "As written",
    ),
    MEASURES_WEIGHT(
        "Allt i vikt",
        "All in weight",
    ),
    MEASURES_OVER(
        "Vikt över en gräns",
        "Weight above a limit",
    ),
    MEASURES_SPOONS(
        "dl, msk, tsk och krm",
        "dl, tbsp and tsp",
    ),
    MEASURES_ML(
        "Milliliter",
        "Millilitres",
    ),
    MEASURES_LIMIT(
        "Gräns i gram",
        "Limit in grams",
    ),
    MEASURES_EDIT(
        "Ändra vikt per dl",
        "Change weight per dl",
    ),
    MEASURES_ESTIMATED(
        "Omräknade mått är ungefärliga.",
        "Converted measures are approximate.",
    ),
    SHOPPING_TITLE(
        "Lägg på inköpslista",
        "Add to shopping list",
    ),
    SHOPPING_CLOSE(
        "Stäng",
        "Close",
    ),
    SHOPPING_LIST(
        "Lista",
        "List",
    ),
    SHOPPING_PUT(
        "Lägg",
        "Put",
    ),
    SHOPPING_THING(
        "sak",
        "thing",
    ),
    SHOPPING_THINGS(
        "saker",
        "things",
    ),
    SHOPPING_ON_LIST(
        "på listan",
        "on the list",
    ),
    SHOPPING_LOOKING(
        "Jämför med vad som finns hemma…",
        "Comparing with what is at home…",
    ),
    SHOPPING_SENDING(
        "Lägger på listan…",
        "Putting it on the list…",
    ),
    SHOPPING_AGAIN(
        "Försök igen",
        "Try again",
    ),
    SHOPPING_CONNECTED_TO(
        "Ansluten till",
        "Connected to",
    ),
    SHOPPING_AS(
        "som",
        "as",
    ),
    SHOPPING_DONE(
        "Klart,",
        "Done,",
    ),
    SHOPPING_IS_ON(
        "finns på",
        "is on",
    ),
    SHOPPING_ARE_ON(
        "finns på",
        "are on",
    ),
    SHOPPING_OPEN_LIST(
        "Öppna listan",
        "Open the list",
    ),
    SHOPPING_TO_SETTINGS(
        "Till inställningarna",
        "To the settings",
    ),
    SHOPPING_NO_LISTS(
        "Det finns ingen lista som Byggvir får använda. Anslut igen och välj en.",
        "There is no list that Byggvir may use. Connect again and choose one.",
    ),
    SHOPPING_NO_HOUSEHOLD(
        "Listan hör inte till något hushåll, så inget är jämfört med vad som finns hemma.",
        "The list does not belong to a household, so nothing is compared with what is at home.",
    ),
    SHOPPING_NO_RIGHT(
        "Byggvir får inte se vad som finns hemma, så inget är jämfört.",
        "Byggvir may not see what is at home, so nothing is compared.",
    ),
    SHOPPING_HOUSEHOLD_NOT_CHOSEN(
        "Byggvir får inte se vad som finns hemma i listans hushåll, så inget är jämfört.",
        "Byggvir may not see what is at home in the household of this list, so nothing is compared.",
    ),
    SHOPPING_SIGNED_OUT(
        "Du är inte inloggad längre.",
        "You are no longer signed in.",
    ),
    SHOPPING_CONNECT_AGAIN(
        "Grotti släpper inte längre in Byggvir. Anslut igen.",
        "Grotti no longer lets Byggvir in. Connect again.",
    ),
    SHOPPING_NOT_ALLOWED(
        "Byggvir får inte lägga något på dina listor längre. Anslut igen och tillåt det.",
        "Byggvir may no longer put anything on your lists. Connect again and allow it.",
    ),
    SHOPPING_LIST_GONE(
        "Listan är borta, eller så får Byggvir inte använda den längre. Välj en annan.",
        "The list is gone, or Byggvir may no longer use it. Choose another one.",
    ),
    SHOPPING_RECIPE_CHANGED(
        "Receptet har ändrats. Ladda om sidan och försök igen.",
        "The recipe has changed. Reload the page and try again.",
    ),
    SHOPPING_NO_ANSWER(
        "Det gick inte att få svar från Grotti. Försök igen.",
        "Grotti did not answer. Try again.",
    ),
    STEP_PICTURE(
        "Bild till steg",
        "Picture for step",
    ),
    NUTRITION_TITLE(
        "Näringsvärde",
        "Nutrition facts",
    ),
    NUTRITION_FOR_PORTION(
        "Näring per portion",
        "Nutrition per serving",
    ),
    NUTRITION_FOR_PIECE(
        "Näring per st",
        "Nutrition per piece",
    ),
    NUTRITION_FOR_100(
        "Näring per 100 g",
        "Nutrition per 100 g",
    ),
    NUTRITION_AT_LEAST(
        "minst",
        "at least",
    ),
    NUTRITION_PARTIAL(
        "partiellt",
        "partial",
    ),
    NUTRITION_PARTIAL_SOME(
        "viss ingrediensdata saknas",
        "some ingredient data is missing",
    ),
    NUTRITION_PARTIAL_LACKS(
        "saknas",
        "missing",
    ),
    NUTRITION_PARTIAL_TITLE(
        "Partiellt näringsvärde.",
        "Partial nutrition facts.",
    ),
    NUTRITION_FAT(
        "g fett",
        "g fat",
    ),
    NUTRITION_PROTEIN(
        "g protein",
        "g protein",
    ),
    NUTRITION_CARBOHYDRATE(
        "g kolhydrat",
        "g carbohydrate",
    ),
    PER_100_G(
        "per 100 g",
        "per 100 g",
    ),
    PER_PORTION(
        "per portion",
        "per serving",
    ),
    PER_PIECE(
        "per st",
        "per piece",
    ),
    OF_WHICH(
        "varav",
        "of which",
    ),
    NUTRITION_MICROS(
        "Vitaminer och mineraler",
        "Vitamins and minerals",
    ),
    NUTRITION_DRI(
        "av dagligt referensintag",
        "of daily reference intake",
    ),
    NUTRITION_SMALL(
        "Under 1 %",
        "Under 1%",
    ),
    NUTRITION_WITHOUT(
        "Räknat utan",
        "Counted without",
    ),
    NUTRITION_BASIS_INGREDIENTS(
        "Per 100 g är räknat på ingrediensernas vikt",
        "Per 100 g is counted on the weight of the ingredients",
    ),
    NUTRITION_BASIS_FINISHED(
        "Per 100 g är räknat på färdig vikt",
        "Per 100 g is counted on the finished weight",
    ),
    NUTRITION_NOTE(
        "Ungefärliga värden, räknade från ingredienserna. Näringsdata:",
        "Approximate values, counted from the ingredients. Nutrition data:",
    ),
    NUTRITION_HIDDEN(
        "Näringsvärdet visas inte för besökare ännu.",
        "The nutrition facts are not shown to visitors yet.",
    ),
    NUTRITION_NO_VALUES(
        "Saknar näringsvärde",
        "No nutrition values",
    ),
    NUTRITION_NO_WEIGHT(
        "Saknar vikt",
        "No weight",
    ),
    NUTRITION_FIX(
        "Ändra ingredienser",
        "Change ingredients",
    ),
    FREE_FROM(
        "Fritt från",
        "Free from",
    ),
    MORE_ALLERGIES(
        "Fler allergier",
        "More allergies",
    ),
    CONTAINS(
        "Innehåller",
        "Contains",
    ),
    CONTAINS_NONE(
        "Ingen av ingredienserna innehåller någon av de 14 vanligaste allergenerna.",
        "None of the ingredients contains any of the 14 most common allergens.",
    ),
    ALLERGENS_UNCHECKED(
        "Inte kontrollerat för allergener",
        "Not checked for allergens",
    ),
    GLUTEN_NOTE(
        "Glutenfritt på den här sajten är inte anpassat för celiaki: vanlig havre, sojasås och maltextrakt räknas inte som gluten, och spår kan förekomma.",
        "Gluten-free on this site is not suitable for celiac disease: ordinary oats, soy sauce and malt extract are not counted as gluten, and there may be traces.",
    ),
    ALLERGENS_NOTE(
        "Utgår från ingredienserna. Läs alltid på förpackningen. Spår räknas inte med.",
        "Worked out from the ingredients. Always read the label. Traces are not included.",
    ),
    ALLERGENS_EDIT(
        "Ändra allergener",
        "Change allergens",
    ),
    ALLERGENS_CLAIM(
        "Visas inte för besökare, eftersom ingredienserna inte bekräftar det. Tagg:",
        "Not shown to visitors, because the ingredients do not confirm it. Tag:",
    ),
    PREP_TIME(
        "Förberedelse",
        "Prep",
    ),
    COOK_TIME(
        "Tillagning",
        "Cooking",
    ),
    MINUTES(
        "min",
        "min",
    ),
    HOURS(
        "tim",
        "h",
    ),
    COPIED_FROM(
        "Kopierat från",
        "Copied from",
    ),
    ADAPTED_FROM(
        "Ursprungligen från",
        "Originally from",
    ),
    ADAPTED_HERE(
        "men ändrat här",
        "but altered here",
    ),
    VARIATION_OF(
        "Variation av",
        "Variation of",
    ),
    VARIATIONS(
        "Variationer",
        "Variations",
    ),
    LATEST(
        "Senaste recepten",
        "Latest recipes",
    ),
    ALL_RECIPES(
        "Alla recept",
        "All recipes",
    ),
    SEARCH(
        "Sök",
        "Search",
    ),
    SEARCH_PLACEHOLDER(
        "Sök recept",
        "Search recipes",
    ),
    NO_RESULTS(
        "Inga recept hittades.",
        "No recipes found.",
    ),
    RECIPE_FOUND(
        "recept",
        "recipe",
    ),
    RECIPES_FOUND(
        "recept",
        "recipes",
    ),
    CLEAR_FILTER(
        "Rensa",
        "Clear",
    ),
    FILTER_FAILED(
        "Det gick inte att söka. Är du ansluten till internet?",
        "The search did not work. Are you connected to the internet?",
    ),
    SIGN_IN(
        "Logga in",
        "Sign in",
    ),
    EDIT(
        "Redigera",
        "Edit",
    ),
    MANAGE(
        "Hantera",
        "Manage",
    ),
    NOT_PUBLIC(
        "Det här receptet är inte publikt. Bara inloggade och de som har fått en delad länk ser det.",
        "This recipe is not public. Only signed-in editors and people given a share link can see it.",
    ),
    SHARED_WITH_LINK(
        "Det här receptet är inte publikt. Du ser det för att du har fått länken.",
        "This recipe is not public. You can see it because you were given the link.",
    ),
    SHARE(
        "Dela",
        "Share",
    ),
    SHARE_HIDDEN(
        "Dela (alla som får länken kan se receptet)",
        "Share (anyone with the link can see the recipe)",
    ),
    LINK_COPIED(
        "Länken är kopierad",
        "Link copied",
    ),
    DRAFT(
        "Utkast",
        "Draft",
    ),
    PRIVACY(
        "Integritetspolicy",
        "Privacy policy",
    ),
    TERMS(
        "Användarvillkor",
        "Terms of service",
    ),
    ANDROID_LINK(
        "Android-app",
        "Android app",
    ),
    ANDROID_NUDGE(
        "Byggvir som Android-app",
        "Byggvir as an Android app",
    ),
    ANDROID_NUDGE_WHY(
        "Timrarna ringer även när telefonen är låst.",
        "Timers ring even when the phone is locked.",
    ),
    ANDROID_NUDGE_GET(
        "Hämta appen",
        "Get the app",
    ),
    ANDROID_NUDGE_OPEN(
        "Hämta eller öppna",
        "Get or open",
    ),
    ANDROID_NUDGE_HIDE(
        "Visa inte det här igen",
        "Do not show this again",
    ),
    PRIVACY_LINK(
        "Integritet",
        "Privacy",
    ),
    TERMS_LINK(
        "Villkor",
        "Terms",
    ),
    LAST_UPDATED(
        "Senast ändrad",
        "Last updated",
    ),
    NOT_FOUND(
        "Sidan finns inte",
        "Page not found",
    ),
    NOT_FOUND_TEXT(
        "Receptet kan ha flyttats eller tagits bort.",
        "The recipe may have moved or been removed.",
    ),
    HOME(
        "Start",
        "Home",
    ),
    RATING(
        "Betyg",
        "Rating",
    ),
    RATINGS(
        "betyg",
        "ratings",
    ),
    SHOW_ALL(
        "Visa alla",
        "Show all",
    ),
    EMPTY_SITE(
        "Här finns inga publika recept ännu.",
        "There are no public recipes here yet.",
    ),
    OFFLINE(
        "Du är offline. Recept du har öppnat tidigare går att läsa.",
        "You are offline. Recipes you have opened before can still be read.",
    ),
}

enum class EditorText(override val sv: String, override val en: String) : Wording {
    RECIPES(
        "Recept",
        "Recipes",
    ),
    CATEGORIES(
        "Kategorier",
        "Categories",
    ),
    FOODS(
        "Ingredienser",
        "Ingredients",
    ),
    FOODS_TITLE(
        "Ingredienser",
        "Ingredients",
    ),
    FOODS_HELP(
        "Här står vad 1 dl av varje ingrediens väger, vilka allergener den innehåller och varifrån dess näringsvärden kommer. Det gäller i alla recept. Vikten används för att räkna om mellan vikt och volym. Har receptet både vikt och volym på raden gäller det som står där. Ett recept visas som till exempel glutenfritt först när alla dess ingredienser är kontrollerade. Vanlig havre, sojasås och maltextrakt räknas inte som gluten, så glutenfritt här är inte anpassat för celiaki.",
        "What 1 dl of each ingredient weighs, which allergens it contains and where its nutrition values come from. This applies in every recipe. The weight is used to convert between weight and volume. When a recipe line has both, what it says there is used. A recipe is shown as gluten-free, for example, only once all its ingredients have been checked. Ordinary oats, soy sauce and malt extract are not counted as gluten, so gluten-free here is not suitable for celiac disease.",
    ),
    FOODS_FILTER(
        "Sök ingrediens",
        "Find an ingredient",
    ),
    FOODS_IN(
        "Ingredienser i",
        "Ingredients in",
    ),
    FOODS_SHOW_ALL(
        "Visa alla ingredienser",
        "Show all ingredients",
    ),
    FOODS_ALL(
        "Alla",
        "All",
    ),
    FOODS_MISSING(
        "Utan vikt",
        "No weight",
    ),
    FOODS_UNCHECKED(
        "Allergener ej kontrollerade",
        "Allergens not checked",
    ),
    FOODS_OWN(
        "Egna",
        "Your own",
    ),
    FOODS_NO_NUTRITION(
        "Utan näringsvärde",
        "No nutrition values",
    ),
    NUTRITION_EDIT(
        "Näringsvärde",
        "Nutrition",
    ),
    NUTRITION_MISSING(
        "saknas",
        "missing",
    ),
    NUTRITION_NOT_COUNTED(
        "räknas inte",
        "not counted",
    ),
    NUTRITION_OWN_ONLY(
        "egna värden",
        "own values",
    ),
    NUTRITION_BUILDS_ON(
        "bygger på",
        "builds on",
    ),
    NUTRITION_UNLINKED(
        "Ingredienser utan näringsvärde",
        "Ingredients without nutrition values",
    ),
    NUTRITION_LINK_THEM(
        "Gå igenom dem",
        "Go through them",
    ),
    PER_100_G(
        "per 100 g",
        "per 100 g",
    ),
    SOURCE_QUESTION(
        "Varifrån kommer näringsvärdena?",
        "Where do the nutrition values come from?",
    ),
    SOURCE_NOW(
        "Nu",
        "Now",
    ),
    SOURCE_BY_NAME(
        "hittad på namnet",
        "found by name",
    ),
    SOURCE_SUGGESTION(
        "Förslag",
        "Suggestion",
    ),
    SOURCE_USE(
        "Använd",
        "Use",
    ),
    SOURCE_SEARCH(
        "Sök hos Livsmedelsverket",
        "Search Livsmedelsverket",
    ),
    SOURCE_NO_HITS(
        "Inga träffar. Är näringsdatan hämtad? Det görs under Inställningar.",
        "No matches. Has the nutrition data been fetched? That is done under Settings.",
    ),
    SOURCE_BASE(
        "Eller bygg på en annan ingrediens",
        "Or build on another ingredient",
    ),
    SOURCE_BASE_NONE(
        "Ingen",
        "None",
    ),
    SOURCE_BASE_HELP(
        "Till exempel ett märke av smör som bygger på smör. Näringsvärden, vikt och allergener följer med tills du ändrar dem här.",
        "For example a brand of butter that builds on butter. Nutrition values, weight and allergens follow along until you change them here.",
    ),
    SOURCE_CHOOSE(
        "Välj",
        "Choose",
    ),
    SOURCE_RECIPE(
        "Eller säg att den görs med ett recept",
        "Or say that it is made with a recipe",
    ),
    SOURCE_RECIPE_HELP(
        "Då används receptets näringsvärden och allergener, och receptsidor länkar dit. ”1 sats” väger hela receptet och ”2 portioner” två av dess portioner.",
        "Then the recipe’s nutrition values and allergens are used, and recipe pages link to it. “1 batch” weighs the whole recipe and “2 servings” two of its servings.",
    ),
    NUTRITION_MADE_WITH(
        "görs med receptet",
        "made with the recipe",
    ),
    HINT_MADE_WITH(
        "Görs med receptet",
        "Made with the recipe",
    ),
    HINT_INSIDE(
        "receptet saknar värden för",
        "the recipe lacks values for",
    ),
    SOURCE_REMOVE(
        "Ta bort kopplingen",
        "Remove the link",
    ),
    SOURCE_NOT_COUNTED(
        "Räknas inte",
        "Not counted",
    ),
    SOURCE_NOT_COUNTED_HELP(
        "Ingrediensen lämnas utanför näringsvärdet, som lagerblad eller olja som inte äts. Tryck på knappen igen för att räkna med den.",
        "The ingredient is left out of the nutrition values, like bay leaves or oil that is not eaten. Press the button again to count it.",
    ),
    OWN_TITLE(
        "Egna värden per 100 g",
        "Own values per 100 g",
    ),
    OWN_HELP(
        "Fyll i det som står på förpackningen. Tomma fält följer källan, som visas i grått.",
        "Fill in what the package says. Empty fields follow the source, shown in grey.",
    ),
    PIECE_LABEL(
        "1 st väger",
        "One piece weighs",
    ),
    NUMBER_INVALID(
        "Skriv ett tal, till exempel 12,5.",
        "Type a number, such as 12.5.",
    ),
    LOOP(
        "Den ingrediensen bygger redan på den här.",
        "That ingredient already builds on this one.",
    ),
    UNKNOWN_SOURCE(
        "Det går inte att hitta längre. Ladda om sidan och försök igen.",
        "It can no longer be found. Reload the page and try again.",
    ),
    ONE_SOURCE(
        "Välj en källa.",
        "Choose one source.",
    ),
    ALLERGENS_UNCHECKED(
        "ej kontrollerade",
        "not checked",
    ),
    ALLERGENS_NONE(
        "inga",
        "none",
    ),
    ALLERGENS_EDIT(
        "Allergener",
        "Allergens",
    ),
    ALLERGENS_QUESTION(
        "Vad innehåller den?",
        "What does it contain?",
    ),
    ALLERGENS_HELP(
        "Välj allt som stämmer och spara. Välj inget om den inte innehåller något av detta.",
        "Choose everything that applies and save. Choose nothing if it contains none of these.",
    ),
    FOODS_NONE(
        "Inga ingredienser här. Listan visar det som används i något recept.",
        "No ingredients here. The list shows what is used in a recipe.",
    ),
    RECIPE_ONE(
        "recept",
        "recipe",
    ),
    RECIPE_MANY(
        "recept",
        "recipes",
    ),
    WEIGHT_LABEL(
        "gram per dl",
        "grams per dl",
    ),
    WEIGHT_OWN(
        "eget värde",
        "your own value",
    ),
    WEIGHT_RESET(
        "Återställ",
        "Reset",
    ),
    WEIGHT_INVALID(
        "Skriv ett tal mellan 1 och 2500, till exempel 55.",
        "Type a number between 1 and 2500, such as 55.",
    ),
    PEOPLE(
        "Personer",
        "People",
    ),
    SETTINGS(
        "Inställningar",
        "Settings",
    ),
    CHANGELOG(
        "Nyheter",
        "Changelog",
    ),
    CHANGELOG_NEW(
        "Nytt",
        "New",
    ),
    CHANGELOG_UNREAD(
        "olästa",
        "unread",
    ),
    PUBLIC_SITE(
        "Till sajten",
        "To the site",
    ),
    SIGN_OUT(
        "Logga ut",
        "Sign out",
    ),
    SIGN_IN(
        "Logga in",
        "Sign in",
    ),
    SIGN_IN_PASSKEY(
        "Logga in med passkey",
        "Sign in with a passkey",
    ),
    SIGN_IN_GOOGLE(
        "Fortsätt med Google",
        "Continue with Google",
    ),
    WELCOME_SETUP(
        "Välkommen! Skapa det första kontot. Det blir administratör.",
        "Welcome! Create the first account. It becomes the administrator.",
    ),
    WELCOME_JOIN(
        "Du är inbjuden att lägga till och redigera recept.",
        "You are invited to add and edit recipes.",
    ),
    YOUR_NAME(
        "Ditt namn",
        "Your name",
    ),
    CREATE_PASSKEY(
        "Skapa passkey",
        "Create a passkey",
    ),
    INVITE_INVALID(
        "Länken gäller inte längre. Be om en ny inbjudan.",
        "This link is no longer valid. Ask for a new invite.",
    ),
    NEW_RECIPE(
        "Nytt recept",
        "New recipe",
    ),
    IMPORT_URL(
        "Importera från länk",
        "Import from a link",
    ),
    IMPORT_GO(
        "Importera",
        "Import",
    ),
    IMPORT_PLACEHOLDER(
        "https://…",
        "https://…",
    ),
    IMPORT_UNSTRUCTURED(
        "Sidan hade ingen receptdata. Ett utkast med källan är sparat. Fyll i resten för hand.",
        "The page had no recipe data. A draft with the source is saved. Fill in the rest by hand.",
    ),
    FILTER(
        "Filtrera",
        "Filter",
    ),
    TITLE(
        "Titel",
        "Title",
    ),
    DESCRIPTION(
        "Beskrivning",
        "Description",
    ),
    SERVINGS(
        "Portioner",
        "Servings",
    ),
    SERVINGS_TEXT(
        "Enhet för portioner (t.ex. bröd, bitar)",
        "What a serving is (e.g. loaves, pieces)",
    ),
    FINISHED_WEIGHT(
        "Färdig vikt i gram (valfritt, för näringsvärde per 100 g)",
        "Finished weight in grams (optional, for nutrition per 100 g)",
    ),
    PREP_MINUTES(
        "Förberedelse (min)",
        "Prep (min)",
    ),
    COOK_MINUTES(
        "Tillagning (min)",
        "Cooking (min)",
    ),
    SOURCE_NAME(
        "Källa",
        "Source",
    ),
    SOURCE_URL(
        "Källans länk",
        "Source link",
    ),
    SOURCE_RELATION(
        "Receptet är",
        "The recipe is",
    ),
    SOURCE_COPY(
        "En kopia från källan",
        "A copy from the source",
    ),
    SOURCE_ADAPTED(
        "Ursprungligen från källan, men ändrat",
        "Originally from the source, but altered",
    ),
    SOURCE_RELATION_HELP(
        "Sökmotorer ombeds att inte ta med kopior, så att de som söker hittar till källan i stället.",
        "Search engines are asked to leave copies out, so that people who search find the source instead.",
    ),
    INGREDIENTS(
        "Ingredienser",
        "Ingredients",
    ),
    INGREDIENTS_HELP(
        "En per rad, till exempel \"2 dl vetemjöl, siktat\". Börja en rad med # för en rubrik. Vet du både vikt och volym, skriv båda: \"420 g sirap, 3 dl\". Då räknas raden om efter dem.",
        "One per line, for example \"2 dl flour, sifted\". Start a line with # for a heading. If you know both weight and volume, write both: \"420 g syrup, 3 dl\". The line is then converted by them.",
    ),
    MEASURES_DISAGREE(
        "Vikt och volym verkar inte stämma överens. Kontrollera:",
        "Weight and volume do not seem to match. Please check:",
    ),
    MEASURES_USUAL(
        "brukar vara",
        "is usually",
    ),
    DID_YOU_MEAN(
        "menade du",
        "did you mean",
    ),
    CORRECT_IT(
        "Ändra",
        "Change it",
    ),
    IT_IS_RIGHT(
        "Det är rätt",
        "It is right",
    ),
    NEW_FOODS(
        "Nytt i samlingen:",
        "New to the collection:",
    ),
    NEW_FOODS_HELP(
        "Kontrollera gärna stavningen.",
        "Please check the spelling.",
    ),
    NO_WEIGHT(
        "Saknar vikt per dl:",
        "No weight per dl:",
    ),
    HINT_NO_NUTRITION(
        "Näringsvärde saknas:",
        "No nutrition values:",
    ),
    HINT_NO_NUTRITION_HELP(
        "Använd förslaget om det är samma sak. Annat väljer du under Ingredienser när receptet är sparat. Det du väljer gäller i alla recept.",
        "Use the suggestion if it is the same thing. Anything else is chosen under Ingredients once the recipe is saved. What you choose applies in every recipe.",
    ),
    HINT_NO_PIECE(
        "Saknar vikt per styck:",
        "No weight per piece:",
    ),
    HINT_NO_PIECE_HELP(
        "Näringsvärdet räknas på gram. Skriv vad en styck väger utan skal.",
        "Nutrition is counted on grams. Type what one piece weighs without peel or shell.",
    ),
    STATUS_COMPLETE(
        "kan räknas ut,",
        "can be counted,",
    ),
    STATUS_AT_LEAST(
        "visas som \"minst\" eftersom något saknas,",
        "shown as \"at least\" since something is missing,",
    ),
    STATUS_INCOMPLETE(
        "visas inte för besökare förrän det som saknas är ifyllt.",
        "not shown to visitors until what is missing is filled in.",
    ),
    PER_PORTION(
        "per portion",
        "per serving",
    ),
    NO_WEIGHT_HELP(
        "Utan vikt per dl kan mängden inte räknas om till gram. Vikten du skriver här gäller i alla recept.",
        "Without a weight per dl the amount cannot be converted to grams. The weight you type here is used in every recipe.",
    ),
    STEPS(
        "Gör så här",
        "Method",
    ),
    STEPS_HELP(
        "En tom rad mellan varje steg. Tider som \"20 minuter\" blir timrar på receptsidan.",
        "An empty line between steps. Times such as \"20 minutes\" become timers on the recipe page.",
    ),
    STEP_PARTS(
        "Vad går in i varje steg?",
        "What goes into each step?",
    ),
    STEP_PARTS_HELP(
        "Tryck på ingredienserna som används i steget. De visas vid steget på receptsidan.",
        "Tap the ingredients used in the step. They show by the step on the recipe page.",
    ),
    STEP_INGREDIENTS(
        "Ingredienser i steget",
        "Ingredients in the step",
    ),
    STEP_INGREDIENTS_NONE(
        "Inga ingredienser valda.",
        "No ingredients chosen.",
    ),
    STEP_INGREDIENTS_ELSEWHERE(
        "Används i andra steg",
        "Used in other steps",
    ),
    IN_STEP(
        "steg",
        "step",
    ),
    OVERVIEW(
        "Översikt",
        "Overview",
    ),
    OVERVIEW_HELP(
        "En tabell överst på receptsidan som visar vad som blandas med vad. Du får ett förslag som du kan ändra.",
        "A table at the top of the recipe page that shows what is mixed with what. You get a suggestion that you can change.",
    ),
    OVERVIEW_START(
        "Gör en översikt",
        "Make an overview",
    ),
    OVERVIEW_REMOVE(
        "Ta bort översikten",
        "Remove the overview",
    ),
    OVERVIEW_SPLIT(
        "Ändra tabellen under varje steg här nedanför. Dela upp ett steg med en tom rad om det gör flera saker, till exempel vila och grädda.",
        "Change the table under each step below. Split a step with an empty line if it does several things, such as rest and bake.",
    ),
    OVERVIEW_EMPTY(
        "Tabellen visas när minst två steg har en text och något som går in i dem.",
        "The table shows when at least two steps have a text and something that goes into them.",
    ),
    OVERVIEW_SUMMARY(
        "Kort text i översikten (lämna tomt för att hoppa över steget)",
        "Short text in the overview (leave empty to skip the step)",
    ),
    OVERVIEW_SUMMARY_EXAMPLE(
        "Grädda 200°, 3½–5 min",
        "Bake 200°, 3½–5 min",
    ),
    OVERVIEW_BUILDS_ON(
        "Fortsätter med det från",
        "Continues with the result of",
    ),
    OVERVIEW_WHEN(
        "När börjar steget?",
        "When does the step start?",
    ),
    OVERVIEW_AT_ONCE(
        "Så fort det går",
        "As soon as possible",
    ),
    OVERVIEW_ALONGSIDE(
        "Samtidigt som:",
        "At the same time as:",
    ),
    OVERVIEW_DURING(
        "Senare, medan det här pågår:",
        "Later, while this is going on:",
    ),
    TAGS(
        "Taggar",
        "Tags",
    ),
    TAGS_HELP(
        "Kommaseparerade",
        "Comma separated",
    ),
    IS_PUBLIC(
        "Publik (syns för alla)",
        "Public (anyone can see it)",
    ),
    IS_DRAFT(
        "Utkast",
        "Draft",
    ),
    SAVE(
        "Spara",
        "Save",
    ),
    SAVED(
        "Sparat",
        "Saved",
    ),
    DELETE(
        "Ta bort",
        "Delete",
    ),
    CONFIRM_DELETE(
        "Ta bort receptet?",
        "Delete the recipe?",
    ),
    VIEW(
        "Visa",
        "View",
    ),
    STEP_PICTURES(
        "Bilder till stegen",
        "Pictures for the steps",
    ),
    STEP_PICTURES_HELP(
        "Bilderna visas under steget. De sparas när du sparar receptet.",
        "The pictures are shown below the step. They are saved when you save the recipe.",
    ),
    ADD_PICTURE(
        "Lägg till bild",
        "Add picture",
    ),
    UPLOADING(
        "Laddar upp…",
        "Uploading…",
    ),
    IMAGE(
        "Bild",
        "Picture",
    ),
    CHOOSE_IMAGE(
        "Välj bild",
        "Choose picture",
    ),
    REMOVE_IMAGE(
        "Ta bort bild",
        "Remove picture",
    ),
    MY_RATING(
        "Mitt betyg",
        "My rating",
    ),
    VARIATIONS(
        "Variationer",
        "Variations",
    ),
    VARIATION_OF(
        "Variation av",
        "Variation of",
    ),
    NEW_VARIATION(
        "Ny variation",
        "New variation",
    ),
    VARIATION_TITLE(
        "Namn på variationen",
        "Name of the variation",
    ),
    NEW_CATEGORY(
        "Ny kategori",
        "New category",
    ),
    ADD(
        "Lägg till",
        "Add",
    ),
    NAME(
        "Namn",
        "Name",
    ),
    SHOW_ON_FRONT(
        "Visa på startsidan",
        "Show on the front page",
    ),
    POSITION(
        "Ordning",
        "Order",
    ),
    ACCOUNTS(
        "Konton",
        "Accounts",
    ),
    INVITES(
        "Inbjudningar",
        "Invites",
    ),
    INVITE(
        "Bjud in",
        "Invite",
    ),
    INVITE_NOTE(
        "Till vem?",
        "For whom?",
    ),
    INVITE_MULTI_USE(
        "Kan användas av flera",
        "Can be used by several people",
    ),
    INVITE_LINK_MULTI(
        "Skicka den här länken. Den gäller i 14 dagar och kan användas av flera. Alla som får länken kan gå med. Ta bort inbjudan i listan för att stänga den.",
        "Send this link. It works for 14 days and for several people. Anyone who gets the link can join. Delete the invite in the list to close it.",
    ),
    INVITE_LINK_ONCE(
        "Skicka den här länken. Den gäller i 14 dagar och kan användas en gång.",
        "Send this link. It works for 14 days and can be used once.",
    ),
    VALID_UNTIL(
        "gäller till",
        "valid until",
    ),
    SEVERAL_PEOPLE(
        "Flera personer",
        "Several people",
    ),
    ONE_PERSON(
        "En person",
        "One person",
    ),
    HAVE_ACCOUNT(
        "Har du redan ett konto? Logga in",
        "Already have an account? Sign in",
    ),
    ROLE_ADMIN(
        "Administratör",
        "Administrator",
    ),
    ROLE_EDITOR(
        "Redaktör",
        "Editor",
    ),
    USED(
        "Använd",
        "Used",
    ),
    SITE(
        "Sajten",
        "The site",
    ),
    SITE_NAME(
        "Sajtens namn",
        "Site name",
    ),
    INTRO(
        "Introduktion på startsidan",
        "Introduction on the front page",
    ),
    MARKDOWN_WRITE(
        "Skriv",
        "Write",
    ),
    MARKDOWN_PREVIEW(
        "Förhandsgranska",
        "Preview",
    ),
    MARKDOWN_EMPTY(
        "Inget skrivet än.",
        "Nothing written yet.",
    ),
    MARKDOWN_BOLD(
        "Fetstil",
        "Bold",
    ),
    MARKDOWN_ITALIC(
        "Kursiv",
        "Italic",
    ),
    MARKDOWN_HEADING(
        "Rubrik",
        "Heading",
    ),
    MARKDOWN_LINK(
        "Länk",
        "Link",
    ),
    MARKDOWN_LIST(
        "Lista",
        "List",
    ),
    MARKDOWN_HELP(
        "Texten formateras med Markdown. Bilder kan också klistras in eller dras hit. Beskriv bilden mellan hakparenteserna, för den som inte ser den.",
        "The text is formatted with Markdown. Pictures can also be pasted or dropped here. Describe the picture between the square brackets, for those who cannot see it.",
    ),
    LANGS(
        "Språk",
        "Languages",
    ),
    LANGS_HELP(
        "Gäller hela sajten. Med ett språk visas allt på det, vad besökarens webbläsare än är inställd på. Med båda följer sajten webbläsaren, och besökaren kan byta längst ner.",
        "Applies to the whole site. With one language everything is shown in it, whatever the visitor's browser is set to. With both, the site follows the browser and visitors can switch at the bottom.",
    ),
    DEFAULT_LANG(
        "Språk när webbläsaren vill ha något annat",
        "Language when the browser asks for another one",
    ),
    COMMENTS(
        "Kommentarer",
        "Comments",
    ),
    COMMENTS_HELP(
        "Kommentarer och betyg från besökare sköts av en Oratorium-server som du kör själv. Fyll i dess adress och namnet på webbplatsen som du har lagt upp där, och lägg till den här webbplatsens adress bland de tillåtna där. Lämna tomt för att stänga av.",
        "Comments and ratings from visitors are handled by an Oratorium server that you run yourself. Fill in its address and the name of the site you added there, and add this site among the allowed addresses there. Leave empty to switch off.",
    ),
    COMMENTS_URL(
        "Oratorium-serverns adress",
        "Address of the Oratorium server",
    ),
    COMMENTS_SITE(
        "Webbplatsens namn i Oratorium",
        "Name of the site in Oratorium",
    ),
    CONTACT(
        "Vem som driver sajten",
        "Who runs the site",
    ),
    CONTACT_HELP(
        "Visas på sidorna om integritet och villkor, som länkas längst ner på sajten. E-postadressen syns först när någon klickar, så att spamrobotar inte hittar den. Google vill ha båda sidorna när du ställer in inloggningen.",
        "Shown on the privacy and terms pages, which are linked at the bottom of the site. The email address shows only when someone clicks, to keep it from spam bots. Google asks for both pages when you set up its sign-in.",
    ),
    CONTACT_NAME(
        "Namn",
        "Name",
    ),
    CONTACT_EMAIL(
        "E-postadress för frågor",
        "Email address for questions",
    ),
    PRIVACY(
        "Integritetspolicy",
        "Privacy policy",
    ),
    TERMS(
        "Användarvillkor",
        "Terms of service",
    ),
    SIGN_IN_WAYS(
        "Inloggning",
        "Sign-in",
    ),
    PASSKEYS(
        "Passkeys",
        "Passkeys",
    ),
    ADD_PASSKEY(
        "Lägg till passkey",
        "Add a passkey",
    ),
    GOOGLE_LINKED(
        "Google är kopplat",
        "Google is linked",
    ),
    GOOGLE_LINK(
        "Koppla Google",
        "Link Google",
    ),
    GOOGLE_UNLINK(
        "Koppla från",
        "Unlink",
    ),
    TOKENS(
        "API-nycklar",
        "API tokens",
    ),
    TOKENS_HELP(
        "För skript och appar som inte kan logga in själva. Skicka som \"Authorization: Bearer …\".",
        "For scripts and apps that cannot sign in themselves. Send as \"Authorization: Bearer …\".",
    ),
    APPS(
        "Anslutna appar",
        "Connected apps",
    ),
    APP_READS(
        "Bara läsa",
        "Read only",
    ),
    APP_WRITES(
        "Läsa och ändra",
        "Read and change",
    ),
    LOGO(
        "Logotyp",
        "Logo",
    ),
    LOGO_HELP(
        "Visas överst på förstasidan. PNG med genomskinlig bakgrund fungerar bäst.",
        "Shown at the top of the front page. A PNG with a transparent background works best.",
    ),
    CHOOSE_LOGO(
        "Välj logotyp",
        "Choose logo",
    ),
    REMOVE_LOGO(
        "Ta bort logotyp",
        "Remove logo",
    ),
    ICON(
        "Ikon",
        "Icon",
    ),
    ICON_HELP(
        "Används som favicon, i sidhuvudet och som appikon. Tom genomskinlig kant beskärs bort, och appikonen får egen marginal.",
        "Used as favicon, in the page header and as app icon. Empty transparent edges are cropped away, and the app icon gets its own margin.",
    ),
    CHOOSE_ICON(
        "Välj ikon",
        "Choose icon",
    ),
    REMOVE_ICON(
        "Ta bort ikon",
        "Remove icon",
    ),
    APPS_HELP(
        "AI-assistenter ansluter med MCP och loggar in med din passkey eller Google. MCP-adress:",
        "AI assistants connect over MCP and sign in with your passkey or Google. MCP address:",
    ),
    TOKEN_NAME(
        "Namn på nyckeln",
        "Name of the token",
    ),
    TOKEN_ONCE(
        "Kopiera nyckeln nu. Den visas inte igen.",
        "Copy the token now. It is not shown again.",
    ),
    CREATE(
        "Skapa",
        "Create",
    ),
    ERROR(
        "Något gick fel.",
        "Something went wrong.",
    ),
    LAST_WAY_IN(
        "Det är ditt enda sätt att logga in.",
        "That is your only way to sign in.",
    ),
    GOOGLE_NOT_LINKED(
        "Inget konto är kopplat till det Google-kontot.",
        "No account is linked to that Google account.",
    ),
    GOOGLE_TAKEN(
        "Det Google-kontot är redan kopplat till ett konto.",
        "That Google account is already linked to an account.",
    ),
    GOOGLE_FAILED(
        "Inloggningen med Google misslyckades.",
        "Signing in with Google failed.",
    ),
    SIGN_IN_FAILED(
        "Inloggningen misslyckades.",
        "Signing in failed.",
    ),
    IMAGE_UNREADABLE(
        "Bilden gick inte att läsa.",
        "The picture could not be read.",
    ),
    UNREACHABLE(
        "Sidan gick inte att hämta.",
        "The page could not be fetched.",
    ),
    NONE_YET(
        "Inga ännu.",
        "None yet.",
    ),
    DRAFT(
        "Utkast",
        "Draft",
    ),
    HIDDEN(
        "Ej publik",
        "Not public",
    ),
    ANDROID(
        "Byggvir för Android",
        "Byggvir for Android",
    ),
    ANDROID_HELP(
        "En app med alla recept, där timrarna ringer även när telefonen är låst. Den hämtas härifrån och säger till när det finns en ny version.",
        "An app with all the recipes, where timers ring even when the phone is locked. It is downloaded from here and tells you when there is a new version.",
    ),
    ANDROID_GET(
        "Hämta appen",
        "Get the app",
    ),
    DEVICE_LINK(
        "Logga in på en annan enhet",
        "Sign in on another device",
    ),
    DEVICE_LINK_HELP(
        "Skapa en länk och öppna den på din telefon eller dator, eller skanna QR-koden. Den loggar in som du, fungerar en gång och gäller i 10 minuter. Dela den inte med någon annan.",
        "Create a link and open it on your phone or computer, or scan the QR code. It signs in as you, works once and lasts 10 minutes. Do not share it with anyone else.",
    ),
    DEVICE_LINK_CREATE(
        "Skapa länk och QR-kod",
        "Create link and QR code",
    ),
    DEVICE_LINK_RENEW(
        "Skapa en ny",
        "Create a new one",
    ),
    DEVICE_LINK_QR(
        "QR-kod med inloggningslänken",
        "QR code with the sign-in link",
    ),
    DEVICE_LINK_INVALID(
        "Länken är använd eller för gammal. Skapa en ny under Inställningar på en enhet där du är inloggad.",
        "This link has been used or is too old. Create a new one under Settings on a device where you are signed in.",
    ),
    DEVICE_LINK_SAME(
        "Du är redan inloggad här. Öppna länken på den andra enheten i stället. Den är inte förbrukad.",
        "You are already signed in here. Open the link on the other device instead. It has not been used up.",
    ),
    SIGN_IN_AS(
        "Logga in som",
        "Sign in as",
    ),
    DEVICE_SIGNED_IN(
        "Du är inloggad",
        "You are signed in",
    ),
    DEVICE_PASSKEY_OFFER(
        "Skapa en passkey här, så kan du logga in på den här enheten utan länk nästa gång.",
        "Create a passkey here, and next time you can sign in on this device without a link.",
    ),
    CONTINUE_WITHOUT(
        "Fortsätt utan",
        "Continue without",
    ),
    TO_APP(
        "Till recepten",
        "To the recipes",
    ),
    PASSKEY_EXISTS(
        "Du har redan en passkey på den här enheten.",
        "You already have a passkey on this device.",
    ),
    PASSKEY_NOT_MADE(
        "Ingen passkey skapades.",
        "No passkey was created.",
    ),
    GOOGLE_SETTINGS(
        "Google-inloggning",
        "Google sign-in",
    ),
    GOOGLE_SETTINGS_HELP(
        "Gör att redaktörer kan logga in med Google. Skapa en OAuth-klient av typen \"Web application\" och lägg in omdirigeringsadressen nedan. Bara de som har ett konto eller en inbjudan släpps in. Klienterna finns i",
        "Lets editors sign in with Google. Create an OAuth client of the type \"Web application\" and add the redirect address below to it. Only people with an account or an invite are let in. The clients are in",
    ),
    GOOGLE_REDIRECT(
        "Omdirigeringsadress (Authorized redirect URI)",
        "Redirect address (Authorized redirect URI)",
    ),
    GOOGLE_CLIENT_ID(
        "Klient-id",
        "Client ID",
    ),
    GOOGLE_CLIENT_SECRET(
        "Klienthemlighet",
        "Client secret",
    ),
    GOOGLE_SECRET_KEPT(
        "Sparad. Lämna tomt för att behålla den.",
        "Saved. Leave empty to keep it.",
    ),
    GOOGLE_FROM_ENV(
        "Värdena kommer nu från serverns miljövariabler. Det du sparar här gäller i stället.",
        "The values now come from the server environment. What you save here is used instead.",
    ),
    GOOGLE_CLIENT_INVALID(
        "Klient-id:t ska sluta med .apps.googleusercontent.com.",
        "The client ID should end with .apps.googleusercontent.com.",
    ),
    GOOGLE_SECRET_MISSING(
        "Fyll i klienthemligheten som hör till klient-id:t.",
        "Fill in the client secret that belongs to the client ID.",
    ),
    GOOGLE_IN_USE(
        "Någon har Google som enda sätt att logga in och skulle bli utelåst.",
        "Someone has Google as their only way to sign in and would be locked out.",
    ),
    GOOGLE_OFF(
        "Google-inloggning är inte påslagen.",
        "Google sign-in is not turned on.",
    ),
    GROTTI_HELP(
        "Grotti är en app för inköpslistor och skafferi. Anslut din, så kan du lägga ingredienserna i ett recept på en lista. Du loggar in i Grotti och väljer själv vilka listor och hushåll Byggvir får använda.",
        "Grotti is an app for shopping lists and the pantry. Connect yours to put the ingredients of a recipe on a list. You sign in to Grotti and choose which lists and households Byggvir may use.",
    ),
    GROTTI_ABOUT(
        "Om Grotti",
        "About Grotti",
    ),
    GROTTI_ADDRESS_LABEL(
        "Adressen till din Grotti",
        "The address of your Grotti",
    ),
    GROTTI_CONNECT(
        "Anslut",
        "Connect",
    ),
    GROTTI_CONNECT_AGAIN(
        "Anslut igen",
        "Connect again",
    ),
    GROTTI_DISCONNECT(
        "Koppla från",
        "Disconnect",
    ),
    GROTTI_CONNECTED_TO(
        "Ansluten till",
        "Connected to",
    ),
    GROTTI_AS(
        "som",
        "as",
    ),
    GROTTI_TO_RECIPE(
        "Till receptet",
        "To the recipe",
    ),
    GROTTI_CANNOT_ADD(
        "Byggvir får inte lägga något på dina listor. Anslut igen och tillåt det.",
        "Byggvir may not put anything on your lists. Connect again and allow it.",
    ),
    GROTTI_CANNOT_COMPARE(
        "Byggvir får inte se vad som finns hemma, så inget kan jämföras med ett recept.",
        "Byggvir cannot see what is at home, so nothing can be compared with a recipe.",
    ),
    GROTTI_SITE_HELP(
        "Adressen föreslås när någon ansluter sin egen Grotti. Just den adressen får också ligga på det lokala nätet eller sakna https.",
        "The address is suggested when someone connects their own Grotti. That address alone may also be on the local network or without https.",
    ),
    GROTTI_SITE_ADDRESS(
        "Grotti-serverns adress",
        "Address of the Grotti server",
    ),
    GROTTI_WAS_CONNECTED(
        "Nu är din Grotti ansluten.",
        "Your Grotti is now connected.",
    ),
    GROTTI_WAS_SAID_NO(
        "Du sa nej i Grotti, så inget anslöts.",
        "You said no in Grotti, so nothing was connected.",
    ),
    GROTTI_WAS_TOO_LATE(
        "Det tog för lång tid, eller så var svaret redan använt. Försök igen.",
        "It took too long, or the answer had already been used. Try again.",
    ),
    GROTTI_WAS_OTHER_PERSON(
        "Den som är inloggad här är inte den som började ansluta. Försök igen.",
        "The person signed in here is not the one who started connecting. Try again.",
    ),
    GROTTI_WAS_OTHER_SERVER(
        "Svaret kom från en annan server än den du angav, så inget anslöts.",
        "The answer came from another server than the one you gave, so nothing was connected.",
    ),
    GROTTI_WAS_NOT_CONNECTED(
        "Det gick inte att ansluta. Försök igen om en stund.",
        "It could not be connected. Try again in a while.",
    ),
    GROTTI_ADDRESS(
        "Skriv adressen till din Grotti, till exempel https://grotti.example.org.",
        "Write the address of your Grotti, such as https://grotti.example.org.",
    ),
    GROTTI_ADDRESS_CLOSED(
        "Adressen måste börja med https och gå att nå från internet.",
        "The address must start with https and be reachable from the internet.",
    ),
    GROTTI_NEEDS_HTTPS(
        "Den här sajten måste själv ha en adress med https innan Grotti kan anslutas.",
        "This site needs an https address of its own before Grotti can be connected.",
    ),
    GROTTI_NOT_FOUND(
        "Ingen Grotti svarar på den adressen. Kontrollera den, eller försök igen om en stund.",
        "No Grotti answers at that address. Check it, or try again in a while.",
    ),
    GROTTI_NO_ANSWER(
        "Grotti svarar inte som den ska just nu. Försök igen om en stund.",
        "Grotti does not answer as it should right now. Try again in a while.",
    ),
    GROTTI_NOT_CONNECTED(
        "Ingen Grotti är ansluten.",
        "No Grotti is connected.",
    ),
    GROTTI_SIGN_IN_AGAIN(
        "Grotti släpper inte längre in Byggvir. Anslut igen för att fortsätta.",
        "Grotti no longer lets Byggvir in. Connect again to go on.",
    ),
    NUTRITION_TITLE(
        "Näringsdata",
        "Nutrition data",
    ),
    NUTRITION_HELP(
        "Byggvir kan hålla en egen kopia av Livsmedelsverkets livsmedelsdatabas, med näringsvärden för omkring 2 600 livsmedel. Kopian sparas i din egen databas och följer med i backupen. Den är grunden för näringsvärde på recepten.",
        "Byggvir can keep its own copy of the Swedish Food Agency's food database, with nutrition values for about 2,600 foods. The copy is stored in your own database and is part of the backup. It is the basis for nutrition facts on the recipes.",
    ),
    NUTRITION_NEVER(
        "Ingen kopia är hämtad än.",
        "No copy has been fetched yet.",
    ),
    NUTRITION_FETCHING(
        "Hämtar",
        "Fetching",
    ),
    NUTRITION_OF(
        "av",
        "of",
    ),
    NUTRITION_FEW_MINUTES(
        "Det tar några minuter, och du kan lämna sidan under tiden.",
        "It takes a few minutes, and you can leave the page meanwhile.",
    ),
    NUTRITION_FOODS(
        "livsmedel",
        "foods",
    ),
    NUTRITION_FETCHED(
        "hämtade",
        "fetched",
    ),
    NUTRITION_SKIPPED(
        "kunde inte hämtas. Hämta igen för att få med dem.",
        "could not be fetched. Fetch again to get them.",
    ),
    NUTRITION_FETCH(
        "Hämta från Livsmedelsverket",
        "Fetch from Livsmedelsverket",
    ),
    NUTRITION_REFETCH(
        "Hämta igen",
        "Fetch again",
    ),
    NUTRITION_CREDIT(
        "Källa:",
        "Source:",
    ),
    NUTRITION_SETUP(
        "Hämta näringsdata från Livsmedelsverket (tar några minuter)",
        "Fetch nutrition data from Livsmedelsverket (takes a few minutes)",
    ),
    NUTRITION_INTERRUPTED(
        "Hämtningen avbröts. Försök igen.",
        "The fetch was interrupted. Try again.",
    ),
    NUTRITION_UNREACHABLE(
        "Livsmedelsverket gick inte att nå. Försök igen senare.",
        "Livsmedelsverket could not be reached. Try again later.",
    ),
    IMPORT_RUNNING(
        "En hämtning pågår redan.",
        "A fetch is already running.",
    ),
}

val nutrients: List<Nutrient> = listOf(
    Nutrient("energy_kj", "kJ", "Energi", "Energy", null),
    Nutrient("energy_kcal", "kcal", "Energi", "Energy", null),
    Nutrient("fat", "g", "Fett", "Fat", null),
    Nutrient("saturated_fat", "g", "Mättat fett", "Saturated fat", null),
    Nutrient("monounsaturated_fat", "g", "Enkelomättat fett", "Monounsaturated fat", null),
    Nutrient("polyunsaturated_fat", "g", "Fleromättat fett", "Polyunsaturated fat", null),
    Nutrient("carbohydrate", "g", "Kolhydrat", "Carbohydrate", null),
    Nutrient("sugars", "g", "Sockerarter", "Sugars", null),
    Nutrient("added_sugar", "g", "Tillsatt socker", "Added sugar", null),
    Nutrient("free_sugar", "g", "Fritt socker", "Free sugar", null),
    Nutrient("monosaccharides", "g", "Monosackarider", "Monosaccharides", null),
    Nutrient("disaccharides", "g", "Disackarider", "Disaccharides", null),
    Nutrient("sucrose", "g", "Sackaros", "Sucrose", null),
    Nutrient("fibre", "g", "Fiber", "Fibre", null),
    Nutrient("whole_grain", "g", "Fullkorn", "Whole grain", null),
    Nutrient("protein", "g", "Protein", "Protein", null),
    Nutrient("salt", "g", "Salt", "Salt", null),
    Nutrient("alcohol", "g", "Alkohol", "Alcohol", null),
    Nutrient("water", "g", "Vatten", "Water", null),
    Nutrient("ash", "g", "Aska", "Ash", null),
    Nutrient("cholesterol", "mg", "Kolesterol", "Cholesterol", null),
    Nutrient("short_fatty_acids", "g", "Fettsyror 4:0–10:0", "Fatty acids 4:0–10:0", null),
    Nutrient("lauric_acid", "g", "Laurinsyra", "Lauric acid", null),
    Nutrient("myristic_acid", "g", "Myristinsyra", "Myristic acid", null),
    Nutrient("palmitic_acid", "g", "Palmitinsyra", "Palmitic acid", null),
    Nutrient("palmitoleic_acid", "g", "Palmitoljesyra", "Palmitoleic acid", null),
    Nutrient("stearic_acid", "g", "Stearinsyra", "Stearic acid", null),
    Nutrient("oleic_acid", "g", "Oljesyra", "Oleic acid", null),
    Nutrient("linoleic_acid", "g", "Linolsyra", "Linoleic acid", null),
    Nutrient("linolenic_acid", "g", "Linolensyra", "Linolenic acid", null),
    Nutrient("arachidic_acid", "g", "Arakidinsyra", "Arachidic acid", null),
    Nutrient("arachidonic_acid", "g", "Arakidonsyra", "Arachidonic acid", null),
    Nutrient("epa", "g", "EPA", "EPA", null),
    Nutrient("dpa", "g", "DPA", "DPA", null),
    Nutrient("dha", "g", "DHA", "DHA", null),
    Nutrient("vitamin_a", "µg", "Vitamin A", "Vitamin A", 800.0),
    Nutrient("retinol", "µg", "Retinol", "Retinol", null),
    Nutrient("beta_carotene", "µg", "Betakaroten", "Beta-carotene", null),
    Nutrient("vitamin_d", "µg", "Vitamin D", "Vitamin D", 5.0),
    Nutrient("vitamin_e", "mg", "Vitamin E", "Vitamin E", 12.0),
    Nutrient("thiamin", "mg", "Tiamin", "Thiamin", 1.1),
    Nutrient("riboflavin", "mg", "Riboflavin", "Riboflavin", 1.4),
    Nutrient("niacin", "mg", "Niacin", "Niacin", null),
    Nutrient("niacin_equivalents", "mg", "Niacinekvivalenter", "Niacin equivalents", 16.0),
    Nutrient("vitamin_b6", "mg", "Vitamin B6", "Vitamin B6", 1.4),
    Nutrient("folate", "µg", "Folat", "Folate", 200.0),
    Nutrient("vitamin_b12", "µg", "Vitamin B12", "Vitamin B12", 2.5),
    Nutrient("vitamin_c", "mg", "Vitamin C", "Vitamin C", 80.0),
    Nutrient("calcium", "mg", "Kalcium", "Calcium", 800.0),
    Nutrient("phosphorus", "mg", "Fosfor", "Phosphorus", 700.0),
    Nutrient("magnesium", "mg", "Magnesium", "Magnesium", 375.0),
    Nutrient("potassium", "mg", "Kalium", "Potassium", 2000.0),
    Nutrient("iron", "mg", "Järn", "Iron", 14.0),
    Nutrient("zinc", "mg", "Zink", "Zinc", 10.0),
    Nutrient("iodine", "µg", "Jod", "Iodine", 150.0),
    Nutrient("selenium", "µg", "Selen", "Selenium", 55.0),
    Nutrient("sodium", "mg", "Natrium", "Sodium", null),
)
