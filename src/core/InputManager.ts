export class InputManager {
  held = new Set<string>()
  private pressed = new Set<string>()
  private buttonPress = new Set<number>()
  buttons = new Set<number>()
  dx = 0
  dy = 0
  wheel = 0
  active = false
  sensitivity = 1
  unlock?: () => void
  lockLost?: () => void
  constructor(readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return
      if (['Tab', 'Space', 'F9', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
      if (!e.repeat) {
        this.pressed.add(e.code)
        this.unlock?.()
      }
      this.held.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.held.delete(e.code))
    canvas.addEventListener('pointerdown', (e) => {
      this.unlock?.()
      if (!this.active) return
      this.buttons.add(e.button)
      this.buttonPress.add(e.button)
      if (!document.pointerLockElement)
        try {
          const r = canvas.requestPointerLock?.()
          r?.catch(() => {})
        } catch {
          /* The drag gesture also controls the camera. */
        }
    })
    window.addEventListener('pointerup', (e) => this.buttons.delete(e.button))
    window.addEventListener('pointermove', (e) => {
      if (this.active && (document.pointerLockElement === canvas || this.buttons.size)) {
        this.dx += e.movementX
        this.dy += e.movementY
      }
    })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.active) {
          e.preventDefault()
          this.wheel += Math.sign(e.deltaY)
        }
      },
      { passive: false }
    )
    let locked = false
    document.addEventListener('pointerlockchange', () => {
      const current = document.pointerLockElement === canvas
      if (locked && !current && this.active) this.lockLost?.()
      locked = current
    })
    window.addEventListener('blur', () => this.clear())
    document.addEventListener('visibilitychange', () => this.clear())
  }
  take(code: string) {
    return this.pressed.delete(code)
  }
  click(button: number) {
    return this.buttonPress.delete(button)
  }
  down(code: string) {
    return this.held.has(code)
  }
  axis(positive: string, negative: string) {
    return Number(this.down(positive)) - Number(this.down(negative))
  }
  endStep() {
    this.pressed.clear()
    this.buttonPress.clear()
    this.dx = 0
    this.dy = 0
    this.wheel = 0
  }
  clear() {
    this.held.clear()
    this.buttons.clear()
    this.endStep()
  }
  enable(active: boolean) {
    this.active = active
    this.clear()
    if (!active && document.pointerLockElement) document.exitPointerLock()
  }
}
