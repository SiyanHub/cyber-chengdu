import assert from 'node:assert/strict'
export async function verifyRenderBudget(page) {
  const districts = [
    '天府广场',
    '春熙路 · 太古里',
    '金融城 · 天府双塔',
    '九眼桥 · 府南河',
    '锦里 · 宽窄巷子',
    '东郊记忆',
  ]
  const samples = []
  for (const label of districts) {
    await page.keyboard.press('F9')
    await page.getByRole('button', { name: label, exact: true }).click()
    const counts = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const g = window.__TIANFU_DEV__,
            values = []
          const read = () => {
            values.push(g.engine.calls)
            if (values.length < 9) requestAnimationFrame(read)
            else resolve(values.slice(2))
          }
          requestAnimationFrame(read)
        })
    )
    assert.ok(
      counts.every((n) => n > 0 && n < 260),
      '渲染预算 ' + label
    )
    samples.push({ district: label, max: Math.max(...counts) })
  }
  return samples
}
