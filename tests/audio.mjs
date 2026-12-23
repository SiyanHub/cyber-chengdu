export async function verifyAudio(page) {
  return page.evaluate(async () => {
    const app = window.__TIANFU_DEV__,
      audio = app.audio,
      radio = app.radio
    audio.muteWorld(true)
    audio.update(null, false, false)
    radio.update(false)
    const analyser = audio.ctx.createAnalyser()
    analyser.fftSize = 2048
    audio.master.connect(analyser)
    const data = new Float32Array(analyser.fftSize),
      sleep = (n) => new Promise((r) => setTimeout(r, n))
    async function peak(play, windows) {
      let loudest = 0
      for (let n = 0; n < windows; n++) {
        play()
        await sleep(24)
        analyser.getFloatTimeDomainData(data)
        let sum = 0
        for (const v of data) sum += v * v
        loudest = Math.max(loudest, Math.sqrt(sum / data.length))
      }
      return Number(loudest.toFixed(5))
    }
    try {
      await sleep(1200)
      const channels = []
      for (let i = 0; i < 3; i++) {
        radio.channel = i
        radio.update(false)
        channels.push(await peak(() => radio.update(true), 18))
      }
      radio.channel = 3
      radio.update(false)
      await sleep(750)
      const silence = await peak(() => radio.update(false), 6)
      audio.effect('hit')
      const hit = await peak(() => {}, 5)
      if (channels.some((v) => v < 0.0005) || silence > 0.00025 || hit <= 0.0005)
        throw new Error('电台与静音输出 ' + [...channels, silence, hit])
      return { channelRMS: channels, offRMS: silence, hitRMS: hit }
    } finally {
      audio.master.disconnect(analyser)
      analyser.disconnect()
    }
  })
}
