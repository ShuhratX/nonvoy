// Nonvoy admin ekranlarini suratga olish (playwright-core + tizimdagi Edge)
const path = require('path'), fs = require('fs')
const { chromium } = require('C:/Users/Hp/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright-core')
const BASE = 'http://localhost:8765'
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true })

;(async () => {
  const br = await chromium.launch({ channel: 'msedge', headless: true })
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const pg = await ctx.newPage()
  const W = ms => pg.waitForTimeout(ms)
  const shot = async (n, w = 700) => { await W(w); await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('ok', n) }
  const scroll = async y => { await pg.evaluate(y => { const v = document.querySelector('#view'); if (v) v.scrollTo(0, y); window.scrollTo(0, y) }, y); await W(400) }
  const toText = async t => {
    await pg.getByText(t).first().scrollIntoViewIfNeeded()
    await pg.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollBy(0, -90); window.scrollBy(0, -90) }); await W(400)
  }
  const go = async p => { await pg.goto(BASE + p); await pg.waitForLoadState('networkidle'); await W(600) }
  const click = async (t, exact = false) => { await pg.getByText(t, { exact }).first().click(); await W(500) }
  const close = async () => {
    const b = pg.locator('.sheet-wrap.open').getByText('Bekor qilish', { exact: true })
    if (await b.count()) await b.last().click()
    else await pg.locator('.sheet-wrap.open').click({ position: { x: 195, y: 20 } }).catch(() => {})
    await W(600)
  }
  const login = async (ph, pin) => {
    await pg.evaluate(() => localStorage.clear()); await go('/')
    await pg.fill('input[type=tel]', ph); await pg.fill('input[type=password]', pin)
    await pg.getByRole('button', { name: 'Kirish' }).click(); await W(3000)
  }
  const safe = async (name, fn) => { try { await fn() } catch (e) { console.log('XATO', name, e.message.split('\n')[0]) } }

  await go('/'); await pg.evaluate(() => localStorage.clear()); await go('/')
  await shot('01_login_empty')
  await pg.fill('input[type=tel]', '+998 90 000 00 01'); await pg.fill('input[type=password]', '1111')
  await shot('01_login_filled', 200)
  await pg.getByRole('button', { name: 'Kirish' }).click(); await W(3000)

  await safe('home', async () => {
    await shot('02_home_top'); await toText('Jarayonlar oqimi'); await shot('02_home_flow'); await scroll(5000); await shot('02_home_bottom'); await scroll(0)
  })
  await safe('settings', async () => { await pg.locator('header button').last().click(); await shot('03_settings'); await close() })
  await safe('prices', async () => { await click('Narxlar', true); await shot('04_prices'); await click('Retsept:'); await shot('05_recipe'); await close() })

  await safe('workers', async () => {
    await go('/kassa'); await toText('+ Yangi xodim'); await shot('06_workers')
    await click('+ Yangi xodim')
    const sh = pg.locator('.sheet-wrap.open')
    await sh.getByPlaceholder('Masalan: Otabek Nazarov').fill('Otabek Nazarov')
    await sh.getByText('Zuvalachi', { exact: true }).click()
    await sh.locator('input[type=tel]').fill('+998 90 555 55 55')
    await sh.getByPlaceholder('4 ta raqam').fill('2580')
    await sh.locator('input').nth(1).focus().catch(() => {})
    await shot('07_new_worker'); await close()
    await pg.locator('.wcard').first().click(); await shot('07_worker_card'); await close()
  })

  await safe('newbatch', async () => {
    await go('/'); await click('Yangi xamir', true); await shot('08_new_batch')
    await pg.evaluate(() => { const s = document.querySelector('.sheet-wrap.open .sheet'); if (s) s.scrollTo(0, 99999) }); await shot('08_new_batch_bottom'); await close()
  })

  await safe('prod', async () => {
    await go('/prod'); await shot('09_prod')
    await click('Jarayonda', true); await shot('09_prod_work')
    await pg.locator('.card').first().click(); await W(1200); await shot('10_batch')
    await toText('Jarayonlar bo‘yicha tannarx'); await shot('10_batch_costs'); await scroll(0)
    await pg.locator('button.primary').first().click(); await shot('11_advance'); await close()
    await pg.getByText('Xamirni bo‘lish').first().click(); await shot('12_split'); await close()
  })
  await safe('result', async () => {
    await go('/prod'); await click('Sotuvda', true); await pg.locator('.card').first().click(); await W(1200)
    await toText('Sotuv natijasi'); await shot('13_batch_result')
  })

  await safe('sell', async () => {
    await go('/'); await click('Non sotish', true); await shot('14_sell')
    await pg.locator('.sheet-wrap.open').getByText('Qarzga', { exact: true }).click(); await shot('14_sell_debt'); await close()
  })
  await safe('sales', async () => { await go('/sales'); await shot('15_sales'); await toText('Savdolar ro‘yxati'); await shot('15_sales_list') })
  await safe('cust', async () => { await go('/cust'); await shot('16_customers'); await pg.locator('.wcard').first().click(); await shot('16_customer_card'); await close() })
  await safe('med', async () => { await go('/med'); await shot('17_mediators'); await pg.locator('.mcard').first().click(); await shot('17_mediator_card'); await close() })

  await safe('kassa', async () => {
    await go('/kassa'); await shot('18_kassa'); await toText('Bugungi kassa harakati'); await shot('18_kassa_ops'); await scroll(0)
    await click('Ishchiga pul berish', true); await shot('19_pay'); await close()
    await click('Boshqa chiqim'); await shot('20_expense'); await close()
  })
  await safe('supply', async () => {
    await go('/supply'); await shot('21_supply'); await toText('So‘nggi xaridlar'); await shot('21_supply_recent')
    await pg.locator('.wcard').first().click(); await shot('21_supplier_card'); await close()
    await go('/supply'); await pg.locator('.fab').click(); await shot('22_purchase'); await close()
  })
  await safe('stock', async () => { await go('/stock'); await shot('23_stock') })
  await safe('report', async () => { await go('/report'); await shot('24_report'); await toText('Ta’minotchilar'); await shot('24_report_bottom') })
  await safe('staff', async () => { await login('+998 90 111 11 11', '1111'); await shot('25_staff_tasks'); await login('+998 90 444 44 44', '1111'); await shot('25_seller') })
  await br.close()
})()
