import assert from 'node:assert/strict'
export async function verifyMissionSave(page) {
  const expected = await page.evaluate(() => {
    const app = window.__TIANFU_DEV__,
      g = app.g,
      p = g.player
    if (p.ride) p.exit(g.city.physics)
    p.teleport(398, 0, 305)
    app.jobs.request(1)
    p.teleport(401, 0, 393)
    app.jobs.fixed(1 / 60)
    p.exit(g.city.physics)
    const other = g.fleet.add(0, 398, 383, 0)
    p.enter(other)
    app.change('phone')
    app.save(false)
    return {
      x: app.jobs.assigned.p.x,
      z: app.jobs.assigned.p.z,
      step: app.jobs.active.step,
      count: app.jobs.rivals.length,
    }
  })
  await page.getByRole('button', { name: '手动保存' }).click()
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '继续游戏' }).click()
  await page.waitForFunction(() => window.__TIANFU_DEV__.mode === 'play')
  const actual = await page.evaluate(() => {
    const app = window.__TIANFU_DEV__
    const car = app.jobs.assigned
    const result = {
      x: car.p.x,
      z: car.p.z,
      step: app.jobs.active.step,
      count: app.jobs.rivals.length,
      distinct: car !== app.g.player.ride,
      other: app.g.player.ride?.kind,
    }
    app.jobs.abandon()
    app.g.player.exit(app.g.city.physics)
    app.eco.wanted.clear()
    app.save(false)
    return result
  })
  assert.equal(actual.distinct, true)
  assert.equal(actual.other, 0)
  assert.equal(actual.step, expected.step)
  assert.equal(actual.count, 3)
  assert.ok(Math.hypot(actual.x - expected.x, actual.z - expected.z) < 0.2)
  return actual
}
