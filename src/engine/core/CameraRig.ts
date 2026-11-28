import * as THREE from 'three'

export type CameraMode = 'hangar' | 'flight'

/**
 * Dual-mode CameraRig:
 * - Hangar mode: Interactive 360° orbit + zoom around the cyber turntable.
 * - Flight mode: Spring-damped 3rd-person Star Fox-style chase cam with Overdrive FOV stretch,
 *   camera trauma shake, and PRD adaptive portrait/landscape FOV scaling.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera
  private mode: CameraMode = 'hangar'

  // Hangar orbit state (hero 3/4 front-left angle facing ship nose at -Z)
  private orbitYaw = 2.48
  private orbitPitch = 0.28
  private orbitDistance = 7.6
  private autoRotateSpeed = 0.22
  private userDragging = false

  // Flight chase state
  private baseFovLandscape = 60
  private currentFov = 60
  private shakeTrauma = 0
  private lookTarget = new THREE.Vector3(0, 0, -45)
  private desiredPos = new THREE.Vector3(0, 3.2, 11.5)

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.25, 420)
    this.camera.position.set(5, 2.5, 7)
    this.resize(aspect)
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode
    if (mode === 'flight') {
      this.camera.position.set(0, 3.2, 12.2)
      this.camera.lookAt(0, 0, -45)
    }
  }

  public getMode(): CameraMode {
    return this.mode
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect
    // PRD adaptive FOV formula: keep full X flight corridor visible on narrow portrait mobile screens
    const r0 = 16 / 9
    if (aspect < r0) {
      const halfRad = THREE.MathUtils.degToRad(this.baseFovLandscape / 2)
      const computed = 2 * Math.atan(Math.tan(halfRad) * (r0 / Math.max(0.45, aspect)) * 0.72)
      this.baseFovLandscape = 60
      this.currentFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(computed), 60, 92)
    } else {
      this.currentFov = 60
    }
    this.camera.fov = this.currentFov
    this.camera.updateProjectionMatrix()
  }

  public isPortrait(): boolean {
    return this.camera.aspect < 0.95
  }

  public addShake(amount: number): void {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount)
  }

  public orbitDrag(dx: number, dy: number): void {
    if (this.mode !== 'hangar') return
    this.userDragging = true
    this.orbitYaw -= dx * 0.008
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.06, 1.05)
  }

  public endOrbitDrag(): void {
    this.userDragging = false
  }

  public zoomHangar(delta: number): void {
    if (this.mode !== 'hangar') return
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.005, 5.2, 13.5)
  }

  public updateHangar(dt: number, elapsed: number): void {
    if (!this.userDragging) {
      this.orbitYaw += dt * this.autoRotateSpeed
    }
    const portrait = this.isPortrait()
    const dist = portrait ? this.orbitDistance * 1.18 : this.orbitDistance
    const yLook = portrait ? -1.45 : -0.15
    const x = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
    const y = Math.sin(this.orbitPitch) * dist + 0.9 + Math.sin(elapsed * 1.1) * 0.08
    const z = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist

    this.camera.position.lerp(new THREE.Vector3(x, y, z), Math.min(1, dt * 8))
    this.camera.lookAt(0, yLook, 0)

    const targetFov = portrait ? 52 : 46
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6))
      this.camera.updateProjectionMatrix()
    }
  }

  public updateFlight(
    dt: number,
    playerPos: THREE.Vector3,
    playerVelX: number,
    isOverdrive: boolean,
    isBossActive: boolean,
  ): void {
    const portrait = this.isPortrait()
    const baseZ = portrait ? 14.8 : 11.4
    const baseYOffset = portrait ? 2.1 : 2.55

    // Follow 40% of player's X/Y so corridor edges stay dramatic & visible
    this.desiredPos.set(
      playerPos.x * 0.42,
      playerPos.y * 0.38 + baseYOffset,
      baseZ + (isOverdrive ? -1.1 : 0) + (isBossActive ? 1.2 : 0),
    )

    const damp = 1 - Math.exp(-7.5 * dt)
    this.camera.position.lerp(this.desiredPos, damp)

    // Decay trauma shake
    let shakeX = 0
    let shakeY = 0
    if (this.shakeTrauma > 0.001) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.85
      shakeX = (Math.random() * 2 - 1) * mag
      shakeY = (Math.random() * 2 - 1) * mag
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9)
    }
    this.camera.position.x += shakeX
    this.camera.position.y += shakeY

    // Smooth look-ahead into cyber canyon depth
    const portraitVerticalShift = portrait ? -1.8 : 0
    this.lookTarget.set(
      playerPos.x * 0.52,
      playerPos.y * 0.45 + portraitVerticalShift,
      -52,
    )
    this.camera.lookAt(this.lookTarget)

    // Subtle banking roll with horizontal velocity
    this.camera.rotation.z = THREE.MathUtils.lerp(
      this.camera.rotation.z,
      -playerVelX * 0.0045,
      Math.min(1, dt * 7),
    )

    // Dynamic FOV stretch during Cyber Overdrive
    const r0 = 16 / 9
    let targetFov = 60
    if (this.camera.aspect < r0) {
      const halfRad = THREE.MathUtils.degToRad(30)
      targetFov = THREE.MathUtils.clamp(
        THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfRad) * (r0 / Math.max(0.45, this.camera.aspect)) * 0.72)),
        60,
        90,
      )
    }
    if (isOverdrive) targetFov += 11
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5.5))
      this.camera.updateProjectionMatrix()
    }
  }
}
