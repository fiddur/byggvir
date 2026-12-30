# API and MCP

Byggvir has a REST API under `/api` and an MCP server, both over the same functions. To only read public
recipes from another app, [RECIPE-DATA.md](RECIPE-DATA.md) is the shorter way.

| Address                   | For                                                         |
| ------------------------- | ----------------------------------------------------------- |
| `<PUBLIC_URL>/mcp`        | AI assistants that sign in. Search, import and edit.        |
| `<PUBLIC_URL>/mcp/public` | The same server without sign-in. Reads public recipes only. |
| `<PUBLIC_URL>/api`        | REST, for scripts and apps.                                 |

## Connect an AI assistant

Add `<PUBLIC_URL>/mcp` (streamable HTTP) in an assistant that supports MCP sign-in. It opens a Byggvir page
where you sign in with your passkey or Google and approve the assistant. Connected assistants are listed
under Settings, where access can be removed.

This is standard MCP authorization: OAuth 2.1 with PKCE, discovery documents under `/.well-known/`, Client
ID Metadata Documents and dynamic client registration. Access tokens last an hour and are renewed with a
refresh token.

## Scopes

Apps choose how much they ask for with the OAuth `scope`, and the approval page says what it means:

| Scope           | Meaning                                                                  |
| --------------- | ------------------------------------------------------------------------ |
| `recipes:read`  | Read all recipes, including private ones and drafts, but change nothing. |
| `recipes:write` | Also create and change recipes. Includes reading.                        |

An app that names no scope gets both. With `recipes:read` only the reading MCP tools are offered.

The token of a connected app also works for reading over HTTP: `GET /api/recipes`, `/api/recipes/<id>`,
`/api/categories`, `/api/tags` and `/r/<slug>.json`. An expired or removed token gets a 401 there, not the
public answer.

## Access tokens

For scripts and clients that cannot sign in, create an access token under Settings and send it as
`Authorization: Bearer byg_…`. It works for both MCP and the REST API.

## The Android app

`GET /api/version` needs no sign-in and answers the version of the server, the oldest app it understands
(`oldest_app`) and the app it carries (`android_app`: address, size and SHA-256, or null). `GET /app/byggvir.apk`
is that app and `/android` the page that offers it. They have no MCP tools, since they are about the app and not
about recipes.

The app signs in through the same OAuth server as other apps, with the client id `byggvir-android`. Its token
counts as the person's own session: it reaches the whole REST API, including what API tokens and connected apps
cannot, and stands under Connected apps in Settings, where it can be removed. See [ANDROID.md](ANDROID.md).

## MCP tools

| Area           | Tools                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Recipes        | `search_recipes`, `get_recipe`, `create_recipe`, `update_recipe`, `delete_recipe`, `create_variation`, `rate_recipe`      |
| Import         | `import_recipe_from_url`                                                                                                  |
| Pictures       | `set_recipe_image_from_url`, `store_image_from_url`, `create_image_upload`, `get_image_upload`                            |
| Categories     | `list_categories`, `list_tags`, `create_category`                                                                         |
| Ingredients    | `list_foods`, `get_food`, `add_food`, `update_food`, `check_ingredients`                                                  |
| Nutrition data | `search_nutrition_foods`, `get_nutrition_food`, `get_nutrition_import`, `start_nutrition_import`, `delete_nutrition_data` |
| Changelog      | `get_changelog`, `mark_changelog_seen`                                                                                    |

`import_recipe_from_url` does the fetching and the first parse on the server, so it also works for sites
that turn AI agents away. It saves a draft and hands back the draft, whether structured data was found, and
the page text, so the assistant can tidy up with `update_recipe`.

`create_image_upload` gives a link where you upload a picture from your phone or computer. It works once
and lasts for an hour.

Google sign-in settings, the link that signs you in on another device and the connection to a person's own
Grotti (everything under `/api/grotti`, also comparing a recipe with what is at home and adding to a shopping
list) are not reachable over MCP or with API tokens. Someone who lets an assistant change recipes here has
not let it change their shopping list. An assistant that should do that connects to Grotti's own MCP server,
which has `compare_ingredients` and `add_recipe_to_list`.
