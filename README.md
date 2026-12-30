# Byggvir

**A small, self-hosted recipe collection for a household.** Anyone can browse the public recipes; the
people you invite sign in to add and edit. One shared collection, one container, one SQLite file.

[![The front page of a Byggvir site: a search field, category and allergy filters, and recipe cards](docs/images/front.jpg)](https://byggvir.hokasgard.se/)

**See it live:** [byggvir.hokasgard.se](https://byggvir.hokasgard.se/) is the author's own collection (in
Swedish). Try [a recipe](https://byggvir.hokasgard.se/r/pepparkakor), or the
[same recipe as data](https://byggvir.hokasgard.se/r/pepparkakor.json).

## What you get

- **Recipes that are easy to cook from.** Scale the batch, read amounts in weight, volume or both, and tap
  a time in a step to start a timer. An overview table shows what is mixed with what.
- **Allergens and nutrition worked out from the ingredients**, not from tags someone has to remember. A
  recipe is only called free from something when every ingredient has been checked. Nutrition values come
  from the Swedish Food Agency's database.
- **Write the way you already do.** Type "2 dl vetemjöl, siktat" or "2 cups flour, sifted" and Byggvir reads
  the amount, unit and food. Or paste a web address and get a draft, with the source credited.
- **Open to other apps.** Every recipe is schema.org data and plain JSON, and a REST API and an MCP server
  let an AI assistant search, import and edit.
- **An app for Android**, downloaded from your own site, with timers that ring when the phone is locked.
- **No passwords.** Sign in with a passkey or Google. New people come in through invite links.
- **Yours to run.** A server-rendered public site in Swedish, English or both, light or dark, installable
  as an app with offline reading. Everything lives in one directory that you back up.

[![A recipe page: batch size, measures, an overview table, ingredients by step, a timer and allergens](docs/images/recipe.png)](https://byggvir.hokasgard.se/r/pepparkakor)

<p align="center">
  <img src="docs/images/phone-recipe.jpg" width="31%" alt="A recipe on a phone in dark mode" />
  &nbsp;
  <img src="docs/images/phone-timer.jpg" width="31%" alt="A running timer in a step, with a bar to pause it or add a minute" />
  &nbsp;
  <img src="docs/images/phone-nutrition.png" width="31%" alt="The nutrition label of a recipe, with a timer still running from another page" />
</p>

## Run it

```sh
cp .env.example .env                           # set PUBLIC_URL
mkdir -p data && sudo chown 1000:1000 data     # the container runs as uid 1000
docker compose up -d
docker compose logs byggvir | grep join
```

The log shows a one-time link. Open it to create the first account, which becomes the administrator.
Put a reverse proxy with HTTPS in front: passkeys need it, and are tied to the host name in `PUBLIC_URL`,
so decide the address first.

Settings, backup, updates and moving from Tandoor are in [docs/INSTALL.md](docs/INSTALL.md).

## Documentation

| Guide                              | What it covers                                                   |
| ---------------------------------- | ---------------------------------------------------------------- |
| [Features](docs/FEATURES.md)       | Everything the site and the editor do, in detail.                |
| [Hosting](docs/INSTALL.md)         | Running it, configuration, backup, updates, import from Tandoor. |
| [Android app](docs/ANDROID.md)     | Installing it, how it updates, the signing key, working on it.   |
| [API and MCP](docs/API.md)         | Connecting AI assistants, apps and scripts.                      |
| [Recipe data](docs/RECIPE-DATA.md) | Reading recipes and nutrition values from another app.           |

## Development

Node 24 and pnpm. The backend runs TypeScript directly, so it has no build step.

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

A push to `main` runs the checks and publishes `ghcr.io/fiddur/byggvir:main`. Conventions are in
[CLAUDE.md](CLAUDE.md).

## The name

Byggvir is the servant of the god Frey in Norse mythology. His name comes from Old Norse _bygg_, "barley",
so he is read as the spirit of the barley: the one who looks after the grain, the grinding and the brewing.
In the poem _Lokasenna_ Loki mocks him for chattering "under the millstone", and Byggvir answers that he is
proud that gods and men drink ale together. A helper who looks after the grain and the table seemed a
fitting name for a recipe keeper. The default icon is an ear of barley.

## Licence

AGPL-3.0-or-later. If you run a modified copy for others, point `SOURCE_URL` at your source.
