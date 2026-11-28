import * as THREE from 'three'

export type ObstacleKind =
  | 'overpass'
  | 'pylon'
  | 'laser_gate'
  | 'data_arch'
  | 'hover_traffic'
  | 'rotating_laser'

export interface CorridorObstacle {
  id: number
  kind: ObstacleKind
  mesh: THREE.Group
  warningFrame: THREE.Group
  center: THREE.Vector3
  halfExtents: THREE.Vector3 // AABB half-sizes for clean collision / arch fly-through
  speedMult: number
  angle: number
  passed: boolean
  triggered: boolean
  grazed: boolean
}

function createCyberWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#070b16'
  ctx.fillRect(0, 0, 256, 512)

  // Subtle architectural ribs
  ctx.fillStyle = '#0f172a'
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 4, 512)
  }

  // Lit neon office windows & vertical accent strips
  const palette = ['#00f0ff', '#ff1e6e', '#ffb800', '#38bdf8', '#94a3b8']
  for (let y = 8; y < 504; y += 16) {
    const rowLit = Math.random() > 0.25
    if (!rowLit) continue
    const rowColor = palette[Math.floor(Math.random() * palette.length)]
    for (let x = 8; x < 248; x += 16) {
      if (Math.random() > 0.42) {
        ctx.fillStyle = Math.random() > 0.84 ? rowColor : '#1e3a5f'
        ctx.fillRect(x, y, 10, 7)
      }
    }
  }

  // Top neon crown strip
  ctx.fillStyle = '#00f0ff'
  ctx.fillRect(0, 0, 256, 10)
  ctx.fillStyle = '#ff1e6e'
  ctx.fillRect(0, 240, 256, 6)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createBillboardTexture(title: string, sub: string, primary: string, bg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 256)

  // Scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  for (let y = 0; y < 256; y += 6) {
    ctx.fillRect(0, y, 512, 2)
  }

  // Frame
  ctx.strokeStyle = primary
  ctx.lineWidth = 10
  ctx.strokeRect(10, 10, 492, 236)

  // Title text
  ctx.fillStyle = primary
  ctx.font = '900 62px Orbitron, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 256, 108)

  ctx.fillStyle = '#e8f7ff'
  ctx.font = '700 28px Rajdhani, sans-serif'
  ctx.fillText(sub, 256, 182)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#040712'
  ctx.fillRect(0, 0, 512, 512)

  // Glowing highway lines & synth grid
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.34)'
  ctx.lineWidth = 3
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  // Center lane neon magenta racing guide strips
  ctx.fillStyle = 'rgba(255, 30, 110, 0.72)'
  ctx.fillRect(220, 0, 6, 512)
  ctx.fillRect(286, 0, 6, 512)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 22)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * NeonCanyonWorld:
 * Manages both the interactive 3D Cyber Hangar showcase and the high-speed Chapter 1
 * Neon Rain Canyon scrolling megacity + instanced skyscrapers + billboards + rain + 3D obstacles.
 */
export class NeonCanyonWorld {
  private sceneRef: THREE.Scene
  public readonly hangarGroup = new THREE.Group()
  public readonly flightGroup = new THREE.Group()
  public readonly obstacleContainer = new THREE.Group()
  public readonly warningContainer = new THREE.Group()

  // Hangar animated elements
  private hangarTurntable!: THREE.Group
  private hangarScanRing!: THREE.Mesh

  // Flight city scrolling elements
  private buildingInstanced!: THREE.InstancedMesh
  private buildingMat!: THREE.MeshStandardMaterial
  private buildingData: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = []
  private billboards: THREE.Mesh[] = []
  private floorTex!: THREE.CanvasTexture
  private rainInstanced!: THREE.InstancedMesh
  private rainMat!: THREE.MeshBasicMaterial
  private rainData: Array<{ x: number; y: number; z: number; speed: number }> = []
  private rainActiveCount = 260
  private dummy = new THREE.Object3D()

  // Obstacles
  public obstacles: CorridorObstacle[] = []
  private nextObstacleId = 1

  constructor(scene: THREE.Scene) {
    this.sceneRef = scene
    scene.background = new THREE.Color(0x050814)
    scene.fog = new THREE.FogExp2(0x060a1a, 0.0052)

    this.buildLights(scene)
    this.buildHangar()
    this.buildFlightCity()

    this.flightGroup.add(this.obstacleContainer)
    this.flightGroup.add(this.warningContainer)
    scene.add(this.hangarGroup)
    scene.add(this.flightGroup)

    this.setMode('hangar')
  }

  private buildLights(scene: THREE.Scene): void {
    const hemi = new THREE.HemisphereLight(0x88e6ff, 0x1d1338, 1.25)
    scene.add(hemi)

    const dirCyan = new THREE.DirectionalLight(0xbbefff, 2.4)
    dirCyan.position.set(14, 26, -18)
    scene.add(dirCyan)

    const rimMagenta = new THREE.DirectionalLight(0xff2e7e, 1.55)
    rimMagenta.position.set(-20, 12, 16)
    scene.add(rimMagenta)

    const fillAmber = new THREE.PointLight(0x7dd3fc, 1.5, 45)
    fillAmber.position.set(0, 7, -6)
    scene.add(fillAmber)
  }

  private buildHangar(): void {
    this.hangarTurntable = new THREE.Group()
    this.hangarTurntable.position.set(0, -1.25, 0)

    // Sleek dark metallic hexagonal platform
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.9, 0.45, 6),
      new THREE.MeshStandardMaterial({
        color: 0x101a2e,
        metalness: 0.85,
        roughness: 0.25,
      }),
    )
    this.hangarTurntable.add(pad)

    // Concentric glowing cyan/magenta platform rings
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.35, 0.045, 8, 48),
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 1.15,
      }),
    )
    outerRing.rotation.x = Math.PI / 2
    outerRing.position.y = 0.24
    this.hangarTurntable.add(outerRing)

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.03, 8, 36),
      new THREE.MeshStandardMaterial({
        color: 0xff1e6e,
        emissive: 0xff1e6e,
        emissiveIntensity: 1.1,
      }),
    )
    innerRing.rotation.x = Math.PI / 2
    innerRing.position.y = 0.25
    this.hangarTurntable.add(innerRing)

    this.hangarGroup.add(this.hangarTurntable)

    // Floating holographic scan ring sweeping up/down around the ship
    this.hangarScanRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.55, 0.02, 6, 48),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.35,
      }),
    )
    this.hangarScanRing.rotation.x = Math.PI / 2
    this.hangarGroup.add(this.hangarScanRing)

    // Hangar floor cyber grid
    const gridHelper = new THREE.GridHelper(48, 32, 0x00c8e0, 0x132240)
    gridHelper.position.y = -1.52
    this.hangarGroup.add(gridHelper)

    // Surrounding industrial cyberpunk gantry pillars
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x10182a,
      metalness: 0.8,
      roughness: 0.35,
    })
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.05,
    })
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6
      const r = 11.5
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14, 0.9), pillarMat)
      p.position.set(Math.cos(ang) * r, 5, Math.sin(ang) * r)
      p.lookAt(0, 5, 0)
      this.hangarGroup.add(p)

      const s = new THREE.Mesh(new THREE.BoxGeometry(0.14, 11, 0.14), stripMat)
      s.position.set(Math.cos(ang) * (r - 0.48), 5, Math.sin(ang) * (r - 0.48))
      this.hangarGroup.add(s)
    }
  }

  private buildFlightCity(): void {
    // Glowing skyway floor plane far beneath corridor
    this.floorTex = createFloorGridTexture()
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 420),
      new THREE.MeshBasicMaterial({
        map: this.floorTex,
      }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -15, -170)
    this.flightGroup.add(floor)

    // 180 instanced skyscrapers flanking the neon rain canyon
    const count = 180
    const windowTex = createCyberWindowTexture()
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1)
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: windowTex,
      emissiveMap: windowTex,
      emissive: new THREE.Color(0x9be8ff),
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.65,
    })
    this.buildingInstanced = new THREE.InstancedMesh(buildingGeo, this.buildingMat, count)

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const depthLayer = Math.random()
      const x = side * (22 + depthLayer * 48)
      const sx = 6 + Math.random() * 11
      const sy = 26 + Math.random() * 74
      const sz = 7 + Math.random() * 12
      const z = -Math.random() * 340 + 25
      const y = -15 + sy / 2
      this.buildingData.push({ x, y, z, sx, sy, sz })

      this.dummy.position.set(x, y, z)
      this.dummy.scale.set(sx, sy, sz)
      this.dummy.updateMatrix()
      this.buildingInstanced.setMatrixAt(i, this.dummy.matrix)
    }
    this.buildingInstanced.instanceMatrix.needsUpdate = true
    this.flightGroup.add(this.buildingInstanced)

    // Giant holographic cyberpunk billboards mounted along canyon edges
    const ads = [
      { title: 'NEON APEX', sub: 'CYBERNETICS // SECTOR 01', color: '#00f0ff', bg: '#051526' },
      { title: '雷霆重工', sub: 'THUNDER ARMS CORP', color: '#ff1e6e', bg: '#210716' },
      { title: 'OVERDRIVE', sub: 'NEURAL LINK 99.9%', color: '#ffb800', bg: '#1e1405' },
      { title: '新東京 2099', sub: 'HIGHWAY EXPRESS', color: '#00f59b', bg: '#051f19' },
    ]
    const signGeo = new THREE.PlaneGeometry(13, 6.5)
    for (let i = 0; i < 16; i++) {
      const ad = ads[i % ads.length]
      const tex = createBillboardTexture(ad.title, ad.sub, ad.color, ad.bg)
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(signGeo, mat)
      const side = i % 2 === 0 ? -1 : 1
      mesh.position.set(side * 19.5, -2 + (i % 4) * 5.5, -i * 22 - 15)
      mesh.rotation.y = side * -Math.PI * 0.42
      this.billboards.push(mesh)
      this.flightGroup.add(mesh)
    }

    // Slanted glowing cyberpunk rain streaks (InstancedMesh)
    const maxRain = 260
    const rainGeo = new THREE.BoxGeometry(0.045, 0.045, 3.2)
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0x6ef6ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.rainInstanced = new THREE.InstancedMesh(rainGeo, this.rainMat, maxRain)
    for (let i = 0; i < maxRain; i++) {
      this.rainData.push({
        x: (Math.random() - 0.5) * 44,
        y: (Math.random() - 0.5) * 26,
        z: -Math.random() * 140 + 15,
        speed: 95 + Math.random() * 45,
      })
    }
    this.flightGroup.add(this.rainInstanced)
  }

  public setTheme(themeIndex: 0 | 1 | 2): void {
    if (themeIndex === 0) {
      // Chapter 1: Neon Rain Canyon (Deep Indigo + Electric Cyan)
      this.sceneRef.background = new THREE.Color(0x050814)
      this.sceneRef.fog = new THREE.FogExp2(0x060a1a, 0.0052)
      this.buildingMat.emissive.setHex(0x9be8ff)
      this.rainMat.color.setHex(0x6ef6ff)
    } else if (themeIndex === 1) {
      // Chapter 2: Skyline Data Highway (Violet Cloud Sea + Cyber Amber)
      this.sceneRef.background = new THREE.Color(0x0e0720)
      this.sceneRef.fog = new THREE.FogExp2(0x140a2b, 0.0048)
      this.buildingMat.emissive.setHex(0xd896ff)
      this.rainMat.color.setHex(0xffb800)
    } else {
      // Chapter 3: Omega Core Spire (Crimson Alert Megastructure)
      this.sceneRef.background = new THREE.Color(0x16050b)
      this.sceneRef.fog = new THREE.FogExp2(0x1e0710, 0.005)
      this.buildingMat.emissive.setHex(0xff6b8a)
      this.rainMat.color.setHex(0xff3864)
    }
  }

  public setQualityTier(tier: 'high' | 'medium' | 'low'): void {
    this.rainActiveCount = tier === 'high' ? 260 : tier === 'medium' ? 150 : 70
    this.rainInstanced.count = this.rainActiveCount
  }

  public setMode(mode: 'hangar' | 'flight'): void {
    this.hangarGroup.visible = mode === 'hangar'
    this.flightGroup.visible = mode === 'flight'
    if (mode === 'hangar') {
      this.setTheme(0)
    }
  }

  public clearObstacles(): void {
    for (const obs of this.obstacles) {
      this.obstacleContainer.remove(obs.mesh)
      this.warningContainer.remove(obs.warningFrame)
    }
    this.obstacles = []
  }

  /**
   * Spawns a 3D interactive obstacle or bonus Cyan Data Arch along the canyon with
   * a projected holographic warning frame on the player's Z=0 plane!
   */
  public spawnObstacle(kind: ObstacleKind, spawnZ = -195): void {
    const group = new THREE.Group()
    const warning = new THREE.Group()
    const center = new THREE.Vector3(0, 0, spawnZ)
    const halfExtents = new THREE.Vector3(2, 2, 2)

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x162033,
      metalness: 0.85,
      roughness: 0.3,
    })
    const hazardRed = new THREE.MeshStandardMaterial({
      color: 0xff2a54,
      emissive: 0xff2a54,
      emissiveIntensity: 2.3,
    })
    const cyanArchMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.5,
    })

    if (kind === 'overpass') {
      const isTop = Math.random() > 0.5
      center.set(0, isTop ? 3.5 : -3.5, spawnZ)
      halfExtents.set(13, 1.85, 2.2)

      const beam = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 4.0), steelMat)
      group.add(beam)
      const strip = new THREE.Mesh(new THREE.BoxGeometry(28.2, 0.35, 4.15), hazardRed)
      strip.position.y = isTop ? -1.4 : 1.4
      group.add(strip)
    } else if (kind === 'pylon') {
      const lane = [-6.8, 0, 6.8][Math.floor(Math.random() * 3)]
      center.set(lane, 0, spawnZ)
      halfExtents.set(2.0, 7.5, 2.0)

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 22, 3.6), steelMat)
      group.add(pillar)
      const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 22, 3.75), hazardRed)
      trimL.position.x = -1.75
      const trimR = trimL.clone()
      trimR.position.x = 1.75
      group.add(trimL, trimR)
    } else if (kind === 'laser_gate') {
      const topBlocked = Math.random() > 0.5
      center.set(0, topBlocked ? 2.6 : -2.6, spawnZ)
      halfExtents.set(13, 2.4, 1.1)

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 1.4), steelMat)
        post.position.set(side * 12.8, topBlocked ? -2.6 : 2.6, 0)
        group.add(post)
      }
      for (let i = -1; i <= 1; i++) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 25.5, 8), hazardRed)
        beam.rotation.z = Math.PI / 2
        beam.position.y = i * 1.45
        group.add(beam)
      }
    } else if (kind === 'hover_traffic') {
      // Ch.2 Skyline Data Highway: Fast oncoming cyber hover-vehicle with glowing amber headlights
      const laneX = [-7.5, -2.5, 2.5, 7.5][Math.floor(Math.random() * 4)]
      const laneY = [-2.8, 0.2, 3.0][Math.floor(Math.random() * 3)]
      center.set(laneX, laneY, spawnZ)
      halfExtents.set(1.85, 1.15, 3.2)

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 6.2), steelMat)
      group.add(chassis)
      const headlightMat = new THREE.MeshStandardMaterial({
        color: 0xffb800,
        emissive: 0xffb800,
        emissiveIntensity: 2.4,
      })
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.2), headlightMat)
        lamp.position.set(side * 1.1, 0, 3.15)
        group.add(lamp)
      }
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.5), hazardRed)
      lightBar.position.set(0, 0.8, 0.5)
      group.add(lightBar)
    } else if (kind === 'rotating_laser') {
      // Ch.3 Omega Core Spire: Spinning crimson cross-laser security barrier
      center.set(0, 0, spawnZ)
      halfExtents.set(11.5, 6.0, 1.2)

      const hub = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), steelMat)
      group.add(hub)
      const beamH = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 24, 8), hazardRed)
      beamH.rotation.z = Math.PI / 2
      const beamV = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 16, 8), hazardRed)
      group.add(beamH, beamV)
    } else {
      // Bonus Cyan Cyber Data Arch — fly THROUGH for shield + Overdrive boost!
      const rx = (Math.random() - 0.5) * 11
      const ry = (Math.random() - 0.5) * 5.2
      center.set(rx, ry, spawnZ)
      halfExtents.set(3.2, 3.2, 2.0)

      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 8, 24), cyanArchMat)
      group.add(ring)
      const innerHex = new THREE.Mesh(
        new THREE.TorusGeometry(2.65, 0.08, 6, 6),
        new THREE.MeshBasicMaterial({
          color: 0x00f59b,
          transparent: true,
          opacity: 0.7,
        }),
      )
      group.add(innerHex)
    }

    group.position.copy(center)
    this.obstacleContainer.add(group)

    // Holographic projected danger frame on player's flight plane (Z = 0)
    const isHazard = kind !== 'data_arch'
    const frameW = Math.min(22, halfExtents.x * 2)
    const frameH = Math.min(11.5, halfExtents.y * 2)
    const color = isHazard ? 0xff2a54 : 0x00f0ff

    const borderGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(frameW, frameH))
    const borderMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: isHazard ? 0.85 : 0.65,
    })
    const outline = new THREE.LineSegments(borderGeo, borderMat)
    warning.add(outline)

    const fillMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: isHazard ? 0.14 : 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(frameW, frameH), fillMat)
    warning.add(fill)

    // Shrinking inner time-to-impact frame
    const innerOutline = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({
        color: isHazard ? 0xffb800 : 0x00f59b,
        transparent: true,
        opacity: 0.9,
      }),
    )
    innerOutline.name = 'proximity_inner'
    warning.add(innerOutline)

    warning.position.set(center.x, center.y, -0.5)
    warning.visible = false
    this.warningContainer.add(warning)

    this.obstacles.push({
      id: this.nextObstacleId++,
      kind,
      mesh: group,
      warningFrame: warning,
      center,
      halfExtents,
      speedMult: kind === 'hover_traffic' ? 1.48 : 1.0,
      angle: Math.random() * Math.PI,
      passed: false,
      triggered: false,
      grazed: false,
    })
  }

  public updateHangar(dt: number, elapsed: number): void {
    this.hangarTurntable.rotation.y += dt * 0.28
    this.hangarScanRing.position.y = -0.7 + Math.sin(elapsed * 2.1) * 1.15
  }

  public updateFlight(dt: number, forwardSpeed: number): void {
    // Scroll highway grid
    this.floorTex.offset.y -= dt * (forwardSpeed * 0.055)

    // Scroll instanced skyscrapers seamlessly
    for (let i = 0; i < this.buildingData.length; i++) {
      const b = this.buildingData[i]
      b.z += forwardSpeed * dt
      if (b.z > 32) {
        b.z -= 360
      }
      this.dummy.position.set(b.x, b.y, b.z)
      this.dummy.scale.set(b.sx, b.sy, b.sz)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.updateMatrix()
      this.buildingInstanced.setMatrixAt(i, this.dummy.matrix)
    }
    this.buildingInstanced.instanceMatrix.needsUpdate = true

    // Scroll giant neon billboards
    for (const sign of this.billboards) {
      sign.position.z += forwardSpeed * dt
      if (sign.position.z > 28) {
        sign.position.z -= 352
      }
    }

    // Scroll cyberpunk rain streaks
    for (let i = 0; i < this.rainActiveCount; i++) {
      const r = this.rainData[i]
      r.z += (r.speed + forwardSpeed * 0.65) * dt
      r.y -= 18 * dt
      if (r.z > 16 || r.y < -14) {
        r.z = -125 - Math.random() * 25
        r.y = 14 + Math.random() * 6
        r.x = (Math.random() - 0.5) * 44
      }
      this.dummy.position.set(r.x, r.y, r.z)
      this.dummy.scale.set(1, 1, 1)
      this.dummy.rotation.set(0.18, 0, 0)
      this.dummy.updateMatrix()
      this.rainInstanced.setMatrixAt(i, this.dummy.matrix)
    }
    this.rainInstanced.instanceMatrix.needsUpdate = true

    // Update obstacles & holographic Z=0 warning projections
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i]
      obs.center.z += forwardSpeed * obs.speedMult * dt
      obs.mesh.position.copy(obs.center)

      if (obs.kind === 'data_arch') {
        obs.mesh.rotation.z += dt * 1.4
      } else if (obs.kind === 'rotating_laser') {
        obs.angle += dt * 1.15
        obs.mesh.rotation.z = obs.angle
      }

      // Show holographic danger warning frame when approaching player plane [-140..1]
      const dist = -obs.center.z
      if (dist > -2 && dist < 145) {
        obs.warningFrame.visible = true
        const closeness = THREE.MathUtils.clamp(1 - dist / 145, 0.08, 1)
        const inner = obs.warningFrame.getObjectByName('proximity_inner')
        if (inner) {
          inner.scale.setScalar(closeness)
        }
      } else {
        obs.warningFrame.visible = false
      }

      if (obs.center.z > 18) {
        this.obstacleContainer.remove(obs.mesh)
        this.warningContainer.remove(obs.warningFrame)
        this.obstacles.splice(i, 1)
      }
    }
  }
}
