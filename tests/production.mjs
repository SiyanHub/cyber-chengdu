import assert from 'node:assert/strict'
import { preview } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
export async function verifyProduction(browser) {
  const cli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
  await promisify(execFile)(process.execPath, [cli, 'build'], {
    env: { ...process.env, NODE_ENV: 'production' },
    windowsHide: true,
  })
  const host = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  const base = 'http://127.0.0.1:' + host.httpServer.address().port
  const context = await browser.newContext({ viewport: { width: 960, height: 600 } }),
    page = await context.newPage(),
    errors = [],
    unexpected = [],
    missing = []
  try {
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      unexpected.push(url)
      return route.abort()
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) missing.push(r.url())
    })
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: '画质与声音' }).click()
    await page.locator('#quality').selectOption('medium')
    await page.locator('#quality').selectOption('low')
    await page.getByRole('button', { name: '返回', exact: true }).click()
    await page.getByRole('button', { name: '操作指南' }).click()
    assert.equal(await page.locator('.keylist>div').count(), 13)
    await page.getByRole('button', { name: '返回', exact: true }).click()
    await page.getByRole('button', { name: '开始游戏' }).click()
    await page.keyboard.press('Space')
    await page.locator('.hud:not([hidden])').waitFor()
    await page.keyboard.press('f')
    await page.locator('#drive:not([hidden])').waitFor()
    await page.keyboard.press('p')
    await page.getByRole('button', { name: '手动保存' }).click()
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('tianfu.world.v1')))
    assert.equal(persisted.ride, 0)
    assert.equal(persisted.cash, 500)
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByRole('button', { name: '继续游戏' }).click()
    await page.locator('#drive:not([hidden])').waitFor()
    assert.equal(await page.evaluate(() => typeof window.__TIANFU_DEV__), 'undefined')
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    assert.deepEqual(missing, [])
    return {
      render: '高画质菜单，中低画质切换，低画质实际驾驶',
      persistedRide: persisted.ride,
      external: unexpected.length,
      errors: errors.length,
      missing: missing.length,
    }
  } finally {
    await context.close()
    await new Promise((resolve, reject) => host.httpServer.close((e) => (e ? reject(e) : resolve())))
  }
}
