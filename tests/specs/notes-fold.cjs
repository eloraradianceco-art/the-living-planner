// Notes list (2026-12-09): a long note shows two lines and opens on tap; a short note is shown whole.
// Run with: npm test -- notes-fold
const H = require('../harness.cjs')
const { chromium, devices } = H
const APP = 'http://localhost:4830', DB = 'http://localhost:4831', UID = '11111111-2222-3333-4444-555555555555'
const session = { access_token: 'x.' + Buffer.from(JSON.stringify({ sub: UID, exp: 4102444800 })).toString('base64') + '.y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 't@e.com' } }
const post = (t, b) => fetch(DB + '/rest/v1/' + t, { method: 'POST', body: JSON.stringify(b) })
const LONG = 'Sermon notes from Sunday. The main point was that faith shows up in ordinary obedience, not in the big moments.\nThree things I want to remember:\n1. Pray before I plan.\n2. Call Dad this week.\n3. Finish what I started on the budget.\nEND OF THE LONG NOTE'
const MANY_LINES = 'Milk\nEggs\nBread\nCoffee\nLAST ITEM'
;(async () => {
  const b = await chromium.launch(); const out = {}; const errs = []
  await fetch(DB + '/__reset'); await fetch(DB + '/__set?tier=pro')
  await post('notes', [
    { id: 'n-short', user_id: UID, title: 'Short note', content: 'Buy stamps.', category: 'General', date: '2026-12-08' },
    { id: 'n-long', user_id: UID, title: 'Long note', content: LONG, category: 'Faith', date: '2026-12-07' },
    { id: 'n-lines', user_id: UID, title: 'Shopping', content: MANY_LINES, category: 'General', date: '2026-12-06' },
    { id: 'n-empty', user_id: UID, title: 'Title only', content: '', category: 'General', date: '2026-12-05' },
  ])
  for (const [name, dev] of [['phone', devices['iPhone 14']], ['ipad', devices['iPad Pro 11']]]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 2, timezoneId: 'America/Chicago' })
    await ctx.route(/fonts\./, (x) => x.fulfill({ body: '' }))
    await ctx.addInitScript((s) => { if (sessionStorage.getItem('i')) return; sessionStorage.setItem('i', '1'); localStorage.setItem('sb-localhost-auth-token', s); localStorage.setItem('planner_a2hs_seen', '1'); localStorage.setItem('planner_onboarded', '1') }, JSON.stringify(session))
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
    await p.clock.install({ time: new Date('2026-12-09T10:00:00-06:00') })
    await p.goto(APP + '/productivity?tab=notes'); await p.waitForTimeout(1800); await H.openFolds(p); await p.waitForTimeout(300)
    const row = (title) => p.locator('.note-row').filter({ has: p.getByText(title, { exact: true }) }).first()
    const state = async (title) => { const r = row(title); const body = r.locator('.note-body'); const has = await body.count()
      return { folded: await r.getAttribute('data-note-folded'), button: (await r.locator('.note-more').count()) ? (await r.locator('.note-more').innerText()).trim() : 'none',
        bodyHeight: has ? Math.round((await body.boundingBox()).height) : 0, cutOff: has ? await body.evaluate((e) => e.scrollHeight > e.clientHeight + 1) : false } }
    const before = { short: await state('Short note'), long: await state('Long note'), lines: await state('Shopping'), empty: await state('Title only') }
    const r = {
      rowsShown: await p.locator('.note-row').count(),
      shortShownWhole: before.short.folded === 'no' && before.short.button === 'none' && !before.short.cutOff,
      longFolded: before.long.folded === 'yes' && before.long.button === 'Show more ▾' && before.long.cutOff,
      manyLinesFolded: before.lines.folded === 'yes' && before.lines.cutOff,
      titleOnlyHasNoButton: before.empty.button === 'none',
      foldedIsTwoLines: before.long.bodyHeight <= 62,   // two lines at 1.6 line height of .85rem
    }
    await row('Long note').locator('.note-more').click(); await p.waitForTimeout(200)
    const opened = await state('Long note')
    r.opensOnButton = opened.folded === 'no' && opened.button === 'Show less ▴' && !opened.cutOff && opened.bodyHeight > before.long.bodyHeight * 2
    r.othersStayFolded = (await state('Shopping')).folded === 'yes'
    await row('Long note').locator('.note-body').click(); await p.waitForTimeout(200)
    r.closesOnTextTap = (await state('Long note')).folded === 'yes'
    await row('Shopping').locator('.note-body').click(); await p.waitForTimeout(200)
    r.opensOnTextTap = (await state('Shopping')).folded === 'no'
    r.editAndDeleteStillThere = (await row('Long note').getByTitle('Edit note').count()) === 1 && (await row('Long note').getByTitle('Delete note').count()) === 1
    await p.getByPlaceholder('Search notes...').fill('LAST ITEM'); await p.waitForTimeout(300)
    r.searchFindsTextInsideAFoldedNote = (await p.locator('.note-row').count()) === 1
    await p.getByPlaceholder('Search notes...').fill(''); await p.waitForTimeout(200)
    r.noSidewaysScroll = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    if (name === 'phone') await p.locator('section.card').filter({ hasText: 'My Notes' }).first().screenshot({ path: H.OUT + '/notes-fold.png' })
    out[name] = r; await ctx.close()
  }
  out.errors = errs; H.report(out); await b.close()
})()
