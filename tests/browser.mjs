import assert from 'node:assert/strict'
import { mkdir, writeFile, readdir, access } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { createServer } from 'vite'
const local = process.env.GAME_URL
  ? null
  : await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
if (local) await local.listen()
const base = process.env.GAME_URL ?? 'http://127.0.0.1:' + local.httpServer.address().port,
  out = path.resolve('test-results')
await mkdir(out, { recursive: true })
async function browserPath() {
  const standard = chromium.executablePath(),
    cache = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : ''
  const binaries = [process.env.CHROME_PATH, standard]
  if (cache) {
    const names = (await readdir(cache).catch(() => []))
      .filter((n) => /^chromium-\d+$/.test(n))
      .sort()
      .reverse()
    for (const n of names)
      binaries.push(
        path.join(cache, n, 'chrome-win64', 'chrome.exe'),
        path.join(cache, n, 'chrome-win', 'chrome.exe')
      )
  }
  if (process.env.ProgramFiles)
    binaries.push(path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'))
  for (const file of binaries) {
    if (
      file &&
      (await access(file).then(
        () => true,
        () => false
      ))
    )
      return file
  }
  return undefined
}
const executablePath = await browserPath()
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const context = await browser.newContext({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.setDefaultTimeout(35000)
const errors = [],
  badRequests = [],
  external = [],
  logs = [],
  checks = []
const snap = () => page.evaluate(async () => window.__TIANFU_DEV__.snapshot())
const note = (label, value = true) => {
  checks.push({ label, value })
  console.log(label, JSON.stringify(value))
}
const mode = (m) =>
  page.waitForFunction((expected) => window.__TIANFU_DEV__.mode === expected, m, { timeout: 45000 })
const key = async (k) => {
  await page.keyboard.press(k)
}
const elapsedFrames = async (n) => {
  const f = (await snap()).frames
  await page.waitForFunction((until) => window.__TIANFU_DEV__.engine.frames >= until, f + n, {
    timeout: 60000,
  })
}
async function hold(k, n) {
  const start = await page.evaluate(async () => window.__TIANFU_DEV__.g.city.roads.time)
  await page.keyboard.down(k)
  try {
    await page.waitForFunction(
      (until) => window.__TIANFU_DEV__.g.city.roads.time >= until,
      start + Math.max(n / 60, 0.18)
    )
  } finally {
    await page.keyboard.up(k)
  }
}
page.on('pageerror', (e) => {
  errors.push(String(e))
  console.error('PAGE', e)
})
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) {
    logs.push(m.text())
    if (m.type() === 'error' || /WebGL.*error|AudioContext.*not allowed/i.test(m.text())) {
      errors.push(m.text())
      console.error('CONSOLE', m.text().slice(0, 600))
    }
  }
})
page.on('request', (r) => {
  if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
    external.push(r.url())
})
page.on('response', (r) => {
  if (r.status() >= 400) badRequests.push([r.status(), r.url()])
})
try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '开始游戏' }).waitFor()
  await elapsedFrames(2)
  await page.screenshot({ path: path.join(out, '01-title.png') })
  note('主菜单渲染', await snap())
  await page.getByRole('button', { name: '开始游戏' }).click()
  await key('Space')
  await mode('play')
  await elapsedFrames(2)
  const first = await snap()
  assert.equal(first.cash, 500)
  assert.equal(first.people, 104)
  assert.equal(first.driverCount, 34)
  const dimensions = await page.locator('#world').boundingBox()
  assert.equal(dimensions.width, 1120)
  assert.equal(dimensions.height, 700)
  const shot = await page.screenshot({ path: path.join(out, '02-play.png') }),
    png = PNG.sync.read(shot),
    bins = new Set()
  let sum = 0,
    n = 0,
    lit = 0
  for (let y = 130; y < png.height - 150; y += 5)
    for (let x = 150; x < png.width - 150; x += 5) {
      const i = (y * png.width + x) * 4,
        r = png.data[i],
        g = png.data[i + 1],
        b = png.data[i + 2]
      bins.add((r >> 4) * 256 + (g >> 4) * 16 + (b >> 4))
      sum += (r + g + b) / 3
      n++
      if (r + g + b > 45 && r + g + b < 740) lit++
    }
  assert.ok(bins.size > 25 && lit / n > 0.3 && sum / n > 14 && sum / n < 235)
  note('全屏场景像素', {
    width: dimensions.width,
    height: dimensions.height,
    colorBins: bins.size,
    mean: Math.round(sum / n),
    calls: first.calls,
  })
  assert.ok(first.calls > 0 && first.calls < 260)
  for (const k of ['w', 'a', 's', 'd']) {
    const a = await snap()
    await hold(k, 4)
    await elapsedFrames(1)
    const b = await snap()
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.05, '移动 ' + k + ' ' + JSON.stringify([a, b]))
  }
  note('W/A/S/D 四向移动')
  await key('f')
  await page.waitForFunction(() => window.__TIANFU_DEV__.snapshot().ride === 0)
  await hold('w', 6)
  await key('c')
  await key('r')
  await elapsedFrames(2)
  const drive = await snap()
  assert.equal(drive.channel, 1)
  note('F 上车、驾驶、镜头与电台', drive)
  await page.screenshot({ path: path.join(out, '03-drive.png') })
  await key('f')
  await elapsedFrames(2)
  assert.equal((await snap()).ride, -1)
  await key('m')
  await mode('map')
  const map = page.locator('.map-area canvas')
  const rect = await map.boundingBox()
  await map.click({ position: { x: rect.width * 0.64, y: rect.height * 0.48 } })
  await elapsedFrames(3)
  assert.ok(await page.evaluate(async () => !!window.__TIANFU_DEV__.nav.marker))
  await page.screenshot({ path: path.join(out, '04-map.png') })
  await map.click({ button: 'right' })
  await elapsedFrames(1)
  assert.equal(await page.evaluate(async () => window.__TIANFU_DEV__.nav.marker), null)
  await key('m')
  await mode('play')
  note('地图标点与清除')
  await key('p')
  await mode('phone')
  await page.getByRole('button', { name: '手动保存' }).click()
  assert.match(await page.locator('.phone-panel output').innerText(), /已保存/)
  await key('Tab')
  await mode('play')
  const w = await snap()
  await key('t')
  await elapsedFrames(1)
  await key('y')
  await elapsedFrames(1)
  const changed = await snap()
  assert.notEqual(changed.time, w.time)
  assert.notEqual(changed.weather, w.weather)
  note('手机、存档、时段与天气')
  const landmarkCalls = []
  for (const [id, label] of [
    [1, '春熙路 · 太古里'],
    [2, '金融城 · 天府双塔'],
  ]) {
    await key('F9')
    await mode('debug')
    await page.getByRole('button', { name: label, exact: true }).click()
    await mode('play')
    await elapsedFrames(3)
    const s = await snap()
    assert.equal(s.zone, id)
    landmarkCalls.push(s.calls)
    await page.screenshot({ path: path.join(out, 'zone-' + id + '.png') })
  }
  assert.ok(landmarkCalls.every((n) => n > 0 && n < 260))
  note('F9 地标瞬移与渲染调用', landmarkCalls)
  await key('Escape')
  await mode('pause')
  await page.getByRole('button', { name: '保存进度' }).click()
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '继续游戏' }).click()
  await mode('play')
  assert.equal((await snap()).zone, 2)
  note('刷新后继续游戏')
  if (!process.env.SMOKE_ONLY) {
    const { verifyRenderBudget } = await import('./budget.mjs')
    note('六区高画质绘制调用', await verifyRenderBudget(page))
    const { verifyMissionSave } = await import('./resume.mjs')
    note('任务车辆、竞速进度跨刷新恢复', await verifyMissionSave(page))
    const { verifySystems } = await import('./systems.mjs')
    note('子系统运行回归', await verifySystems(page))
    const { verifyAudio } = await import('./audio.mjs')
    note('Web Audio 电台与音效实际输出', await verifyAudio(page))
    const { verifyDrivingRoutes } = await import('./routes.mjs')
    note('三条驾驶任务连续行驶', await verifyDrivingRoutes(browser, base))
    const { verifyProduction } = await import('./production.mjs')
    note('离线生产包运行', await verifyProduction(browser))
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(badRequests, [])
  assert.deepEqual(external, [])
  note('异常、失败请求、外部资源', {
    errors: errors.length,
    badRequests: badRequests.length,
    external: external.length,
  })
} finally {
  await writeFile(
    path.join(out, 'browser-report.json'),
    JSON.stringify({ checks, errors, badRequests, external, logs }, null, 2)
  )
  await browser.close()
  if (local) await local.close()
}
