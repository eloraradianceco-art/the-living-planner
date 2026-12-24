// Brain Dump "Save" and the Saved maps list (2026-12-09).
// Brain Dump: Save files what is in the box as a drop-down box under the type box and clears it; a saved dump can be
// opened, put back in the box, or deleted. Mind Map: every map is its own drop-down box, with Open and Delete inside.
// (2026-12-24: each saved item is its own drop-down box; before, they sat inside one folded list.)
// Run with: npm test -- saved-dumps-and-maps
const H = require('../harness.cjs')
const { chromium, devices } = H
const APP = 'http://localhost:4830', DB = 'http://localhost:4831', UID = '11111111-2222-3333-4444-555555555555'
const session = { access_token: 'x.' + Buffer.from(JSON.stringify({ sub: UID, exp: 4102444800 })).toString('base64') + '.y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 't@e.com' } }
const st = () => fetch(DB + '/__state').then((r) => r.json())
const saved = async (key) => ((await st()).pageData || []).find((r) => r.data_key === key)?.data_value
const LONG = 'Everything on my mind tonight. The budget is not done and I keep putting it off because I do not want to see the number.\nCall the dentist.\nAsk about the small group room.\nEND OF THE DUMP'
;(async () => {
  const b = await chromium.launch(); const out = {}; const errs = []
  for (const [name, dev] of [['phone', devices['iPhone 14']], ['ipad', devices['iPad Pro 11']]]) {
    await fetch(DB + '/__reset'); await fetch(DB + '/__set?tier=pro')
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 2, timezoneId: 'America/Chicago' })
    await ctx.route(/fonts\./, (x) => x.fulfill({ body: '' }))
    await ctx.addInitScript((s) => { if (sessionStorage.getItem('i')) return; sessionStorage.setItem('i', '1'); localStorage.setItem('sb-localhost-auth-token', s); localStorage.setItem('planner_a2hs_seen', '1'); localStorage.setItem('planner_onboarded', '1') }, JSON.stringify(session))
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
    await p.clock.install({ time: new Date('2026-12-09T10:00:00-06:00') })
    const r = {}

    // ── Brain Dump ──
    await p.goto(APP + '/productivity?tab=braindump'); await p.waitForTimeout(1800)
    const box = p.getByPlaceholder('Start typing freely... no structure needed.')
    const save = p.locator('[data-bd-save]')
    r.saveOffWhenBoxEmpty = await save.isDisabled()
    r.noSavedListYet = (await p.locator('.bd-saved').count()) === 0
    await box.fill(LONG); await p.waitForTimeout(200)
    r.saveOnWithText = await save.isEnabled()
    await save.click(); await p.waitForTimeout(400)
    r.boxClearedAfterSave = (await box.inputValue()) === ''
    r.savedBoxAppears = (await p.locator('details.bd-row').count()) === 1
    r.savedBoxStartsClosed = !(await p.locator('details.bd-row').first().evaluate((d) => d.open))
    r.savedBoxIsBelowTheTypeBox = (await p.locator('details.bd-row').first().boundingBox()).y > (await box.boundingBox()).y + (await box.boundingBox()).height
    r.countShown = /1 saved/.test(await p.locator('.bd-saved .item-fold-heading').innerText())
    r.closedBoxShowsDayAndFirstLine = /Wed, Dec 9/.test(await p.locator('details.bd-row summary').first().innerText()) && /Everything on my mind tonight/.test(await p.locator('details.bd-row summary').first().innerText())
    await p.clock.fastForward(1500); await p.waitForTimeout(300)
    const inDb = await saved('brainDumps')
    r.savedToAccount = Array.isArray(inDb) && inDb.length === 1 && inDb[0].text === LONG
    r.boxClearedInAccount = !(await saved('brainDump'))
    await box.fill('Second one, short.'); await save.click(); await p.waitForTimeout(300)
    const rows = p.locator('details.bd-row')
    r.twoSavedNewestFirst = (await rows.count()) === 2 && /Second one/.test(await rows.nth(0).innerText())
    r.bothClosed = await rows.evaluateAll((ds) => ds.every((d) => !d.open))
    r.closedBoxIsOneRowTall = (await rows.nth(1).boundingBox()).height <= 64
    await rows.nth(1).locator('summary').click(); await p.waitForTimeout(200)
    r.longOneOpens = (await rows.nth(1).evaluate((d) => d.open)) && (await rows.nth(1).locator('.bd-body').isVisible()) && /END OF THE DUMP/.test(await rows.nth(1).locator('.bd-body').innerText())
    await rows.nth(0).locator('summary').click(); await p.waitForTimeout(200)
    if (name === 'phone') await p.locator('section.card').filter({ has: box }).first().screenshot({ path: H.OUT + '/saved-dumps.png' })
    await rows.nth(0).getByTitle('Put back in the box').click(); await p.waitForTimeout(300)
    r.editPutsItBackInTheBox = (await box.inputValue()) === 'Second one, short.' && (await p.locator('details.bd-row').count()) === 1
    await p.locator('details.bd-row').first().getByTitle('Delete saved brain dump').click(); await p.waitForTimeout(300)
    r.deleteRemovesIt = (await p.locator('details.bd-row').count()) === 0 && (await p.locator('.bd-saved').count()) === 0
    await p.clock.fastForward(1500); await p.waitForTimeout(300)
    r.deleteReachesAccount = ((await saved('brainDumps')) || []).length === 0
    await box.fill('Kept across a reload.'); await save.click(); await p.clock.fastForward(1500); await p.waitForTimeout(300)
    await p.reload(); await p.waitForTimeout(1800)
    r.stillThereAfterReload = (await p.locator('details.bd-row').count()) === 1 && /Kept across a reload/.test(await p.locator('details.bd-row summary').innerText())

    // ── Mind Map ──
    await p.goto(APP + '/productivity?tab=mindmap'); await p.waitForTimeout(1600)
    const make = async (title) => { await p.locator('#mm-new-title').fill(title); await p.getByRole('button', { name: 'Create map' }).click(); await p.waitForTimeout(400) }
    r.noSavedMapsBeforeFirst = (await p.locator('.mm-saved').count()) === 0
    await make('First map')
    r.listAppearsWithOne = /1 map\b/.test(await p.locator('.mm-saved .item-fold-heading').innerText()) && (await p.locator('details.mm-saved-row').count()) === 1
    await p.getByRole('button', { name: '+ New map' }).click(); await p.waitForTimeout(300)
    r.oldMapsListedOnTheNewMapScreen = (await p.locator('details.mm-saved-row').count()) === 1
    await make('Second map')
    await p.getByRole('button', { name: '+ New map' }).click(); await p.waitForTimeout(300); await make('Third map')
    await p.clock.fastForward(1500); await p.waitForTimeout(300)
    r.allThreeSaved = ((await saved('mindMaps')) || []).map((m) => m.title).sort().join('|') === 'First map|Second map|Third map'
    const mrow = (t) => p.locator('details.mm-saved-row').filter({ hasText: t })
    const openBox = async (t) => { if (!(await mrow(t).evaluate((d) => d.open))) { await mrow(t).locator('summary').click(); await p.waitForTimeout(150) } }
    r.threeListed = (await p.locator('details.mm-saved-row').count()) === 3
    r.mapBoxesStartClosed = await p.locator('details.mm-saved-row').evaluateAll((ds) => ds.every((d) => !d.open))
    await openBox('Third map')
    r.openOneIsMarked = (await mrow('Third map').getAttribute('data-map-open')) === 'yes' && (await mrow('Third map').getByRole('button', { name: 'Open' }).count()) === 0
    if (name === 'phone') await p.locator('.mm-saved').screenshot({ path: H.OUT + '/saved-maps.png' })
    await openBox('First map')
    await mrow('First map').getByRole('button', { name: 'Open' }).click(); await p.waitForTimeout(400)
    r.openBringsUpTheOldMap = (await p.locator('.mm-node[aria-label^="First map"]').count()) >= 1 && (await mrow('First map').getAttribute('data-map-open')) === 'yes'
    await openBox('Second map')
    await mrow('Second map').getByRole('button', { name: /Delete the map Second map/ }).click(); await p.waitForTimeout(400)
    r.deleteAnotherKeepsThisOneOpen = (await p.locator('details.mm-saved-row').count()) === 2 && (await p.locator('.mm-node[aria-label^="First map"]').count()) >= 1
    await openBox('First map')
    await mrow('First map').getByRole('button', { name: /Delete the map First map/ }).click(); await p.waitForTimeout(400)
    r.deleteTheOpenOneShowsTheOther = (await p.locator('.mm-node[aria-label^="Third map"]').count()) >= 1
    await p.clock.fastForward(1500); await p.waitForTimeout(300)
    r.deletesReachAccount = ((await saved('mindMaps')) || []).map((m) => m.title).join('|') === 'Third map'
    r.noSidewaysScroll = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    out[name] = r; await ctx.close()
  }
  out.errors = errs; H.report(out); await b.close()
})()
