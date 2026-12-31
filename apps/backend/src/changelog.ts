import type { ChangelogEntry } from '@byggvir/shared'

export const changelog: readonly ChangelogEntry[] = [
  {
    id: 55,
    date: '2026-12-31',
    title: {
      sv: 'Lättare att hitta Android-appen',
      en: 'The Android app is easier to find',
    },
    text: {
      sv: 'Sajten tipsar nu om appen högst upp när du öppnar den på en Android-telefon. Knappen där öppnar samma sida i appen om du har den, och annars sidan där du hämtar den. Från en dator kan du skanna en QR-kod med telefonen. Tipset går att stänga för gott.',
      en: 'The site now tells you about the app at the top when you open it on an Android phone. The button there opens the same page in the app if you have it, and otherwise the page where you get it. From a computer you can scan a QR code with the phone. The tip can be closed for good.',
    },
  },
  {
    id: 54,
    date: '2026-12-30',
    title: {
      sv: 'Byggvir som Android-app',
      en: 'Byggvir as an Android app',
    },
    text: {
      sv: 'Nu finns en riktig app för Android med allt som sajten kan. Timrarna ringer även när telefonen är låst eller appen är stängd, och recept du har öppnat går att läsa utan nät. När sajten har appen att hämta finns den under Inställningar, och den säger själv till när det kommer en ny version.',
      en: 'There is now a real app for Android with everything the site can do. Timers ring even when the phone is locked or the app is closed, and recipes you have opened can be read without a connection. When the site has the app to download you find it under Settings, and it tells you when there is a new version.',
    },
  },
  {
    id: 53,
    date: '2026-12-28',
    title: {
      sv: 'Lägg ingredienserna på inköpslistan',
      en: 'Put the ingredients on the shopping list',
    },
    text: {
      sv: 'Vid ingredienserna finns nu knappen ”Lägg på inköpslista”. Den jämför receptet med vad som finns hemma i din Grotti, för så många portioner som du har valt, och lägger det som fattas på listan du väljer. Du ser varje ingrediens först och kan ändra vad som ska med. Första gången får du ansluta din Grotti.',
      en: 'By the ingredients there is now a button, “Add to shopping list”. It compares the recipe with what is at home in your Grotti, for the servings you have chosen, and puts what is missing on the list you pick. You see every ingredient first and can change what goes along. The first time, you connect your Grotti.',
    },
  },
  {
    id: 52,
    date: '2026-12-28',
    title: {
      sv: 'Anslut din Grotti',
      en: 'Connect your Grotti',
    },
    text: {
      sv: 'Under Inställningar kan du ansluta ditt konto i Grotti, appen för inköpslistor och skafferi. Du loggar in i Grotti, väljer vilka listor och hushåll Byggvir får använda, och kan koppla från när du vill.',
      en: 'Under Settings you can connect your account in Grotti, the app for shopping lists and the pantry. You sign in to Grotti, choose which lists and households Byggvir may use, and can disconnect whenever you like.',
    },
  },
  {
    id: 51,
    date: '2026-12-27',
    title: {
      sv: 'Näringstabellen får plats',
      en: 'The nutrition table fits',
    },
    text: {
      sv: 'På mobilen får näringstabellen plats på skärmen, även när den visar både per 100 g och per portion, och texten står inte längre kant i kant med ramen. Där ett värde är ett minimum står det nu ”minst 8,9 g” i båda kolumnerna.',
      en: 'On a phone the nutrition table now fits the screen, even when it shows both per 100 g and per portion, and its text no longer sits right against the frame. Where a value is a minimum, both columns now read “at least 8.9 g”.',
    },
  },
  {
    id: 50,
    date: '2026-12-26',
    title: {
      sv: 'Appar kan få läsa utan att ändra',
      en: 'Apps can be allowed to read without changing anything',
    },
    text: {
      sv: 'En app, till exempel en matdagbok, kan nu be om att bara få läsa. Då når den alla recept, även privata och utkast, men kan inte skapa eller ändra något. Sidan där du godkänner appen säger vilket som gäller, och under Inställningar står det vid varje ansluten app.',
      en: 'An app, such as a food diary, can now ask only to read. It then reaches all recipes, including private ones and drafts, but cannot create or change anything. The page where you approve the app says which it is, and Settings shows it for each connected app.',
    },
  },
  {
    id: 49,
    date: '2026-12-26',
    title: {
      sv: 'Andra appar kan läsa hela näringsvärdet',
      en: 'Other apps can read the full nutrition facts',
    },
    text: {
      sv: 'Receptsidorna berättar nu för andra appar vad en portion väger och hur mycket vitaminer och mineraler den innehåller, så att till exempel en matdagbok kan logga ett recept från dess adress. Sidorna ser ut som förut.',
      en: 'Recipe pages now tell other apps what a portion weighs and how much of each vitamin and mineral it holds, so that a food diary, for example, can log a recipe from its address. The pages look the same as before.',
    },
  },
  {
    id: 48,
    date: '2026-12-26',
    title: {
      sv: 'Näringsraden står överst',
      en: 'The nutrition line sits at the top',
    },
    text: {
      sv: 'Raden med näringsvärde står nu under rubriken Översikt, ovanför tabellen, i stället för under ingredienserna. När du öppnar den får tabellen plats på bredden, med vitaminer och mineraler bredvid. Saknas data för någon ingrediens står det tydligt i raden att värdet är partiellt och vad som saknas.',
      en: 'The nutrition line now sits under the Overview heading, above the table, instead of below the ingredients. When you open it the label has room across the page, with vitamins and minerals beside it. When data for an ingredient is missing, the line says clearly that the values are partial and what is missing.',
    },
  },
  {
    id: 47,
    date: '2026-12-26',
    title: {
      sv: 'Ett recept kan vara en ingrediens',
      en: 'A recipe can be an ingredient',
    },
    text: {
      sv: 'En ingrediens kan nu göras med ett recept i samlingen, till exempel surdeg med receptet Rågsurdeg. Då följer receptets näringsvärden och allergener med, och receptsidan länkar dit. Skriv ”1 sats” för hela receptet eller ”2 portioner” för två av dess portioner. Redigeraren föreslår kopplingen när en ingrediens heter som ett recept, och du kan välja den på sidan Ingredienser.',
      en: 'An ingredient can now be made with a recipe in the collection, such as sourdough with the recipe Rågsurdeg. The recipe’s nutrition values and allergens then follow along, and the recipe page links to it. Write “1 batch” for the whole recipe or “2 servings” for two of its servings. The editor suggests the link when an ingredient has the name of a recipe, and you can choose it on the Ingredients page.',
    },
  },
  {
    id: 46,
    date: '2026-12-26',
    title: {
      sv: 'Redigeraren säger vad näringsvärdet saknar',
      en: 'The editor says what the nutrition facts lack',
    },
    text: {
      sv: 'När du skriver ingredienser visar redigeraren nu vilka som saknar näringsvärde eller vikt per styck. Du kan godkänna ett förslag från Livsmedelsverket, säga att ingrediensen inte räknas eller fylla i vikten direkt där. En rad under ingredienserna berättar om receptets näringsvärde kommer att visas för besökare.',
      en: 'When you write ingredients, the editor now shows which ones lack nutrition values or a weight per piece. You can accept a suggestion from Livsmedelsverket, say that the ingredient is not counted, or fill in the weight right there. A line below the ingredients tells whether the nutrition facts will be shown to visitors.',
    },
  },
  {
    id: 45,
    date: '2026-12-26',
    title: { sv: 'Näringsvärde på recepten', en: 'Nutrition facts on the recipes' },
    text: {
      sv: 'Under ingredienserna står nu en rad med energi, fett, protein och kolhydrat per portion. Den öppnas till en näringsdeklaration per 100 g och per portion, med vitaminer och mineraler. Värdena räknas från ingredienserna och visas för besökare först när nästan alla ingredienser har näringsvärde och vikt. I redigeraren finns ett nytt valfritt fält för färdig vikt, för rätter som kokar ihop eller gräddas.',
      en: 'Below the ingredients there is now a line with energy, fat, protein and carbohydrate per serving. It opens into a nutrition label per 100 g and per serving, with vitamins and minerals. The values are counted from the ingredients, and visitors see them only when nearly every ingredient has nutrition values and a weight. The editor has a new optional field for the finished weight, for dishes that boil down or bake.',
    },
  },
  {
    id: 44,
    date: '2026-12-26',
    title: { sv: 'Näringsvärden för ingredienser', en: 'Nutrition values for ingredients' },
    text: {
      sv: 'Under Ingredienser kan du nu välja varifrån varje ingrediens får sina näringsvärden: ett livsmedel hos Livsmedelsverket, en annan ingrediens som den bygger på, egna värden från förpackningen, eller att den inte räknas. Vanliga namn som smör och vetemjöl kopplas av sig själva, och resten finns under "Utan näringsvärde". Recepten visar ännu inga näringsvärden.',
      en: 'Under Ingredients you can now choose where each ingredient gets its nutrition values: a food from Livsmedelsverket, another ingredient that it builds on, your own values from the package, or not counted at all. Everyday names such as butter and flour are linked by themselves, and the rest are listed under "No nutrition values". Recipes do not show nutrition values yet.',
    },
  },
  {
    id: 43,
    date: '2026-12-26',
    title: { sv: 'Näringsdata från Livsmedelsverket', en: 'Nutrition data from Livsmedelsverket' },
    text: {
      sv: 'En administratör kan nu hämta Livsmedelsverkets livsmedelsdatabas under Inställningar, med näringsvärden för omkring 2 600 livsmedel. Det är första steget mot näringsvärde på recepten, som kommer i kommande uppdateringar.',
      en: "An admin can now fetch the Swedish Food Agency's food database under Settings, with nutrition values for about 2,600 foods. It is the first step towards nutrition facts on the recipes, which come in later updates.",
    },
  },
  {
    id: 42,
    date: '2026-12-25',
    title: { sv: 'Receptet visas när du har sparat', en: 'The recipe is shown once you have saved' },
    text: {
      sv: 'När du sparar ett recept visar knappen att det pågår, och sedan öppnas receptet så att du ser resultatet. Vill du lägga till en bild på ett nytt recept trycker du på Redigera.',
      en: 'When you save a recipe the button shows that it is working, and then the recipe opens so that you see the result. To add a picture to a new recipe, press Edit.',
    },
  },
  {
    id: 41,
    date: '2026-12-25',
    title: { sv: 'Stora och små bokstäver i ingredienser', en: 'Capital and small letters in ingredients' },
    text: {
      sv: 'Receptet visar nu ingredienserna precis som du skriver dem. Tidigare behöll sajten den stavning som användes första gången, så det gick inte att ändra Socker till socker.',
      en: 'The recipe now shows ingredients just as you write them. Before, the site kept the spelling used the first time, so Sugar could not be changed to sugar.',
    },
  },
  {
    id: 40,
    date: '2026-12-25',
    title: { sv: 'E-postadressen skyddas mot spam', en: 'The email address is kept from spam' },
    text: {
      sv: 'Kontaktadressen på sidorna om integritet och villkor visas först när en besökare klickar på den, så att spamrobotar inte kan läsa den på sidan. Tekniska frågor hänvisas till GitHub.',
      en: 'The contact address on the privacy and terms pages shows only when a visitor clicks for it, so that spam bots cannot read it on the page. Technical questions are pointed to GitHub.',
    },
  },
  {
    id: 39,
    date: '2026-12-25',
    title: { sv: 'Välj vilka språk sajten använder', en: 'Choose which languages the site uses' },
    text: {
      sv: 'En administratör väljer svenska, engelska eller båda under Inställningar. Med ett språk visas hela sajten på det för alla, och språkvalet längst ner försvinner. Har du redan valt ett standardspråk är det nu det enda som används, tills du kryssar i det andra.',
      en: 'An admin chooses Swedish, English or both under Settings. With one language the whole site is shown in it to everyone, and the language links at the bottom go away. If you had already chosen a default language, it is now the only one used until you tick the other.',
    },
  },
  {
    id: 38,
    date: '2026-12-25',
    title: { sv: 'Integritetspolicy och användarvillkor', en: 'Privacy policy and terms of service' },
    text: {
      sv: 'Sajten har nu en sida om vilka uppgifter den hanterar och en med villkor. Båda länkas i sidfoten och vid inloggningen. En administratör fyller i namn och e-postadress för frågor under Inställningar.',
      en: 'The site now has a page about which data it handles and one with its terms. Both are linked in the footer and where you sign in. An admin fills in a name and an email address for questions under Settings.',
    },
  },
  {
    id: 37,
    date: '2026-12-25',
    title: { sv: 'Stillsammare sidfot', en: 'A quieter footer' },
    text: {
      sv: 'Sidfoten på receptsidorna är nu en liten grå rad som visar vem som har gjort Byggvir och vilken licens som gäller, med länkar till källkoden och licensen. Där byter du också språk, precis som förut.',
      en: 'The footer on the recipe pages is now one small grey line that says who made Byggvir and which licence applies, with links to the source code and the licence. You still switch language there, as before.',
    },
  },
  {
    id: 36,
    date: '2026-12-25',
    title: { sv: 'Kommentarer och betyg från besökare', en: 'Comments and ratings from visitors' },
    text: {
      sv: 'Publika recept kan nu få ett kommentarsfält längst ner, där besökare loggar in och skriver vad de tyckte. En administratör slår på det under Inställningar genom att fylla i adressen till en Oratorium-server.',
      en: 'Public recipes can now have a comment section at the bottom, where visitors sign in and write what they thought. An admin switches it on under Settings by filling in the address of an Oratorium server.',
    },
  },
  {
    id: 35,
    date: '2026-12-24',
    title: {
      sv: 'Ladda upp egna bilder via din assistent',
      en: 'Upload your own pictures through your assistant',
    },
    text: {
      sv: 'Din AI-assistent kan nu ge dig en länk där du laddar upp en bild från telefonen eller datorn, till exempel ett foto av brödet du bakat. Tidigare kunde den bara hämta bilder som redan fanns på webben. Länken fungerar en gång och gäller i en timme.',
      en: 'Your AI assistant can now give you a link where you upload a picture from your phone or computer, such as a photo of the bread you baked. Before, it could only fetch pictures that were already on the web. The link works once and lasts for an hour.',
    },
  },
  {
    id: 34,
    date: '2026-12-23',
    title: { sv: 'Bråk som 1/2 läses rätt', en: 'Fractions like 1/2 are read correctly' },
    text: {
      sv: 'Mängder skrivna som "1/2 dl" eller "3/4 dl" lästes som 1 och 3. Nu blir de en halv och tre fjärdedels deciliter, både när du skriver själv och när du hämtar ett recept från en länk.',
      en: 'Amounts written as "1/2 dl" or "3/4 dl" were read as 1 and 3. They now become half and three quarters of a decilitre, both when you type them and when you import a recipe from a link.',
    },
  },
  {
    id: 33,
    date: '2026-12-23',
    title: { sv: 'Steg som pågår samtidigt', en: 'Steps that go on at the same time' },
    text: {
      sv: 'I översikten kan du nu välja att ett steg pågår samtidigt som ett annat, även ett som står längre ner i texten. Då hamnar de i samma kolumn, till exempel att värma nötter medan smeten rörs. Valet finns under "När börjar steget?" när du redigerar receptet.',
      en: 'In the overview you can now choose that a step goes on at the same time as another, even one further down in the text. They then share a column, such as warming nuts while the batter is stirred. The choice is under "When does the step start?" when you edit the recipe.',
    },
  },
  {
    id: 32,
    date: '2026-12-23',
    title: { sv: 'Lättare att fördela ingredienser på steg', en: 'Easier to place ingredients in steps' },
    text: {
      sv: 'När du redigerar ett recept ser du under varje steg vilka ingredienser som hör dit, och kan välja även dem som används i andra steg. I översikten kan ett steg börja medan ett annat pågår, till exempel att vispa äggvita medan sockerlagen kokar.',
      en: 'When you edit a recipe you see under each step which ingredients belong to it, and can also pick those used in other steps. In the overview a step can start while another is going on, such as whisking egg whites while the syrup boils.',
    },
  },
  {
    id: 31,
    date: '2026-12-23',
    title: { sv: 'Bilder och länkar i beskrivningen', en: 'Pictures and links in the description' },
    text: {
      sv: 'Beskrivningen av ett recept kan nu ha rubriker, fetstil, listor, länkar och bilder. När du redigerar receptet finns knappar för formateringen och en förhandsgranskning.',
      en: 'The description of a recipe can now have headings, bold text, lists, links and pictures. When you edit the recipe there are buttons for the formatting and a preview.',
    },
  },
  {
    id: 30,
    date: '2026-12-23',
    title: { sv: 'Ingredienserna vid varje steg', en: 'The ingredients at each step' },
    text: {
      sv: 'Recepten visar nu vilka ingredienser som hör till varje steg, med mängder som följer med när du ändrar antalet portioner.',
      en: 'Recipes now show which ingredients belong to each step, with amounts that follow when you change the number of servings.',
    },
  },
  {
    id: 29,
    date: '2026-12-23',
    title: {
      sv: 'Sojasås och maltextrakt är okej i glutenfritt',
      en: 'Soy sauce and malt extract are fine in gluten-free',
    },
    text: {
      sv: 'Recept med sojasås eller maltextrakt kan nu visas som glutenfria, eftersom mängden gluten som finns kvar är så liten. Glutenfritt här är fortfarande inte anpassat för celiaki.',
      en: 'Recipes with soy sauce or malt extract can now be shown as gluten-free, because so little gluten is left in them. Gluten-free here is still not suitable for celiac disease.',
    },
  },
  {
    id: 28,
    date: '2026-12-23',
    title: { sv: 'Glutenfritt, men inte för celiaki', en: 'Gluten-free, but not for celiac disease' },
    text: {
      sv: 'Vanlig havre räknas inte längre som gluten. På startsidan och i recepten står det nu tydligt att glutenfritt här inte är anpassat för celiaki.',
      en: 'Ordinary oats are no longer counted as gluten. The front page and the recipes now say clearly that gluten-free here is not suitable for celiac disease.',
    },
  },
  {
    id: 27,
    date: '2026-12-23',
    title: { sv: 'Allergener från ingredienserna', en: 'Allergens from the ingredients' },
    text: {
      sv: 'Varje recept visar nu vilka allergener det innehåller och vilka ingredienser de kommer från. Glutenfritt, mjölkproteinfritt, äggfritt och nötfritt visas av sig självt, men först när alla ingredienser är kontrollerade, och går att filtrera på på startsidan. Under Ingredienser, som tidigare hette Mått, kan du ange vad en ingrediens innehåller.',
      en: 'Every recipe now shows which allergens it contains and which ingredients they come from. Gluten-free, milk protein-free, egg-free and nut-free are shown by themselves, but only once all ingredients have been checked, and can be used as filters on the front page. Under Ingredients, formerly Measures, you can say what an ingredient contains.',
    },
  },
  {
    id: 26,
    date: '2026-12-23',
    title: { sv: 'Hjälp med felstavade ingredienser', en: 'Help with misspelled ingredients' },
    text: {
      sv: 'När du skriver ingredienser säger Byggvir till om ett namn ser felstavat ut, och du kan rätta det med ett tryck. Du ser också vilka ingredienser som är nya i samlingen, och kan fylla i vad 1 dl väger om det saknas. Du skriver precis som förut.',
      en: 'When you write ingredients, Byggvir tells you if a name looks misspelled, and you can correct it with one tap. You also see which ingredients are new to the collection, and can fill in what 1 dl weighs if that is missing. You write just as before.',
    },
  },
  {
    id: 25,
    date: '2026-12-23',
    title: { sv: 'Hitta recept direkt på startsidan', en: 'Find recipes right on the front page' },
    text: {
      sv: 'Startsidan visar nu träffarna medan du skriver i sökfältet. Under det finns kategorier och taggar, till exempel glutenfritt, som du kan trycka på och kombinera för att begränsa urvalet.',
      en: 'The front page now shows matches while you type in the search field. Below it are categories and tags, such as gluten-free, that you can press and combine to narrow the selection.',
    },
  },
  {
    id: 24,
    date: '2026-12-23',
    title: { sv: 'Bilder och rubriker på startsidan', en: 'Pictures and headings on the front page' },
    text: {
      sv: 'Introduktionen på startsidan kan nu ha rubriker, fetstil, listor, länkar och bilder. Administratören skriver den under Inställningar, där det finns knappar för formateringen och en förhandsgranskning.',
      en: 'The introduction on the front page can now have headings, bold text, lists, links and pictures. The administrator writes it under Settings, with buttons for the formatting and a preview.',
    },
  },
  {
    id: 23,
    date: '2026-12-23',
    title: { sv: 'Kopia eller ändrat recept', en: 'Copied or altered recipe' },
    text: {
      sv: 'När ett recept har en källa kan du nu ange om det är en kopia eller ursprungligen därifrån men ändrat. Det syns under receptets namn. Sökmotorer ombeds att inte ta med kopior, så att de som söker hittar till källan. Recept som redan har en källa räknas som kopior tills du ändrar det.',
      en: 'When a recipe has a source you can now say whether it is a copy, or originally from there but altered. It shows below the name of the recipe. Search engines are asked to leave copies out, so that people who search find the source. Recipes that already have a source count as copies until you change it.',
    },
  },
  {
    id: 22,
    date: '2026-12-23',
    title: {
      sv: 'Bara receptets ingredienser under Mått',
      en: 'Only the ingredients of the recipe under Measures',
    },
    text: {
      sv: 'När du trycker på Ändra vikt per dl i ett recept visas nu bara ingredienserna i det receptet. Därifrån kan du gå tillbaka till receptet eller visa alla.',
      en: 'When you tap Change weight per dl in a recipe, only the ingredients of that recipe are now shown. From there you can go back to the recipe or show them all.',
    },
  },
  {
    id: 21,
    date: '2026-12-22',
    title: { sv: 'Timrar i stegen', en: 'Timers in the steps' },
    text: {
      sv: 'Tryck på en tid i ett steg, till exempel "20 minuter", så startar en timer. Längst ner på sidan kan du pausa den och lägga till eller dra av minuter. Låt sidan vara öppen, annars hörs inget larm.',
      en: 'Tap a time in a step, such as "20 minutes", to start a timer. At the bottom of the page you can pause it and add or take off minutes. Keep the page open, or you will not hear the alarm.',
    },
  },
  {
    id: 20,
    date: '2026-12-22',
    title: { sv: 'Bilder till stegen', en: 'Pictures for the steps' },
    text: {
      sv: 'Varje steg i ett recept kan nu ha egna bilder, till exempel på hur degen ska se ut. Lägg till dem under Bilder till stegen när du redigerar receptet.',
      en: 'Each step of a recipe can now have its own pictures, such as what the dough should look like. Add them under Pictures for the steps when you edit the recipe.',
    },
  },
  {
    id: 19,
    date: '2026-12-22',
    title: { sv: 'Ange vad 1 dl väger', en: 'Set what 1 dl weighs' },
    text: {
      sv: 'Under Mått ser du vad 1 dl av varje ingrediens väger och kan fylla i eller ändra det, till exempel 55 g för äpple. Värdet används i alla recept. Du hittar dit från ett recept också, med länken vid måtten.',
      en: 'Under Measures you see what 1 dl of each ingredient weighs and can fill in or change it, such as 55 g for apple. The value is used in every recipe. You also get there from a recipe, with the link by the measures.',
    },
  },
  {
    id: 18,
    date: '2026-12-22',
    title: { sv: 'Översikt i tabell', en: 'Overview as a table' },
    text: {
      sv: 'Ett recept kan nu visa en tabell med ingredienserna till vänster och stegen till höger, så att du ser vad som blandas med vad. Under Översikt i redigeringen får du ett förslag som du kan ändra.',
      en: 'A recipe can now show a table with the ingredients on the left and the steps to the right, so you see what is mixed with what. Under Overview in the editor you get a suggestion that you can change.',
    },
  },
  {
    id: 17,
    date: '2026-12-22',
    title: { sv: 'Skriv antalet själv', en: 'Type the amount yourself' },
    text: {
      sv: 'Tryck på antalet vid ingredienserna och skriv vilket tal du vill, till exempel 1,75. Plus går från 1 till 2, och minus går från 1 till ½ och ¼.',
      en: 'Tap the number by the ingredients and type any number you like, such as 1.75. Plus goes from 1 to 2, and minus goes from 1 to ½ and ¼.',
    },
  },
  {
    id: 16,
    date: '2026-12-22',
    title: { sv: 'Säkrare import från länk', en: 'Safer import from a link' },
    text: {
      sv: 'Vissa sidor delar upp mått som "0,5 dl" fel, så att det blir 5 dl. Importen upptäcker det nu och hämtar ingredienserna från den synliga listan i stället. Saknas stegen i sidans receptdata hämtas de också därifrån.',
      en: 'Some pages split amounts such as "0,5 dl" so that they turn into 5 dl. The import now notices this and reads the ingredients from the visible list instead. When the steps are missing from the recipe data on the page, they are read from there too.',
    },
  },
  {
    id: 15,
    date: '2026-12-22',
    title: { sv: 'Hela appikonen syns', en: 'The whole app icon shows' },
    text: {
      sv: 'Ikonen på hemskärmen har fått marginal, så att den inte längre beskärs när telefonen visar runda ikoner.',
      en: 'The icon on the home screen now has a margin, so it is no longer cropped when the phone shows round icons.',
    },
  },
  {
    id: 14,
    date: '2026-12-22',
    title: { sv: 'Vikt och volym som stämmer', en: 'Weight and volume that match' },
    text: {
      sv: 'Recepten visar både vikt och volym när vikten per dl är känd, och båda följer med när du ändrar antal. Under Mått på receptsidan väljer du själv: allt i vikt, vikt över en gräns, dl och skedmått eller milliliter.',
      en: 'Recipes show both weight and volume when the weight of the ingredient is known, and both follow when you change the servings. Under Measures on the recipe page you choose: all in weight, weight above a limit, dl and spoons, or millilitres.',
    },
  },
  {
    id: 13,
    date: '2026-12-22',
    title: { sv: 'Alla mått räknas om', en: 'Every measure is scaled' },
    text: {
      sv: 'När du ändrar antal eller sats räknas även måtten efter ingrediensen om. Halva "420 g sirap, 3 dl" visas nu som "210 g sirap, 1½ dl".',
      en: 'When you change the servings or batch, measures after the ingredient are scaled too. Half of "420 g syrup, 3 dl" now shows as "210 g syrup, 1½ dl".',
    },
  },
  {
    id: 12,
    date: '2026-12-22',
    title: { sv: 'Renare receptlista', en: 'A cleaner recipe list' },
    text: {
      sv: 'Redigera-knappen är borttagen från listan. Öppna receptet och välj Redigera under titeln för att ändra det.',
      en: 'The Edit button is gone from the list. To change a recipe, open it and choose Edit below the title.',
    },
  },
  {
    id: 11,
    date: '2026-12-22',
    title: { sv: 'Nyheter med räknare', en: 'Changelog with a counter' },
    text: {
      sv: 'Den här sidan visar vad som är nytt i Byggvir. En siffra på fliken visar hur många nyheter du inte har läst.',
      en: 'This page shows what is new in Byggvir. A number on the tab shows how many entries you have not read.',
    },
  },
  {
    id: 10,
    date: '2026-12-22',
    title: { sv: 'Google-inloggning ställs in i appen', en: 'Google sign-in is set up in the app' },
    text: {
      sv: 'Administratörer kan slå på inloggning med Google under Inställningar.',
      en: 'Administrators can turn on signing in with Google under Settings.',
    },
  },
  {
    id: 9,
    date: '2026-12-22',
    title: { sv: 'Logga in på en annan enhet', en: 'Sign in on another device' },
    text: {
      sv: 'Under Inställningar kan du skapa en länk och QR-kod som loggar in dig på telefonen eller en annan dator. Den fungerar en gång och gäller i 10 minuter.',
      en: 'Under Settings you can create a link and QR code that sign you in on your phone or another computer. It works once and lasts 10 minutes.',
    },
  },
  {
    id: 8,
    date: '2026-12-22',
    title: { sv: 'Recept öppnas för läsning', en: 'Recipes open for reading' },
    text: {
      sv: 'När du klickar på ett recept i listan öppnas det för läsning. Därifrån kan du redigera det.',
      en: 'Clicking a recipe in the list opens it for reading. You can edit it from there.',
    },
  },
  {
    id: 7,
    date: '2026-12-22',
    title: { sv: 'Dela recept som inte är publika', en: 'Share recipes that are not public' },
    text: {
      sv: 'Dela-ikonen vid receptets titel ger en länk. Den som får länken kan läsa receptet, även om det är ett utkast eller inte är publikt.',
      en: 'The share icon by the recipe title gives you a link. Anyone you give it to can read the recipe, even if it is a draft or not public.',
    },
  },
  {
    id: 6,
    date: '2026-12-22',
    title: { sv: 'Ny förstasida', en: 'New front page' },
    text: {
      sv: 'Logotypen krymper till sidhuvudet när du skrollar, och sökning och kategorier ligger överst.',
      en: 'The logo shrinks into the header as you scroll, and search and categories are at the top.',
    },
  },
  {
    id: 5,
    date: '2026-12-22',
    title: { sv: 'Egen ikon', en: 'Your own icon' },
    text: {
      sv: 'Administratörer kan ladda upp en ikon under Inställningar. Den visas i webbläsarfliken, i sidhuvudet och som appikon.',
      en: 'Administrators can upload an icon under Settings. It is shown in the browser tab, in the page header and as the app icon.',
    },
  },
  {
    id: 4,
    date: '2026-12-22',
    title: { sv: 'Å, Ä och Ö fungerar i ingredienser', en: 'Å, Ä and Ö work in ingredients' },
    text: {
      sv: 'Recept med ingredienser som börjar på Å, Ä eller Ö gick ibland inte att spara. Nu går det, och sökningen hittar dem oavsett stor eller liten bokstav.',
      en: 'Recipes with ingredients starting with Å, Ä or Ö could sometimes not be saved. Now they can, and search finds them in upper or lower case.',
    },
  },
  {
    id: 3,
    date: '2026-12-22',
    title: { sv: 'Egen logotyp', en: 'Your own logo' },
    text: {
      sv: 'Administratörer kan ladda upp en logotyp under Inställningar. Den visas på förstasidan.',
      en: 'Administrators can upload a logo under Settings. It is shown on the front page.',
    },
  },
  {
    id: 2,
    date: '2026-12-22',
    title: { sv: 'Anslut en AI-assistent', en: 'Connect an AI assistant' },
    text: {
      sv: 'En assistent med stöd för MCP kan läsa, importera och ändra recept när du har loggat in och godkänt den. Adressen finns under Inställningar.',
      en: 'An assistant that supports MCP can read, import and change recipes once you have signed in and approved it. The address is under Settings.',
    },
  },
  {
    id: 1,
    date: '2026-12-22',
    title: { sv: 'Byggvir är här', en: 'Byggvir is here' },
    text: {
      sv: 'Receptsamling med publik sajt, import från länk, variationer, kategorier, taggar, bilder och betyg.',
      en: 'A recipe collection with a public site, import from a link, variations, categories, tags, pictures and ratings.',
    },
  },
]

export const newestChangelogId = Math.max(0, ...changelog.map((entry) => entry.id))
