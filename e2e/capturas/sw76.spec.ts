// TEMPORAL (card #76): qué falla sin conexión en WebKit. Se borra antes de la PR.
import { test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('sin conexión en WebKit: qué pide, qué falla y qué contesta el service worker', async ({ page, context }) => {
  test.setTimeout(120_000)
  const log: string[] = []
  page.on('console', (m) => log.push(`console.${m.type()}: ${m.text()} @ ${m.location().url}`))
  page.on('pageerror', (e) => log.push(`pageerror: ${e.name}: ${e.message}\n${(e.stack ?? '').slice(0, 400)}`))
  page.on('requestfailed', (r) => log.push(`requestfailed: ${r.resourceType()} ${r.url()} ${r.failure()?.errorText}`))
  page.on('response', (r) => { if (!r.ok() || r.fromServiceWorker()) log.push(`response: ${r.status()} sw=${r.fromServiceWorker()} ${r.request().resourceType()} ${r.url()}`) })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Navegación principal' }).waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload()
  await page.waitForTimeout(2_000)
  log.push('=== OFFLINE ===')
  await context.setOffline(true)
  for (const hash of ['#inicio', '#deck-builder', '#probability-lab', '#life']) {
    log.push(`=== goto ${hash} ===`)
    await page.goto(`/${hash}`)
    await page.waitForTimeout(2_000)
    log.push(`=== reload ${hash} ===`)
    await page.reload().catch((e) => log.push(`reload threw: ${e}`))
    await page.waitForTimeout(3_000)
  }
  // ¿El SW contesta un fetch con cache: 'reload'?
  log.push('fetch reload: ' + (await page.evaluate(async () => {
    const href = (document.querySelector('link[rel="modulepreload"]') as HTMLLinkElement | null)?.href ?? (document.querySelector('script[type="module"]') as HTMLScriptElement | null)?.src
    try { const r = await fetch(href!, { cache: 'reload' }); return `${href} ${r.status}` } catch (e) { return `${href} ERROR ${e}` }
  })))
  log.push('fetch default: ' + (await page.evaluate(async () => {
    const href = (document.querySelector('script[type="module"]') as HTMLScriptElement | null)?.src
    try { const r = await fetch(href!); return `${href} ${r.status}` } catch (e) { return `${href} ERROR ${e}` }
  })))
  console.log('LOG76\n' + log.join('\n') + '\nFIN76')
})
