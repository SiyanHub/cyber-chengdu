// This suite runs the actual game systems inside the same Chromium page as the input tests.
// It positions actors at fixtures to exercise long routes and time-dependent outcomes deterministically.
export async function verifySystems(page) {
  return page.evaluate(async () => {
    const app = window.__TIANFU_DEV__,
      g = app.g,
      p = g.player,
      s = g.state,
      city = g.city,
      eco = app.eco,
      jobs = app.jobs,
      acts = app.acts,
      w = eco.wanted,
      dt = 1 / 60
    const [{ JOBS, DELIVERY, CIRCUIT }, { CHIPS, JUMPS }, { STORES }, { PhysicsWorld, rayOBB }, { CARS }] =
      await Promise.all([
        import('/src/systems/MissionSystem.ts'),
        import('/src/world/Landmarks.ts'),
        import('/src/world/PropsManager.ts'),
        import('/src/core/PhysicsWorld.ts'),
        import('/src/entities/VehicleCatalog.ts'),
      ])
    const ok = (v, msg) => {
      if (!v) throw new Error(msg)
    }
    const results = {},
      vec = (x = 0, y = 0, z = 0) => p.p.clone().set(x, y, z)
    const tick = (n, fn) => {
      for (let i = 0; i < n; i++) fn(dt)
    }
    const warp = (x, z, y = city.physics.ground(x, z)) => {
      p.teleport(x, y, z)
      p.moving = 0
    }
    const foot = () => {
      if (p.ride) p.exit(city.physics)
      p.moving = 0
    }
    const start = (id) => {
      foot()
      const j = JOBS[id]
      warp(j.start.x, j.start.z)
      ok(jobs.request(id), '未接取 ' + j.name)
      ok(jobs.active.stage === 0, '任务集合点 ' + id)
    }
    const done = (id, cash) => {
      ok(
        !jobs.active && s.completed.includes(id) && s.cash === cash + JOBS[id].reward,
        '任务奖励或清理 ' + JOBS[id].name
      )
    }
    app.engine.stop()
    g.input.clear()
    app.change('play')
    const box = new PhysicsWorld()
    box.add(0, 0, 4, 6, 4)
    const body = vec(-2.55, 0, -2)
    box.slide(body, 1.1, 1.3, 0.5)
    ok(body.x <= -2.49 && body.z > -0.8, 'X/Z 分轴滑动')
    ok(Math.abs(box.ray(vec(-6, 1, 0), vec(1, 0, 0), 20) - 4) < 0.001, '空间哈希射线')
    ok(Math.abs(box.castDown(0, 7, 0, 10) - 3) < 0.01, '向下轮胎射线')
    ok(rayOBB(vec(-5, 1, 0), vec(1, 0, 0), vec(), Math.PI / 2, 2, 2, 5, 20) < 3, '旋转车辆包围盒')
    const bad = vec(624, -8, 0)
    ok(city.physics.recover(bad) && Math.abs(bad.x) <= 500 && bad.y >= 0, '越界回路网')
    const path = city.roads.path({ x: 390, z: 150 }, { x: 400, z: 350 }),
      crossings = path.filter((n, i) => i && n.z >= 250 && path[i - 1].z <= 200)
    ok(crossings.length && crossings.every((n) => n.x === 0 || n.x === 200), '跨河 A*')
    const signal = city.roads.nodes[20]
    city.roads.time = 0
    const initial = city.roads.green(signal, true)
    city.roads.time = 10
    ok(city.roads.green(signal, true) !== initial, '红绿灯周期')
    results.physics = {
      directedNodes: city.roads.nodes.length,
      staticColliders: city.physics.all.length,
      crossings: crossings.map((n) => n.x),
    }
    // Accelerate a stock car, then exercise lateral grip and braking with its production integrator.
    const car = g.fleet.add(0, -499, -470, 0),
      drive = { gas: 1, steer: 0, brake: false, boost: true }
    tick(100, (f) => car.update(f, drive, city.physics, g.fx))
    ok(car.speed > 125 && car.nitro < 90, '氮气加速 ' + car.speed)
    const beforeBrake = car.speed
    drive.brake = true
    drive.boost = false
    drive.steer = 1
    drive.gas = 0
    tick(22, (f) => car.update(f, drive, city.physics, g.fx))
    ok(car.speed < beforeBrake && car.slip > 0.4 && car.yaw > 0.1, '漂移抓地与减速')
    const sink = g.fleet.add(1, 40, 222)
    p.enter(sink)
    sink.update(dt, drive, city.physics, g.fx)
    p.update(dt, g.input, city.physics, 0)
    ok(sink.sunk && !p.ride, '落水车辆弹出')
    tick(4, (f) => p.update(f, g.input, city.physics, 0))
    ok(p.swimming, '游泳切换')
    warp(40, 202.5, -0.8)
    g.input.held.add('KeyW')
    tick(115, (f) => p.update(f, g.input, city.physics, Math.PI))
    g.input.clear()
    ok(p.p.z < 200 && p.p.y >= -0.18, '石阶爬岸 ' + p.p.toArray())
    const blast = g.fleet.add(0, -451, -449),
      neighbor = g.fleet.add(4, -447, -449)
    blast.hit(1000, 0, 0)
    tick(130, (f) => blast.update(f, drive, city.physics, g.fx))
    ok(!blast.alive && neighbor.hp < neighbor.spec.hp, '延迟爆炸冲击波')
    results.driving = {
      catalog: CARS.length,
      boostKmh: Math.round(beforeBrake),
      swimming: true,
      explosion: true,
    }
    s.cash = 10000
    s.hp = 24
    s.armor = 0
    warp(STORES[0].x, STORES[0].z)
    ok(acts.interact() && s.hp === 100 && s.armor === 100 && s.cash === 9950, '火锅交易')
    for (const id of [0, 1, 2]) ok(acts.buy(id), '军火交易 ' + id)
    ok(s.owned.every(Boolean) && s.mags[2] === 30 && s.mags[3] === 6 && s.ammo[3] >= 24, '武器与备弹')
    s.gun = 1
    s.mags[1] = 2
    s.ammo[1] = 30
    g.weapons.reload(p)
    tick(68, (f) => g.weapons.update(f, p, g.input, g.engine.camera, []))
    ok(s.mags[1] === 12 && s.ammo[1] === 20, '装填守恒')
    warp(-500, -461)
    const strikes = []
    for (const gun of [0, 1, 2, 3]) {
      s.gun = gun
      p.yaw = 0
      p.aiming = true
      p.animate()
      let hits = 0
      const target = {
        p: vec(-500, 0, -461 + (gun ? 5 : 1.7)),
        yaw: 0,
        width: 2.1,
        height: 2,
        depth: 1.2,
        alive: true,
        team: 'gang',
        hit: () => hits++,
      }
      const cam = g.engine.camera
      cam.position.set(-500, 1.65, -464)
      cam.lookAt(target.p.x, 1.1, target.p.z)
      cam.updateMatrixWorld()
      tick(50, (f) => g.weapons.update(f, p, g.input, cam, [target]))
      g.input.canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }))
      tick(gun === 2 ? 16 : 1, (f) => g.weapons.update(f, p, g.input, cam, [target]))
      g.input.canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }))
      g.input.endStep()
      ok(gun === 3 ? hits === 7 : gun === 2 ? hits >= 3 : hits === 1, '武器命中数 ' + gun + ' / ' + hits)
      strikes.push(hits)
    }
    results.weaponHits = strikes
    s.gun = 1
    w.clear()
    const patrol = eco.traffic.routes.find((r) => r.v.alive && r.v.active).v
    warp(patrol.p.x, patrol.p.z)
    p.toggleRide(g.fleet, city.physics)
    eco.fixed(dt)
    ok(p.ride && w.stars >= 1 && eco.peds.actors.some((a) => a.mood === 'FLEE'), '抢车及司机逃跑')
    w.clear()
    foot()
    results.economy = {
      guns: s.owned.length,
      stock: s.ammo.slice(1),
      drivers: eco.traffic.routes.length,
      walkers: eco.peds.actors.length,
    }
    const clock = app.audio
    ok(clock.ctx?.state === 'running', 'Web Audio 首次手势解锁')
    const chans = []
    for (let i = 0; i < 4; i++) {
      chans.push(app.radio.channel)
      app.radio.update(true)
      app.radio.change()
    }
    ok(new Set(chans).size === 4, '三电台与关闭')
    for (let i = 0; i < 4; i++) {
      city.weather.set(i, i % 3)
      ok(city.weather.time === i, '环境预设 ' + i)
    }
    city.weather.set(0, 0)
    results.radio = chans
    // Use live mission acceptance, timeouts, checkpoint advancement and payouts.
    let money = s.cash
    start(0)
    tick(5410, (f) => jobs.fixed(f))
    ok(jobs.failed === 0 && !jobs.active, '限时失败')
    jobs.retry()
    ok(jobs.active?.id === 0 && p.ride?.kind === 2, '一键重试')
    for (const cp of DELIVERY) {
      warp(cp.x, cp.z)
      jobs.fixed(dt)
    }
    done(0, money)
    money = s.cash
    start(1)
    ok(jobs.rivals.length === 3 && p.ride.kind === 0, '竞速发车')
    const starts = jobs.rivals.map((r) => r.car.p.clone())
    tick(390, (f) => jobs.fixed(f))
    ok(
      jobs.rivals.every((r, i) => r.car.p.distanceTo(starts[i]) > 18),
      '三名 AI 车手实际起跑 ' + JSON.stringify(jobs.rivals.map((r) => [r.car.p.toArray(), r.leg, r.path]))
    )
    tick(6200, (f) => jobs.fixed(f))
    ok(
      jobs.rivals.every((r) => r.step === 12 && r.finish),
      '三辆竞赛车完整跑完赛道'
    )
    for (const cp of CIRCUIT) {
      warp(cp.x, cp.z)
      jobs.fixed(dt)
    }
    ok(jobs.failed === 1 && s.cash === money, '竞速失利不发奖金')
    jobs.retry()
    for (const cp of CIRCUIT) {
      warp(cp.x, cp.z)
      jobs.fixed(dt)
    }
    done(1, money)
    money = s.cash
    start(2)
    warp(151, -27)
    tick(250, (f) => jobs.fixed(f))
    warp(145, -20)
    jobs.fixed(dt)
    ok(jobs.active.charge === 0, '离开终端应打断')
    warp(151, -27)
    tick(490, (f) => jobs.fixed(f))
    ok(s.hacked && w.stars === 3 && jobs.active.stage === 1, '大屏接管与三星')
    const paintCar = g.fleet.add(0, 350, -306)
    p.enter(paintCar)
    paintCar.hp = 21
    const oldPaint = paintCar.paint
    acts.fixed(dt)
    jobs.fixed(dt)
    ok(
      !jobs.active &&
        s.completed.includes(2) &&
        w.stars === 0 &&
        paintCar.hp === paintCar.spec.hp &&
        oldPaint !== paintCar.paint &&
        s.cash === money - 200 + 4000,
      '付费喷漆消星与任务结算'
    )
    money = s.cash
    start(3)
    ok(
      eco.enemies.actors.filter((e) => e.team === 'gang').length === 8 &&
        eco.drones.actors.filter((e) => e.faction === 'gang').length === 2,
      '锦里敌群'
    )
    // Aim through the center ray, fire from the actual muzzle and count hitmarkers for every target.
    let hitmarks = 0
    const unsub = g.bus.on('hit', () => hitmarks++)
    const gang = [
      ...eco.enemies.actors.filter((e) => e.team === 'gang'),
      ...eco.drones.actors.filter((e) => e.faction === 'gang'),
    ]
    s.gun = 1
    s.ammo[1] = 150
    for (const target of gang) {
      let placed = false
      for (const [dx, dz] of [
        [0, -3],
        [3, 0],
        [-3, 0],
        [0, 3],
      ]) {
        const x = target.p.x + dx,
          z = target.p.z + dz
        if (
          !city.physics.blocked(x, z, 0.36, target.p.y) &&
          city.physics.visible(vec(x, target.p.y + 1.5, z), vec(target.p.x, target.p.y + 1, target.p.z))
        ) {
          warp(x, z, target.p.y)
          placed = true
          break
        }
      }
      ok(placed, '敌人位置必须可接近 ' + target.id)
      p.yaw = Math.atan2(target.p.x - p.p.x, target.p.z - p.p.z)
      p.aiming = true
      p.animate()
      const cam = g.engine.camera
      cam.position.copy(p.p)
      cam.position.y += 1.75
      const aim = target.p.clone()
      aim.y += target.height * 0.74
      cam.lookAt(aim)
      cam.updateMatrixWorld()
      for (let shots = 0; target.alive && shots < 9; shots++) {
        if (!s.mags[1]) {
          g.weapons.reload(p)
          tick(65, (f) => g.weapons.update(f, p, g.input, cam, [target]))
        }
        const ev = new PointerEvent('pointerdown', { button: 0 })
        g.input.canvas.dispatchEvent(ev)
        g.weapons.update(dt, p, g.input, cam, [target])
        g.input.canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }))
        g.input.endStep()
        tick(16, (f) => g.weapons.update(f, p, g.input, cam, [target]))
      }
      ok(!target.alive, '准星射击未命中目标 ' + target.id)
    }
    unsub()
    ok(hitmarks >= 10, 'Hitmarker')
    jobs.fixed(dt)
    ok(jobs.active.stage === 1, '清场芯片生成')
    warp(-298, 49)
    jobs.fixed(dt)
    done(3, money)
    w.clear()
    money = s.cash
    start(4)
    p.toggleRide(g.fleet, city.physics)
    jobs.fixed(dt)
    ok(p.ride === jobs.assigned && w.stars === 4, '夺取任务装甲车')
    warp(350, -306)
    jobs.fixed(dt)
    done(4, money)
    results.missions = {
      paid: s.completed.slice(),
      checkpoints: [DELIVERY.length, CIRCUIT.length],
      hackSeconds: 8,
      combatHitmarkers: hitmarks,
    }
    foot()
    const beforeChips = s.cash
    for (const chip of CHIPS) {
      warp(chip.x, chip.z, chip.y)
      acts.fixed(dt)
    }
    ok(s.chips.length === 10 && s.cash === beforeChips + 10000, '十枚芯片逐枚支付')
    const gold = acts.summon(0, true)
    ok(gold?.paint === 0xf6c45d, '黄金 GT-R')
    const jumpMoney = s.cash
    for (const j of JUMPS) {
      const c = g.fleet.add(0, j.x, j.z, j.yaw)
      p.enter(c)
      const sn = Math.sin(j.yaw),
        cs = Math.cos(j.yaw)
      c.p.set(j.x + sn * 4.8, 2.75, j.z + cs * 4.8)
      c.v.set(sn * 33, 0, cs * 33)
      acts.fixed(dt)
      ok(app.engine.timeScale === 0.35 && c.air, '特技起跳 ' + s.jumps.length)
      tick(91, (f) => acts.realFrame(f))
      ok(app.engine.timeScale === 1, '恢复实时时间')
      for (let i = 0; i < 290 && c.air; i++) {
        c.update(dt, { gas: 0, steer: 0, brake: false, boost: false }, city.physics, g.fx)
        acts.fixed(dt)
      }
      ok(!c.air && c.alive && !c.sunk, '坡道可平稳落地 ' + j.x + ',' + j.z + ' / ' + c.p.toArray())
    }
    ok(s.jumps.length === 8 && s.cash === jumpMoney + 4000, '八次特技奖励 ' + s.jumps)
    results.activities = { chips: s.chips.length, jumps: s.jumps.length, gold: true }
    // Check all pursuit tiers, then put physical distance between units and the player.
    foot()
    warp(0, -400)
    w.clear()
    for (const [n, expected] of [
      [5, 1],
      [30, 2],
      [43, 3],
      [57, 4],
      [75, 5],
    ]) {
      w.add(n)
      ok(w.stars === expected, '通缉阈值 ' + expected)
    }
    tick(975, (f) => w.update(f))
    ok(w.units.length >= 3 && eco.drones.actors.filter((d) => d.faction === 'police').length >= 2, '五星编队')
    warp(-490, 495)
    tick(919, (f) => {
      eco.drones.update(f)
      w.update(f)
    })
    ok(w.stars === 0, '脱离视线十五秒')
    const free = g.fleet.add(1, 350, -320)
    p.enter(free)
    acts.fixed(dt)
    s.cash = 0
    w.setStars(2)
    warp(350, -306)
    acts.fixed(dt)
    ok(w.stars === 0 && s.cash === 0, '免费基础消星')
    foot()
    warp(3, -401)
    w.setStars(2)
    const officer = eco.enemies.spawn(3, -400, 'police')
    officer.seen = true
    tick(182, (f) => w.update(f))
    ok(app.mode === 'arrest', '被捕读条')
    app.frame(dt, 3.1)
    ok(app.mode === 'play' && s.stats.arrests === 1 && s.hp === 100, '治安署重生')
    s.cash = 55
    s.hp = 0
    app.fixed(dt)
    ok(app.mode === 'hospital' && s.cash === 0, '医疗费上限')
    app.frame(dt, 3.1)
    ok(app.mode === 'play' && s.stats.deaths === 1 && s.hp === 100, '华西医院重生')
    results.wanted = { maxStars: 5, escapeSeconds: 15, arrestSeconds: 3, hospital: true }
    app.save(false)
    const restored = app.saves.load()
    ok(
      restored.chips.length === 10 &&
        restored.jumps.length === 8 &&
        restored.completed.length === 5 &&
        restored.stats.deaths === 1,
      '持久化游戏状态'
    )
    return results
  })
}
