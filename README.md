# Byggvir

A small, self-hosted recipe collection. Anyone can browse the public recipes; invited people sign in to add
and edit. One shared collection, one container, one SQLite file.

## The name

Byggvir is a figure in Norse mythology: the servant of the god Frey, who appears in the poem _Lokasenna_ in
the Poetic Edda together with his wife Beyla. His name comes from Old Norse _bygg_, "barley", so he is
usually read as the spirit of the barley, the one who looks after the grain, the grinding and the brewing.
In the poem Loki mocks him for being small and for chattering "under the millstone", and Byggvir answers
that he is proud that gods and men drink ale together. A helper who looks after the grain and the table
seemed a fitting name for a recipe keeper. The icon is an ear of barley.

## What it does

- Public pages rendered on the server, in Swedish, in English, or in both after
  the visitor's browser language (an admin chooses under Settings), light or
  dark after the device. A front page with one row per category, search, category and tag pages.
- Every recipe page carries schema.org `Recipe` structured data, and the same recipe is available as plain
  JSON at `/r/<slug>.json`, with every nutrition value per portion and per 100 g. How to read both from another
  app is described in [docs/RECIPE-DATA.md](docs/RECIPE-DATA.md). There is a sitemap and an Atom feed at `/feed.xml`.
- Portions can be scaled on the recipe page.
- Times written in a step ("20 minuter", "1 h 40 min", "3½–5 min") are timers on the recipe page: tap to start,
  then pause, add or take off minutes. A range starts at its lower end. Timers run in the browser, follow along
  between pages and survive a reload, and keep the screen on for up to three hours. They ring only while the
  page is open.
- Amounts are shown in both weight and volume, or as each reader prefers: as written, all in weight, weight
  above a limit, dl and spoons, or millilitres. A line that states both ("420 g sirap, 3 dl") is converted by
  its own pair. Other lines use the weight of 1 dl of the food, from a built-in table that an editor can
  override per food under Ingredients in the app, or over the API or MCP. Foods with no known weight are shown as written. The table is based
  on Livsmedelsverket's volume weights (PM 2024), USDA FoodData Central and common Swedish baking tables.
- Allergens come from the ingredients, not from tags: each food is assessed for the 14 allergens that EU law
  requires on labels, from a built-in table that an editor can override per food under Ingredients in the app,
  or over the API or MCP. A recipe lists what it contains and which ingredients it comes from, and is only
  called free from something when every ingredient has been assessed. Gluten-free is relaxed and not meant for
  celiac disease: ordinary oats, soy sauce and malt extract do not count as gluten, and the site says so wherever it calls something
  gluten-free. It is therefore not claimed in the structured data either. Traces are not covered. Tags such as "glutenfritt" are kept but not shown on the recipe.
- Nutrition data: an administrator can fetch a local copy of Livsmedelsverket's food database (about 2,600
  foods, some 55 values per 100 g each, CC BY 4.0) under Settings, at first run, or with
  `pnpm --filter byggvir-backend import:nutrition`. The copy lives in the SQLite file, so it is part of the
  backup, and can be searched over the API and MCP. Each ingredient takes its values from one source,
  chosen on the Ingredients page: a food in that copy, another ingredient that it builds on (a branded
  butter on smör, which also passes on weight per dl and allergens), a recipe in the collection that it is
  made with (surdeg with the recipe Rågsurdeg: its values per 100 g and allergens are used, recipe pages
  link to it, and "1 sats" or "2 portioner" weigh the whole recipe or two of its servings), values typed
  from the package, or "not counted". Typed values win over the source one by one. Everyday Swedish names are linked by
  themselves from a built-in list.
- Nutrition facts on the recipe page: a closed line per serving that opens into a label per 100 g and per
  serving, with vitamins and minerals against the EU reference intakes. Counted from the ingredients when
  the page is made. Visitors see it when ingredients without values make up at most 10 % of the weight
  ("at least" above 2 %); otherwise only editors see what is missing. An optional finished weight makes
  per 100 g right for things that boil down or bake. Public pages carry the values per serving as
  schema.org data when nothing is missing. The editor lists the ingredients that lack values or a weight
  per piece, with a suggested match to accept in one tap, and says what visitors will see.
- Recipes can be public or private, and can be drafts. Drafts are shared between everyone who can sign in.
- A share icon by the title, for people who are signed in, gives the link to a recipe. For a private recipe
  or a draft the link carries a key, and anyone who has it can read that recipe. Such links do not expire;
  replacing `session-secret` in the data directory ends all of them and signs everyone out.
- Variations: a recipe can be a variation of another one (the same bread with wort, or baked another way).
  A variation is a full recipe of its own that remembers which rows it took from its base.
- Categories, tags, a picture per recipe (phone photos are scaled down and stripped of location data),
  ratings by the people who sign in.
- Ingredients are written as plain lines ("2 dl vetemjöl, siktat") and read into amount, unit, food and
  note. What was written is kept as it was.
- The editor hints below the ingredients when a name looks like a misspelling of a food in the collection or
  of a common one, when a food is new, and when one measured by volume has no known weight. Nothing is
  changed or blocked; a name confirmed as right is not asked about again. Assistants get the same through
  `check_ingredients`.
- Import from a web address: the server fetches the page itself, reads the recipe from the page's
  structured data when there is any, and always saves a draft together with a copy of the page text, so the
  recipe survives if the source goes away. The source is credited and linked.
- A recipe with a source is either a copy or an adaptation of it (`source_relation`: `copy` or `adapted`), and
  says so below its title. Public copies carry `noindex`, as a page tag and as a header, and are left out of the
  sitemap, so that search engines lead to the source. A canonical link to another site is not used: Google advises
  against it for copies and recommends `noindex`. In the structured data both name the source in `isBasedOn`, and a
  copy also in `sameAs`. A recipe with a source counts as a copy until told otherwise. A new variation counts as adapted.
- Sign in with a passkey or with Google. There are no passwords. New people are let in with invite links,
  which work for several people unless you limit them to one.
- An administrator turns on Google sign-in under Settings, which shows the redirect address to register and
  takes the client ID and secret. The secret cannot be read back, and API tokens and MCP cannot reach these
  settings.
- Privacy policy and terms of service at `/privacy` and `/terms`, in Swedish and English, linked in the footer. They
  describe what the site really uses: the parts about Google and comments appear when those are on. Fill in who
  runs the site under Settings, and read the texts through before relying on them.
- A link or QR code under Settings signs you in on another device. It works once, within 10 minutes. It is not
  offered over MCP or to API tokens, since it opens the whole account.
- A REST API and an MCP server over the same functions, so an AI assistant can search, import and edit.
- Installable as an app (PWA); pages that have been viewed work offline.
- A logo for the front page and an icon (favicon, header, app icon) can be uploaded under Settings.

Not built yet: shopping list and meal plan (planned as separate tools that read the structured data), comments and
ratings from visitors.

## Run it

```sh
cp .env.example .env      # set PUBLIC_URL
docker compose up -d
docker compose logs byggvir | grep join
```

The log shows a one-time link, `<PUBLIC_URL>/app/join?token=…`. Open it to create the first account, which
becomes the administrator. After that the link is dead and new people come in through invites from the
People page.

Put a reverse proxy with HTTPS in front. Passkeys only work over HTTPS and are tied to the host name in
`PUBLIC_URL`, so decide the address before creating accounts.

| Variable                                    | Meaning                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `PUBLIC_URL`                                | The address of the site, no trailing slash. Required in practice.                  |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional. Google sign-in is normally set up under Settings, which wins over these. |
| `SOURCE_URL`                                | Where the footer's source link points. Change it if you run a modified copy.       |
| `LIVSMEDELSVERKET_URL`                      | Where the nutrition data is fetched from. Only needed for a mirror or a test.      |
| `PORT`                                      | Port inside the container, default 3000.                                           |
| `DATA_DIR`                                  | Where everything is stored, `/data` in the image.                                  |

### Backup

Everything is in the data directory: `byggvir.sqlite`, the `images` folder and two small secret files. Keep
backups private, since the database can also hold the Google client secret. Stop the container and copy the
directory, or copy it while running after
`sqlite3 data/byggvir.sqlite ".backup data/backup.sqlite"`.

## API and MCP

The MCP server is at `<PUBLIC_URL>/mcp` (streamable HTTP). Add that address in an AI assistant that
supports MCP sign-in and it opens a Byggvir page where you sign in with your passkey or Google and approve
the assistant. Connected assistants are listed under Settings, where access can be removed. This is
standard MCP authorization: OAuth 2.1 with PKCE, discovery documents under `/.well-known/`, Client ID
Metadata Documents and dynamic client registration. Access tokens last an hour and are renewed with a
refresh token.

Apps choose how much they ask for with the OAuth `scope`, and the approval page says what it means:

| Scope           | Meaning                                                                  |
| --------------- | ------------------------------------------------------------------------ |
| `recipes:read`  | Read all recipes, including private ones and drafts, but change nothing. |
| `recipes:write` | Also create and change recipes. Includes reading.                        |

An app that names no scope gets both. With `recipes:read` only the reading MCP tools are offered. The token of a
connected app also works for reading over HTTP: `GET /api/recipes`, `/api/recipes/<id>`, `/api/categories`,
`/api/tags` and `/r/<slug>.json`. An expired or removed token gets a 401 there, not the public answer.

For scripts and clients that cannot sign in, create an access token under Settings and send it as
`Authorization: Bearer byg_…`. That token also works for the REST API under `/api`.

`<PUBLIC_URL>/mcp/public` is the same server without sign-in, limited to reading public recipes.

MCP tools: `search_recipes`, `get_recipe`, `list_categories`, `list_tags`, `create_recipe`,
`update_recipe`, `delete_recipe`, `create_variation`, `rate_recipe`, `import_recipe_from_url`,
`set_recipe_image_from_url`, `store_image_from_url`, `create_image_upload`, `get_image_upload`, `create_category`, `get_changelog`, `mark_changelog_seen`.

`import_recipe_from_url` does the fetching and the first parse on the server, so it also works for sites
that turn AI agents away. It saves a draft and hands back the draft, whether structured data was found,
and the page text, so the assistant can tidy up with `update_recipe`.

## Moving from Tandoor

```sh
docker compose exec byggvir node src/cli/import-tandoor.ts \
  --url https://tandoor.example.org --token <Tandoor API token>
```

It copies recipes, pictures, times, portions and sources. The keyword `Public` decides which recipes are
public, the keywords under `Categories` become categories, and other keywords become tags (change the two
names with `--public-keyword` and `--category-keyword`). Recipes already copied are skipped, so it can be
run again. Old Tandoor addresses of the form `/public/recipe/<id>-<name>/` redirect to the copied recipe.

## Development

Node 24 and pnpm. The backend runs TypeScript directly, there is no build step for it.

```sh
pnpm install
pnpm build                              # builds the web app
pnpm --filter byggvir-backend dev       # http://localhost:3000
pnpm --filter byggvir-web dev           # the editor with hot reload
pnpm check && pnpm test
node tryouts/first-run.mjs              # a browser run through the whole first-use flow
```

- `packages/shared`: Zod schemas, types, unit table and ingredient line parser, shared by all parts.
- `apps/backend`: Fastify, SQLite through `node:sqlite` and Drizzle, public pages, REST, MCP.
- `apps/web`: the editor, Preact.

A push to `main` runs the checks and publishes `ghcr.io/fiddur/byggvir:main`.

## Licence

AGPL-3.0-or-later. If you run a modified copy for others, point `SOURCE_URL` at your source.
