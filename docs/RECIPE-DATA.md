# Reading recipes and nutrition from another app

This is for anyone building an app that logs or imports a recipe from its web address. It was written with
[Aurboda](https://github.com/fiddur/aurboda) in mind, where the wish is to log any standard recipe page and use
detailed nutrients when the page has them. Public recipes need no account or key. For
private ones, see [Private recipes](#private-recipes).

A Byggvir recipe page offers two things:

1. **schema.org `Recipe` markup** in the page, which many recipe sites have. Its nutrition part covers energy, the main
   nutrients, sodium and cholesterol per serving. This is the general route.
2. **A JSON version** of the recipe, linked from the page, with up to 57 nutrients per portion and per 100 g. This
   format is Byggvir's own. No common standard covers vitamins and minerals in recipes.

## What to do with a URL

1. Fetch the page as HTML, following redirects. Keep the final address: relative links are resolved against it.
2. Collect every `<link rel="alternate" type="application/json" href="…">`. Fetch each one, keeping any query string
   (`?key=…` opens a recipe shared by private link). Use the first whose body has `"format": "byggvir-recipe"` and a
   `format_version` you know. Other sites use the same kind of link for other things (WordPress does), so the
   `format` field decides, not the link or the host name. Byggvir is self-hosted and can live at any address.
3. If that JSON has usable nutrition (see [Which numbers to trust](#which-numbers-to-trust)), log from it.
4. Otherwise read the schema.org markup, see [Any recipe site](#any-recipe-site).
5. If there is no nutrition there either, `recipeIngredient` holds the ingredient lines, which can be matched
   against your own foods, and the name can always be logged without numbers.

The server does the fetching, since most sites' pages cannot be read from a browser on another domain. It fetches
addresses that people type, so refuse private and local network addresses, also after a redirect, and limit the size
and the time.

## The JSON version

`GET <site>/r/<slug>.json`, for example <https://byggvir.hokasgard.se/r/knack.json>. A renamed recipe redirects to
its new address. An unknown or private one answers 404 with `{"error": "not_found"}`. Any origin may read it.

Shortened example, with rounded numbers:

```json
{
  "format": "byggvir-recipe",
  "format_version": 1,
  "url": "https://byggvir.hokasgard.se/r/knack",
  "id": "9kxi0ygksdzg",
  "slug": "knack",
  "title": "Knäck",
  "updated_at": "2026-12-23T15:47:00.998Z",
  "servings": 130,
  "servings_text": "st",
  "finished_weight_g": null,
  "nutrition": {
    "state": "complete",
    "weight_g": 1267.2,
    "weight_basis": "ingredients",
    "portions": 130,
    "portion_weight_g": 9.75,
    "per_portion": { "energy_kcal": 41.45, "fat": 2.34, "vitamin_a": 14.73, "calcium": 8.01 },
    "per_100_g": { "energy_kcal": 425.2, "fat": 24.0, "vitamin_a": 151.2, "calcium": 82.1 },
    "units": { "energy_kcal": "kcal", "fat": "g", "vitamin_a": "µg", "calcium": "mg" },
    "at_least": [],
    "missing": []
  },
  "ingredients": [{ "text": "255 g socker", "amount": 255, "unit": "g", "food": "socker" }]
}
```

### Fields for logging

| Field                        | Meaning                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `format`, `format_version`   | Always `byggvir-recipe` and, for what is described here, `1`.                                                 |
| `url`                        | The page for people. It has no key, so for a recipe shared by private link keep the address you were given.   |
| `id`                         | Stays the same when the recipe is renamed. Unique within one site, so pair it with the host.                  |
| `updated_at`                 | When the recipe was last edited. The numbers can also change without it, when an ingredient gets better data. |
| `servings`, `servings_text`  | How many the recipe makes, and what they are called: `st` (pieces), `portioner`, `bullar`. Both can be null.  |
| `nutrition`                  | `null` when nothing can be worked out.                                                                        |
| `nutrition.per_portion`      | Values for one of `portions`. `null` when the recipe does not say how many it makes.                          |
| `nutrition.per_100_g`        | Values per 100 g. Always there when `nutrition` is.                                                           |
| `nutrition.units`            | The unit of each nutrient that has a value. The units in the table below are fixed within a version.          |
| `nutrition.portions`         | The number `per_portion` was divided by. Can have decimals.                                                   |
| `nutrition.portion_weight_g` | What one portion weighs, or `null` without portions.                                                          |
| `nutrition.weight_g`         | What the whole recipe weighs, the basis for `per_100_g`.                                                      |
| `nutrition.weight_basis`     | `finished` when someone weighed the finished food, `ingredients` when it is the sum of the ingredients.       |

Numbers are not rounded. A nutrient that is left out is **unknown**, while `0` means a real zero. Do not turn a missing
value into 0.

### Working out what was eaten

- By portion: `per_portion[id] × portions eaten`.
- By weight: `per_100_g[id] × grams / 100`.
- The whole recipe: `per_100_g[id] × weight_g / 100`.

With `weight_basis: "ingredients"`, water that boils or bakes off is not taken into account, so the finished food holds
more per 100 g than stated. Portions are not affected. Prefer portions there, and say so if someone logs by weight.

When `per_portion` is `null`, ask for a weight or a share of the recipe.

### Which numbers to trust

`nutrition.state` says how much of the recipe the numbers cover:

| `state`      | Meaning                                                      | Suggested use                                  |
| ------------ | ------------------------------------------------------------ | ---------------------------------------------- |
| `complete`   | Every counted ingredient has a weight and values.            | Use.                                           |
| `nearly`     | Ingredients making up at most 2 % of the weight lack values. | Use.                                           |
| `at_least`   | Between 2 and 10 % of the weight lacks values.               | Use, marked as a minimum.                      |
| `incomplete` | More is missing, or an ingredient has no known weight.       | Do not use. Byggvir hides these from visitors. |

- `missing` names the ingredients left out: `{ "name", "reason", "share" }`, where `reason` is `no_values` or
  `no_weight` and `share` is the part of the weight from 0 to 1, or `null` when the weight is unknown.
- `at_least` lists single nutrients that some ingredients have no figure for (more than 2 % of the weight). Those
  values are minimums even when `state` is `complete`. This is common for the less usual nutrients.
- Ingredient rows without any amount ("salt to taste") are not counted and not listed.
- Raw ingredients are added up. Vitamins lost in cooking are not taken off.

The values are a snapshot. Store the numbers with the log entry together with the address, so that a later edit of the
recipe does not change what somebody ate last month.

### Nutrients

The ids in `per_portion`, `per_100_g`, `units` and `at_least`. The EuroFIR code is the one that Livsmedelsverket's food
database uses. The Aurboda column is the field name in `add_food_item`, and the units are the same on both sides, so no
conversion is needed.

| Byggvir id            | Unit | EuroFIR code | Aurboda field             | schema.org field      |
| --------------------- | ---- | ------------ | ------------------------- | --------------------- |
| `energy_kj`           | kJ   | ENERC        | none, skip                |                       |
| `energy_kcal`         | kcal | ENERC        | `calories`                | `calories`            |
| `fat`                 | g    | FAT          | `fat`                     | `fatContent`          |
| `saturated_fat`       | g    | FASAT        | `saturated_fat`           | `saturatedFatContent` |
| `monounsaturated_fat` | g    | FAMS         | `monounsaturated_fat`     |                       |
| `polyunsaturated_fat` | g    | FAPU         | `polyunsaturated_fat`     |                       |
| `carbohydrate`        | g    | CHO          | `carbs`                   | `carbohydrateContent` |
| `sugars`              | g    | SUGAR        | `sugars`                  | `sugarContent`        |
| `added_sugar`         | g    | SUGAD        | `added_sugars`            |                       |
| `free_sugar`          | g    | SUGFR        | `free_sugars`             |                       |
| `monosaccharides`     | g    | MNSAC        | `monosaccharides`         |                       |
| `disaccharides`       | g    | DISAC        | `disaccharides`           |                       |
| `sucrose`             | g    | SUCS         | `sucrose`                 |                       |
| `fibre`               | g    | FIBT         | `fiber`                   | `fiberContent`        |
| `whole_grain`         | g    | WHOLET       | `whole_grain`             |                       |
| `protein`             | g    | PROT         | `protein`                 | `proteinContent`      |
| `salt`                | g    | NACL         | `salt`                    |                       |
| `alcohol`             | g    | ALC          | `alcohol`                 |                       |
| `water`               | g    | WATER        | `water`                   |                       |
| `ash`                 | g    | ASH          | `ash`                     |                       |
| `cholesterol`         | mg   | CHORL        | `cholesterol`             | `cholesterolContent`  |
| `short_fatty_acids`   | g    | F4-10:0      | `short_chain_fatty_acids` |                       |
| `lauric_acid`         | g    | F12:0        | `lauric_acid`             |                       |
| `myristic_acid`       | g    | F14:0        | `myristic_acid`           |                       |
| `palmitic_acid`       | g    | F16:0        | `palmitic_acid`           |                       |
| `palmitoleic_acid`    | g    | F16:1        | `palmitoleic_acid`        |                       |
| `stearic_acid`        | g    | F18:0        | `stearic_acid`            |                       |
| `oleic_acid`          | g    | F18:1        | `oleic_acid`              |                       |
| `linoleic_acid`       | g    | F18:2        | `la`                      |                       |
| `linolenic_acid`      | g    | F18:3        | `ala`                     |                       |
| `arachidic_acid`      | g    | F20:0        | `arachidic_acid`          |                       |
| `arachidonic_acid`    | g    | F20:4        | `aa`                      |                       |
| `epa`                 | g    | F20:5        | `epa`                     |                       |
| `dpa`                 | g    | F22:5        | `dpa`                     |                       |
| `dha`                 | g    | F22:6        | `dha`                     |                       |
| `vitamin_a`           | µg   | VITA         | `vitamin_a`               |                       |
| `retinol`             | µg   | RETOL        | `retinol`                 |                       |
| `beta_carotene`       | µg   | CARTBTOT     | `beta_carotene`           |                       |
| `vitamin_d`           | µg   | VITD         | `vitamin_d`               |                       |
| `vitamin_e`           | mg   | VITE         | `vitamin_e`               |                       |
| `thiamin`             | mg   | THIACLHCL    | `b1_thiamine`             |                       |
| `riboflavin`          | mg   | RIBF         | `b2_riboflavin`           |                       |
| `niacin`              | mg   | NIA          | `b3_niacin`               |                       |
| `niacin_equivalents`  | mg   | NIAEQ        | `niacin_equivalents`      |                       |
| `vitamin_b6`          | mg   | VITB6        | `b6_pyridoxine`           |                       |
| `folate`              | µg   | FOL          | `folate`                  |                       |
| `vitamin_b12`         | µg   | VITB12       | `b12_cobalamin`           |                       |
| `vitamin_c`           | mg   | VITC         | `vitamin_c`               |                       |
| `calcium`             | mg   | CA           | `calcium`                 |                       |
| `phosphorus`          | mg   | P            | `phosphorus`              |                       |
| `magnesium`           | mg   | MG           | `magnesium`               |                       |
| `potassium`           | mg   | K            | `potassium`               |                       |
| `iron`                | mg   | FE           | `iron`                    |                       |
| `zinc`                | mg   | ZN           | `zinc`                    |                       |
| `iodine`              | µg   | ID           | `iodine`                  |                       |
| `selenium`            | µg   | SE           | `selenium`                |                       |
| `sodium`              | mg   | NA           | `sodium`                  | `sodiumContent`       |

Notes on the mapping:

- `energy_kj` and `energy_kcal` are the same energy. Never add them together.
- `linolenic_acid` is all of 18:3, which in ordinary food is nearly all ALA.
- `salt` and `sodium` describe the same thing (salt is about 2.5 × sodium). Copy both, do not add them.
- `vitamin_a` already includes `retinol` and `beta_carotene`, `niacin_equivalents` includes `niacin`, and `sugars`
  includes the other sugar fields.
- Byggvir has no figures for Aurboda's other fields, such as vitamin K, copper, manganese or amino acids. Leave them
  empty rather than 0.

### One way to store it in Aurboda

Create a food item for the recipe with the `per_portion` values, `default_quantity` 1 and `default_unit` `portion`. If
the weight is useful, use the `per_100_g` values with `default_quantity` 100 and `default_unit` `g`, and add a portion
that equals `portion_weight_g`, so that both "2 portions" and "150 g" can be logged. Recognise the same recipe next time
by host and `id`. This is a suggestion based on Aurboda's published tool descriptions, not on its code.

## Private recipes

An app can let a person sign in to their Byggvir collection and then read everything they can, including private
recipes and drafts. This is OAuth 2.1 with PKCE (`S256`) and public clients, without a client secret.

1. Read `<site>/.well-known/oauth-authorization-server`. If `recipes:read` is missing in `scopes_supported`, the site
   runs an older Byggvir without read-only access.
2. Identify the app with the address of a Client ID Metadata Document as `client_id`, or register at
   `registration_endpoint`.
3. Send the person's browser to `authorization_endpoint` with `scope=recipes:read`. Without a scope the app asks to
   change recipes too. Use their ordinary browser, where their passkey is.
4. Exchange the code at `token_endpoint`. The answer's `scope` says what was granted. The access token lasts an hour.
   Each refresh gives a new refresh token and ends the old one, so do not refresh twice at once.
5. Send `Authorization: Bearer <access token>` to `GET /api/recipes?q=…&limit=…` (search),
   `GET /api/recipes/<id>`, `/api/categories`, `/api/tags` and `/r/<slug>.json`. The token is not accepted anywhere
   else over HTTP. On `/mcp` it gives the reading tools.
6. A 401 with `{"error": "invalid_token"}` means that the token has expired or been removed: refresh once, and ask the
   person to sign in again if that fails.
7. When the person disconnects, send the refresh token as `token` to `revocation_endpoint`. They can also remove the
   app under Settings in Byggvir.

Pictures at `/img/…` need no token. Send the token only to the site it came from.

## Any recipe site

Look for `<script type="application/ld+json">` with an object of type `Recipe`. Be generous when reading:

- The object can be on its own, in an array, or inside `@graph`. `@type` can be a string or an array.
- One page can have several blocks, and a broken one should not stop the others.
- Some older sites use microdata (`itemprop="nutrition"`) instead.

`nutrition` is a `NutritionInformation` with **text** values for **one serving**, all optional:

| Field                                                                           | Unit                                  |
| ------------------------------------------------------------------------------- | ------------------------------------- |
| `servingSize`                                                                   | Free text, such as `312 g` or `1 cup` |
| `calories`                                                                      | kcal                                  |
| `fatContent`, `saturatedFatContent`, `unsaturatedFatContent`, `transFatContent` | g                                     |
| `carbohydrateContent`, `sugarContent`, `fiberContent`, `proteinContent`         | g                                     |
| `cholesterolContent`, `sodiumContent`                                           | mg                                    |

Expect `"240 calories"`, `"240 kcal"`, `"240"`, `"9,5 g"` with a decimal comma, `"1,200 kcal"` with a thousands comma, and
sometimes kJ. Read the unit when there is one, use the table when there is not, and convert when they differ
(1 kcal = 4.184 kJ). `recipeYield` can be a number, a text such as `"4 servings"` or an array of both.

### What Byggvir puts there

The markup carries nutrition only when `state` is `complete` and the recipe has portions. `servingSize` is the weight of
one portion, such as `"9.7 g"`. Values are rounded for reading, so the JSON version is better for sums.

The other nutrients follow as `additionalProperty`, for readers that cannot fetch a second address:

```json
{
  "@type": "NutritionInformation",
  "servingSize": "9.7 g",
  "calories": "41 kcal",
  "fatContent": "2.3 g",
  "additionalProperty": [
    {
      "@type": "PropertyValue",
      "propertyID": "calcium",
      "name": "Kalcium",
      "value": 8.01,
      "unitText": "mg",
      "unitCode": "MGM"
    }
  ]
}
```

- `propertyID` is the id from the table above. `name` follows the language of the page, so do not match on it.
- `minValue` takes the place of `value` for nutrients in `at_least`. The standard fields have no such mark.
- `unitCode` is the UN/CEFACT code: `GRM` g, `MGM` mg, `MC` µg, `KJO` kJ.
- Nutrients that have a standard field are not repeated.

schema.org has not defined `additionalProperty` on `NutritionInformation`. It is an extension that other readers are
expected to pass over, and other sites are unlikely to have it.

## What may change

New fields and new nutrient ids can appear at any time without a new `format_version`, so ignore what you do not know. The
version goes up if a field described here is removed, renamed, or changes its meaning or unit. If you meet a higher
version than you know, fall back to the schema.org markup.

## Credit

Most values come from [Livsmedelsverkets livsmedelsdatabas](https://www.livsmedelsverket.se/livsmedelsdatabasen),
CC BY 4.0. If you show them to others, name the source. Values typed in by the editors of a site can have other sources.
