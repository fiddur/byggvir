import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { startGrotti } from './grotti-server.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')

const port = 3222
const base = `http://localhost:${port}`
const dataDir = mkdtempSync(path.join(tmpdir(), 'byggvir-tryout-'))
const shots = process.env.SHOTS ?? dataDir
const root = path.join(import.meta.dirname, '..')

const foodSource = createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1')
  const english = url.searchParams.get('sprak') === '2'
  const body = url.pathname.endsWith('/naringsvarden')
    ? [
        { euroFIRkod: 'ENERC', varde: 766, enhet: 'kcal' },
        { euroFIRkod: 'FAT', varde: 86.3, enhet: 'g' },
      ]
    : {
        _meta: { totalRecords: 2 },
        livsmedel: [
          { nummer: 29, namn: english ? 'Butter fat 80%' : 'Smör fett 80%', version: '1' },
          { nummer: 1575, namn: english ? 'Almond' : 'Sötmandel', version: '1' },
        ],
      }
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(body))
}).listen(8977, '127.0.0.1')

const grotti = startGrotti(8978)

const server = spawn('node', ['apps/backend/src/server.ts'], {
  cwd: root,
  env: {
    ...process.env,
    DATA_DIR: dataDir,
    PORT: String(port),
    PUBLIC_URL: base,
    LIVSMEDELSVERKET_URL: 'http://127.0.0.1:8977',
  },
  stdio: 'ignore',
})

const waitFor = async (check) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      if (await check()) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Timed out waiting')
}

const expect = (held, message) => {
  if (!held) throw new Error(`Tryout failed: ${message}`)
  console.info(`ok  ${message}`)
}

try {
  await waitFor(async () => (await fetch(`${base}/api/me`)).ok)
  const token = readFileSync(path.join(dataDir, 'setup-token'), 'utf8').trim()

  const browser = await chromium.launch()
  const context = await browser.newContext({ locale: 'sv-SE', viewport: { width: 1100, height: 900 } })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  await page.goto(`${base}/app/join?token=wrong`)
  await page.getByText('Länken gäller inte längre').waitFor()
  expect(true, 'a wrong setup token is refused')

  await page.goto(`${base}/app/join?token=${token}`)
  await page.getByLabel('Ditt namn').fill('Fredrik')
  expect(
    await page.getByLabel('Hämta näringsdata från Livsmedelsverket').isChecked(),
    'the first-run page offers to fetch nutrition data',
  )
  await page.getByRole('button', { name: 'Skapa passkey' }).click()
  await page.getByRole('link', { name: 'Nytt recept' }).waitFor()
  expect(true, 'the first account is created with a passkey and signed in')

  expect((await page.locator('.appnav .count').count()) === 0, 'a new account has no unread news')

  await page.getByRole('link', { name: 'Nytt recept' }).click()
  await page.getByLabel('Titel').fill('Surdegsbröd med råg')
  await page
    .getByRole('textbox', { name: 'Beskrivning' })
    .fill('Ett **saftigt** bröd som håller länge.\n\n- Gott med ost\n- Går att frysa')
  await page.screenshot({ path: path.join(shots, 'description-write.png') })
  await page.getByRole('tab', { name: 'Förhandsgranska' }).click()
  await page.locator('.markdown-preview strong', { hasText: 'saftigt' }).waitFor()
  await page.getByRole('tab', { name: 'Skriv' }).click()
  expect(true, 'the description is written as markdown and can be previewed')
  await page.getByLabel('Portioner', { exact: true }).fill('2')
  await page.getByLabel('Enhet för portioner').fill('bröd')
  await page
    .getByLabel('Ingredienser')
    .fill(
      '# Fördeg\n2 dl rågsurdeg\n3 dl vatten, ljummet\n# Bortgörning\n500 g rågmjöl, ca 8 dl, malt på nr 2\n1½ msk salt\n2 ägg',
    )
  await page
    .getByLabel('Gör så här')
    .fill('Blanda fördegen och låt stå över natten.\n\nArbeta in resten och grädda i 200 grader.')
  await page.getByPlaceholder('Ny kategori').fill('Bröd')
  await page.getByRole('button', { name: 'Lägg till' }).click()
  await page.getByLabel('Taggar').fill('surdeg, råg')
  await page.getByRole('button', { name: 'Spara' }).click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-rag`)
  expect(true, 'a recipe is saved from the editor and shown')
  await page.getByRole('link', { name: 'Redigera', exact: true }).click()
  await page.locator('label', { hasText: 'Välj bild' }).waitFor()

  const sharp = createRequire(path.join(root, 'apps/backend/package.json'))('sharp')
  const picture = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: '#b5793a' } })
    .jpeg()
    .toBuffer()
  await page
    .locator('label', { hasText: 'Välj bild' })
    .locator('input[type=file]')
    .setInputFiles({ name: 'bread.jpg', mimeType: 'image/jpeg', buffer: picture })
  await page.locator('img.preview').waitFor()
  expect(true, 'a picture is uploaded')

  await page.getByRole('button', { name: '4', exact: true }).click()
  page.once('dialog', (dialog) => void dialog.accept('Surdegsbröd med vört'))
  await page.getByRole('button', { name: 'Ny variation' }).click()
  await page.getByText('Variation av').waitFor()
  expect(
    (await page.getByLabel('Titel').inputValue()) === 'Surdegsbröd med vört',
    'a variation opens as a copy that names its base',
  )
  await page.getByLabel('Publik').check()
  await page.getByLabel('Utkast').uncheck()
  const held = Promise.withResolvers()
  await page.route('**/api/recipes/*', async (route) => {
    await held.promise
    await route.fulfill({ status: 500, json: { error: 'failed' } })
  })
  const saveButton = page.locator('button[type=submit]')
  await saveButton.click()
  await saveButton.locator('.spinner').waitFor()
  expect(
    (await saveButton.isDisabled()) && (await page.locator('form[inert]').count()) === 1,
    'the save button is off and shows a spinner while saving',
  )
  await saveButton.screenshot({ path: path.join(shots, 'saving.png') })
  held.resolve()
  await page.locator('p.error').waitFor()
  expect(
    (await saveButton.isEnabled()) &&
      (await page.locator('.spinner, form[inert]').count()) === 0 &&
      (await page.getByLabel('Titel').inputValue()) === 'Surdegsbröd med vört',
    'a failed save keeps the editor and what was written',
  )
  await page.unroute('**/api/recipes/*')
  await saveButton.click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-vort`)
  expect(true, 'an edited recipe is shown after saving')

  await page.goto(`${base}/app/new`)
  await page.setViewportSize({ width: 390, height: 844 })
  const lines = page.getByLabel('Ingredienser', { exact: false }).first()
  const hints = page.locator('.ingredient-hints')
  await lines.click()
  await lines.pressSequentially('3 dl vetmjöl, siktat')
  await page.waitForTimeout(1200)
  expect((await hints.textContent()) === '', 'nothing is said about the line being written')
  await lines.pressSequentially('\n2 tsk kardemuma\n1 dl umeboshi\n1 dl persilja\n2 dl socker')
  await hints.getByText('menade du vetemjöl?').waitFor()
  await hints.getByText('Nytt i samlingen: umeboshi').waitFor()
  await hints.getByText('Saknar vikt per dl:').click()
  await page.screenshot({ path: path.join(shots, 'hints-phone.png'), fullPage: true })
  await hints.getByRole('button', { name: 'Ändra' }).first().click()
  expect(
    (await lines.inputValue()).startsWith('3 dl vetemjöl, siktat\n2 tsk kardemuma\n'),
    'one tap corrects a misspelled ingredient in the text and leaves the rest alone',
  )
  await hints.getByRole('button', { name: 'Det är rätt' }).click()
  await hints.getByRole('button', { name: 'Det är rätt' }).waitFor({ state: 'detached' })
  expect((await lines.inputValue()).includes('kardemuma'), 'a name said to be right stays as written')
  await hints.getByLabel('persilja, gram per dl').fill('25')
  await hints.getByLabel('persilja, gram per dl').press('Enter')
  await hints.getByLabel('persilja, gram per dl').waitFor({ state: 'detached' })
  expect(true, 'a missing weight is filled in below the ingredients')
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.screenshot({ path: path.join(shots, 'hints.png') })

  await page.goto(`${base}/app/new`)
  await page.getByLabel('Titel').fill('Torrone')
  await page
    .getByLabel('Ingredienser')
    .fill('410 g honung\n250 g socker\n2 äggvita\n150 g mandel\n1 ml salt\n5 ml vaniljpulver')
  await page
    .getByLabel('Gör så här')
    .fill(
      'Värm honung och socker i 30 minuter.\n\nVispa äggvita och salt fluffigt.\n\nRör ner äggvitan lite i taget.\n\nRör ner vaniljpulver och mandel.',
    )
  const parts = page.locator('.overview-steps > li')
  await parts.nth(0).getByRole('checkbox', { name: 'honung' }).check()
  await parts.nth(1).getByText('Används i andra steg (1)').click()
  await parts.nth(1).getByRole('checkbox', { name: '410 g honung (steg 1)' }).waitFor()
  await parts.nth(0).getByRole('checkbox', { name: 'socker' }).check()
  await parts.nth(1).getByRole('checkbox', { name: 'äggvita' }).check()
  await parts.nth(1).getByRole('checkbox', { name: 'salt' }).check()
  await parts.nth(3).getByRole('checkbox', { name: 'mandel' }).check()
  await parts.nth(3).getByRole('checkbox', { name: 'vaniljpulver' }).check()
  await page.getByRole('button', { name: 'Gör en översikt' }).click()
  await parts.nth(2).getByRole('checkbox', { name: '1. Värm' }).check()
  await parts.nth(2).getByRole('checkbox', { name: '2. Vispa' }).check()
  await parts.nth(3).getByRole('checkbox', { name: '3. Rör ner' }).check()
  await parts
    .nth(1)
    .getByLabel('När börjar steget?')
    .selectOption({ label: 'Senare, medan det här pågår: 1. Värm honung och socker i 30 minuter' })
  const places = () =>
    page
      .locator('.overview tbody td')
      .evaluateAll((cells) =>
        cells.map((cell) => `${cell.textContent.trim().slice(0, 5)}${cell.colSpan}`).join(),
      )
  const later = 'Värm 2,Rör n1,Rör n1,1,Vispa1,3'
  expect((await places()) === later, 'a step can start while a longer one is still going')
  const written = page.getByLabel('Gör så här')
  await written.fill(
    (await written.inputValue()).replace('Rör ner äggvitan', 'Rosta mandel i ugnen.\n\nRör ner äggvitan'),
  )
  await parts.nth(4).getByRole('checkbox', { name: 'mandel' }).uncheck()
  await parts.nth(2).getByRole('checkbox', { name: 'mandel' }).check()
  await parts.nth(2).getByLabel('Kort text').fill('Rosta')
  await parts.nth(4).getByRole('checkbox', { name: '3. Rosta' }).check()
  await parts
    .nth(2)
    .getByLabel('När börjar steget?')
    .selectOption({ label: 'Samtidigt som: 4. Rör ner äggvitan lite i taget' })
  const beside = 'Värm 2,Rör n1,Rör n1,1,Vispa1,2,Rosta1,3'
  expect((await places()) === beside, 'a step can share a column with one further down in the text')
  await page.screenshot({ path: path.join(shots, 'torrone-editor.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: path.join(shots, 'torrone-editor-phone.png'), fullPage: true })
  await page.getByRole('button', { name: 'Spara' }).first().click()
  await page.waitForURL(`${base}/r/torrone`)
  expect((await places()) === beside, 'the recipe page shows the same places')
  await page.screenshot({ path: path.join(shots, 'torrone-phone.png'), fullPage: true })
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.screenshot({ path: path.join(shots, 'torrone.png'), fullPage: true })

  await page.goto(`${base}/app/new`)
  await page.getByLabel('Titel').fill('Pepparkakor')
  await page.getByLabel('Portioner', { exact: true }).fill('')
  await page
    .getByLabel('Ingredienser')
    .fill(
      '# Rör ihop klet\n420 g sirap, 3 dl\n400 g socker, 5 dl\n15 g kryddnejlika, mald, 2 msk\n350 g smör\n# Vispa\n3,5 dl vispgrädde\n# Blanda\n1,5 kg dinkelmjöl, siktat\n1 msk bikarbonat',
    )
  const stepPicture = process.env.STEP_PICTURE ? readFileSync(process.env.STEP_PICTURE) : undefined
  const steps = page.getByLabel('Gör så här')
  await steps.fill(
    'Rör ihop sirap, socker, kryddnejlika och smör.\n\nVispa vispgrädde.\n\nBlanda dinkelmjöl och bikarbonat.\n\nRör ihop allt.\n\nLåt vila 1 dygn, minst över natten.\n\nGrädda 200° varmluft, 3½–5 min.\n\nHistorik\n* 2015: Dubblade kryddor!',
  )
  await page.getByRole('button', { name: 'Gör en översikt' }).click()
  const spans = () =>
    page.locator('.overview tbody td').evaluateAll((cells) => cells.map((cell) => cell.rowSpan).join())
  expect((await spans()) === '4,7,7,7,1,2', 'the suggested overview puts three mixes side by side')
  const card = page.locator('.overview-steps > li').nth(3)
  await card.getByRole('checkbox', { name: '2. Vispa vispgrädde' }).uncheck()
  expect((await spans()) !== '4,7,7,7,1,2', 'the preview follows a change')
  await card.getByRole('checkbox', { name: '2. Vispa vispgrädde' }).check()
  await steps.fill((await steps.inputValue()).replace('Rör ihop allt.', 'Rör ihop allt väl.'))
  expect((await spans()) === '4,7,7,7,1,2', 'editing the text of a step keeps its place in the table')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: path.join(shots, 'overview-editor-phone.png'), fullPage: true })
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.screenshot({ path: path.join(shots, 'overview-editor.png'), fullPage: true })
  await page
    .locator('.step-pictures > li')
    .nth(3)
    .locator('input[type=file]')
    .setInputFiles(
      ['a.jpg', 'b.jpg'].map((name) => ({ name, mimeType: 'image/jpeg', buffer: stepPicture ?? picture })),
    )
  await page.locator('.step-picture').nth(1).waitFor()
  await page.locator('.step-picture').nth(1).getByRole('button', { name: 'Ta bort bild' }).click()
  await steps.fill(`Ta fram smöret.\n\n${await steps.inputValue()}`)
  expect(
    (await page.locator('.step-pictures > li').nth(4).locator('.step-picture').count()) === 1,
    'a step picture follows its step when one is added before it',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: path.join(shots, 'step-pictures-editor-phone.png'), fullPage: true })
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.getByRole('button', { name: 'Spara' }).click()
  await page.waitForURL(`${base}/r/pepparkakor`)
  expect(
    (await page.locator('#steg-5 .step-pictures img').count()) === 1 &&
      (await page.locator('.steps .step-pictures img').count()) === 1,
    'the recipe page shows the picture under its step',
  )
  expect((await spans()) === '4,7,7,7,1,2', 'the recipe page shows the same table')
  await page.getByRole('button', { name: 'Fler' }).click()
  expect(
    (await page.locator('.overview .qty').first().textContent()) === '840 g' &&
      (await page.locator('.step-ingredients .qty').first().textContent()) === '840 g' &&
      (await page.locator('.ingredients .qty').first().textContent()) === '840 g',
    'two batches scale the table, the list and the steps',
  )
  await page.getByRole('button', { name: 'Färre' }).click()
  await page.screenshot({ path: path.join(shots, 'overview.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'the table fits a phone without sideways scrolling',
  )
  await page.screenshot({ path: path.join(shots, 'overview-phone.png'), fullPage: true })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 1100, height: 900 })

  await page.clock.install()
  await page.goto(`${base}/r/pepparkakor`)
  await page.setViewportSize({ width: 390, height: 844 })
  const timed = page.getByRole('button', { name: /3½–5 min/ })
  await timed.click()
  const clock = page.locator('.timers .timer-clock')
  expect((await clock.textContent()) === '3:30', 'a time in a step starts a timer at the lower end')
  await page.getByRole('button', { name: 'Öka med 1 min' }).click()
  expect((await clock.textContent()) === '4:30', 'and a minute can be added')
  await page.getByRole('button', { name: 'Pausa' }).click()
  await page.clock.fastForward(60_000)
  await page.getByText('Pausad').waitFor()
  expect((await clock.textContent()) === '4:30', 'a paused timer stands still')
  await page.getByRole('button', { name: 'Fortsätt' }).click()
  await page.screenshot({ path: path.join(shots, 'timer-phone.png') })
  await page.goto(`${base}/app/`)
  await clock.waitFor()
  expect((await clock.textContent()).startsWith('4:'), 'the timer goes on in the app and after a page change')
  await page.clock.fastForward(300_000)
  await page.locator('.timers .ringing').waitFor()
  expect((await page.title()).startsWith('⏰'), 'the timer rings when the time is up')
  await page.screenshot({ path: path.join(shots, 'timer-done-phone.png') })
  await page.getByRole('button', { name: 'Ta bort timern' }).click()
  expect((await page.locator('.timers').count()) === 0, 'and is gone when it is removed')
  await page.setViewportSize({ width: 1100, height: 900 })

  await page.goto(`${base}/r/surdegsbrod-med-rag`)
  await page.screenshot({ path: path.join(shots, 'recipe.png'), fullPage: true })
  expect((await page.locator('.qty').nth(2).textContent()) === '500 g', 'the public page shows the amounts')
  const amount = page.getByLabel('Antal, bröd')
  await amount.click()
  await page.keyboard.type('1,3')
  expect((await page.locator('.qty').nth(2).textContent()) === '325 g', 'a typed 1,3 loaves gives 325 g')
  await page.keyboard.press('Enter')
  expect((await amount.inputValue()) === '1,3', 'and the typed number stays as written')
  await page.getByRole('button', { name: 'Färre' }).click()
  await page.getByRole('button', { name: 'Färre' }).click()
  await page.getByRole('button', { name: 'Färre' }).click()
  expect((await amount.inputValue()) === '¼', 'fewer goes from 1 to ½ and ¼')
  await amount.click()
  await page.keyboard.type('9')
  await page.keyboard.press('Escape')
  expect((await amount.inputValue()) === '¼', 'escape brings the number back')
  await amount.click()
  await page.keyboard.type('2')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Fler' }).click()
  expect((await page.locator('.qty').nth(2).textContent()) === '750 g', 'one more loaf scales 500 g to 750 g')
  expect((await page.locator('.qty').nth(3).textContent()) === '2¼ msk', 'and 1½ msk to 2¼ msk')
  expect(
    (await page.locator('.also').nth(2).textContent()) === ' (ca 12 dl)' &&
      (await page.locator('.note').nth(1).textContent()) === ', malt på nr 2',
    'the volume follows the weight and other numbers stay',
  )
  expect((await page.locator('.also').nth(1).textContent()) === ' (450 g)', '4½ dl water also shows 450 g')
  await page.screenshot({ path: path.join(shots, 'measures-both.png'), fullPage: true })
  await page.getByLabel('Mått').selectOption('Allt i vikt')
  expect((await page.locator('.qty').nth(1).textContent()) === '450 g', 'everything can be shown in weight')
  expect((await page.locator('.qty').nth(0).textContent()) === '3 dl', 'a food with no known weight stays')
  await page.getByLabel('Mått').selectOption('Vikt över en gräns')
  await page.getByLabel('Gräns i gram').fill('100')
  expect(
    (await page.locator('.qty').nth(1).textContent()) === '450 g' &&
      (await page.locator('.qty').nth(3).textContent()) === '2¼ msk',
    'or in weight only above a limit',
  )
  await page.screenshot({ path: path.join(shots, 'measures-over.png'), fullPage: true })
  const raw = await page.evaluate(() => fetch(location.href).then((response) => response.text()))
  expect(raw.includes('<span class="qty">300 g</span>'), 'the server renders the saved choice')
  await page.reload()
  expect(
    (await page.getByLabel('Gräns i gram').inputValue()) === '100',
    'the choice is remembered on the next page',
  )
  await page.getByLabel('Mått').selectOption('Vikt och volym')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('link', { name: 'Ändra vikt per dl' }).click()
  await page.getByText('Ingredienser i Surdegsbröd med råg').waitFor()
  await page.getByRole('button', { name: 'Alla (5)' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'foods-recipe-phone.png') })
  expect(
    (await page.locator('.foods .grow').allTextContents()).every((text) =>
      /^(rågsurdeg|vatten|rågmjöl|salt|ägg)/.test(text),
    ),
    'from a recipe, the weights list shows only its ingredients',
  )
  await page.getByRole('button', { name: 'Allergener ej kontrollerade (1)' }).click()
  await page.getByRole('button', { name: 'Allergener: ej kontrollerade' }).click()
  const question = page.getByRole('group', { name: 'rågsurdeg: Vad innehåller den?' })
  await question.getByRole('button', { name: 'gluten' }).click()
  await page.screenshot({ path: path.join(shots, 'allergens-foods-phone.png') })
  await question.getByRole('button', { name: 'Spara' }).click()
  await page.getByRole('button', { name: 'Allergener: gluten' }).waitFor()
  await page.getByRole('button', { name: 'Allergener ej kontrollerade (0)' }).waitFor()
  await page.getByRole('button', { name: /^Alla \(/ }).click()
  await page.getByRole('link', { name: 'Visa alla ingredienser' }).click()
  await page.getByText('Ingredienser i Surdegsbröd med råg').waitFor({ state: 'detached' })
  await page.getByLabel('sirap, gram per dl').waitFor()
  await page.getByRole('button', { name: /^Utan vikt/ }).click()
  const starter = page.getByLabel('rågsurdeg, gram per dl')
  await starter.fill('0')
  await starter.press('Enter')
  await page.getByText('Skriv ett tal mellan 1 och 2500').waitFor()
  await starter.fill('90,5')
  await starter.press('Enter')
  await page.getByLabel('Sparat').waitFor()
  await page.getByText('eget värde').waitFor()
  await page.getByRole('button', { name: /^Egna \(1\)/ }).waitFor()
  await page.screenshot({ path: path.join(shots, 'foods-missing-phone.png') })
  await page.getByRole('button', { name: /^Alla/ }).click()
  const salt = page.getByLabel('salt, gram per dl', { exact: true })
  expect((await salt.inputValue()) === '122', 'the list shows built-in weights')
  await salt.fill('130')
  await salt.press('Enter')
  await page.getByRole('button', { name: /^Egna \(2\)/ }).waitFor()
  await page.screenshot({ path: path.join(shots, 'foods-phone.png') })
  await page.locator('li', { has: salt }).getByRole('button', { name: 'Återställ' }).click()
  await page.getByRole('button', { name: /^Egna \(1\)/ }).waitFor()
  expect((await salt.inputValue()) === '122', 'and a changed one can be reset')
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'the list fits a phone',
  )
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.screenshot({ path: path.join(shots, 'foods.png') })
  await page.goto(`${base}/r/surdegsbrod-med-rag`)
  expect(
    (await page.locator('.also').nth(0).textContent()) === ' (181 g)',
    'a weight set in the list is used in the recipe',
  )
  expect(
    (await page.locator('.allergens li').allTextContents()).some((text) =>
      text.startsWith('gluten (rågsurdeg'),
    ),
    'the recipe says what contains gluten',
  )
  expect(
    (await page.locator('.meta .chip').allTextContents()).includes('Mjölkproteinfritt') &&
      !(await page.locator('.meta .chip').allTextContents()).includes('Glutenfritt'),
    'and is labelled only with what it is free from',
  )
  await page.locator('.allergens').scrollIntoViewIfNeeded()
  await page.screenshot({ path: path.join(shots, 'allergens-recipe.png') })
  await page.screenshot({ path: path.join(shots, 'foods-recipe.png'), fullPage: true })
  expect(
    (await page.getByRole('link', { name: 'Surdegsbröd med vört' }).count()) === 1,
    'the base page lists its variation',
  )

  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const hidden = await page.evaluate(async () => {
    const response = await fetch('/api/recipes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Mormors hemliga kaka',
        ingredients: [{ text: '3 dl socker' }, { text: '240 g mandelmjöl (3½ dl)' }],
        steps: [{ text: 'Blanda och grädda.' }],
      }),
    })

    return response.json()
  })
  await page.goto(`${base}/r/${hidden.slug}`)
  await page.getByRole('link', { name: 'Dela' }).click()
  await page.getByText('Länken är kopierad').waitFor()
  await page.screenshot({ path: path.join(shots, 'share.png') })
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const guest = await browser.newContext({ locale: 'sv-SE', viewport: { width: 390, height: 700 } })
  const visitor = await guest.newPage()
  expect(
    (await visitor.goto(`${base}/r/${hidden.slug}`)).status() === 404,
    'a visitor cannot open a private recipe',
  )
  await visitor.goto(link)
  await visitor.getByRole('heading', { name: 'Mormors hemliga kaka' }).waitFor()
  await visitor.getByRole('link', { name: 'English' }).click()
  await visitor.getByText('you were given the link').waitFor()
  await visitor.screenshot({ path: path.join(shots, 'share-visitor.png') })
  expect(true, 'but can with the copied share link, in either language')
  await guest.close()
  await page.goto(`${base}/app/r/${hidden.id}`)
  await page.getByText('brukar vara 3½ dl ≈ 158 g').waitFor()
  await page.screenshot({ path: path.join(shots, 'measures-conflict.png') })
  expect(true, 'the editor points out a weight and volume that do not match')
  await page.evaluate((id) => fetch(`/api/recipes/${id}`, { method: 'DELETE' }), hidden.id)
  await page.goto(`${base}/r/surdegsbrod-med-rag`)

  const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
  expect(
    ld['@type'] === 'Recipe' && ld.recipeIngredient.length === 5 && ld.recipeInstructions.length === 2,
    'the page carries schema.org Recipe data',
  )
  expect(ld.aggregateRating?.ratingValue === 4, 'the rating is in the structured data')

  await page.goto(`${base}/`)
  await page.screenshot({ path: path.join(shots, 'front.png'), fullPage: true })
  expect(
    (await page.locator('.masthead .chip').first().textContent()).trim() === 'Bröd',
    'the welcome page offers the category as a filter',
  )
  const count = page.locator('#results .count')
  await page.locator('.masthead .chip', { hasText: 'surdeg' }).click()
  await count.filter({ hasText: '2 recept' }).waitFor()
  expect(page.url() === `${base}/?tag=surdeg`, 'pressing a tag filters in place and keeps it in the address')
  await page.getByRole('searchbox').last().pressSequentially('vört', { delay: 30 })
  await count.filter({ hasText: '1 recept' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'front-filter.png') })
  await page.locator('#results .card').click()
  await page.waitForURL(/\/r\//)
  await page.goBack()
  await count.filter({ hasText: '1 recept' }).waitFor()
  expect(
    (await page.getByRole('searchbox').last().inputValue()) === 'vört' &&
      (await page.getByRole('checkbox', { name: 'surdeg' }).isChecked()),
    'going back from a recipe keeps the filter',
  )
  await page.getByRole('searchbox').last().fill('finns inte')
  await count.filter({ hasText: 'Inga recept' }).waitFor()
  await page.getByRole('link', { name: 'Rensa' }).click()
  await count.waitFor({ state: 'detached' })
  expect(page.url() === `${base}/`, 'clearing shows the whole front page again')

  await context.clearCookies()
  const anonymous = await context.newPage()
  await anonymous.emulateMedia({ colorScheme: 'dark' })
  await anonymous.goto(`${base}/r/surdegsbrod-med-rag`)
  await anonymous.screenshot({ path: path.join(shots, 'recipe-dark.png'), fullPage: true })
  expect(
    (await anonymous.getByRole('link', { name: 'Redigera' }).count()) === 0,
    'a visitor sees no edit link',
  )
  expect(
    (await fetch(`${base}/r/surdegsbrod-med-rag.json`).then((r) => r.json())).ingredients[1].unit === 'dl',
    'the .json address gives structured rows',
  )

  await page.goto(`${base}/app/`)
  await page.getByRole('button', { name: 'Logga in med passkey' }).click()
  await page.getByRole('link', { name: 'Nytt recept' }).waitFor()
  expect(true, 'signing in again with the passkey works')
  await page.screenshot({ path: path.join(shots, 'app.png'), fullPage: true })
  await page
    .locator('.list')
    .getByRole('link', { name: /^Surdegsbröd med råg/ })
    .click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-rag`)
  await page.getByRole('heading', { name: 'Surdegsbröd med råg' }).waitFor()
  expect((await page.locator('textarea').count()) === 0, 'a recipe in the app list opens for reading')
  await page.screenshot({ path: path.join(shots, 'read.png') })
  await page.getByRole('link', { name: 'Redigera', exact: true }).click()
  await page.getByLabel('Titel').waitFor()
  await page.getByRole('link', { name: 'Visa', exact: true }).click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-rag`)
  expect(true, 'the editor is one click away, and leads back to the reading page')
  await page.goto(`${base}/app/`)
  await page.locator('.list li').first().waitFor()
  expect((await page.locator('.list a[href^="/app/r/"]').count()) === 0, 'the list has no edit links')
  await page.setViewportSize({ width: 390, height: 800 })
  await page.screenshot({ path: path.join(shots, 'app-phone.png') })
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.goto(`${base}/r/surdegsbrod-med-rag`)
  await page.getByRole('link', { name: 'Redigera', exact: true }).click()
  await page.getByLabel('Titel').waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(shots, 'editor.png'), fullPage: true })

  expect((await page.getByLabel('Receptet är').count()) === 0, 'a recipe without a source has no copy choice')
  await page.getByLabel('Källa', { exact: true }).fill('Brödbloggen')
  await page.getByLabel('Källans länk').fill('https://example.org/surdeg')
  await page.getByLabel('Receptet är').waitFor()
  await page.screenshot({ path: path.join(shots, 'source-editor.png'), fullPage: true })
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-rag`)
  await page.getByText('Kopierat från Brödbloggen').waitFor()
  await page.screenshot({ path: path.join(shots, 'source-copy.png') })
  expect(
    (await page.locator('meta[name="robots"][content="noindex"]').count()) === 1,
    'a copy asks search engines to leave it out',
  )
  await page.getByRole('link', { name: 'Redigera', exact: true }).click()
  await page.getByLabel('Receptet är').selectOption('adapted')
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.waitForURL(`${base}/r/surdegsbrod-med-rag`)
  await page.getByText('Ursprungligen från Brödbloggen, men ändrat här').waitFor()
  await page.screenshot({ path: path.join(shots, 'source-adapted.png') })
  expect(
    (await page.locator('meta[name="robots"]').count()) === 0,
    'an altered recipe credits its origin and can be listed',
  )

  const { DatabaseSync } = await import('node:sqlite')
  const file = new DatabaseSync(path.join(dataDir, 'byggvir.sqlite'))
  file.exec('update account set changelog_seen_id = changelog_seen_id - 2')
  file.close()
  await page.goto(`${base}/app/`)
  await page.getByRole('img', { name: '2 olästa' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'changelog-counter.png') })
  await page.getByRole('link', { name: 'Nyheter' }).click()
  await page.locator('.appnav .count').waitFor({ state: 'detached' })
  expect((await page.locator('.news article.new').count()) === 2, 'unread news is counted, then highlighted')
  await page.screenshot({ path: path.join(shots, 'changelog.png') })
  await page.setViewportSize({ width: 390, height: 800 })
  await page.screenshot({ path: path.join(shots, 'changelog-phone.png') })
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.reload()
  await page.locator('.news article').first().waitFor()
  expect(
    (await page.locator('.news article.new, .appnav .count').count()) === 0,
    'news that has been read stays read',
  )

  const logo = process.env.LOGO
  if (logo !== undefined) {
    await page.goto(`${base}/app/settings`)
    await page.locator('label', { hasText: 'Välj logotyp' }).locator('input').setInputFiles(logo)
    await page.locator('img[src^="/logo.png"]').waitFor()
    await page.goto(`${base}/`)
    await page.locator('img.logo').waitFor()
    expect(true, 'an uploaded logo is shown on the front page')
    await page.setViewportSize({ width: 390, height: 500 })
    const logoWidth = () => page.locator('img.logo').evaluate((node) => node.getBoundingClientRect().width)
    const before = await logoWidth()
    await page.evaluate(() => window.scrollTo(0, 5000))
    await page.locator('.top.searchable').waitFor()
    expect(
      before > 100 && (await logoWidth()) < 40,
      'scrolling shrinks the logo into the header and brings up the search field',
    )
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.setViewportSize({ width: 1100, height: 900 })
    await page.screenshot({ path: path.join(shots, 'front-logo.png'), fullPage: true })
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.screenshot({ path: path.join(shots, 'front-logo-dark.png'), fullPage: true })
    await page.emulateMedia({ colorScheme: 'light' })
  }

  const icon = process.env.ICON
  if (icon !== undefined) {
    await page.goto(`${base}/app/settings`)
    await page.locator('label', { hasText: 'Välj ikon' }).locator('input').setInputFiles(icon)
    await page.locator('img[src^="/icon-192.png"]').waitFor()
    const svg = await fetch(`${base}/icon.svg`).then((r) => r.text())
    expect(svg.includes('data:image/png;base64,'), 'an uploaded icon replaces the favicon')
    await page.goto(`${base}/`)
    await page.screenshot({ path: path.join(shots, 'front-icon.png') })
    await page.setContent(
      `<body style="background:#222"><img src="${base}/icon-maskable-512.png" width="256" style="border-radius:50%"> <img src="${base}/icon-apple-180.png" width="256" style="border-radius:22%">`,
      { waitUntil: 'load' },
    )
    await page.screenshot({ path: path.join(shots, 'app-icons.png') })
  }

  const challenged = await fetch(`${base}/mcp`, { method: 'POST', body: '{}' })
  expect(
    challenged.status === 401 &&
      (challenged.headers.get('www-authenticate') ?? '').includes('resource_metadata'),
    'an assistant without a token is told where to sign in',
  )
  const meta = await fetch(`${base}/.well-known/oauth-authorization-server`).then((r) => r.json())
  const client = await fetch(meta.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Provassistent', redirect_uris: ['http://127.0.0.1:8976/callback'] }),
  }).then((r) => r.json())
  const { createHash, randomBytes } = await import('node:crypto')
  const verifier = randomBytes(40).toString('base64url')
  const authorize = new URL(meta.authorization_endpoint)
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: client.client_id,
    redirect_uri: 'http://127.0.0.1:8976/callback',
    state: 's1',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${base}/mcp`,
  }).toString()

  let returned
  const listener = createServer((request, response) => {
    returned = new URL(request.url, 'http://127.0.0.1:8976')
    response.end('done')
  }).listen(8976, '127.0.0.1')
  await context.clearCookies()
  await page.goto(authorize.toString())
  await page.getByRole('button', { name: 'Logga in med passkey' }).click()
  await page.getByRole('button', { name: 'Tillåt' }).waitFor()
  expect(
    (await page.locator('main').textContent()).includes('Provassistent'),
    'after passkey sign-in the consent page names the assistant',
  )
  await page.screenshot({ path: path.join(shots, 'consent.png'), fullPage: true })
  await page.getByRole('button', { name: 'Tillåt' }).click()
  await waitFor(() => returned !== undefined)
  expect(
    returned.searchParams.get('state') === 's1' && returned.searchParams.get('iss') === base,
    'approval returns to the assistant',
  )

  const tokens = await fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: returned.searchParams.get('code'),
      client_id: client.client_id,
      code_verifier: verifier,
      redirect_uri: 'http://127.0.0.1:8976/callback',
    }),
  }).then((r) => r.json())
  const called = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${tokens.access_token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'create_recipe',
        arguments: { title: 'Från assistenten', ingredients: [{ text: '1 dl korn' }] },
      },
    }),
  }).then((r) => r.text())
  expect(called.includes('fran-assistenten'), 'the assistant can create a recipe with its token')

  authorize.searchParams.set('scope', 'recipes:read')
  await page.goto(authorize.toString())
  await page.getByText('men inte skapa eller ändra något').waitFor()
  await page.screenshot({ path: path.join(shots, 'consent-read-only.png'), fullPage: true })
  returned = undefined
  await page.getByRole('button', { name: 'Tillåt' }).click()
  await waitFor(() => returned !== undefined)
  const readerTokens = await fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: returned.searchParams.get('code'),
      client_id: client.client_id,
      code_verifier: verifier,
    }),
  }).then((r) => r.json())
  const asReader = (method) =>
    fetch(`${base}/api/recipes`, {
      method,
      headers: { authorization: `Bearer ${readerTokens.access_token}`, 'content-type': 'application/json' },
      ...(method === 'POST' ? { body: JSON.stringify({ title: 'Nej' }) } : {}),
    })
  expect(
    (await asReader('GET')).status === 200 && (await asReader('POST')).status === 401,
    'an app with read-only access can search but not create',
  )

  await page.goto(`${base}/app/settings`)
  await page.getByText('Provassistent').first().waitFor()
  await page.getByText('Bara läsa').waitFor()
  await page.screenshot({ path: path.join(shots, 'connected-apps.png'), fullPage: true })
  expect(true, 'the assistant is listed under connected apps')
  await page.getByText('2 livsmedel, hämtade').waitFor()
  expect(true, 'the nutrition data ticked at first run has been fetched')
  const butter = await fetch(`${base}/api/nutrition/foods?q=sm%C3%B6r`, {
    headers: { cookie: (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join('; ') },
  }).then((r) => r.json())
  expect(butter.foods[0]?.energy_kcal === 766, 'the local copy can be searched')
  await page
    .locator('.panel', { hasText: 'Näringsdata' })
    .screenshot({ path: path.join(shots, 'nutrition-data.png') })
  await page.screenshot({ path: path.join(shots, 'settings.png'), fullPage: true })

  await page.getByRole('link', { name: 'Gå igenom dem' }).click()
  await page.getByRole('button', { name: /Utan näringsvärde/ }).waitFor()
  const unlinked = page.locator('.foods > li')
  await unlinked.filter({ hasText: 'socker' }).first().waitFor()
  expect(
    (await unlinked.filter({ hasText: /^mandel/ }).count()) === 0,
    'an everyday name is linked to its Livsmedelsverket food by itself',
  )
  const sugar = unlinked.filter({ hasText: /^socker/ }).first()
  await sugar.getByRole('button', { name: /Näringsvärde: saknas/ }).click()
  await sugar.getByLabel('Sök hos Livsmedelsverket').fill('smör')
  await sugar
    .locator('.hits li', { hasText: 'Smör fett 80%' })
    .getByRole('button', { name: 'Använd' })
    .click()
  await sugar.getByText('Nu: Smör fett 80% · 766 kcal').waitFor()
  expect(true, 'an ingredient can be linked to a food from the local copy')
  await sugar.getByLabel('Energi, kcal').fill('400')
  await sugar.getByRole('button', { name: 'Spara' }).click()
  await sugar.getByText('Nu: Smör fett 80% · 400 kcal').waitFor()
  expect(true, 'own values win over the linked food')
  await page.screenshot({ path: path.join(shots, 'ingredient-source.png'), fullPage: true })
  await sugar.getByLabel('Eller bygg på en annan ingrediens').selectOption({ label: 'mandel' })
  await sugar.getByRole('button', { name: 'Välj' }).first().click()
  await sugar.getByText('Nu: bygger på mandel · 400 kcal').waitFor()
  expect(true, 'an ingredient can build on another ingredient')
  await page.goto(`${base}/r/torrone`)
  await page.getByText('Näringsvärdet visas inte för besökare ännu.').waitFor()
  await page.getByText(/Saknar näringsvärde: .*honung/).waitFor()
  expect(true, 'an editor sees why a recipe has no nutrition facts yet')
  await page.goto(`${base}/app/new`)
  await page.getByLabel('Ingredienser').first().fill('100 g mandel\n2 kumquat\n50 g saltat smör')
  const nutritionHints = page.locator('.ingredient-hints')
  await nutritionHints.getByText('Näringsvärde saknas:').click()
  await nutritionHints
    .locator('li', { hasText: 'saltat smör' })
    .getByRole('button', { name: 'Använd' })
    .click()
  await nutritionHints
    .locator('li', { hasText: 'kumquat' })
    .first()
    .getByRole('button', { name: 'Räknas inte' })
    .click()
  await nutritionHints.getByText(/Näringsvärde: kan räknas ut, \d+ kcal per portion\./).waitFor()
  expect(true, 'the editor warns about missing nutrition values and links them in one tap')
  await page.screenshot({ path: path.join(shots, 'editor-nutrition.png'), fullPage: true })
  await page.getByLabel('Ingredienser').first().fill('100 g mandel\n1 sats torrone')
  await page.getByLabel('Ingredienser').first().blur()
  await nutritionHints.getByText('Näringsvärde saknas:').click()
  await nutritionHints.getByRole('button', { name: 'Görs med receptet Torrone' }).click()
  await nutritionHints.getByText(/receptet saknar värden för .*honung/).waitFor()
  expect(true, 'an ingredient named like a recipe can be made with that recipe')
  await page.screenshot({ path: path.join(shots, 'editor-recipe-ingredient.png'), fullPage: true })
  await page.goto(`${base}/app/settings`)
  await page.getByRole('checkbox', { name: 'English' }).waitFor()

  const english = await browser.newContext({ locale: 'en-GB', viewport: { width: 1100, height: 900 } })
  const reader = await english.newPage()
  const langOfFront = async () => {
    await reader.goto(`${base}/`)

    return reader.locator('html').getAttribute('lang')
  }
  const saveSettings = async () => {
    await page.getByRole('button', { name: 'Spara' }).first().click()
    await page.getByText('Sparat').waitFor()
  }
  expect((await langOfFront()) === 'en', 'an English browser gets English when both languages are used')
  await page.getByRole('checkbox', { name: 'English' }).uncheck()
  await saveSettings()
  expect(
    (await langOfFront()) === 'sv' && (await reader.getByRole('link', { name: 'English' }).count()) === 0,
    'and Swedish, with nothing to switch to, when only Swedish is used',
  )
  await reader.goto(`${base}/app/`)
  await reader.getByRole('button', { name: 'Logga in' }).first().waitFor()
  await page.screenshot({ path: path.join(shots, 'languages.png') })
  await page.getByRole('checkbox', { name: 'English' }).check()
  await saveSettings()
  await english.close()

  const introBox = page
    .getByLabel('Introduktion på startsidan', { exact: true })
    .and(page.locator('textarea'))
  await introBox.fill('# Välkommen till vårt kök\n\nHär samlar vi recept från gården.\n\nDet goda brödet')
  await introBox.evaluate((node) => node.setSelectionRange(node.value.length - 15, node.value.length - 7))
  await page.getByRole('button', { name: 'Fetstil' }).click()
  await introBox.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length))
  await page
    .locator('.markdown-tools input[type=file]')
    .setInputFiles(
      ['a', 'b'].map((name) => ({ name: `${name}.jpg`, mimeType: 'image/jpeg', buffer: picture })),
    )
  await page.waitForFunction(() =>
    /(!\[\]\(\/img\/\w+\.jpg\)\s*){2}$/.test(document.querySelector('textarea').value),
  )
  await page.keyboard.type('Nybakat')
  await page.screenshot({ path: path.join(shots, 'intro-write.png') })
  await page.getByRole('tab', { name: 'Förhandsgranska' }).click()
  await page.locator('.markdown-preview img[alt="Nybakat"]').waitFor()
  expect(
    (await page.locator('.markdown-preview h2').textContent()) === 'Välkommen till vårt kök',
    'the introduction is written as markdown with pictures and can be previewed',
  )
  await page.screenshot({ path: path.join(shots, 'intro-preview.png') })
  const siteForm = page.locator('form', { hasText: 'Introduktion på startsidan' })
  await siteForm.getByRole('button', { name: 'Spara', exact: true }).click()
  await siteForm.getByText('Sparat', { exact: true }).waitFor()
  const front = await context.newPage()
  await front.goto(`${base}/`)
  await front.locator('.masthead img[alt="Nybakat"]').waitFor()
  expect((await front.locator('.masthead .intro strong').count()) === 1, 'and shows on the front page')
  await front.screenshot({ path: path.join(shots, 'intro-front.png') })
  await front.setViewportSize({ width: 390, height: 800 })
  await front.screenshot({ path: path.join(shots, 'intro-front-phone.png') })
  await front.close()

  await page.getByLabel('E-postadress för frågor').fill('ada@example.org')
  await page.getByLabel('Namn', { exact: true }).fill('Ada Lovelace')
  await page.getByRole('button', { name: 'Spara', exact: true }).first().click()
  await page.getByText('Sparat', { exact: true }).waitFor()
  await page.reload()
  await page.getByLabel('E-postadress för frågor').waitFor()
  expect(
    (await page.getByLabel('E-postadress för frågor').inputValue()) === 'ada@example.org',
    'an administrator still sees the saved contact address',
  )
  const legal = await page.context().newPage()
  await legal.goto(base)
  await legal.locator('.foot').getByRole('link', { name: 'Integritet' }).click()
  await legal.getByText('Sajten drivs av Ada Lovelace').waitFor()
  expect(!(await legal.content()).includes('ada@example.org'), 'the contact address is not in the page')
  await legal.getByRole('button', { name: 'visa e-postadressen' }).click()
  expect(
    (await legal.getByRole('link', { name: 'ada@example.org' }).getAttribute('href')) ===
      'mailto:ada@example.org',
    'and shows when a visitor clicks',
  )
  await legal.screenshot({ path: path.join(shots, 'privacy.png'), fullPage: true })
  await legal.locator('.foot').getByRole('link', { name: 'Villkor' }).click()
  await legal.getByRole('heading', { name: 'Användarvillkor' }).waitFor()
  await legal.setViewportSize({ width: 390, height: 800 })
  await legal.screenshot({ path: path.join(shots, 'terms-phone.png'), fullPage: true })
  expect(true, 'the footer leads to the privacy policy and terms, with who runs the site')
  await legal.close()

  await page.getByText(`${base}/api/auth/google/callback`).waitFor()
  expect(
    (await page.getByRole('link', { name: 'Koppla Google' }).count()) === 0,
    'Google sign-in is off until it is set up',
  )
  const googleForm = page.locator('form', { hasText: 'Google-inloggning' })
  await googleForm.getByLabel('Klient-id').fill('GOCSPX-wrong-field')
  await googleForm.getByLabel('Klienthemlighet').fill('GOCSPX-tryout')
  await googleForm.getByRole('button', { name: 'Spara' }).click()
  await googleForm.getByText('ska sluta med .apps.googleusercontent.com').waitFor()
  await googleForm.getByLabel('Klient-id').fill('123-abc.apps.googleusercontent.com')
  await googleForm.getByRole('button', { name: 'Spara' }).click()
  await googleForm.getByText('Sparat', { exact: true }).waitFor()
  await page.getByRole('link', { name: 'Koppla Google' }).waitFor()
  await page.reload()
  await googleForm.getByPlaceholder('Sparad. Lämna tomt').waitFor()
  expect(
    (await googleForm.getByLabel('Klienthemlighet').inputValue()) === '' &&
      !(await page.content()).includes('GOCSPX-tryout'),
    'an administrator turns it on in Settings, and the secret is not shown again',
  )
  await page.screenshot({ path: path.join(shots, 'google-settings.png'), fullPage: true })
  const toGoogle = await fetch(`${base}/api/auth/google/start`, { redirect: 'manual' })
  expect(
    new URL(toGoogle.headers.get('location')).searchParams.get('client_id') ===
      '123-abc.apps.googleusercontent.com',
    'sign-in goes to Google with the saved client, without a restart',
  )
  await googleForm.getByRole('button', { name: 'Ta bort' }).click()
  await page.getByRole('link', { name: 'Koppla Google' }).waitFor({ state: 'detached' })
  expect(true, 'and it can be turned off again')

  const grottiSite = page.locator('form', { has: page.getByLabel('Grotti-serverns adress') })
  await grottiSite.getByLabel('Grotti-serverns adress').fill(grotti.address)
  await grottiSite.getByRole('button', { name: 'Spara' }).click()
  const grottiPanel = page.locator('#grotti')
  await page.waitForFunction(
    (address) => document.querySelector('#grotti input')?.value === address,
    grotti.address,
  )
  expect(true, "the administrator's Grotti address is suggested to those who connect their own")
  await grottiPanel.getByLabel('Adressen till din Grotti').fill('http://127.0.0.1:8977')
  await grottiPanel.getByRole('button', { name: 'Anslut' }).click()
  await grottiPanel.getByText('Adressen måste börja med https').waitFor()
  expect(true, 'any other address on the local network is refused')
  await grottiPanel.getByLabel('Adressen till din Grotti').fill(grotti.address)
  await grottiPanel.screenshot({ path: path.join(shots, 'grotti-connect.png') })
  await grottiPanel.getByRole('button', { name: 'Anslut' }).click()
  await page.getByRole('link', { name: 'Tillåt' }).click()
  await grottiPanel.getByText('Nu är din Grotti ansluten.').waitFor()
  await grottiPanel.getByText('Ansluten till localhost:8978 som Elin Ek').waitFor()
  expect(!page.url().includes('?'), 'a Grotti account is connected by approving there')
  await grottiPanel.screenshot({ path: path.join(shots, 'grotti-connected.png') })
  await grottiPanel.getByRole('button', { name: 'Koppla från' }).click()
  await grottiPanel.getByLabel('Adressen till din Grotti').waitFor()
  await waitFor(() => grotti.refresh.size === 0)
  expect(true, 'and disconnecting also withdraws the keys in Grotti')

  await page.evaluate(
    async (ingredients) => {
      await fetch('/api/recipes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Mandelscones', servings: 4, is_public: true, ingredients }),
      })
    },
    ['# Deg', '3½ dl mandelmjöl', '2 ägg', '2 msk smör', '1 dl mjölk', 'salt'].map((text) => ({ text })),
  )
  grotti.lists.push({ id: 'presenter', name: 'Presenter', household_id: null })
  grotti.pantry.set('mandelmjöl', { thing_id: 't1', amount: 2.5, unit: 'dl', place: 'Skafferiet' })
  grotti.pantry.set('ägg', { thing_id: 't2', amount: 8, unit: null, place: 'Kylen' })
  grotti.pantry.set('smör', { thing_id: 't3', amount: 250, unit: 'g' })
  grotti.pantry.set('salt', { thing_id: 't4', amount: null, unit: null, is_always: true })
  const asVisitor = await fetch(`${base}/r/mandelscones`).then((answer) => answer.text())
  expect(!asVisitor.includes('shopping-open'), 'visitors see no shopping list button')

  await page.goto(`${base}/r/mandelscones`)
  await page.getByRole('button', { name: 'Lägg på inköpslista' }).click()
  await grottiPanel.getByRole('link', { name: 'Till receptet' }).waitFor()
  await grottiPanel.getByRole('button', { name: 'Anslut' }).click()
  await page.getByRole('link', { name: 'Tillåt' }).click()
  const shopping = page.getByRole('dialog', { name: 'Lägg på inköpslista' })
  await shopping.getByText('1 dl fattas, 2½ dl hemma (Skafferiet)').waitFor()
  expect(
    page.url() === `${base}/r/mandelscones`,
    'the shopping list button leads by way of Settings back to the recipe, and compares',
  )
  const ticked = () => shopping.getByRole('checkbox', { checked: true }).count()
  expect((await ticked()) === 2, 'what is missing or short at home is ticked')
  await shopping.getByRole('button', { name: 'Lägg 2 saker på listan' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'shopping.png') })
  await shopping.getByLabel('Lista').selectOption({ label: 'Presenter' })
  await shopping.getByText('hör inte till något hushåll').waitFor()
  await shopping.getByRole('button', { name: 'Lägg 5 saker på listan' }).waitFor()
  expect(true, 'a list outside a household takes everything')
  await page.keyboard.press('Escape')
  await shopping.waitFor({ state: 'detached' })

  await page.locator('.servings input').fill('2,5')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Lägg på inköpslista' }).click()
  await shopping.getByRole('button', { name: 'Lägg 1 sak på listan' }).waitFor()
  expect(true, 'the typed number of servings decides what is short')
  await shopping.getByRole('checkbox', { name: /ägg/ }).check()
  await page.setViewportSize({ width: 390, height: 700 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: path.join(shots, 'shopping-phone.png') })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 1100, height: 900 })
  grotti.held.loses_answer = true
  await shopping.getByRole('button', { name: 'Lägg 2 saker på listan' }).click()
  await shopping.getByText('Det gick inte att få svar från Grotti').waitFor()
  expect((await ticked()) === 2, 'a lost answer keeps what was ticked and never says that it is done')
  await page.screenshot({ path: path.join(shots, 'shopping-lost.png') })
  grotti.held.loses_answer = false
  await shopping.getByRole('button', { name: 'Lägg 2 saker på listan' }).click()
  await shopping.getByText('Klart, 2 saker finns på Veckohandling.').waitFor()
  const bought = grotti.on_lists.get('vecka') ?? []
  expect(
    bought.map((one) => `${one.name} ${one.amount}`).join() === 'ägg 1.25,mjölk 0.625' &&
      bought.every(({ recipe_name }) => recipe_name === 'Mandelscones'),
    'trying again puts everything on the list once, with the name of the recipe',
  )
  await page.screenshot({ path: path.join(shots, 'shopping-done.png') })
  await page.keyboard.press('Escape')
  grotti.forget()
  await page.getByRole('button', { name: 'Lägg på inköpslista' }).click()
  await grottiPanel.getByText('Grotti släpper inte längre in Byggvir').waitFor()
  await grottiPanel.getByRole('button', { name: 'Anslut igen' }).waitFor()
  expect(true, 'when Byggvir was removed in Grotti the button leads to connecting again')

  await page.getByRole('button', { name: 'Skapa länk och QR-kod' }).click()
  await page.getByRole('img', { name: 'QR-kod med inloggningslänken' }).waitFor()
  await page.screenshot({ path: path.join(shots, 'device-link.png'), fullPage: true })
  const deviceLink = await page.locator('code.copy', { hasText: '/app/link#' }).textContent()
  const samePlace = await context.newPage()
  await samePlace.goto(deviceLink)
  await samePlace.getByText('Du är redan inloggad här').waitFor()
  await samePlace.close()

  const phone = await browser.newContext({
    locale: 'sv-SE',
    viewport: { width: 390, height: 700 },
    deviceScaleFactor: 2,
  })
  const handset = await phone.newPage()
  const phoneCdp = await phone.newCDPSession(handset)
  await phoneCdp.send('WebAuthn.enable')
  await phoneCdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await handset.goto(deviceLink)
  await handset.getByRole('heading', { name: 'Logga in som Fredrik?' }).waitFor()
  await handset.screenshot({ path: path.join(shots, 'device-link-confirm.png') })
  await handset.getByRole('button', { name: 'Logga in' }).click()
  await handset.getByRole('heading', { name: 'Du är inloggad' }).waitFor()
  await handset.screenshot({ path: path.join(shots, 'device-link-offer.png') })
  await handset.getByRole('button', { name: 'Skapa passkey' }).click()
  await handset.getByRole('link', { name: 'Nytt recept' }).waitFor()
  expect(true, 'a sign-in link signs in a second device, which gets its own passkey')
  await phone.clearCookies()
  await handset.goto(deviceLink)
  await handset.getByText('Länken är använd eller för gammal').waitFor()
  expect(true, 'the link works only once')
  await handset.getByRole('link', { name: 'Till recepten' }).click()
  await handset.getByRole('button', { name: 'Logga in med passkey' }).click()
  await handset.getByRole('link', { name: 'Nytt recept' }).waitFor()
  expect(true, 'and the second device then signs in with its own passkey')
  await phone.close()

  await page.goto(`${base}/app/people`)
  const severalBox = page.getByLabel('Kan användas av flera')
  expect(await severalBox.isChecked(), 'an invite is for several people unless changed')
  await page.locator('select').selectOption('admin')
  expect(!(await severalBox.isChecked()), 'but for one person when it makes an administrator')
  await page.locator('select').selectOption('editor')
  await page.getByLabel('Till vem?').fill('Familjen')
  await page.getByRole('button', { name: 'Bjud in' }).click()
  const inviteLink = await page.locator('code.copy').textContent()
  for (const name of ['Moster', 'Farfar']) {
    const relative = await browser.newContext({ locale: 'sv-SE', viewport: { width: 390, height: 700 } })
    const theirs = await relative.newPage()
    const theirCdp = await relative.newCDPSession(theirs)
    await theirCdp.send('WebAuthn.enable')
    await theirCdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    })
    await theirs.goto(inviteLink)
    await theirs.getByLabel('Ditt namn').fill(name)
    await theirs.screenshot({ path: path.join(shots, 'join.png') })
    await theirs.getByRole('button', { name: 'Skapa passkey' }).click()
    await theirs.getByRole('link', { name: 'Nytt recept' }).waitFor()
    await relative.close()
  }
  await page.reload()
  await page.getByText('Använd 2×').waitFor()
  await page.screenshot({ path: path.join(shots, 'people.png'), fullPage: true })
  expect(true, 'two people join with the same link, and the list counts them')
  await page.locator('li', { hasText: 'Familjen' }).getByRole('button', { name: 'Ta bort' }).click()
  await page.getByText('Använd 2×').waitFor({ state: 'detached' })
  const closed = await browser.newContext({ locale: 'sv-SE' })
  const latecomer = await closed.newPage()
  await latecomer.goto(inviteLink)
  await latecomer.getByText('Länken gäller inte längre').waitFor()
  expect(true, 'a deleted invite no longer works')
  await closed.close()

  listener.close()
  await browser.close()
  console.info(`Screenshots in ${shots}`)
} finally {
  server.kill()
  foodSource.close()
  grotti.close()
}
