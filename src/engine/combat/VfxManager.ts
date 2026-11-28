import * as THREE from 'three'

interface SparkParticle {
  mesh: THREE.Mesh
  vel: THREE.Vector3
  life: number
  maxLife: number
  scale0: number
}

interface ShockwaveRing {
  mesh: THREE.Mesh
  life: number
  maxLife: number
  maxScale: number
}

interface LightningBolt {
  line: THREE.Line
  life: number
  maxLife: number
}

/**
 * Pooled cyberpunk 3D VFX manager:
 * - Zero-allocation explosion/hit/graze spark bursts
 * - Expanding 3D shockwave rings & colossal EMP sphere
 * - Jagged 3D cyan Chain-Lightning arcs
 */
export class VfxManager {
  public readonly group = new THREE.Group()
  private sparks: SparkParticle[] = []
  private rings: ShockwaveRing[] = []
  private bolts: LightningBolt[] = []
  private empSphere: THREE.Mesh
  private empLife = 0
  private empMaxLife = 0.85

  private sparkGeo = new THREE.OctahedronGeometry(0.24, 0)
  private ringGeo = new THREE.TorusGeometry(1, 0.08, 8, 28)

  private maxSparks = 140
  private qualityScale = 1.0

  constructor(scene: THREE.Scene) {
    scene.add(this.group)

    // Pre-allocate spark pool
    for (let i = 0; i < this.maxSparks; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(this.sparkGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        scale0: 1,
      })
    }

    // Pre-allocate shockwave ring pool
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff1e6e,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(this.ringGeo, mat)
      mesh.visible = false
      this.group.add(mesh)
      this.rings.push({ mesh, life: 0, maxLife: 0.45, maxScale: 8 })
    }

    // Colossal EMP expanding energy sphere
    this.empSphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.empSphere.visible = false
    this.group.add(this.empSphere)
  }

  public setQualityTier(tier: 'high' | 'medium' | 'low'): void {
    this.qualityScale = tier === 'high' ? 1.0 : tier === 'medium' ? 0.65 : 0.4
  }

  public spawnBurst(pos: THREE.Vector3, colorHex: number, count = 12, speed = 22, scale = 1.0): void {
    const actualCount = Math.max(3, Math.round(count * this.qualityScale))
    let spawned = 0
    for (let i = 0; i < this.sparks.length && spawned < actualCount; i++) {
      const s = this.sparks[i]
      if (s.life > 0) continue
      s.life = 0.28 + Math.random() * 0.34
      s.maxLife = s.life
      s.scale0 = scale * (0.7 + Math.random() * 0.85)
      s.mesh.position.copy(pos)
      s.mesh.scale.setScalar(s.scale0)
      s.mesh.visible = true
      ;(s.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex)
      ;(s.mesh.material as THREE.MeshBasicMaterial).opacity = 1

      // Random spherical velocity
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const spd = speed * (0.45 + Math.random() * 0.85)
      s.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.sin(phi) * Math.sin(theta) * spd,
        Math.cos(phi) * spd,
      )
      spawned++
    }
  }

  public spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale = 7, duration = 0.42): void {
    for (const r of this.rings) {
      if (r.life > 0) continue
      r.life = duration
      r.maxLife = duration
      r.maxScale = maxScale
      r.mesh.position.copy(pos)
      r.mesh.scale.setScalar(0.4)
      r.mesh.visible = true
      ;(r.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex)
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92
      return
    }
  }

  public spawnEmpWave(origin: THREE.Vector3): void {
    this.empSphere.position.copy(origin)
    this.empSphere.scale.setScalar(1)
    this.empSphere.visible = true
    this.empLife = this.empMaxLife
  }

  public spawnLightning(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0x00f0ff): void {
    const segments = 6
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const p = new THREE.Vector3().lerpVectors(from, to, t)
      if (i > 0 && i < segments) {
        p.x += (Math.random() - 0.5) * 2.2
        p.y += (Math.random() - 0.5) * 2.2
        p.z += (Math.random() - 0.5) * 2.2
      }
      points.push(p)
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points)
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    })
    const line = new THREE.Line(geo, mat)
    this.group.add(line)
    this.bolts.push({ line, life: 0.16, maxLife: 0.16 })
  }

  public update(dt: number): void {
    for (const s of this.sparks) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) {
        s.mesh.visible = false
        continue
      }
      s.mesh.position.addScaledVector(s.vel, dt)
      s.vel.multiplyScalar(0.95)
      const ratio = s.life / s.maxLife
      s.mesh.scale.setScalar(s.scale0 * ratio)
      s.mesh.rotation.x += dt * 9
      s.mesh.rotation.y += dt * 7
      ;(s.mesh.material as THREE.MeshBasicMaterial).opacity = ratio
    }

    for (const r of this.rings) {
      if (r.life <= 0) continue
      r.life -= dt
      if (r.life <= 0) {
        r.mesh.visible = false
        continue
      }
      const progress = 1 - r.life / r.maxLife
      r.mesh.scale.setScalar(0.5 + progress * r.maxScale)
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.9
    }

    if (this.empLife > 0) {
      this.empLife -= dt
      if (this.empLife <= 0) {
        this.empSphere.visible = false
      } else {
        const p = 1 - this.empLife / this.empMaxLife
        this.empSphere.scale.setScalar(2 + p * 115)
        this.empSphere.rotation.y += dt * 2.2
        ;(this.empSphere.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72
      }
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]
      b.life -= dt
      if (b.life <= 0) {
        this.group.remove(b.line)
        b.line.geometry.dispose()
        ;(b.line.material as THREE.Material).dispose()
        this.bolts.splice(i, 1)
      } else {
        ;(b.line.material as THREE.LineBasicMaterial).opacity = b.life / b.maxLife
      }
    }
  }

  public clear(): void {
    for (const s of this.sparks) {
      s.life = 0
      s.mesh.visible = false
    }
    for (const r of this.rings) {
      r.life = 0
      r.mesh.visible = false
    }
    this.empLife = 0
    this.empSphere.visible = false
    for (const b of this.bolts) {
      this.group.remove(b.line)
      b.line.geometry.dispose()
      ;(b.line.material as THREE.Material).dispose()
    }
    this.bolts = []
  }
}
