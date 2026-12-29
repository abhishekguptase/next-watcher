// Walks through the main flows in Chrome against the live TVmaze and AniList APIs.
// Usage: npm run build && node scripts/e2e.mjs [screenshot folder]
// It adds a few titles once, saves that state, then runs three groups from it at the same time, each in its own Chrome.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

/** Stands in for Supabase, so accounts can be tested without touching the real project. */
async function fakeCloud(context) {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  const me = { email: 'sam@example.com', password: 'correct horse' }, now = '2026-01-02T03:04:05Z'
  const state = { profile: { username: 'sam', created_at: now, updated_at: 1, data: { name: 'Sam Rivera' } }, records: new Map(), seq: 0 }
  const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', email: me.email, identities: [{}], user_metadata: {}, app_metadata: {}, created_at: now }
  const jwt = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: user.id, exp: 4e9 })].map(x => Buffer.from(x).toString('base64url')).join('.') + '.x'
  await context.route('https://*.supabase.co/**', route => {
    const q = route.request(), path = new URL(q.url()).pathname.split('/').pop(), seq = new URL(q.url()).searchParams.get('seq')
    const send = (body, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) })
    if (q.method() === 'OPTIONS' || path === 'logout') return route.fulfill({ status: 204, headers })
    const body = q.postDataJSON() ?? {}
    if (path === 'token') return body.email === me.email && body.password === me.password
      ? send({ access_token: jwt, token_type: 'bearer', expires_in: 3e6, expires_at: 4e9, refresh_token: 'r', user }) : send({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
    if (path === 'email_for_sign_in') return send(body.name === state.profile.username && body.password === me.password ? me.email : null)
    if (path === 'username_available') return send(body.name !== 'taken')
    if (path === 'push_records') { for (const r of body.records) state.records.set(r.kind + r.id, { ...r, seq: ++state.seq }); return send(null) }
    if (path === 'records') return send([...state.records.values()].filter(r => r.seq > Number(seq.slice(3))).sort((a, b) => a.seq - b.seq).slice(0, 500))
    if (path === 'profiles' && q.method() === 'PATCH') {
      if (body.username === 'taken') return send({ code: '23505', message: 'duplicate key' }, 409)
      Object.assign(state.profile, body)
    }
    return path === 'profiles' ? send(q.headers().accept?.includes('object') ? state.profile : [state.profile]) : send({}, 404)
  })
  return state
}

const shots = process.argv[2]
const part = process.env.E2E_PART, start = process.env.E2E_STATE
const server = part ? undefined : await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' })
const base = 'http://localhost:4179/'
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', storageState: start })
const cloud = await fakeCloud(context)
// AniList allows few requests a minute, so the setup and the groups share its answers: each question is asked live once a run.
const folder = process.env.E2E_FOLDER ?? mkdtempSync(join(tmpdir(), 'next-watcher-e2e-'))
await context.route('https://graphql.anilist.co/**', async route => {
  const q = route.request()
  if (q.method() !== 'POST') return route.continue()
  const file = join(folder, createHash('sha1').update(q.postData() ?? '').digest('hex'))
  const headers = { 'access-control-allow-origin': '*' }, contentType = 'application/json'
  try {
    if (existsSync(file)) return await route.fulfill({ headers, contentType, body: readFileSync(file, 'utf8') })
    const answer = await route.fetch(), body = await answer.text()
    if (answer.ok()) writeFileSync(file, body)
    await route.fulfill({ response: answer, body })
  } catch { await route.abort().catch(() => {}) } // the page moved on before the answer came
})
const page = await context.newPage()
page.setDefaultTimeout(8000)
const lib = process.env.TMDB ? 7 : 6 // titles added along the way
const problems = []
page.on('pageerror', e => problems.push(`page error: ${e.message}`))
page.on('console', m => m.type() === 'error' && !/status of (400|409)/.test(m.text()) && // the refusals tested on purpose
  problems.push(`console: ${m.text()}`))
/** Moves within the running app, as a link would; the first visit loads it. */
const go = async p => page.url().startsWith(base) ? void await page.evaluate(p => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')) }, p) : void await page.goto(base + p.slice(1))
const shot = async (name, full = false) => shots && (await page.waitForTimeout(700), await page.screenshot({ path: `${shots}/${name}.png`, fullPage: full }))
const visible = t => page.getByText(t).first().waitFor()
/** You, at the foot of the menu. */
const account = async () => page.locator('nav .foot')
const step = async (name, fn) => {
  try { await fn(); console.log('ok   ', name) } catch (e) { problems.push(`${name}: ${e.message.split('\n').slice(0, 3).join(' | ')}`); console.log('FAIL ', name); await shot(`fail-${part ?? 'setup'}-${problems.length}`) }
}
async function add(term, title, status, type = '') {
  await go(`/discover?type=${type}`)
  await page.getByLabel('Search for titles to add').fill(term)
  await page.locator('button.card').filter({ has: page.locator('strong', { hasText: new RegExp(`^${title}$`, 'i') }) }).first().click()
  await page.getByLabel('Add as').selectOption(status)
  if (status === 'active' && term === 'severance') await shot('add-dialog')
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
}
async function setup() {
  await step('starts at log in, and can be used without an account', async () => {
    await go('/home'); await page.getByLabel('Username or email').waitFor(); await shot('login')
    assert.equal(await page.getByRole('link', { name: 'Entertainex' }).getAttribute('href'), '/')
    const place = async () => page.evaluate(() => ['.login-brand', '.login-tabs', '.login-box h1', '.login-other'].map(q => Math.round(document.querySelector(q).getBoundingClientRect().top)))
    const before = await place(); await page.getByRole('tab', { name: 'Sign up' }).click(); await page.getByLabel('Your name').waitFor(); await shot('signup')
    assert.deepEqual(await place(), before)
    for (const [width, height] of [[1280, 860], [1366, 620], [1280, 560], [768, 1024], [390, 844], [390, 660], [360, 640]]) { const at = []; for (const tab of ['Sign up', 'Log in']) {
      await page.setViewportSize({ width, height }); await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(80)
      const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
      assert.ok(over <= 0, `${tab} scrolls by ${over}px at ${width}x${height}`); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.login-box, .login-box *')].every(x => x.getBoundingClientRect().right <= document.documentElement.clientWidth)), `${tab} is cut off at ${width}x${height}`); at.push(await place())
    } assert.deepEqual(at[0], at[1], `the tabs differ at ${width}x${height}`) }
    await page.setViewportSize({ width: 1280, height: 860 }); await page.getByRole('tab', { name: 'Sign up' }).click()
    const tall = () => page.evaluate(() => document.querySelector('.login-box').offsetHeight), was = await tall()
    await page.getByRole('button', { name: 'Create account' }).click(); await visible('Enter your name'); await visible('Choose a username'); await visible('Enter your email'); await visible('Enter a password')
    assert.equal(await page.evaluate(() => document.activeElement.name), 'name'); await shot('signup-errors'); assert.equal(await tall(), was)
    await page.getByLabel('Password', { exact: true }).fill('short'); await visible('Too short'); assert.equal(await page.getByText('Enter a password').count(), 0)
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery'); await visible('Strong')
    await page.getByLabel('Your name').fill('Sam Rivera'); await page.getByLabel('Username').fill('sam.reads'); await visible('sam.reads is available'); await shot('signup-filled')
    await page.getByRole('tab', { name: 'Log in' }).click()
    await page.getByRole('button', { name: 'Forgot your password?' }).click(); await visible('Reset your password'); await shot('reset'); await page.getByRole('button', { name: 'Back to log in' }).click()
    await page.getByRole('button', { name: 'Use without an account' }).click()
    await visible('What should this place call you?'); await shot('empty')
    await page.getByRole('textbox', { name: 'Your name' }).fill('Sam Rivera'); await page.getByRole('button', { name: 'Save name' }).click()
    await visible("Sam's library"); await visible('Welcome, Sam Rivera')
  })
  await step('add a series, an anime, a manga and a manhwa', async () => {
    await add('severance', 'Severance', 'active', 'series')
    await add('one piece', 'One Piece', 'active', 'anime')
    await add('solo leveling', 'Solo Leveling', 'want', 'manhwa')
    await add('breaking bad', 'Breaking Bad', 'completed', 'tv')
    await add('frieren', "Frieren: Beyond Journey.s End", 'active', 'manga')
  })
  await step('add a movie by hand', async () => {
    await go('/discover')
    await page.getByRole('button', { name: 'Add by hand' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Add to library' }).click()
    await visible('Enter a title.') // a mistake is explained beside the field, and the form stays open
    await page.getByLabel('Title', { exact: true }).fill('Paddington in Peru')
    await page.locator('dialog').getByLabel('Genres').fill('Comedy, Family')
    const soon = new Date(Date.now() + 2 * 86400e3)
    await page.getByLabel('Release date').fill(`${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`)
    await page.locator('dialog').getByRole('button', { name: 'Add to library' }).click()
    await page.getByRole('heading', { name: 'Paddington in Peru' }).waitFor()
  })
}
async function tracking() {
  await step('mark from Home without anything moving, and undo', async () => {
    await go('/home')
    const card = page.locator('.home .addable', { hasText: 'Severance' }), mark = card.getByRole('button', { name: /^Mark Severance/ })
    await card.getByText('Next: S1 E1').waitFor(); await mark.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500)
    const frame = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('nav a, .hero, .hero button, .home .addable, .home .mark')].map(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })))
    const before = await frame()
    await mark.click(); await card.getByText('Next: S1 E2').waitFor()
    assert.equal(await frame(), before)
    await page.getByRole('button', { name: 'Undo' }).click(); await card.getByText('Next: S1 E1').waitFor()
    await mark.click(); await card.getByText('Next: S1 E2').waitFor()
    const hero = page.locator('.hero'), was = await hero.locator('.next').textContent()
    await hero.getByRole('button', { name: /^Mark/ }).click()
    await page.waitForFunction(w => document.querySelector('.hero .next').textContent !== w, was)
    await page.getByRole('button', { name: 'Undo' }).click()
  })
  await step('the fan brings another title forward', async () => {
    const behind = page.locator('.fan button').first(), name = (await behind.getAttribute('aria-label')).replace('Show ', '')
    const b = await behind.boundingBox() // its middle is under the front card, so press the edge that shows
    await page.mouse.click(b.x + b.width - 40, b.y + b.height / 2); await page.locator('.hero h2', { hasText: name }).waitFor()
    assert.equal(await page.locator('.fan-card').count(), 3)
  })
  await step('dark mode can be switched from the top bar, and is remembered', async () => {
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme), toggle = page.locator('nav').getByRole('switch', { name: 'Dark mode' })
    const turned = to => page.waitForFunction(to => document.documentElement.dataset.theme === to && !document.documentElement.dataset.turning, to)
    assert.equal(await theme(), 'light'); await toggle.click(); await turned('dark'); await shot('home-dark')
    await page.reload(); await toggle.waitFor(); assert.equal(await theme(), 'dark'); await toggle.click(); await turned('light')
  })
  await step('your own list comes before suggestions on Home', async () => {
    await page.getByRole('heading', { name: 'You might love' }).waitFor()
    const heads = await page.locator('.shelf-section h2').allTextContents(); assert.ok(heads.indexOf('Waiting on your list') < heads.indexOf('You might love') && heads.includes('Waiting on your list'))
  })
  await step('quick find: open with /, jump, add without leaving, undo', async () => {
    await go('/calendar'); await page.locator('.month').waitFor(); await page.keyboard.press('/')
    const box = page.locator('.finder'); await box.waitFor()
    await page.getByLabel('Find a title').fill('one piece')
    await box.getByText('Anime').nth(1).waitFor(); await box.getByRole('button', { name: 'Manga', exact: true }).click()
    await box.locator('.entry > span:last-child').first().waitFor()
    for (const kind of await box.locator('.entry > span:last-child').allTextContents()) assert.match(kind, /^Manga/)
    assert.equal(await box.locator('.agenda a', { hasText: 'One Piece' }).count(), 0) // the one in the library is the anime
    await box.getByRole('button', { name: 'All', exact: true }).click()
    await page.getByLabel('Find a title').fill('chernobyl')
    const add = box.getByRole('button', { name: 'Add Chernobyl to Want to watch' }).first(); await add.click()
    await box.getByRole('link', { name: 'Open', exact: true }).waitFor(); await shot('finder')
    assert.match(page.url(), /calendar/)
    await page.getByLabel('Find a title').fill('sever')
    await box.getByRole('link', { name: /Severance/ }).click()
    await page.getByRole('heading', { name: 'Severance', level: 1 }).waitFor(); assert.equal(await box.count(), 0)
    await go('/library'); await page.locator('.card', { hasText: 'Chernobyl' }).first().click()
    await page.getByRole('button', { name: 'Remove from library' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Remove from library' }).click(); await visible('6 titles')
  })
  await step('change status and mark from the library list', async () => {
    await go('/library'); await page.getByRole('button', { name: 'List', exact: true }).click()
    const row = page.locator('.ledger li', { hasText: 'Solo Leveling' })
    await row.getByLabel('Status of Solo Leveling').selectOption('hold'); await row.getByText('On hold').first().waitFor()
    await row.getByLabel('Status of Solo Leveling').selectOption('want'); await shot('list')
    await page.getByRole('button', { name: 'Posters', exact: true }).click(); await page.locator('.grid').waitFor()
    await go('/home')
  })
  await step('jump to a season, rate, review, favourite, collect', async () => {
    await page.locator('.hero h2 a, .home .shelf a').filter({ hasText: 'Severance' }).first().click()
    await page.getByRole('button', { name: 'Season 2' }).click()
    await visible('Last watched: S1 E1') // looking at a season must not mark anything
    await page.getByRole('button', { name: 'Episode 4', exact: true }).click()
    await visible('Last watched: S2 E4')
    await page.getByRole('button', { name: '9 out of 10' }).click()
    await page.getByLabel('Review').fill('The hallway scenes alone.')
    await page.getByLabel('Review').blur()
    await page.getByRole('button', { name: 'Favourite' }).click()
    await page.getByLabel('New collection name').fill('Slow burns')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    assert.equal(await page.getByLabel('Slow burns').isChecked(), true)
    await shot('title', true)
  })
  await step('survives a reload', async () => {
    await page.reload(); await visible('Last watched: S2 E4')
    assert.equal(await page.getByLabel('Review').inputValue(), 'The hallway scenes alone.')
  })
  await step('writing is kept when you leave without clicking away', async () => {
    await page.getByLabel('Notes').pressSequentially('Dana recommended it')
    await go('/history')
    await page.locator('.split').first().waitFor(); await page.goBack()
    await page.getByLabel('Notes').waitFor(); await page.waitForTimeout(300)
    assert.equal(await page.getByLabel('Notes').inputValue(), 'Dana recommended it')
  })
  await step('cancel keeps a title; Back leaves its page', async () => {
    await page.getByRole('button', { name: 'Remove from library' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Cancel' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' }); await visible('Last watched: S2 E4')
    await go('/library'); await page.locator('.card', { hasText: 'Severance' }).click()
    await page.getByRole('button', { name: 'Back', exact: true }).click(); await visible('6 titles')
  })
  await step('back returns to the same place', async () => {
    await page.setViewportSize({ width: 500, height: 420 })
    await go('/library'); await visible('6 titles')
    const card = page.locator('.card').last()
    await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(900)
    // Clicking can scroll the card clear of the menu bar first, so note where the click happened.
    await page.evaluate(() => addEventListener('pointerdown', () => { window.clickedAt = scrollY }, true))
    await card.click(); const y = await page.evaluate(() => window.clickedAt)
    assert.ok(y > 50); await page.locator('.title-page').waitFor()
    assert.equal(await page.evaluate(() => scrollY), 0)
    await page.goBack(); await visible('6 titles'); await page.waitForTimeout(500)
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - y) < 5)
    await page.setViewportSize({ width: 1280, height: 860 })
  })
  await step('manhwa release day', async () => {
    await go('/library?type=manhwa'); await visible('1 title')
    await page.locator('.card').click()
    await page.getByLabel('Release day').selectOption('3')
    await page.getByRole('spinbutton', { name: 'Last chapter read' }).fill('143')
    await page.getByRole('spinbutton', { name: 'Last chapter read' }).press('Enter')
    await visible('Last read: Chapter 143')
  })
  await step('library filters', async () => {
    assert.deepEqual((await page.locator('nav .links a:visible').allTextContents()).map(t => t.trim()), ['Home', 'Library', 'For you', 'Calendar', 'Collections', 'Favourites', 'Dashboard', 'History', 'Settings'])
    await page.locator('nav').getByRole('link', { name: 'Settings' }).click(); await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()
    await page.getByLabel('Your name').fill('Riya'); await page.getByRole('button', { name: 'Save name' }).click(); await visible("Riya's library"); await shot('settings')
    await page.getByRole('link', { name: 'Style, colours and font' }).click(); await page.getByRole('heading', { name: 'Appearance' }).waitFor()
    const now = () => page.evaluate(() => { const { look, palette, font } = document.documentElement.dataset; return `${look} ${palette} ${font}` })
    assert.equal(await now(), 'classic cream inter'); assert.ok(await page.getByRole('button', { name: 'Reset' }).isDisabled())
    for (const name of ['Glassmorphism', 'Your own', 'Nunito']) await page.getByRole('radio', { name }).check()
    await page.getByLabel('Your colour').fill('150'); assert.equal(await now(), 'glass own nunito'); await shot('appearance', true)
    await page.reload(); await page.getByLabel('Your colour').waitFor(); assert.equal(await now(), 'glass own nunito'); assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--a')), '150')
    await page.getByRole('button', { name: 'Reset' }).click(); assert.equal(await now(), 'classic cream inter')
    await page.getByRole('button', { name: 'Undo' }).click(); assert.equal(await now(), 'glass own nunito'); await page.getByRole('button', { name: 'Reset' }).click(); await go('/settings')
    await page.getByLabel('Your name').fill('Sam Rivera'); await page.getByRole('button', { name: 'Save name' }).click(); await visible("Sam's library")
    await go('/library?rating=9'); await visible('1 title')
    await go('/library?status=completed'); await visible('1 title')
    await go('/library'); await visible('6 titles'); await shot('library')
  })
  await step('calendar', async () => {
    await go('/calendar')
    await page.getByRole('button', { name: 'Check for dates' }).click()
    await page.getByRole('button', { name: 'Check for dates' }).waitFor()
    await visible('New chapter'); await shot('calendar')
    assert.equal(await page.locator('.notice').count(), 0)
  })
  await step('history', async () => { await go('/history'); await visible('S1 E1 to S2 E4 watched'); await shot('history') })
  await step('dashboard', async () => {
    await go('/stats'); await visible('Time watching'); assert.match(page.url(), /dashboard/)
    await page.getByLabel('Titles to finish').fill('30'); await page.getByRole('button', { name: 'Set goal' }).click(); await visible('of 30 finished')
    await page.locator('.stack-col').nth(new Date().getMonth()).hover()
    await page.locator('.timeline .legend', { hasText: new Date().toLocaleDateString('en', { month: 'long' }) }).waitFor()
    for (const r of ['7', '30', 'all']) { await page.getByLabel('Period').selectOption(r); await page.locator('.stack-col').first().waitFor() }
    await shot('dashboard', true)
  })
  await step('collections', async () => { await go('/collections'); await visible('Slow burns')
    await page.locator('.collection').click(); await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Search your library').fill('piece')
    assert.equal(await page.locator('.picks input').count(), 1)
    await page.locator('.picks input').click(); await visible('2 chosen')
    await page.getByRole('button', { name: 'Done' }).click()
    await page.locator('.card', { hasText: 'One Piece' }).waitFor()
    await page.getByRole('button', { name: 'Show One Piece' }).click({ position: { x: 125, y: 100 } }); await page.getByRole('button', { name: 'Show Severance' }).waitFor(); await shot('collection')
  })
  await step('favourites have their own page', async () => {
    await go('/favourites'); await page.getByRole('heading', { name: 'Favourites', level: 1 }).waitFor(); assert.equal(await page.locator('.loved').count(), 1)
    await page.getByRole('button', { name: 'Favourite: Severance' }).click(); await visible('No favourites yet'); await visible('You rated these highly')
    await page.getByRole('button', { name: 'Favourite: Severance' }).click(); await page.locator('.loved').waitFor(); await shot('favourites', true)
    await go('/profile'); await page.getByLabel('Username or email').waitFor() // the profile needs an account
  })
  await step('a new collection starts with the titles you tick', async () => {
    await go('/collections'); await page.getByRole('button', { name: 'New collection' }).click()
    const box = page.locator('dialog'); await box.getByLabel('Name').fill('Rainy days')
    for (const n of [0, 1, 2]) await box.locator('.picks input').nth(n).click()
    await visible('3 chosen'); await shot('new-collection')
    await page.setViewportSize({ width: 1280, height: 560 }) // on a short screen the buttons stay inside the window
    const [win, make] = await Promise.all([box.boundingBox(), box.getByRole('button', { name: 'Create collection' }).boundingBox()])
    assert.ok(make.y + make.height < win.y + win.height - 8); await page.setViewportSize({ width: 1280, height: 860 }); await box.getByRole('button', { name: 'Create collection' }).click()
    await page.getByRole('heading', { name: 'Rainy days', level: 1 }).waitFor(); assert.equal(await page.locator('.grid .card').count(), 3)
    await go('/collections'); await page.locator('.collection', { hasText: 'Rainy days' }).waitFor()
    // An idea makes a collection in one press, and Undo takes it back.
    const idea = page.locator('.ideas li').first(), name = await idea.locator('strong').textContent()
    await idea.getByRole('button').click(); await page.locator('.collection', { hasText: name }).waitFor(); await shot('collections')
    await page.getByRole('button', { name: 'Undo' }).click(); await page.locator('.collection', { hasText: name }).waitFor({ state: 'detached' })
  })
}
async function discovery() {
  await step('the download page hands out the phone app, and nothing links to it', async () => {
    await page.goto(base + 'download')
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download for Android' }).click()])
    await visible('Download started')
    const [again] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download it directly' }).click()])
    assert.equal(again.suggestedFilename(), 'next-watcher.apk')
    assert.equal(file.suggestedFilename(), 'next-watcher.apk')
    assert.equal(readFileSync(await file.path()).subarray(0, 2).toString(), 'PK', 'not an app')
    await page.route('**/next-watcher.apk', r => r.fulfill({ contentType: 'text/html', body: '' })); await page.reload(); await page.getByRole('button', { name: 'Download for Android' }).click()
    await page.getByRole('button', { name: 'Try again' }).waitFor(); await page.unroute('**/next-watcher.apk')
    await go('/home'); await visible('Coming up')
    if (await page.locator('a[href*="download"]').count()) throw new Error('something links to the download page')
  })
  await step('the front page presents the app and leads into it', async () => {
    const p = await context.newPage()
    p.on('pageerror', e => problems.push(`front page: ${e.message}`))
    await p.goto(base); assert.equal(await p.title(), 'Entertainex'); await p.getByRole('heading', { name: 'Never lose your place' }).waitFor()
    assert.equal(await p.getByRole('link', { name: 'Download for Android' }).getAttribute('href'), '/download')
    assert.equal(await p.getByRole('link', { name: '@starxmyth' }).getAttribute('href'), 'https://www.instagram.com/starxmyth/')
    assert.equal(await p.getByRole('link', { name: 'abhishekguptase' }).getAttribute('href'), 'https://github.com/abhishekguptase')
    await p.getByRole('tab', { name: /Calendar/ }).click(); await p.getByAltText('Calendar on a computer').waitFor()
    await p.getByRole('radio', { name: 'Brutalism' }).click(); await p.getByAltText('Home in the Brutalism style').waitFor()
    await p.getByRole('link', { name: 'Visit app' }).click(); await p.waitForURL(`${base}home`)
    // Links in emails come back to the front page, which passes them on.
    await p.goto(`${base}?error_description=expired`); await p.waitForURL(u => u.pathname !== '/'); await p.close()
  })
  await step('pages have addresses of their own, and old # links still work', async () => {
    await page.goto(`${base}calendar`); await page.locator('nav .links a[aria-current]', { hasText: 'Calendar' }).waitFor()
    await page.goto(`${base}#/library?type=anime`); await page.waitForURL(`${base}library?type=anime`); await page.locator('main a[href^="/title/"]').first().click()
    await page.waitForURL(/\/title\//); await page.reload(); await page.locator('.title-head h1').waitFor()
    assert.ok(await page.locator('.brand .logo-name').evaluate(i => i.getBoundingClientRect().width > 5), 'the logo is missing')
    await go('/home'); await page.evaluate(() => { location.hash = '#/history' }); await page.waitForURL(`${base}history`)
  })
  await step('recommendations', async () => { 
    await go('/discover'); await page.locator('button.card').nth(8).waitFor(); await page.locator('button:enabled', { hasText: 'Refresh' }).waitFor({ timeout: 20000 }); await shot('discover', true)
    const name = await page.locator('.lead h2').textContent()
    await page.locator('.lead').getByRole('button', { name: 'Not for me' }).click(); await visible("won't be suggested again")
    await page.waitForFunction(was => { const h = document.querySelector('.lead h2'); return h && h.textContent !== was }, name)
    await page.getByRole('button', { name: 'Undo' }).click(); await page.locator('.lead h2', { hasText: name }).waitFor()
  })
  await step('pick something for me', async () => {
    await page.getByRole('button', { name: 'Pick something for me' }).click()
    await page.getByLabel(/^I have/).selectOption('9999')
    const box = page.locator('.pick h3'), first = await box.textContent(); await shot('pick')
    await page.getByRole('button', { name: 'Another one' }).click(); assert.notEqual(await box.textContent(), first)
    await page.getByLabel(/mood for/).selectOption('manhwa'); await page.locator('.pick h3', { hasText: 'Solo Leveling' }).waitFor()
    await page.getByRole('button', { name: 'Close' }).click()
  })
  await step('quick add, and undo', async () => {
    const quick = page.locator('.quick').first(), name = await quick.getAttribute('aria-label')
    await quick.click(); await visible('In your library')
    await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name, exact: true }).waitFor()
  })
}
async function accounts() {
  await step('log an episode and set a goal', async () => {
    await go('/home'); await page.locator('.hero').getByRole('button', { name: /^Mark/ }).click(); await visible('Undo')
    await go('/dashboard'); await page.getByLabel('Titles to finish').fill('30'); await page.getByRole('button', { name: 'Set goal' }).click(); await visible('of 30 finished')
  })
  if (process.env.TMDB) await step('movies from TMDB', async () => {
    await add('inception', 'Inception', 'completed', 'movie')
    await page.getByRole('heading', { name: 'Inception' }).waitFor()
    await visible('Movie, 2010'); await shot('movie')
    await go('/history'); await page.locator('main h1').waitFor()
    await go('/discover?type=movie'); await page.getByRole('button', { name: 'Refresh' }).click()
    await page.locator('button.card').nth(3).waitFor(); await shot('movie-recs')
  })
  await step('log in with a username, and keep what was here', async () => {
    await go('/home'); await (await account()).getByRole('link', { name: /Log in/ }).click()
    await page.getByLabel('Username or email').fill('Sam'); await page.getByLabel('Password', { exact: true }).fill('wrong')
    await page.getByRole('button', { name: 'Log in', exact: true }).click(); await visible("Those details don't match an account")
    await page.getByLabel('Password', { exact: true }).fill('correct horse'); await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await page.locator('nav .foot').waitFor(); await (await account()).getByText('@sam').waitFor(); await page.keyboard.press('Escape')
    await visible('Add an image'); assert.match(page.url(), /profile/); await shot('profile-blank', true); await go('/home'); await page.waitForFunction(() => document.querySelector('.hello')); await page.waitForTimeout(800)
    assert.ok(cloud.records.size > 6); assert.equal(cloud.profile.data.goal, 30)
  })
  await step('edit the profile: pictures, words, username', async () => {
    await go('/profile'); await page.getByRole('button', { name: 'Edit profile' }).click()
    await page.getByLabel('Choose profile picture').setInputFiles('public/icon-512.png'); await page.locator('dialog .avatar img').waitFor()
    await page.getByLabel('Choose banner').setInputFiles('public/icon-512.png'); await page.locator('dialog .banner > img').waitFor()
    await page.getByLabel('Position').last().fill('20')
    await page.locator('dialog').getByLabel('About you').fill('One more episode than planned.')
    await page.locator('dialog').getByLabel('Location').fill('Gurgaon, India'); await page.locator('dialog').getByLabel('Languages').fill('English, Hindi')
    await page.locator('dialog').getByLabel('Username').fill('taken'); await visible('That username is taken.')
    await page.getByRole('button', { name: 'Save profile' }).click(); await visible('That username is taken. Try another.')
    await page.locator('dialog').getByLabel('Username').fill('Sam.Reads'); await visible('sam.reads is available'); await shot('edit-profile')
    await page.getByRole('button', { name: 'Save profile' }).click(); await page.locator('dialog').waitFor({ state: 'detached' }); await (await account()).getByText('@sam.reads').waitFor(); await shot('account'); await page.keyboard.press('Escape')
    await page.locator('nav .foot .avatar img').waitFor(); await visible('One more episode than planned.'); await page.waitForTimeout(2200)
    assert.match(cloud.profile.data.avatar, /^data:image\/jpeg/); assert.equal(cloud.profile.data.bannerAt, 20); assert.equal(cloud.profile.username, 'sam.reads')
    assert.deepEqual(cloud.profile.data.languages, ['English', 'Hindi']); await page.locator('.who').getByText('Gurgaon, India').waitFor()
    await shot('profile', true)
    await page.locator('.account').getByText('Your library is saved').waitFor(); await page.getByRole('button', { name: 'Change password' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Remove banner' }).click(); await visible('Banner removed'); await visible('Add an image'); await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name: 'Remove banner' }).waitFor(); await page.getByLabel('Change profile picture').setInputFiles('public/icon-192.png'); await visible('Profile picture changed')
  })
  await step('log out clears this device; logging in with the new username brings it all back', async () => {
    const menu = page.locator('#me-menu'), me = (await account()).getByRole('button', { name: /^Account/ })
    await go('/home'); await me.click(); await menu.waitFor(); await shot('account-menu'); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' })
    await me.click(); await menu.getByRole('link', { name: 'Profile' }).click(); await menu.waitFor({ state: 'hidden' }); assert.match(page.url(), /profile/)
    await page.setViewportSize({ width: 1100, height: 860 }); await me.click(); await shot('account-rail'); await page.keyboard.press('Escape'); await page.setViewportSize({ width: 1280, height: 860 })
    await page.locator('.account').getByRole('button', { name: 'Log out' }).click(); await page.locator('dialog').getByRole('button', { name: 'Cancel' }).click()
    await page.emulateMedia({ colorScheme: 'dark' }); await me.click(); await shot('account-dark'); await page.emulateMedia({ colorScheme: 'light' }); await menu.getByRole('button', { name: 'Log out' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Log out' }).click(); await page.getByLabel('Username or email').waitFor()
    await go('/library'); await page.getByLabel('Username or email').waitFor() // nothing is left to see
    await page.getByLabel('Remember me').uncheck(); await page.getByLabel('Username or email').fill('@sam.reads'); await page.getByLabel('Password', { exact: true }).fill('correct horse'); await page.keyboard.press('Enter')
    await page.locator('nav .foot .avatar img').waitFor(); await go('/library'); await visible(`${lib} titles`)
    await page.reload(); await page.locator('nav .foot .avatar img').waitFor(); await (await account()).getByText('@sam.reads').waitFor()
    await context.clearCookies({ name: 'nexus.brief' }); await page.reload(); await (await account()).getByText('Log in / Sign up').waitFor() // as if the browser had been closed
    await go('/library'); await visible(`${lib} titles`) // the library itself stays
    await (await account()).getByRole('link', { name: /Log in/ }).click(); await page.getByLabel('Username or email').fill('sam.reads'); await page.getByLabel('Password', { exact: true }).fill('correct horse'); await page.keyboard.press('Enter')
    await (await account()).getByText('@sam.reads').waitFor(); await context.clearCookies(); await page.reload(); await (await account()).getByText('@sam.reads').waitFor()
  })
  await step('home', async () => { await go('/home'); await visible('Coming up')
    const top = async t => (await page.getByRole('heading', { name: t, exact: true }).boundingBox()).y
    assert.ok(Math.abs(await top('Your week') - await top('Coming up')) < 2); assert.ok(await top('Your week') < await top('You might love')); await shot('home', true) })
  await step('phone and dark layouts fit', async () => {
    await go('/history'); await page.locator('.diary').first().waitFor()
    assert.equal(await page.locator('.month-short:visible, .parts:visible').count(), 0, 'phone-only parts show on a wide screen')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'dark' })
    await go('/home')
    const severance = await page.locator('.hero h2 a').getAttribute('href')
    for (const p of ['/', '/library', '/discover', '/calendar', '/dashboard', '/history', '/settings', '/settings/appearance', '/collections', '/favourites', severance.slice(1)]) {
      await go(p)
      await page.locator('main h1').first().waitFor()
      await shot(`phone-${p.split('/')[1] || 'home'}`)
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      const clash = await page.evaluate(() => [...document.querySelectorAll('.agenda a')].some(a => {
        const [t, d] = [a.querySelector('strong'), a.lastElementChild].map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() })
        return t.left < d.right - 1 && d.left < t.right - 1 && t.top < d.bottom - 1 && d.top < t.bottom - 1
      }))
      assert.ok(!clash, `${p} has overlapping text`)
      assert.ok(over <= 0, `${p} is ${over}px too wide`)
      // Long pages are split into tabs here: each one shows something, and fits.
      const tabs = page.locator('.parts button')
      for (let i = 1; i < await tabs.count(); i++) {
        await tabs.nth(i).click()
        const seen = await page.evaluate(() => ({ any: [...document.querySelectorAll('.whole[data-at] [data-part], .even[data-at] > *, .duo[data-at] > *, .board > *')].some(e => e.getBoundingClientRect().height > 40), over: document.documentElement.scrollWidth - innerWidth }))
        assert.ok(seen.any && seen.over <= 0, `${p}, tab ${i + 1}: ${JSON.stringify(seen)}`)
      }
    }
    await page.getByRole('button', { name: 'More', exact: true }).click(); await page.locator('dialog').getByRole('switch', { name: 'Dark mode' }).waitFor(); await shot('phone-more')
    await page.keyboard.press('Escape')
    // On a phone the account menu, and so logging out, hangs from the picture at the top.
    await page.getByRole('button', { name: /^Account:/ }).click(); await page.locator('#me-menu').getByRole('button', { name: 'Log out' }).waitFor(); await shot('phone-account')
    const menu = await page.locator('#me-menu').boundingBox()
    assert.ok(menu.x >= 0 && menu.x + menu.width <= 390 && menu.y >= 0 && menu.y + menu.height <= 844, 'the account menu is cut off')
    await page.locator('#me-menu').getByRole('link', { name: 'Profile' }).click(); await page.waitForURL(/\/profile$/); await page.locator('main h1').first().waitFor(); await shot('phone-profile')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the profile is too wide')
    await page.locator('.parts').getByRole('button', { name: 'Activity' }).click(); await page.getByRole('heading', { name: 'Milestones' }).waitFor(); await shot('phone-activity')
  })
}
const groups = { tracking, discovery, accounts }
/** Runs one group in a process of its own and prints its results together. */
const run = (name, state) => new Promise(done => {
  const child = spawn(process.execPath, process.argv.slice(1), { env: { ...process.env, E2E_PART: name, E2E_STATE: state, E2E_FOLDER: folder } })
  let out = ''
  child.stdout.on('data', d => out += d); child.stderr.on('data', d => out += d)
  child.on('close', code => { console.log(`\n${name}\n${out.trimEnd()}`); if (code) problems.push(`the ${name} group failed`); done() })
})
try {
  // Three browsers start at once here, so the first page gets longer than the rest.
  if (part) { await page.goto(base + 'home', { timeout: 40000 }); await groups[part]() } else {
    await setup()
    const state = join(folder, 'state.json')
    await context.storageState({ path: state, indexedDB: true }); await context.close()
    await Promise.all(Object.keys(groups).map(name => run(name, state)))
  }
} finally { await browser.close(); await server?.close(); if (!part) rmSync(folder, { recursive: true, force: true }) }
if (problems.length) { console.error('\n' + problems.join('\n')); process.exit(1) }
