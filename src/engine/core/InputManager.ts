export interface InputActions {
  onBarrelRoll: () => void
  onOverdrive: () => void
  onEmp: () => void
  onPauseToggle: () => void
  onHangarDrag: (dx: number, dy: number) => void
  onHangarDragEnd: () => void
  onHangarZoom: (delta: number) => void
  onFirstInteract: () => void
}

/**
 * Unified PC + Mobile InputManager:
 * - PC: Seamless switching between Mouse screen-guidance and WASD/Arrow keys + hotkeys.
 * - Mobile: Single-finger relative touch drag anywhere on canvas (no thumb obstruction).
 * - Hangar: Pointer drag orbit + scroll zoom.
 */
export class InputManager {
  private dom: HTMLElement
  private actions: InputActions
  private mode: 'hangar' | 'flight' = 'hangar'

  private keys = new Set<string>()
  private controlSource: 'mouse' | 'keyboard' | 'touch' = 'mouse'

  // Normalized target position in corridor [-1..1, -1..1]
  public targetNormX = 0
  public targetNormY = 0

  private pointerActive = false
  private lastPointerX = 0
  private lastPointerY = 0
  private isTouchDevice = false

  // Bound handlers for clean unmount
  private handleKeyDown: (e: KeyboardEvent) => void
  private handleKeyUp: (e: KeyboardEvent) => void
  private handlePointerDown: (e: PointerEvent) => void
  private handlePointerMove: (e: PointerEvent) => void
  private handlePointerUp: (e: PointerEvent) => void
  private handleWheel: (e: WheelEvent) => void
  private handleContextMenu: (e: MouseEvent) => void

  constructor(dom: HTMLElement, actions: InputActions) {
    this.dom = dom
    this.actions = actions
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0

    this.handleKeyDown = (e) => {
      this.actions.onFirstInteract()
      const code = e.code
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault()
      }
      if (code === 'Escape' || code === 'KeyP') {
        this.actions.onPauseToggle()
        return
      }
      if (this.mode !== 'flight') return

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code.startsWith('Arrow')
      ) {
        this.controlSource = 'keyboard'
        this.keys.add(code)
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyJ') {
        this.actions.onBarrelRoll()
      } else if (code === 'Space' || code === 'KeyK') {
        this.actions.onOverdrive()
      } else if (code === 'KeyE' || code === 'KeyL') {
        this.actions.onEmp()
      }
    }

    this.handleKeyUp = (e) => {
      this.keys.delete(e.code)
    }

    this.handlePointerDown = (e) => {
      this.actions.onFirstInteract()
      // Right click triggers barrel roll in flight
      if (this.mode === 'flight' && e.button === 2) {
        this.actions.onBarrelRoll()
        return
      }
      if (this.mode === 'flight' && e.button === 1) {
        this.actions.onEmp()
        return
      }

      this.pointerActive = true
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY

      if (e.pointerType === 'touch') {
        this.isTouchDevice = true
        this.controlSource = 'touch'
      } else if (this.mode === 'flight') {
        this.controlSource = 'mouse'
        this.updateMouseNorm(e.clientX, e.clientY)
      }
    }

    this.handlePointerMove = (e) => {
      const dx = e.clientX - this.lastPointerX
      const dy = e.clientY - this.lastPointerY
      this.lastPointerX = e.clientX
      this.lastPointerY = e.clientY

      if (this.mode === 'hangar') {
        if (this.pointerActive) {
          this.actions.onHangarDrag(dx, dy)
        }
        return
      }

      // Flight mode
      if (e.pointerType === 'touch') {
        if (!this.pointerActive) return
        this.controlSource = 'touch'
        const rect = this.dom.getBoundingClientRect()
        const sensX = 2.65 / Math.max(280, rect.width)
        const sensY = 2.65 / Math.max(280, rect.height)
        this.targetNormX = Math.max(-1, Math.min(1, this.targetNormX + dx * sensX))
        this.targetNormY = Math.max(-1, Math.min(1, this.targetNormY - dy * sensY))
      } else {
        // Desktop mouse smoothly guides fighter directly
        this.controlSource = 'mouse'
        this.updateMouseNorm(e.clientX, e.clientY)
      }
    }

    this.handlePointerUp = () => {
      this.pointerActive = false
      if (this.mode === 'hangar') {
        this.actions.onHangarDragEnd()
      }
    }

    this.handleWheel = (e) => {
      if (this.mode === 'hangar') {
        this.actions.onHangarZoom(e.deltaY)
      }
    }

    this.handleContextMenu = (e) => {
      if (this.mode === 'flight') {
        e.preventDefault()
      }
    }

    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    dom.addEventListener('pointerdown', this.handlePointerDown)
    window.addEventListener('pointermove', this.handlePointerMove)
    window.addEventListener('pointerup', this.handlePointerUp)
    window.addEventListener('pointercancel', this.handlePointerUp)
    dom.addEventListener('wheel', this.handleWheel, { passive: true })
    dom.addEventListener('contextmenu', this.handleContextMenu)
  }

  private updateMouseNorm(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect()
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    const ny = -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
    this.targetNormX = Math.max(-1, Math.min(1, nx * 1.12))
    this.targetNormY = Math.max(-1, Math.min(1, ny * 1.12))
  }

  public setMode(mode: 'hangar' | 'flight'): void {
    this.mode = mode
    this.pointerActive = false
    if (mode === 'flight') {
      this.targetNormX = 0
      this.targetNormY = 0
    }
  }

  public isMobileTouch(): boolean {
    return this.isTouchDevice
  }

  /**
   * Integrates keyboard directional velocity when player uses WASD/Arrows.
   */
  public update(dt: number, mobilityBoost = 1.0): void {
    if (this.mode !== 'flight') return
    if (this.controlSource !== 'keyboard') return

    let ix = 0
    let iy = 0
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy -= 1

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy)
      const speed = 1.65 * mobilityBoost
      this.targetNormX = Math.max(-1, Math.min(1, this.targetNormX + (ix / len) * speed * dt))
      this.targetNormY = Math.max(-1, Math.min(1, this.targetNormY + (iy / len) * speed * dt))
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    this.dom.removeEventListener('pointerdown', this.handlePointerDown)
    window.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('pointerup', this.handlePointerUp)
    window.removeEventListener('pointercancel', this.handlePointerUp)
    this.dom.removeEventListener('wheel', this.handleWheel)
    this.dom.removeEventListener('contextmenu', this.handleContextMenu)
  }
}
