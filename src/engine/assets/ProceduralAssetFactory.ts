import * as THREE from 'three'

export interface ExtractedSockets {
  muzzles: THREE.Object3D[]
  thrusters: THREE.Object3D[]
  wingmen: THREE.Object3D[]
  weakpoints: Map<string, THREE.Object3D>
  overdriveWings?: THREE.Object3D
}

export function extractModelSockets(root: THREE.Object3D): ExtractedSockets {
  const muzzles: THREE.Object3D[] = []
  const thrusters: THREE.Object3D[] = []
  const wingmen: THREE.Object3D[] = []
  const weakpoints = new Map<string, THREE.Object3D>()
  let overdriveWings: THREE.Object3D | undefined

  root.traverse((obj) => {
    const name = obj.name || ''
    if (name.startsWith('socket_muzzle')) {
      muzzles.push(obj)
    } else if (name.startsWith('socket_thruster')) {
      thrusters.push(obj)
    } else if (name.startsWith('socket_wingman')) {
      wingmen.push(obj)
    } else if (name.startsWith('weakpoint_')) {
      weakpoints.set(name, obj)
    } else if (name === 'overdrive_wings') {
      overdriveWings = obj
    }
  })

  // Guarantee default sockets if an external GLB omits empty socket nodes
  if (muzzles.length === 0) {
    const fallbackL = new THREE.Object3D()
    fallbackL.name = 'socket_muzzle_L'
    fallbackL.position.set(-1.1, 0, -2.0)
    const fallbackR = new THREE.Object3D()
    fallbackR.name = 'socket_muzzle_R'
    fallbackR.position.set(1.1, 0, -2.0)
    root.add(fallbackL, fallbackR)
    muzzles.push(fallbackL, fallbackR)
  }

  return { muzzles, thrusters, wingmen, weakpoints, overdriveWings }
}

function createHullMaterial(color: number, metalness = 0.78, roughness = 0.28): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
  })
}

function createNeonMaterial(color: number, intensity = 1.8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.1,
  })
}

function createGlassMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.55,
    metalness: 0.95,
    roughness: 0.08,
    transparent: true,
    opacity: 0.88,
  })
}

function addSocket(parent: THREE.Object3D, name: string, x: number, y: number, z: number): THREE.Object3D {
  const s = new THREE.Object3D()
  s.name = name
  s.position.set(x, y, z)
  parent.add(s)
  return s
}

/**
 * Ship 1: Neon Falcon MK-IV — Sleek forward-swept cyber interceptor (Cyan + Magenta)
 */
export function buildProceduralNeonFalcon(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_ship_falcon'

  const hullDark = createHullMaterial(0x1f2d47, 0.78, 0.28)
  const hullMid = createHullMaterial(0x32486e, 0.72, 0.26)
  const cyanNeon = createNeonMaterial(0x00f0ff, 1.45)
  const magentaNeon = createNeonMaterial(0xff1e6e, 1.45)
  const canopyMat = createGlassMaterial(0x38e8ff)

  // Central sculpted nose fuselage (oriented toward -Z)
  const noseGeo = new THREE.ConeGeometry(0.56, 3.8, 6)
  noseGeo.rotateX(-Math.PI / 2)
  noseGeo.scale(1.18, 0.52, 1.0)
  const nose = new THREE.Mesh(noseGeo, hullMid)
  nose.position.set(0, 0, -1.15)
  root.add(nose)

  // Rear reactor fuselage core
  const bodyGeo = new THREE.BoxGeometry(1.12, 0.5, 2.35)
  const body = new THREE.Mesh(bodyGeo, hullDark)
  body.position.set(0, 0.02, 0.6)
  root.add(body)

  // Cockpit canopy
  const canopyGeo = new THREE.OctahedronGeometry(0.44, 1)
  canopyGeo.scale(0.86, 0.54, 2.25)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.29, -0.35)
  root.add(canopy)

  // Dorsal cyber spine neon strip
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 2.35), cyanNeon)
  spine.position.set(0, 0.3, 0.72)
  root.add(spine)

  // Twin forward-swept wings
  const wingShape = new THREE.Shape()
  wingShape.moveTo(0.45, 0.65)
  wingShape.lineTo(2.45, -1.35)
  wingShape.lineTo(2.65, -0.75)
  wingShape.lineTo(0.55, 1.45)
  wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  })
  wingGeo.rotateX(Math.PI / 2)

  const rightWing = new THREE.Mesh(wingGeo, hullMid)
  rightWing.position.set(0, 0.05, 0.15)
  root.add(rightWing)

  const leftWing = rightWing.clone()
  leftWing.scale.x = -1
  root.add(leftWing)

  // Glowing neon wing-tip blades & weapon pods
  for (const side of [-1, 1]) {
    // Wing-tip vertical cyber winglets
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.72), cyanNeon)
    winglet.position.set(side * 2.55, 0.14, -0.92)
    root.add(winglet)

    // Twin intake weapon pods
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 2.0), hullDark)
    pod.position.set(side * 0.94, -0.04, 0.2)
    root.add(pod)

    const podAccent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.85), cyanNeon)
    podAccent.position.set(side * 1.14, 0.06, 0.15)
    root.add(podAccent)

    const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.58, 8), magentaNeon)
    muzzleTip.rotation.x = Math.PI / 2
    muzzleTip.position.set(side * 0.94, -0.04, -1.0)
    root.add(muzzleTip)

    // Vertical tail stabilizers
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 1.05), hullMid)
    fin.position.set(side * 0.78, 0.36, 1.25)
    fin.rotation.z = side * -0.34
    root.add(fin)

    const finGlow = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.92), magentaNeon)
    finGlow.position.set(side * 0.89, 0.68, 1.25)
    root.add(finGlow)

    // Thruster nozzle & sleek afterburner core
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.42, 10), hullDark)
    nozzle.rotation.x = Math.PI / 2
    nozzle.position.set(side * 0.44, 0, 1.85)
    root.add(nozzle)

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.92, 10),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.85,
      }),
    )
    flame.rotation.x = Math.PI / 2
    flame.position.set(side * 0.44, 0, 2.48)
    flame.name = `thruster_flame_${side > 0 ? 2 : 1}`
    root.add(flame)
  }

  // Hidden Overdrive holographic energy wings (unfold during Cyber Overdrive!)
  const overdriveWings = new THREE.Group()
  overdriveWings.name = 'overdrive_wings'
  const energyWingMat = new THREE.MeshBasicMaterial({
    color: 0xff1e6e,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const eWingGeo = new THREE.PlaneGeometry(3.2, 1.15)
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eWingGeo, energyWingMat)
    ew.rotation.x = -Math.PI / 2
    ew.rotation.z = side * 0.25
    ew.position.set(side * 2.75, 0.08, 0.35)
    overdriveWings.add(ew)
  }
  overdriveWings.visible = false
  overdriveWings.scale.set(0.01, 1, 1)
  root.add(overdriveWings)

  // Standard sockets
  addSocket(root, 'socket_muzzle_L', -0.92, -0.04, -1.35)
  addSocket(root, 'socket_muzzle_R', 0.92, -0.04, -1.35)
  addSocket(root, 'socket_muzzle_C', 0, 0.0, -2.85)
  addSocket(root, 'socket_thruster_1', -0.44, 0, 2.05)
  addSocket(root, 'socket_thruster_2', 0.44, 0, 2.05)
  addSocket(root, 'socket_wingman_L', -3.2, 0.35, 0.4)
  addSocket(root, 'socket_wingman_R', 3.2, 0.35, 0.4)

  return root
}

/**
 * Ship 2: Iron Hammer TITAN — Heavy twin-boom armored railgun craft (Amber + Industrial Slate)
 */
export function buildProceduralIronHammer(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_ship_hammer'

  const armorMat = createHullMaterial(0x1f242e, 0.82, 0.35)
  const steelMat = createHullMaterial(0x374151, 0.88, 0.26)
  const amberNeon = createNeonMaterial(0xffb800, 2.2)
  const orangeNeon = createNeonMaterial(0xff4400, 2.0)

  // Heavy central core
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 2.7), armorMat)
  core.position.set(0, 0, 0.2)
  root.add(core)

  // Armored bridge canopy
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 1.1), createGlassMaterial(0xffb800))
  bridge.position.set(0, 0.42, 0.15)
  root.add(bridge)

  // Twin heavy forward railgun prongs
  for (const side of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 3.4), steelMat)
    prong.position.set(side * 1.15, -0.02, -0.6)
    root.add(prong)

    const railGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.9), amberNeon)
    railGlow.position.set(side * 0.9, 0.1, -0.8)
    root.add(railGlow)

    // Stubby armored delta wings
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 1.55), armorMat)
    wing.position.set(side * 2.05, -0.05, 0.55)
    wing.rotation.z = side * -0.14
    root.add(wing)

    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 1.25), orangeNeon)
    wingTip.position.set(side * 2.75, 0.05, 0.65)
    root.add(wingTip)

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 8), amberNeon)
    flame.rotation.x = Math.PI / 2
    flame.position.set(side * 0.72, 0, 2.25)
    root.add(flame)
  }

  const overdriveWings = new THREE.Group()
  overdriveWings.name = 'overdrive_wings'
  const energyMat = new THREE.MeshBasicMaterial({
    color: 0xffb800,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.25), energyMat)
    ew.rotation.x = -Math.PI / 2
    ew.position.set(side * 2.9, 0.08, 0.3)
    overdriveWings.add(ew)
  }
  overdriveWings.visible = false
  overdriveWings.scale.set(0.01, 1, 1)
  root.add(overdriveWings)

  addSocket(root, 'socket_muzzle_L', -1.15, 0, -2.35)
  addSocket(root, 'socket_muzzle_R', 1.15, 0, -2.35)
  addSocket(root, 'socket_muzzle_C', 0, 0, -2.1)
  addSocket(root, 'socket_thruster_1', -0.72, 0, 1.65)
  addSocket(root, 'socket_thruster_2', 0.72, 0, 1.65)
  addSocket(root, 'socket_wingman_L', -3.5, 0.4, 0.4)
  addSocket(root, 'socket_wingman_R', 3.5, 0.4, 0.4)

  return root
}

/**
 * Ship 3: Ghost Wasp PHANTOM — Stealth angular blade-wing interceptor (Neon Violet + Acid Mint)
 */
export function buildProceduralGhostWasp(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_ship_wasp'

  const stealthMat = createHullMaterial(0x131124, 0.9, 0.18)
  const violetNeon = createNeonMaterial(0xc04dff, 2.3)
  const mintNeon = createNeonMaterial(0x00f59b, 2.1)

  const dartGeo = new THREE.ConeGeometry(0.75, 4.4, 4)
  dartGeo.rotateX(-Math.PI / 2)
  dartGeo.rotateZ(Math.PI / 4)
  dartGeo.scale(1.15, 0.4, 1.0)
  const dart = new THREE.Mesh(dartGeo, stealthMat)
  dart.position.set(0, 0, -0.4)
  root.add(dart)

  const visor = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 4), createGlassMaterial(0x00f59b))
  visor.rotation.x = -Math.PI / 2
  visor.position.set(0, 0.24, -0.5)
  root.add(visor)

  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.15), stealthMat)
    blade.position.set(side * 1.45, 0, 0.4)
    blade.rotation.y = side * 0.42
    blade.rotation.z = side * -0.1
    root.add(blade)

    const neonTrim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.1), violetNeon)
    neonTrim.position.set(side * 1.45, 0.06, 0.05)
    neonTrim.rotation.y = side * 0.42
    root.add(neonTrim)

    // Micro-missile pods
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 6), mintNeon)
    pod.rotation.x = Math.PI / 2
    pod.position.set(side * 1.65, -0.12, 0.2)
    root.add(pod)
  }

  const centerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 8), mintNeon)
  centerFlame.rotation.x = Math.PI / 2
  centerFlame.position.set(0, 0, 2.3)
  root.add(centerFlame)

  const overdriveWings = new THREE.Group()
  overdriveWings.name = 'overdrive_wings'
  const energyMat = new THREE.MeshBasicMaterial({
    color: 0x00f59b,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.95), energyMat)
    ew.rotation.x = -Math.PI / 2
    ew.rotation.z = side * -0.3
    ew.position.set(side * 2.5, 0.1, 0.45)
    overdriveWings.add(ew)
  }
  overdriveWings.visible = false
  overdriveWings.scale.set(0.01, 1, 1)
  root.add(overdriveWings)

  addSocket(root, 'socket_muzzle_L', -0.95, 0, -1.6)
  addSocket(root, 'socket_muzzle_R', 0.95, 0, -1.6)
  addSocket(root, 'socket_muzzle_C', 0, 0, -2.5)
  addSocket(root, 'socket_thruster_1', 0, 0, 1.8)
  addSocket(root, 'socket_wingman_L', -3.0, 0.35, 0.4)
  addSocket(root, 'socket_wingman_R', 3.0, 0.35, 0.4)

  return root
}

/**
 * 3D Orbiting Cyber Wingman Drone
 */
export function buildProceduralWingman(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'procedural_wingman'
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.08, 8, 18),
    createNeonMaterial(0x00f0ff, 2.0),
  )
  ring.rotation.x = Math.PI / 2
  g.add(ring)

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    createHullMaterial(0x1b2944, 0.85, 0.2),
  )
  g.add(core)

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6),
    createNeonMaterial(0xff1e6e, 1.8),
  )
  barrel.rotation.x = Math.PI / 2
  barrel.position.set(0, 0, -0.45)
  g.add(barrel)

  addSocket(g, 'socket_muzzle_C', 0, 0, -0.8)
  return g
}

/**
 * Enemy 1: Wasp Interceptor — Fast crimson dart drone (oriented +Z toward player)
 */
export function buildProceduralEnemyWasp(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'procedural_enemy_wasp'
  const hull = createHullMaterial(0x1f1726, 0.8, 0.3)
  const crimson = createNeonMaterial(0xff2a54, 2.2)

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.6, 5), hull)
  body.rotation.x = Math.PI / 2
  body.scale.set(1.1, 0.55, 1)
  g.add(body)

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.85), hull)
    wing.position.set(side * 0.95, 0, -0.25)
    wing.rotation.y = side * -0.45
    g.add(wing)

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.12), crimson)
    strip.position.set(side * 0.95, 0.08, -0.1)
    strip.rotation.y = side * -0.45
    g.add(strip)
  }

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), crimson)
  eye.position.set(0, 0.12, 0.55)
  g.add(eye)
  return g
}

/**
 * Enemy 2: Bastion Shielded Gunship — Armored twin-rotor gunship with glowing hex shield
 */
export function buildProceduralEnemyBastion(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'procedural_enemy_bastion'
  const hull = createHullMaterial(0x1e293b, 0.85, 0.32)
  const amber = createNeonMaterial(0xff9f1c, 2.0)

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 2.4), hull)
  g.add(chassis)

  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.8, 8), hull)
    nacelle.rotation.x = Math.PI / 2
    nacelle.position.set(side * 1.75, -0.05, 0.1)
    g.add(nacelle)

    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.0, 8), amber)
    gun.rotation.x = Math.PI / 2
    gun.position.set(side * 1.75, -0.05, 1.65)
    g.add(gun)
  }

  // Translucent cyber energy shield dome
  const shieldShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.45, 1),
    new THREE.MeshBasicMaterial({
      color: 0x00d9ff,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    }),
  )
  shieldShell.name = 'enemy_shield_shell'
  g.add(shieldShell)

  return g
}

/**
 * Enemy 3: Phantom Sniper — Vertical blade stealth craft with pulsing red laser lens
 */
export function buildProceduralEnemySniper(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'procedural_enemy_sniper'
  const hull = createHullMaterial(0x111827, 0.88, 0.22)
  const redLaser = createNeonMaterial(0xff0044, 2.8)

  const verticalWing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 1.5), hull)
  g.add(verticalWing)

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 3.2, 8), hull)
  barrel.rotation.x = Math.PI / 2
  barrel.position.set(0, 0, 0.9)
  g.add(barrel)

  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), redLaser)
  lens.position.set(0, 0, 2.45)
  g.add(lens)

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 6, 16), redLaser)
  halo.position.set(0, 0, 0.4)
  g.add(halo)

  return g
}

/**
 * Enemy 4: Pulse Seeker — Spinning spiked EMP kamikaze sphere
 */
export function buildProceduralEnemySeeker(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'procedural_enemy_seeker'
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.85, 0),
    createNeonMaterial(0xff3b1f, 2.4),
  )
  g.add(core)

  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.08, 6, 16),
    createHullMaterial(0x1e293b, 0.9, 0.2),
  )
  const ring2 = ring1.clone()
  ring2.rotation.x = Math.PI / 2
  g.add(ring1, ring2)
  return g
}

/**
 * Chapter 1 Boss: Colossus Sentinel K-09 (巨像哨兵 · K-09)
 * Massive dreadnought with 3 independently targetable destructible weakpoint assemblies!
 */
export function buildProceduralBossK09(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_boss_k09'

  const armorDark = createHullMaterial(0x121826, 0.88, 0.28)
  const armorPlate = createHullMaterial(0x233049, 0.8, 0.34)
  const crimsonGlow = createNeonMaterial(0xff1e4d, 2.6)
  const amberGlow = createNeonMaterial(0xffb800, 2.3)
  const cyanTrim = createNeonMaterial(0x00f0ff, 1.9)

  // Massive main fortress hull
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 6.2), armorDark)
  root.add(mainHull)

  // Upper command citadel
  const citadel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.0, 4.4), armorPlate)
  citadel.position.set(0, 2.4, -0.5)
  root.add(citadel)

  // Glowing bridge visor strip
  const bridgeVisor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 0.25), crimsonGlow)
  bridgeVisor.position.set(0, 2.55, 1.72)
  root.add(bridgeVisor)

  // Wing structural arms
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.25, 2.8), armorPlate)
    strut.position.set(side * 6.5, 0.1, 0)
    strut.rotation.z = side * -0.1
    root.add(strut)

    const neonBar = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 0.2), cyanTrim)
    neonBar.position.set(side * 6.5, 0.65, 1.42)
    root.add(neonBar)
  }

  // WEAKPOINT 1: Port Twin Plasma Cannon Assembly (weakpoint_left_gun)
  const leftGun = new THREE.Group()
  leftGun.name = 'weakpoint_left_gun'
  leftGun.position.set(-8.6, -0.1, 0.8)
  const leftHousing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.6), armorPlate)
  leftGun.add(leftHousing)
  for (const offset of [-0.55, 0.55]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.4, 10), armorDark)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(offset, -0.2, 2.6)
    leftGun.add(barrel)

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 10), amberGlow)
    tip.rotation.x = Math.PI / 2
    tip.position.set(offset, -0.2, 4.3)
    leftGun.add(tip)
  }
  const leftCoreVent = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.4), amberGlow)
  leftCoreVent.position.set(0, 0.6, 1.8)
  leftGun.add(leftCoreVent)
  root.add(leftGun)

  // WEAKPOINT 2: Starboard Tracking Missile Pod (weakpoint_right_pod)
  const rightPod = new THREE.Group()
  rightPod.name = 'weakpoint_right_pod'
  rightPod.position.set(8.6, -0.1, 0.8)
  const rightHousing = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.4, 3.4), armorPlate)
  rightPod.add(rightHousing)
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.6, 8), crimsonGlow)
      tube.rotation.x = Math.PI / 2
      tube.position.set(c * 0.72, r * 0.62, 1.75)
      rightPod.add(tube)
    }
  }
  root.add(rightPod)

  // WEAKPOINT 3: Central Fusion Core (weakpoint_core)
  const coreGroup = new THREE.Group()
  coreGroup.name = 'weakpoint_core'
  coreGroup.position.set(0, -0.15, 3.25)

  const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 1), crimsonGlow)
  coreGroup.add(coreOrb)

  const coreRingOuter = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.16, 8, 24), cyanTrim)
  coreRingOuter.name = 'boss_core_ring'
  coreGroup.add(coreRingOuter)

  const coreRingInner = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.1, 8, 20), amberGlow)
  coreGroup.add(coreRingInner)

  root.add(coreGroup)

  return root
}

/**
 * Chapter 2 Boss: Phantom Weaver VX (幻影织网者 · VX)
 * Sleek high-speed stealth carrier with destructible Cloak Generator, Drone Bay, and Core!
 */
export function buildProceduralBossPhantomVX(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_boss_vx'

  const stealthHull = createHullMaterial(0x161129, 0.88, 0.2)
  const armorWing = createHullMaterial(0x281c45, 0.82, 0.28)
  const violetGlow = createNeonMaterial(0xc04dff, 2.0)
  const mintGlow = createNeonMaterial(0x00f59b, 1.8)
  const amberGlow = createNeonMaterial(0xffb800, 1.8)

  // Swept stealth diamond core hull
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(3.8, 1), stealthHull)
  body.scale.set(1.6, 0.65, 1.2)
  root.add(body)

  // Razor-swept holographic wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 3.6), armorWing)
    wing.position.set(side * 6.8, 0.2, -0.5)
    wing.rotation.y = side * -0.28
    wing.rotation.z = side * 0.14
    root.add(wing)

    const edge = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.14, 0.22), violetGlow)
    edge.position.set(side * 6.8, 0.35, 1.3)
    edge.rotation.y = side * -0.28
    root.add(edge)
  }

  // WEAKPOINT 1: Optical Cloak Generator (weakpoint_left_gun / weakpoint_cloak_gen alias)
  const cloakGen = new THREE.Group()
  cloakGen.name = 'weakpoint_left_gun'
  cloakGen.position.set(-7.6, 0.3, 1.2)
  const cloakCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), violetGlow)
  const cloakRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 8, 20), mintGlow)
  cloakGen.add(cloakCore, cloakRing)
  root.add(cloakGen)

  // WEAKPOINT 2: Autonomous Drone Bay (weakpoint_right_pod)
  const droneBay = new THREE.Group()
  droneBay.name = 'weakpoint_right_pod'
  droneBay.position.set(7.6, 0.3, 1.2)
  const bayChassis = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.1, 3.0), armorWing)
  const bayGate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.1, 0.3), amberGlow)
  bayGate.position.z = 1.52
  droneBay.add(bayChassis, bayGate)
  root.add(droneBay)

  // WEAKPOINT 3: Central Quantum Core (weakpoint_core)
  const coreGroup = new THREE.Group()
  coreGroup.name = 'weakpoint_core'
  coreGroup.position.set(0, 0, 3.4)
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 1), mintGlow)
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.16, 8, 24), violetGlow)
  halo.name = 'boss_core_ring'
  coreGroup.add(orb, halo)
  root.add(coreGroup)

  return root
}

/**
 * Chapter 3 Boss: Skynet Core OMEGA (天幕主脑 · OMEGA)
 * Monumental octagonal megastructure core dreadnought with Outer Shield Ring, Twin Rail Arms, and Core!
 */
export function buildProceduralBossOmegaCore(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'procedural_boss_omega'

  const obsidian = createHullMaterial(0x140b12, 0.9, 0.22)
  const titanium = createHullMaterial(0x2d1f2b, 0.85, 0.3)
  const crimson = createNeonMaterial(0xff1e4d, 2.2)
  const starkWhite = createNeonMaterial(0xe0f7ff, 2.0)
  const gold = createNeonMaterial(0xffb800, 1.8)

  // Massive octagonal armored citadel
  const citadel = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6.2, 4.4, 8), obsidian)
  citadel.rotation.x = Math.PI / 2
  root.add(citadel)

  // Crown spires
  for (const side of [-1, 1]) {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5.2, 4), titanium)
    spire.position.set(side * 4.2, 3.8, -0.5)
    spire.rotation.z = side * -0.22
    root.add(spire)
  }

  // WEAKPOINT 1: Outer Phase Shield Generator Ring (weakpoint_left_gun slot -> Shield Ring)
  const shieldRing = new THREE.Group()
  shieldRing.name = 'weakpoint_left_gun'
  shieldRing.position.set(-8.2, 0, 1.5)
  const genHub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.6, 6), titanium)
  genHub.rotation.x = Math.PI / 2
  const genHalo = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 8, 24), starkWhite)
  shieldRing.add(genHub, genHalo)
  root.add(shieldRing)

  // WEAKPOINT 2: Heavy Electromagnetic Railgun Arm (weakpoint_right_pod slot -> Rail Arms)
  const railArm = new THREE.Group()
  railArm.name = 'weakpoint_right_pod'
  railArm.position.set(8.2, 0, 1.5)
  const railFrame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 4.6), titanium)
  const railBarrelA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 5.5), crimson)
  railBarrelA.position.set(-0.7, 0, 2.4)
  const railBarrelB = railBarrelA.clone()
  railBarrelB.position.x = 0.7
  railArm.add(railFrame, railBarrelA, railBarrelB)
  root.add(railArm)

  // WEAKPOINT 3: OMEGA Fusion Core (weakpoint_core)
  const coreGroup = new THREE.Group()
  coreGroup.name = 'weakpoint_core'
  coreGroup.position.set(0, 0, 3.6)
  const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), crimson)
  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.2, 8, 32), starkWhite)
  ringOuter.name = 'boss_core_ring'
  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 8, 24), gold)
  coreGroup.add(coreOrb, ringOuter, ringInner)
  root.add(coreGroup)

  return root
}

/**
 * Factory dispatcher matching `fallback` keys in assets-manifest.json
 */
export function createProceduralModel(fallbackKey: string): THREE.Group {
  switch (fallbackKey) {
    case 'procedural_ship_falcon':
      return buildProceduralNeonFalcon()
    case 'procedural_ship_hammer':
      return buildProceduralIronHammer()
    case 'procedural_ship_wasp':
      return buildProceduralGhostWasp()
    case 'procedural_wingman':
      return buildProceduralWingman()
    case 'procedural_enemy_wasp':
      return buildProceduralEnemyWasp()
    case 'procedural_enemy_bastion':
      return buildProceduralEnemyBastion()
    case 'procedural_enemy_sniper':
      return buildProceduralEnemySniper()
    case 'procedural_enemy_seeker':
      return buildProceduralEnemySeeker()
    case 'procedural_boss_k09':
      return buildProceduralBossK09()
    case 'procedural_boss_vx':
      return buildProceduralBossPhantomVX()
    case 'procedural_boss_omega':
      return buildProceduralBossOmegaCore()
    default:
      return buildProceduralNeonFalcon()
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose()
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose())
      } else {
        obj.material?.dispose()
      }
    }
  })
}
