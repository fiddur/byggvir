# Features

Everything Byggvir does, in detail. For a short overview, see the [README](../README.md). You can try the
public pages on [byggvir.hokasgard.se](https://byggvir.hokasgard.se/).

- [The public site](#the-public-site)
- [The recipe page](#the-recipe-page)
- [Weight and volume](#weight-and-volume)
- [Allergens](#allergens)
- [Nutrition](#nutrition)
- [Writing recipes](#writing-recipes)
- [Import and sources](#import-and-sources)
- [Sharing and visibility](#sharing-and-visibility)
- [People and sign-in](#people-and-sign-in)
- [Grotti](#grotti)
- [For other apps](#for-other-apps)
- [Running a site](#running-a-site)
- [Not built yet](#not-built-yet)

## The public site

- Pages are rendered on the server, in Swedish, in English, or in both after the visitor's browser
  language. An admin chooses under Settings.
- Light or dark after the device.
- The front page has an introduction that the admin writes, a search field that shows matches while you
  type, and categories, tags and allergy filters that can be combined. Each category also has its own page.
- Installable as an app (PWA). Pages that have been viewed work offline.

## The recipe page

- **Scaling.** Change the number of portions or batches with plus and minus, or type any number, such as
  1.75. Every amount follows, also the ones written after the ingredient ("420 g sirap, 3 dl").
- **Overview table.** Ingredients on the left and the steps to the right, so you see what is mixed with
  what. Steps that go on at the same time share a column. The editor suggests the table and you can change
  it.
- **Ingredients at each step**, with amounts that follow the scaling, and pictures for each step.
- **Timers.** Times written in a step ("20 minuter", "1 h 40 min", "3½–5 min") are timers: tap to start,
  then pause, add or take off minutes. A range starts at its lower end. Timers run in the browser, follow
  along between pages, survive a reload, and keep the screen on for up to three hours. They ring only while
  the page is open.
- **Comments.** Public recipes can have a comment section where visitors sign in to comment and rate.
  An admin turns it on under Settings with the address of an Oratorium server and the id of the site there.

## Weight and volume

Amounts are shown in both weight and volume, or as each reader prefers: as written, all in weight, weight
above a limit, dl and spoons, or millilitres.

- A line that states both ("420 g sirap, 3 dl") is converted by its own pair.
- Other lines use the weight of 1 dl of the food, from a built-in table that an editor can override per
  food under Ingredients in the app, or over the API or MCP.
- Foods with no known weight are shown as written.

The table is based on Livsmedelsverket's volume weights (PM 2024), USDA FoodData Central and common Swedish
baking tables.

## Allergens

Allergens come from the ingredients, not from tags. Each food is assessed for the 14 allergens that EU law
requires on labels, from a built-in table that an editor can override per food under Ingredients in the
app, or over the API or MCP.

- A recipe lists what it contains and which ingredients it comes from.
- It is only called free from something when every ingredient has been assessed.
- Gluten-free, milk protein-free, egg-free and nut-free are filters on the front page.
- Traces are not covered.
- Tags such as "glutenfritt" are kept but not shown on the recipe.

**Gluten-free is relaxed and not meant for celiac disease.** Ordinary oats, soy sauce and malt extract do
not count as gluten, and the site says so wherever it calls something gluten-free. It is therefore not
claimed in the structured data either.

## Nutrition

### The data

An administrator can fetch a local copy of Livsmedelsverket's food database (about 2,600 foods, some 55
values per 100 g each, CC BY 4.0) under Settings, at first run, or with
`docker compose exec byggvir node src/cli/import-nutrition.ts`. The copy lives in the SQLite file, so it is
part of the backup, and can be searched over the API and MCP.

### Where each ingredient gets its values

Each ingredient takes its values from one source, chosen on the Ingredients page:

- a food in the copy of the database. Everyday Swedish names are linked by themselves from a built-in list.
- another ingredient that it builds on, such as a branded butter on smör. That also passes on weight per dl
  and allergens.
- a recipe in the collection that it is made with, such as surdeg with the recipe Rågsurdeg. The recipe's
  values per 100 g and its allergens are used, recipe pages link to it, and "1 sats" or "2 portioner" weigh
  the whole recipe or two of its servings.
- values typed from the package. Typed values win over the source one by one.
- "not counted".

### On the recipe page

A closed line, per serving or per 100 g, opens into a label per 100 g and per serving, with vitamins and
minerals against the EU reference intakes. It is counted from the ingredients when the page is made.

- Visitors see it when ingredients without values make up at most 10 % of the weight, and as "at least"
  above 2 %. Otherwise only editors see what is missing.
- An optional finished weight makes per 100 g right for things that boil down or bake.
- Public pages carry the values per serving as schema.org data when nothing is missing.
- The editor lists the ingredients that lack values or a weight per piece, with a suggested match to accept
  in one tap, and says what visitors will see.

## Writing recipes

- **Plain ingredient lines.** Write "2 dl vetemjöl, siktat" and it is read into amount, unit, food and note.
  Fractions such as "1/2 dl" are understood. What was written is kept as it was.
- **Hints, never blocks.** The editor hints below the ingredients when a name looks like a misspelling of a
  food in the collection or of a common one, when a food is new, and when one measured by volume has no
  known weight. Nothing is changed or blocked, and a name confirmed as right is not asked about again.
  Assistants get the same through `check_ingredients`.
- **Descriptions** can have headings, bold text, lists, links and pictures, with a preview.
- **Pictures.** One picture per recipe and pictures for each step. Phone photos are scaled down and stripped
  of location data.
- **Variations.** A recipe can be a variation of another one, such as the same bread with wort, or baked
  another way. A variation is a full recipe of its own that remembers which rows it took from its base.
- **Categories, tags and ratings** by the people who sign in.

## Import and sources

Import from a web address: the server fetches the page itself, reads the recipe from the page's structured
data when there is any, and always saves a draft together with a copy of the page text, so the recipe
survives if the source goes away. The source is credited and linked.

A recipe with a source is either a copy or an adaptation of it (`source_relation`: `copy` or `adapted`),
and says so below its title.

- Public copies carry `noindex`, as a page tag and as a header, and are left out of the sitemap, so that
  search engines lead to the source. A canonical link to another site is not used: Google advises against
  it for copies and recommends `noindex`.
- In the structured data both name the source in `isBasedOn`, and a copy also in `sameAs`.
- A recipe with a source counts as a copy until told otherwise. A new variation counts as adapted.

## Sharing and visibility

- Recipes can be public or private, and can be drafts. Drafts are shared between everyone who can sign in.
- A share icon by the title, for people who are signed in, gives the link to a recipe. For a private recipe
  or a draft the link carries a key, and anyone who has it can read that recipe.
- Such links do not expire. Replacing `session-secret` in the data directory ends all of them and signs
  everyone out.

## People and sign-in

- Sign in with a passkey or with Google. There are no passwords.
- New people are let in with invite links, which work for several people unless you limit them to one.
- A link or QR code under Settings signs you in on another device. It works once, within 10 minutes. It is
  not offered over MCP or to API tokens, since it opens the whole account.
- An administrator turns on Google sign-in under Settings, which shows the redirect address to register and
  takes the client ID and secret. The secret cannot be read back, and API tokens and MCP cannot reach these
  settings.

## Grotti

[Grotti](https://github.com/fiddur/grotti) is a separate app for shopping lists and the pantry. Everyone who
can sign in connects their own account there, under Settings.

**Add to shopping list.** A button by the ingredients compares them with what is at home, for the chosen
number of servings, and puts what is missing on a list you choose.

- What is missing or short is ticked from the start, with the amount that has to be bought. What is at home
  can be ticked too.
- Without a household, or without the right to see what is at home, everything is ticked with its whole
  amount, and a line says why nothing is compared.
- Each thing on the list carries the name of the recipe and a link to it. For a private recipe or a draft,
  others on the list see the name but not the address.
- An ingredient that is a recipe of its own is added by name, not with what it is made of.

**Connecting.**

- You write the address of your Grotti, sign in there and approve Byggvir. It asks only to add to lists and
  to see what is at home, and in Grotti you choose which lists and households that covers.
- An administrator can fill in an address to suggest.
- Disconnecting deletes the keys here and withdraws them in Grotti. So does deleting the account.

## The Android app

The site can hand out its own app for Android 8 and later, at `/android`. When the site has the app, a link at the
bottom of every page and a button under Settings lead there.

- On an Android phone a tip about the app stands at the top of the public pages. Its button opens the same page in
  the app if the phone has it, and otherwise `/android`. On a computer the tip is on the front page, for those who
  are signed in. It can be closed for good, one browser at a time.
- On a computer `/android` shows a QR code that opens the page on the phone.
- Everything on the site is in the app: search and filters, recipes with measures, servings, overview, nutrition
  and allergens, the editor with step pictures and hints, import, categories, ingredients, people and settings.
- **Timers ring when the phone is locked and when the app is closed**, and survive a restart. Several can run at
  once. They can be paused, stopped and given more time from the notification.
- Recipes you have opened can be read without a connection.
- Share a web page to Byggvir from the browser to import the recipe on it. Take a picture straight into a recipe.
- It tells you when there is a new version and fetches it from the site.

How it is installed, signed and built is described in [ANDROID.md](ANDROID.md).

## For other apps

- Every recipe page carries schema.org `Recipe` structured data, and the same recipe is available as plain
  JSON at `/r/<slug>.json`, with every nutrition value per portion and per 100 g. How to read both is
  described in [RECIPE-DATA.md](RECIPE-DATA.md).
- A sitemap, and an Atom feed at `/feed.xml`.
- A REST API and an MCP server over the same functions, so an AI assistant can search, import and edit. See
  [API.md](API.md).

## Running a site

- A logo for the front page and an icon (favicon, header, app icon) can be uploaded under Settings.
- Privacy policy and terms of service at `/privacy` and `/terms`, in Swedish and English, linked in the
  footer. They describe what the site really uses: the parts about Google and comments appear when those
  are on. Fill in who runs the site under Settings, and read the texts through before relying on them.
- A changelog in the app tells the people who sign in what is new, with a counter for unread entries.

Setting up and looking after an installation is described in [INSTALL.md](INSTALL.md).

## Not built yet

Meal plan. It is planned as a separate tool that reads the structured data.
