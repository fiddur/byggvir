import type {
  Allergen,
  Category,
  Ingredient,
  Lang,
  MeasureChoice,
  Named,
  Overview,
  OverviewCell,
  Recipe,
  RecipeSummary,
  Step,
  TextKey,
} from '@byggvir/shared'
import type { SiteSettings } from '@byggvir/shared/schemas'

import {
  allergenClaim,
  allergenName,
  formatMinutes,
  formatServings,
  freeFromName,
  langNames,
  measureModes,
  measureText,
  overviewOf,
  shoppingName,
  showMeasures,
  splitTimes,
  summaryParts,
  t,
  unitById,
} from '@byggvir/shared'
import { markdownHtml, markdownText } from '@byggvir/shared/markdown'

import type { Html } from './html.ts'
import type { LegalPage } from './legal.ts'

import { html, lines, paragraphs, raw, scriptJson } from './html.ts'
import { recipeJsonLd, webSource } from './jsonld.ts'
import { LEGAL_UPDATED, legalBody } from './legal.ts'
import { nutritionSection } from './nutrition-label.ts'

export interface PageContext {
  lang: Lang
  measures: MeasureChoice
  site: SiteSettings
  logo_url: string | null
  icon_version: string | null
  base: string
  source_url: string
  signed_in: boolean
  assets_version: string
  app_id: string | null
}

interface Head {
  title: string
  description?: string
  path: string
  image?: string
  extra?: Html
  front?: boolean
  canonical?: string
}

const languageLinks = (used: readonly Lang[], kept: string): Html | false =>
  used.length > 1 &&
  html`<span
    >${used.map((code, index) => html`${index > 0 && ' · '}<a href="?${kept}lang=${code}" rel="nofollow">${langNames[code]}</a>`)}</span
  >`

const footLinks = ({ lang, app_id }: PageContext): Html => {
  const links: [string, TextKey][] = [
    ...(app_id !== null ? [['/android', 'android_link'] satisfies [string, TextKey]] : []),
    ['/privacy', 'privacy_link'],
    ['/terms', 'terms_link'],
  ]

  return html`${links.map(([href, key], index) => html`${index > 0 && ' · '}<a href="${href}">${t(lang, key)}</a>`)}`
}

const appNudge = ({ lang, app_id, base, icon_version, signed_in }: PageContext, front: boolean): Html | '' =>
  app_id === null
    ? ''
    : html`<aside
        class="app-nudge"
        data-app="${app_id}"
        data-address="${base}"
        data-everywhere="${front && signed_in ? 'yes' : 'no'}"
        data-open="${t(lang, 'android_nudge_open')}"
        hidden
      >
        <img src="/icon.svg?v=${icon_version ?? '0'}" alt="" width="40" height="40" />
        <p>
          <strong>${t(lang, 'android_nudge')}</strong>
          <span>${t(lang, 'android_nudge_why')}</span>
        </p>
        <a class="get" href="/android">${t(lang, 'android_nudge_get')}</a>
        <button
          type="button"
          aria-label="${t(lang, 'android_nudge_hide')}"
          title="${t(lang, 'android_nudge_hide')}"
        >
          ×
        </button>
      </aside>`

const layout = (context: PageContext, head: Head, body: Html): string => {
  const { lang, site, base } = context
  const withLogo = head.front === true && context.logo_url !== null
  const [, search] = head.path.split('?')
  const kept = search === undefined ? '' : `${search}&`
  const title = head.title === site.site_name ? head.title : `${head.title} · ${site.site_name}`

  return html`<!doctype html>
    <html lang="${lang}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        ${head.description === undefined || head.description === '' ? '' : html`<meta name="description" content="${head.description.slice(0, 300)}" />`}
        <link rel="canonical" href="${base}${head.canonical ?? head.path}" />
        <meta property="og:title" content="${head.title}" />
        <meta property="og:site_name" content="${site.site_name}" />
        <meta property="og:url" content="${base}${head.path}" />
        ${head.image === undefined ? '' : html`<meta property="og:image" content="${head.image}" />`}
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#f7f3ea" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#1b1a17" media="(prefers-color-scheme: dark)" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/icon.svg?v=${context.icon_version ?? '0'}" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon-apple-180.png?v=${context.icon_version ?? '0'}" />
        <link rel="alternate" type="application/atom+xml" href="/feed.xml" title="${site.site_name}" />
        <link rel="stylesheet" href="/site.css?v=${context.assets_version}" />
        ${head.extra}
      </head>
      <body>
        ${appNudge(context, head.front === true)}
        <header class="${head.front === true ? 'top front' : 'top'}">
          <a class="${withLogo ? 'brand with-logo' : 'brand'}" href="/"
            >${withLogo ? html`<img class="logo" src="${context.logo_url}" alt="" width="176" height="176" />` : ''}<img
              class="icon"
              src="/icon.svg?v=${context.icon_version ?? '0'}"
              alt=""
              width="28"
              height="28"
            /><span class="brand-name">${site.site_name}</span></a
          >
          <form class="search" action="/" role="search">
            <input
              type="search"
              name="q"
              placeholder="${t(lang, 'search_placeholder')}"
              aria-label="${t(lang, 'search')}"
            />
          </form>
          <a class="quiet" href="/app/">${context.signed_in ? t(lang, 'manage') : t(lang, 'sign_in')}</a>
        </header>
        <main>${body}</main>
        <footer class="foot">
          ${languageLinks(site.langs, kept)}
          <span
            ><a href="${context.source_url}">Byggvir</a> ©<a href="https://www.linkedin.com/in/fiddur/"
              >Fredrik Liljegren</a
            >
            ${new Date().getFullYear()}
            <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU AGPL-3.0</a> ·
            ${footLinks(context)}</span
          >
        </footer>
        <script type="module" src="/assets/public.js?v=${context.assets_version}"></script>
      </body>
    </html>`.html
}

const stars = (lang: Lang, rating: number | null, count: number): Html | '' =>
  rating === null
    ? ''
    : html`<span
        class="stars"
        title="${rating.toFixed(1)} / 5 (${count} ${t(lang, 'ratings')})"
        aria-label="${t(lang, 'rating')} ${rating.toFixed(1)} / 5"
        >${'★'.repeat(Math.round(rating))}<span class="dim">${'★'.repeat(5 - Math.round(rating))}</span></span
      >`

const card = ({ lang, icon_version }: PageContext, recipe: RecipeSummary, detailed = false): Html =>
  html`<a class="card" href="/r/${recipe.slug}">
    ${
      recipe.image_id === null
        ? html`<div class="thumb empty">
            <img src="/icon.svg?v=${icon_version ?? '0'}" alt="" loading="lazy" width="96" height="96" />
          </div>`
        : html`<img
            class="thumb"
            src="/img/${recipe.image_id}-thumb.jpg"
            alt=""
            loading="lazy"
            width="480"
            height="360"
          />`
    }
    <span class="card-title">${recipe.title}</span>
    ${detailed && recipe.description !== '' ? html`<span class="card-text">${markdownText(recipe.description)}</span>` : ''}
    ${stars(lang, recipe.rating, recipe.rating_count)}
    ${recipe.is_public && !recipe.is_draft ? '' : html`<span class="badge">${recipe.is_draft ? t(lang, 'draft') : '🔒'}</span>`}
  </a>`

const chips = (prefix: string, entries: Named[]): Html | '' =>
  entries.length === 0
    ? ''
    : html`<span class="chips"
        >${entries.map((entry) => html`<a class="chip" href="${prefix}${entry.slug}">${entry.name}</a>`)}</span
      >`

export interface FrontRow {
  category: Category
  recipes: RecipeSummary[]
}

export interface Filter {
  q: string
  categories: string[]
  tags: string[]
  free_from: Allergen[]
}

export const isFiltered = ({ q, categories, tags, free_from }: Filter): boolean =>
  q !== '' || categories.length > 0 || tags.length > 0 || free_from.length > 0

const filterPath = ({ q, categories, tags, free_from }: Filter): string => {
  const search = new URLSearchParams(q === '' ? {} : { q })
  for (const slug of categories) search.append('category', slug)
  for (const slug of tags) search.append('tag', slug)
  for (const id of free_from) search.append('free_from', id)

  return search.size === 0 ? '/' : `/?${search}`
}

interface Choices {
  name: string
  label: string
  entries: { slug: string; name: string }[]
  chosen: string[]
  available: Set<string> | undefined
}

const filterChips = ({ name, label, entries, chosen, available }: Choices): Html | '' =>
  entries.length === 0
    ? ''
    : html`<div class="chips" role="group" aria-label="${label}">
        ${entries.map(({ slug, name: text }) => {
          const checked = chosen.includes(slug)
          const dead = !checked && available !== undefined && !available.has(slug)

          return html`<label class="chip ${name}"
            ><input
              type="checkbox"
              name="${name}"
              value="${slug}"
              ${checked ? raw('checked') : ''}
              ${dead ? raw('disabled') : ''}
            />${text}</label
          >`
        })}
      </div>`

const slugsOf = (found: RecipeSummary[] | null, key: 'categories' | 'tags'): Set<string> | undefined =>
  found === null ? undefined : new Set(found.flatMap((recipe) => recipe[key].map((entry) => entry.slug)))

const MAIN_FREE_FROM: readonly Allergen[] = ['gluten', 'milk', 'egg', 'nuts']

const freeFromChoices = (lang: Lang, { filter, found, free_from }: FrontContent): Html => {
  const choices = (ids: Allergen[]): Html | '' =>
    filterChips({
      name: 'free_from',
      label: t(lang, 'free_from'),
      entries: ids.map((id) => ({ slug: id, name: freeFromName(id, lang) })),
      chosen: filter.free_from,
      available: found === null ? undefined : new Set(found.flatMap((recipe) => recipe.free_from)),
    })
  const others = free_from.filter((id) => !MAIN_FREE_FROM.includes(id))

  return html`${choices(free_from.filter((id) => MAIN_FREE_FROM.includes(id)))}
  ${
    others.length === 0
      ? ''
      : html`<details
          class="more-filters"
          ${others.some((id) => filter.free_from.includes(id)) ? raw('open') : ''}
        >
          <summary>${t(lang, 'more_allergies')}</summary>
          ${choices(others)}
        </details>`
  }
  ${free_from.includes('gluten') ? html`<p class="gluten-note">${t(lang, 'gluten_note')}</p>` : ''}`
}

const filterForm = (lang: Lang, content: FrontContent): Html => {
  const { filter, found, categories, tags } = content

  return html`<form class="search wide filters" action="/" role="search" autocomplete="off">
    <input
      type="search"
      name="q"
      value="${filter.q}"
      maxlength="100"
      enterkeyhint="search"
      placeholder="${t(lang, 'search_placeholder')}"
      aria-label="${t(lang, 'search')}"
    />
    ${filterChips({
      name: 'category',
      label: t(lang, 'categories'),
      entries: categories,
      chosen: filter.categories,
      available: slugsOf(found, 'categories'),
    })}
    ${freeFromChoices(lang, content)}
    ${filterChips({
      name: 'tag',
      label: t(lang, 'tags'),
      entries: tags,
      chosen: filter.tags,
      available: slugsOf(found, 'tags'),
    })}
    <p class="filter-status" role="status" data-failed="${t(lang, 'filter_failed')}"></p>
  </form>`
}

const foundSection = (context: PageContext, found: RecipeSummary[]): Html => {
  const { lang } = context
  const count = `${found.length} ${t(lang, found.length === 1 ? 'recipe_found' : 'recipes_found')}`

  return html`<section class="row">
    <div class="row-head">
      <h2 class="count">${found.length === 0 ? t(lang, 'no_results') : count}</h2>
      <a class="quiet clear" href="/">${t(lang, 'clear_filter')}</a>
    </div>
    <div class="grid">${found.map((recipe) => card(context, recipe))}</div>
  </section>`
}

const categoryRow = (context: PageContext, { category, recipes }: FrontRow): Html =>
  html`<section class="row">
    <div class="row-head">
      <h2><a href="/c/${category.slug}">${category.name}</a></h2>
      <a
        class="quiet"
        href="/c/${category.slug}"
        aria-label="${t(context.lang, 'show_all')}: ${category.name}"
        >${t(context.lang, 'show_all')}</a
      >
    </div>
    <div class="strip">${recipes.map((recipe) => card(context, recipe))}</div>
  </section>`

const latestSection = (context: PageContext, latest: RecipeSummary[], showsAll: boolean): Html =>
  showsAll
    ? html`<section class="row">
        <h2>${t(context.lang, 'recipes')}</h2>
        <div class="grid roomy">${latest.map((recipe) => card(context, recipe, true))}</div>
      </section>`
    : html`<section class="row">
        <div class="row-head">
          <h2>${t(context.lang, 'latest')}</h2>
          <a class="quiet" href="/recipes">${t(context.lang, 'all_recipes')}</a>
        </div>
        <div class="strip">${latest.map((recipe) => card(context, recipe))}</div>
      </section>`

export interface FrontContent {
  rows: FrontRow[]
  latest: RecipeSummary[]
  shows_all: boolean
  categories: Named[]
  tags: Named[]
  free_from: Allergen[]
  filter: Filter
  found: RecipeSummary[] | null
}

export const frontPage = (context: PageContext, content: FrontContent): string => {
  const { lang, site } = context
  const { rows, latest, shows_all, filter, found } = content
  const empty = latest.length === 0
  const masthead = [
    'masthead',
    ...(context.logo_url === null ? [] : ['with-logo']),
    ...(isFiltered(filter) ? ['filtered'] : []),
  ].join(' ')

  return layout(
    context,
    {
      title: site.site_name,
      description: markdownText(site.intro),
      path: filterPath(filter),
      canonical: '/',
      front: true,
      ...(context.logo_url === null ? {} : { image: `${context.base}${context.logo_url}` }),
    },
    html`<section class="${masthead}">
        <div class="welcome">
          <h1>${empty ? site.site_name : t(lang, 'welcome')}</h1>
          ${site.intro.trim() === '' ? '' : html`<div class="intro prose">${raw(markdownHtml(site.intro))}</div>`}
        </div>
        ${empty ? html`<p class="empty-note">${t(lang, 'empty_site')}</p>` : filterForm(lang, content)}
      </section>
      <div id="results">
        ${found === null ? '' : foundSection(context, found)}
        ${found !== null || empty ? '' : latestSection(context, latest, shows_all)}
        ${found !== null || shows_all ? '' : rows.map((row) => categoryRow(context, row))}
      </div>`,
  )
}

export const listPage = (
  context: PageContext,
  {
    title,
    description,
    path,
    recipes,
  }: { title: string; description?: string; path: string; recipes: RecipeSummary[] },
): string =>
  layout(
    context,
    { title, path, ...(description === undefined ? {} : { description: markdownText(description) }) },
    html`<h1>${title}</h1>
      ${description === undefined || description === '' ? '' : html`<section class="intro prose">${raw(markdownHtml(description))}</section>`}
      ${
        recipes.length === 0
          ? html`<p class="empty-note">${t(context.lang, 'no_results')}</p>`
          : html`<div class="grid">${recipes.map((recipe) => card(context, recipe))}</div>`
      }`,
  )

const ingredientData = ({ amount, amount_max, unit, note, g_per_dl }: Ingredient): string =>
  JSON.stringify({ amount, amount_max, unit, note, g_per_dl })

const ingredientText = (context: PageContext, row: Ingredient, subRecipes: Map<string, string>): Html => {
  const { amount, note } = row
  const shown = showMeasures(row, 1, context.measures, context.lang)
  const linked = row.sub_recipe_id ?? row.made_with_recipe_id
  const sub = linked === null ? undefined : subRecipes.get(linked)
  const name = row.food ?? (amount === null ? row.text : '')

  return html`${amount === null ? '' : html`<span class="qty">${shown.quantity}</span><span class="also">${measureText.also(shown.also)}</span> `}${sub === undefined ? name : html`<a href="/r/${sub}">${name}</a>`}${note === null ? '' : html`<span class="note">${measureText.note(shown.note)}</span>`}`
}

const ingredientRow = (context: PageContext, row: Ingredient, subRecipes: Map<string, string>): Html => {
  if (row.is_header) return html`<li class="section">${row.food ?? row.text}</li>`

  return html`<li data-row="${ingredientData(row)}">${ingredientText(context, row, subRecipes)}</li>`
}

const overviewFor = (recipe: Recipe): Overview | undefined =>
  overviewOf(
    recipe.ingredients,
    recipe.steps.map((step) => ({
      summary: step.summary,
      ingredients: recipe.ingredients.flatMap((row, index) =>
        step.ingredient_ids.includes(row.id) ? [index] : [],
      ),
      builds_on: step.builds_on.map((number) => number - 1),
      starts_during: step.starts_during === null ? null : step.starts_during - 1,
      alongside: step.alongside === null ? null : step.alongside - 1,
    })),
  )

const overviewSection = (
  context: PageContext,
  recipe: Recipe,
  overview: Overview,
  subRecipes: Map<string, string>,
): Html => {
  const summary = (step: number): Html => {
    const { main, detail } = summaryParts(recipe.steps[step]?.summary ?? '')

    return html`${main}${detail === '' ? '' : html` <small>${detail}</small>`}`
  }
  const cell = ({ step, column, colspan, rowspan, tone }: OverviewCell): Html =>
    step === null
      ? html`<td class="wait" colspan="${colspan}" rowspan="${rowspan}"></td>`
      : html`<td
          class="tone-${tone}${column > 0 && rowspan > 3 ? ' tall' : ' level'}"
          colspan="${colspan}"
          rowspan="${rowspan}"
          style="--rows: ${rowspan}"
        >
          <a href="#steg-${step + 1}">${summary(step)}</a>
        </td>`

  return html`<section class="overview">
    <div class="overview-head">
      <h2>${t(context.lang, 'overview')}</h2>
      ${servingsControl(context.lang, recipe)} ${measuresControl(context, recipe)}
    </div>
    ${nutritionSection(context, recipe)}
    <div class="overview-scroll">
      <table>
        ${
          overview.before.length === 0
            ? ''
            : html`<thead>
                ${overview.before.map(
                  (step) =>
                    html`<tr>
                      <td colspan="${overview.columns + 1}">
                        <a href="#steg-${step + 1}">${summary(step)}</a>
                      </td>
                    </tr>`,
                )}
              </thead>`
        }
        <tbody>
          ${overview.rows.map((line) => {
            const row = recipe.ingredients[line.ingredient]

            return row === undefined
              ? ''
              : html`<tr class="${line.group_start ? 'group' : ''}">
                  <th scope="row" data-row="${ingredientData(row)}">
                    ${ingredientText(context, row, subRecipes)}
                  </th>
                  ${line.cells.map(cell)}
                </tr>`
          })}
        </tbody>
      </table>
    </div>
  </section>`
}

const measuresControl = ({ lang, measures, signed_in }: PageContext, recipe: Recipe): Html | '' => {
  if (!recipe.ingredients.some((row) => ['weight', 'volume'].includes(unitById(row.unit)?.kind ?? ''))) {
    return ''
  }

  const estimated = recipe.ingredients.some((row) => showMeasures(row, 1, measures, lang).estimated)

  return html`<div class="measures">
    <label
      >${t(lang, 'measures')}
      <select>
        ${measureModes.map((mode) => html`<option value="${mode}" ${mode === measures.mode ? raw('selected') : ''}>${t(lang, `measures_${mode}`)}</option>`)}
      </select></label
    >
    <label class="limit" ${measures.mode === 'over' ? '' : raw('hidden')}
      ><input
        type="number"
        min="0"
        step="5"
        inputmode="numeric"
        value="${measures.limit}"
        aria-label="${t(lang, 'measures_limit')}"
      />
      g</label
    >
    ${signed_in ? html`<a class="quiet" href="/app/foods?recipe=${recipe.id}">${t(lang, 'measures_edit')}</a>` : ''}
    <p class="estimated" ${estimated ? '' : raw('hidden')}>${t(lang, 'measures_estimated')}</p>
  </div>`
}

const shoppingButton = ({ lang, signed_in }: PageContext, recipe: Recipe): Html | '' =>
  signed_in && recipe.ingredients.some((row) => shoppingName(row) !== undefined)
    ? html`<div class="to-shopping">
        <button type="button" class="shopping-open" data-recipe="${recipe.id}" data-slug="${recipe.slug}">
          ${t(lang, 'shopping_title')}
        </button>
        <span class="shopping-news" role="status"></span>
      </div>`
    : ''

const servingsControl = (lang: Lang, recipe: Recipe): Html => {
  const base = recipe.servings ?? 1
  const label =
    recipe.servings === null ? t(lang, 'multiplier') : (recipe.servings_text ?? t(lang, 'servings'))

  return html`<div class="servings" data-base="${base}" data-lang="${lang}">
    <button type="button" data-step="-1" aria-label="${t(lang, 'fewer')}">−</button>
    <input
      type="text"
      inputmode="decimal"
      enterkeyhint="done"
      autocomplete="off"
      value="${formatServings(base, lang)}"
      aria-label="${t(lang, 'servings_amount')}, ${label}"
    />
    <output aria-live="polite"></output>
    <button type="button" data-step="1" aria-label="${t(lang, 'more')}">+</button>
    <span class="servings-label">${label}</span>
  </div>`
}

const times = (lang: Lang, recipe: Recipe): Html | '' =>
  recipe.prep_minutes === null && recipe.cook_minutes === null
    ? ''
    : html`<span class="times">
        ${recipe.prep_minutes === null ? '' : html`<span>${t(lang, 'prep_time')} ${formatMinutes(recipe.prep_minutes, lang)}</span>`}
        ${recipe.cook_minutes === null ? '' : html`<span>${t(lang, 'cook_time')} ${formatMinutes(recipe.cook_minutes, lang)}</span>`}
      </span>`

const sourceLine = (lang: Lang, recipe: Recipe): Html | '' => {
  if (recipe.source_relation === null) return ''

  const url = webSource(recipe)
  const name = recipe.source_name ?? recipe.source_url ?? ''
  const source = url === null ? name : html`<a href="${url}" rel="noopener">${name}</a>`

  return recipe.source_relation === 'copy'
    ? html`<p class="source">${t(lang, 'copied_from')} ${source}</p>`
    : html`<p class="source">${t(lang, 'adapted_from')} ${source}, ${t(lang, 'adapted_here')}</p>`
}

export const isListed = (recipe: Recipe): boolean =>
  recipe.is_public && !recipe.is_draft && recipe.source_relation !== 'copy'

const timerIcon = raw(
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5"/></svg>',
)

const stepText = (lang: Lang, recipe: Recipe, step: Step, number: number): Html => {
  let count = 0
  const timer = (label: string, seconds: number): Html => {
    count += 1

    return html`<button
      type="button"
      class="timer"
      data-timer="${step.id}.${count}"
      data-seconds="${seconds}"
      data-step="${number}"
      data-label="${label}"
      data-title="${recipe.title}"
      title="${t(lang, 'timer_start')}"
    >
      ${timerIcon}${label}<span class="timer-left"></span>
    </button>`
  }
  const text = paragraphs(
    step.text,
    (block) =>
      html`${splitTimes(block).map((part) => (part.seconds === null ? lines(part.text) : timer(part.text, part.seconds)))}`,
  )
  const extra =
    count > 0 || step.minutes === null || step.minutes === 0
      ? ''
      : html`<p>${timer(formatMinutes(step.minutes, lang), step.minutes * 60)}</p>`

  return html`${text}${extra}`
}

const stepIngredients = (
  context: PageContext,
  recipe: Recipe,
  step: Step,
  subRecipes: Map<string, string>,
): Html | '' => {
  const all = recipe.ingredients.filter((row) => !row.is_header)
  const rows = all.filter((row) => step.ingredient_ids.includes(row.id))
  if (rows.length === 0 || rows.length === all.length) return ''

  const isShared = (row: Ingredient) =>
    recipe.steps.filter((other) => other.ingredient_ids.includes(row.id)).length > 1
  const entry = (row: Ingredient): Html =>
    isShared(row)
      ? html`<span>${row.food ?? row.text}</span>`
      : html`<span data-row="${ingredientData(row)}">${ingredientText(context, row, subRecipes)}</span>`

  return html`<p class="step-ingredients">
    ${rows.map((row, index) => html`${index === 0 ? '' : ' · '}${entry(row)}`)}
  </p>`
}

const stepPictures = (lang: Lang, step: Step, number: number): Html | '' =>
  step.image_ids.length === 0
    ? ''
    : html`<div class="step-pictures">
        ${step.image_ids.map(
          (id) =>
            html`<a href="/img/${id}.jpg"
              ><img
                src="/img/${id}-thumb.jpg"
                alt="${t(lang, 'step_picture')} ${number}"
                loading="lazy"
                width="480"
                height="360"
            /></a>`,
        )}
      </div>`

const freeFromChips = (lang: Lang, recipe: Recipe): Html | '' => {
  const shown = recipe.free_from.filter((id) => MAIN_FREE_FROM.includes(id))

  return shown.length === 0
    ? ''
    : html`<span class="chips"
        >${shown.map((id) => html`<a class="chip" href="/?free_from=${id}">${freeFromName(id, lang)}</a>`)}</span
      >`
}

const allergensSection = ({ lang, signed_in }: PageContext, recipe: Recipe): Html | '' => {
  const rows = recipe.ingredients.filter((row) => !row.is_header)
  if (rows.length === 0) return ''

  const nameOf = (row: Ingredient) => row.food ?? row.text
  const unchecked = [...new Set(rows.filter((row) => !row.allergens_assessed).map(nameOf))]
  const unconfirmed = recipe.tags.filter((tag) => {
    const claim = allergenClaim(tag.name)

    return claim !== undefined && !recipe.free_from.includes(claim)
  })

  return html`<div class="allergens">
    ${
      recipe.allergens.length === 0
        ? unchecked.length > 0
          ? ''
          : html`<p>${t(lang, 'contains_none')}</p>`
        : html`<p>
              <strong>${t(lang, 'contains')}:</strong>
            </p>
            <ul>
              ${recipe.allergens.map((id) => {
                const from = [...new Set(rows.filter((row) => row.allergens.includes(id)).map(nameOf))]

                return html`<li><strong>${allergenName(id, lang)}</strong> (${from.join(', ')})</li>`
              })}
            </ul>`
    }
    ${unchecked.length === 0 ? '' : html`<p><strong>${t(lang, 'allergens_unchecked')}:</strong> ${unchecked.join(', ')}</p>`}
    ${signed_in && unconfirmed.length > 0 ? html`<p class="unconfirmed">${t(lang, 'allergens_claim')} ${unconfirmed.map((tag) => tag.name).join(', ')}</p>` : ''}
    ${recipe.allergens.includes('gluten') ? '' : html`<p class="gluten-note">${t(lang, 'gluten_note')}</p>`}
    <p class="small">
      ${t(lang, 'allergens_note')}
      ${signed_in ? html`<a href="/app/foods?recipe=${recipe.id}">${t(lang, 'allergens_edit')}</a>` : ''}
    </p>
  </div>`
}

export interface RecipeView {
  sub_recipes: Map<string, string>
  query: string
  share_url: string | null
}

const shareIcon = raw(
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
)

const shareButton = (lang: Lang, url: string, title: string, hidden: boolean): Html => {
  const label = hidden ? t(lang, 'share_hidden') : t(lang, 'share')

  return html`<span class="sharing"
    ><a
      class="share"
      href="${url}"
      data-title="${title}"
      data-copied="${t(lang, 'link_copied')}"
      title="${label}"
      aria-label="${label}"
      >${shareIcon}</a
    ><span class="share-status" role="status"></span
  ></span>`
}

const commentsSection = ({ site }: PageContext, recipe: Recipe): Html | '' =>
  site.comments_url === '' || site.comments_site === '' || !recipe.is_public || recipe.is_draft
    ? ''
    : html`<section class="comments">
        <div id="oratorium"></div>
        <script
          async
          src="${site.comments_url}/embed.js"
          data-site="${site.comments_site}"
          data-page="${recipe.id}"
        ></script>
      </section>`

export const recipePage = (
  context: PageContext,
  recipe: Recipe,
  { sub_recipes, query, share_url }: RecipeView,
): string => {
  const { lang, base, site } = context
  const hidden = !recipe.is_public || recipe.is_draft
  const overview = overviewFor(recipe)

  return layout(
    context,
    {
      title: recipe.title,
      description: markdownText(recipe.description),
      path: `/r/${recipe.slug}${query}`,
      ...(recipe.image_id === null ? {} : { image: `${base}/img/${recipe.image_id}.jpg` }),
      extra: html`<meta property="og:type" content="article" />
        ${isListed(recipe) ? '' : html`<meta name="robots" content="noindex" />`}
        <link rel="alternate" type="application/json" href="/r/${recipe.slug}.json${query}" />
        <script
          type="application/ld+json"
        >${scriptJson(recipeJsonLd(recipe, base, site.site_name, lang))}</script>`,
    },
    html`<article class="recipe">
      ${hidden ? html`<p class="banner">${recipe.is_draft ? `${t(lang, 'draft')}. ` : ''}${t(lang, context.signed_in ? 'not_public' : 'shared_with_link')}</p>` : ''}
      <div class="title-row">
        <h1>${recipe.title}</h1>
        ${share_url === null ? '' : shareButton(lang, share_url, recipe.title, hidden)}
      </div>
      ${recipe.base === null ? '' : html`<p class="variant-of">${t(lang, 'variation_of')} <a href="/r/${recipe.base.slug}">${recipe.base.title}</a></p>`}
      ${sourceLine(lang, recipe)}
      <div class="meta">
        ${stars(lang, recipe.rating, recipe.rating_count)} ${times(lang, recipe)}
        ${chips('/c/', recipe.categories)} ${freeFromChips(lang, recipe)}
        ${context.signed_in ? html`<a class="chip edit" href="/app/r/${recipe.id}">${t(lang, 'edit')}</a>` : ''}
      </div>
      ${
        recipe.image_id === null
          ? ''
          : html`<img class="hero" src="/img/${recipe.image_id}.jpg" alt="${recipe.title}" />`
      }
      ${recipe.description === '' ? '' : html`<section class="intro prose">${raw(markdownHtml(recipe.description))}</section>`}
      ${overview === undefined ? nutritionSection(context, recipe) : overviewSection(context, recipe, overview, sub_recipes)}
      <div class="columns">
        <section class="ingredients">
          <h2>${t(lang, 'ingredients')}</h2>
          ${overview === undefined ? html`${servingsControl(lang, recipe)} ${measuresControl(context, recipe)}` : ''}
          ${shoppingButton(context, recipe)}
          <ul>
            ${recipe.ingredients.map((row) => ingredientRow(context, row, sub_recipes))}
          </ul>
          ${allergensSection(context, recipe)}
        </section>
        <section class="steps">
          <h2>${t(lang, 'steps')}</h2>
          <ol>
            ${recipe.steps.map((row, index) => html`<li id="steg-${index + 1}">${stepIngredients(context, recipe, row, sub_recipes)}${stepText(lang, recipe, row, index + 1)}${stepPictures(lang, row, index + 1)}</li>`)}
          </ol>
        </section>
      </div>
      ${
        recipe.variations.length === 0
          ? ''
          : html`<section class="variations">
              <h2>${t(lang, 'variations')}</h2>
              <ul>
                ${recipe.variations.map((entry) => html`<li><a href="/r/${entry.slug}">${entry.title}</a></li>`)}
              </ul>
            </section>`
      }
      ${chips(
        '/?tag=',
        recipe.tags.filter((tag) => allergenClaim(tag.name) === undefined),
      )}
      ${commentsSection(context, recipe)}
    </article>`,
  )
}

export const legalPage = (context: PageContext, page: LegalPage, google: boolean): string => {
  const { lang, site, base, source_url } = context

  return layout(
    context,
    { title: t(lang, page), path: `/${page}` },
    html`<h1>${t(lang, page)}</h1>
      <article class="legal prose">
        <p class="updated">${t(lang, 'last_updated')} ${LEGAL_UPDATED}</p>
        ${legalBody(page, lang, { site, base, source_url, google })}
      </article>`,
  )
}

export const notFoundPage = (context: PageContext, path: string): string =>
  layout(
    context,
    { title: t(context.lang, 'not_found'), path, extra: raw('<meta name="robots" content="noindex" />') },
    html`<h1>${t(context.lang, 'not_found')}</h1>
      <p>${t(context.lang, 'not_found_text')}</p>
      <p><a href="/">${t(context.lang, 'home')}</a></p>`,
  )
