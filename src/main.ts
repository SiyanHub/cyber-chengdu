/// <reference types="vite/client" />
import './ui/style.css'
import { Game } from './core/Game'
const root = document.querySelector<HTMLElement>('#ui')!,
  canvas = document.querySelector<HTMLCanvasElement>('#world')!
function fatal(message: string) {
  root.replaceChildren()
  const box = document.createElement('section')
  box.className = 'fatal'
  const title = document.createElement('h2')
  title.textContent = '城市渲染中断'
  const detail = document.createElement('p')
  detail.textContent = message
  const retry = document.createElement('button')
  retry.textContent = '重新启动'
  retry.onclick = () => location.reload()
  box.append(title, detail, retry)
  root.append(box)
}
let game: Game
try {
  const fresh = sessionStorage.getItem('tianfu.fresh') === '1'
  if (fresh) sessionStorage.removeItem('tianfu.fresh')
  game = new Game(root, canvas, fresh)
} catch (e) {
  fatal(e instanceof Error ? e.message : String(e))
  throw e
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  game.engine.stop()
  fatal('图形上下文已丢失。重新启动可继续最近的存档。')
})
window.addEventListener('error', (e) => {
  game?.engine.stop()
  fatal(e.message)
})
if (import.meta.env.DEV) Object.defineProperty(window, '__TIANFU_DEV__', { value: game, configurable: true })
