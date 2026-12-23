import assert from 'node:assert/strict'
export async function verifyDrivingRoutes(browser, base) {
  const context = await browser.newContext(),
    page = await context.newPage(),
    errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  try {
    await page.goto(base)
    await page.getByRole('button', { name: '开始游戏' }).click()
    await page.keyboard.press('Space')
    await page.waitForFunction(() => window.__TIANFU_DEV__.mode === 'play')
    const routes = await page.evaluate(async () => {
      const app = window.__TIANFU_DEV__,
        g = app.g,
        jobs = app.jobs,
        p = g.player,
        city = g.city,
        dt = 1 / 60
      const { JOBS } = await import('/src/systems/MissionSystem.ts')
      app.engine.stop()
      const results = []
      // Only the initial trip to each job's starting gate is skipped. Each journey goes through
      // the regular input manager, traffic, vehicle dynamics, mission and wanted systems.
      for (const id of [0, 1, 4]) {
        if (p.ride) p.exit(city.physics)
        const job = JOBS[id]
        p.teleport(job.start.x, 0, job.start.z)
        jobs.request(id)
        if (id === 4) {
          p.toggleRide(g.fleet, city.physics)
          app.fixed(dt)
        }
        let previous = -1,
          route = [],
          leg = 1,
          steps = 0
        const cash = g.state.cash
        while (steps < 60 * 160 && jobs.active && app.mode === 'play') {
          const v = p.ride,
            target = jobs.target
          if (!target || !v) break
          if (previous !== jobs.active.step) {
            route = city.roads.path(v.p, target)
            previous = jobs.active.step
            leg = Math.min(1, route.length - 1)
          }
          const point = route[leg]
          if (leg < route.length - 1 && (point.x - v.p.x) ** 2 + (point.z - v.p.z) ** 2 < 75) leg++
          const next = route[leg],
            dx = next.x - v.p.x,
            dz = next.z - v.p.z,
            angle = Math.atan2(dx, dz) - v.yaw,
            diff = Math.atan2(Math.sin(angle), Math.cos(angle))
          const cruise = 26 * (Math.abs(diff) > 1 ? 0.36 : Math.abs(diff) > 0.48 ? 0.7 : 1),
            desired = Math.min(cruise, Math.max(5, Math.hypot(dx, dz) * 0.78))
          const keys = g.input.held
          keys.clear()
          if (v.long < desired) keys.add('KeyW')
          else if (v.long > desired + 1) keys.add('KeyS')
          if (diff > 0.05) keys.add('KeyA')
          else if (diff < -0.05) keys.add('KeyD')
          app.fixed(dt)
          steps++
        }
        if (!g.state.completed.includes(id) || jobs.active || g.state.cash !== cash + job.reward)
          throw new Error('连续驾驶未完成 ' + job.name)
        results.push({
          name: job.name,
          seconds: Number((steps / 60).toFixed(2)),
          reward: g.state.cash - cash,
        })
        g.input.clear()
      }
      return results
    })
    assert.deepEqual(errors, [])
    return routes
  } finally {
    await context.close()
  }
}
