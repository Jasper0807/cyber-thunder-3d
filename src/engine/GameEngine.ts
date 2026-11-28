import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { CHAPTER_MAP } from '../data/chapters'
import type { BossArchetype, ChapterId, ChapterMeta } from '../data/chapters'
import { drawRelicDraft } from '../data/relics'
import { SHIP_MAP } from '../data/ships'
import type { ShipConfig, ShipId } from '../data/ships'
import { useGameStore } from '../store/gameStore'
import type { QualityTier } from '../store/gameStore'
import { disposeObject3D } from './assets/ProceduralAssetFactory'
import type { ExtractedSockets } from './assets/ProceduralAssetFactory'
import { RemoteAssetManager } from './assets/RemoteAssetManager'
import { AudioManager } from './audio/AudioManager'
import { VfxManager } from './combat/VfxManager'
import { CameraRig } from './core/CameraRig'
import { InputManager } from './core/InputManager'
import { NeonCanyonWorld } from './world/NeonCanyonWorld'
import type { ObstacleKind } from './world/NeonCanyonWorld'

type EnemyKind = 'wasp' | 'bastion' | 'sniper' | 'seeker'
type PickupKind = 'pwr' | 'drone' | 'shd' | 'bomb' | 'cr'

interface BulletEntity {
  active: boolean
  isPlayer: boolean
  mesh: THREE.Mesh
  pos: THREE.Vector3
  vel: THREE.Vector3
  damage: number
  radius: number
  pierceLeft: number
  homing: boolean
  hitIds: Set<number>
  grazed: boolean
  life: number
  isSplitChild: boolean
}

interface EnemyEntity {
  id: number
  kind: EnemyKind
  root: THREE.Group
  pos: THREE.Vector3
  vel: THREE.Vector3
  targetPos: THREE.Vector3
  hp: number
  maxHp: number
  radius: number
  fireTimer: number
  phase: number
  flashTimer: number
  telegraphLine?: THREE.Line
  telegraphTimer: number
  beamMesh?: THREE.Mesh
  beamTimer: number
  beamTargetPos: THREE.Vector3
  scoreValue: number
}

interface PickupEntity {
  kind: PickupKind
  mesh: THREE.Group
  pos: THREE.Vector3
  vel: THREE.Vector3
  life: number
}

interface BossWeakpointState {
  key: 'weakpoint_left_gun' | 'weakpoint_right_pod' | 'weakpoint_core'
  label: string
  node: THREE.Object3D | null
  worldPos: THREE.Vector3
  hp: number
  maxHp: number
  radius: number
  destroyed: boolean
  flashTimer: number
}

interface BossState {
  active: boolean
  archetype: BossArchetype
  name: string
  codeName: string
  entering: boolean
  dyingTimer: number
  root: THREE.Group | null
  pos: THREE.Vector3
  phase: 1 | 2 | 3
  leftGunTimer: number
  rightPodTimer: number
  corePatternTimer: number
  cloakTeleportTimer: number
  laserState: 'idle' | 'telegraph' | 'firing'
  laserTimer: number
  laserAngle: number
  laserMeshes: THREE.Mesh[]
  telegraphLines: THREE.Line[]
  weakpoints: {
    left: BossWeakpointState
    right: BossWeakpointState
    core: BossWeakpointState
  }
}

const CORRIDOR_MAX_X = 10.5
const CORRIDOR_MAX_Y = 5.6

export class GameEngine {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null

  public readonly assetManager: RemoteAssetManager
  public readonly audio: AudioManager
  private cameraRig: CameraRig
  private input: InputManager
  private world: NeonCanyonWorld
  private vfx: VfxManager

  private rafId: number | null = null
  private lastTime = 0
  private elapsed = 0
  private fpsAccum = 0
  private fpsFrames = 0
  private currentFps = 60
  private hudSyncTimer = 0
  private quality: QualityTier = 'high'

  // Mode & Chapter flow
  private engineMode: 'hangar' | 'playing' | 'paused' | 'roguelike' | 'result' = 'hangar'
  private activeChapter: ChapterMeta = CHAPTER_MAP.ch1_neon_canyon
  private currentTheme: 0 | 1 | 2 = 0
  private distanceMeters = 0
  private endlessBossCycle = 0
  private hitStopTimer = 0
  private timeDilationTimer = 0

  // Player state
  private playerRoot = new THREE.Group()
  private playerModel: THREE.Group | null = null
  private playerSockets: ExtractedSockets | null = null
  private activeShip: ShipConfig = SHIP_MAP.neon_falcon
  private playerPos = new THREE.Vector3(0, 0, 0)
  private playerVel = new THREE.Vector3(0, 0, 0)
  private rollTimer = 0
  private rollDuration = 0.46
  private rollCooldown = 0
  private rollMaxCooldown = 2.8
  private rollShieldMesh: THREE.Mesh
  private invulnTimer = 0
  private shieldRegenDelay = 0

  // Combat stats
  private shield = 100
  private maxShield = 100
  private armor = 100
  private maxArmor = 100
  private weaponLevel = 1
  private fireTimer = 0
  private swarmTimer = 1.6
  private focusedBeamTimer = 3.2
  private pointDefenseTimer = 0.45
  private overdrive = 0
  private isOverdrive = false
  private overdriveTimer = 0
  private overdriveMaxDuration = 8
  private empCount = 1
  private score = 0
  private combo = 0
  private maxCombo = 0
  private comboTimer = 0
  private creditsEarned = 0
  private kills = 0
  private grazeCount = 0
  private deflectCount = 0
  private weakpointsBroken = 0
  private activeRelics: Record<string, number> = {}
  private rerollsLeft = 1

  // Wingman 3D drones
  private wingmenNodes: THREE.Group[] = []
  private wingmanFireTimer = 0

  // Entity containers & pools
  private entityGroup = new THREE.Group()
  private bullets: BulletEntity[] = []
  private enemies: EnemyEntity[] = []
  private pickups: PickupEntity[] = []
  private nextEnemyId = 1

  // Wave scripting (normal: 0,1,2 -> 3=warn -> 4=boss; endless: infinite waveNumber)
  private waveIndex = 0
  private endlessWaveNumber = 1
  private awaitingEndlessBoss = false
  private waveSpawnTimer = 0
  private obstacleTimer = 4.2
  private waveEnemiesSpawned = 0
  private waveEnemiesQuota = 10
  private warningTimer = 0
  private warningText: string | null = null
  private toastText: string | null = null
  private toastTimer = 0
  private glitchNonce = 0

  // Boss state
  private boss: BossState

  // Shared geometries
  private playerBulletGeo = new THREE.BoxGeometry(0.18, 0.18, 1.85)
  private enemyBulletGeo = new THREE.SphereGeometry(0.36, 8, 8)
  private missileGeo = new THREE.ConeGeometry(0.22, 1.15, 6)

  // Temp vectors
  private tmpVecA = new THREE.Vector3()
  private tmpVecB = new THREE.Vector3()
  private tmpVecC = new THREE.Vector3()

  private handleResizeBound: () => void

  constructor(container: HTMLElement) {
    this.container = container
    this.assetManager = new RemoteAssetManager()
    this.audio = new AudioManager(this.assetManager)

    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setSize(width, height)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.cameraRig = new CameraRig(width / height)
    this.world = new NeonCanyonWorld(this.scene)
    this.vfx = new VfxManager(this.scene)
    this.scene.add(this.entityGroup)
    this.scene.add(this.playerRoot)

    this.rollShieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.65, 1),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        wireframe: true,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.rollShieldMesh.visible = false
    this.playerRoot.add(this.rollShieldMesh)

    this.missileGeo.rotateX(Math.PI / 2)
    this.initBulletPool()
    this.boss = this.createInitialBossState('k09')

    this.input = new InputManager(this.renderer.domElement, {
      onBarrelRoll: () => this.triggerBarrelRoll(),
      onOverdrive: () => this.triggerOverdrive(),
      onEmp: () => this.triggerEmp(),
      onPauseToggle: () => this.togglePause(),
      onHangarDrag: (dx, dy) => this.cameraRig.orbitDrag(dx, dy),
      onHangarDragEnd: () => this.cameraRig.endOrbitDrag(),
      onHangarZoom: (delta) => this.cameraRig.zoomHangar(delta),
      onFirstInteract: () => {
        this.audio.unlock()
        if (this.engineMode === 'hangar') {
          this.audio.setMusicMode('hangar')
        }
      },
    })

    const profile = useGameStore.getState().profile
    this.applyQuality(profile.settings.quality)
    this.audio.setMuted(profile.settings.muted)
    this.audio.setVolume(profile.settings.volume)

    this.assetManager.subscribe(() => {
      useGameStore
        .getState()
        .setAssetTelemetry(
          this.assetManager.getDiagnostics(),
          this.assetManager.getTotalRamBytes(),
          this.assetManager.getGitHubConfig(),
        )
    })
    useGameStore
      .getState()
      .setAssetTelemetry(
        this.assetManager.getDiagnostics(),
        this.assetManager.getTotalRamBytes(),
        this.assetManager.getGitHubConfig(),
      )

    void this.mountShipModel(profile.selectedShip)

    this.handleResizeBound = () => this.onResize()
    window.addEventListener('resize', this.handleResizeBound)

    this.lastTime = performance.now()
    this.loop(this.lastTime)
  }

  private createInitialBossState(archetype: BossArchetype, scaleMult = 1.0): BossState {
    const specs: Record<
      BossArchetype,
      {
        name: string
        code: string
        leftLabel: string
        rightLabel: string
        coreLabel: string
        wingHp: number
        coreHp: number
      }
    > = {
      k09: {
        name: '巨像哨兵 · K-09',
        code: 'COLOSSUS SENTINEL K-09',
        leftLabel: '左翼双联机炮',
        rightLabel: '右翼导弹巢',
        coreLabel: '中央核心',
        wingHp: Math.round(520 * scaleMult),
        coreHp: Math.round(1150 * scaleMult),
      },
      vx: {
        name: '幻影织网者 · VX',
        code: 'PHANTOM WEAVER VX',
        leftLabel: '光学迷彩发生器',
        rightLabel: '无人机母巢',
        coreLabel: '量子核心',
        wingHp: Math.round(620 * scaleMult),
        coreHp: Math.round(1350 * scaleMult),
      },
      omega: {
        name: '天幕主脑 · OMEGA',
        code: 'SKYNET CORE OMEGA',
        leftLabel: '外环护盾发生器',
        rightLabel: '双臂电磁巨炮',
        coreLabel: '天幕主脑核心',
        wingHp: Math.round(780 * scaleMult),
        coreHp: Math.round(1850 * scaleMult),
      },
    }
    const s = specs[archetype]

    return {
      active: false,
      archetype,
      name: s.name,
      codeName: s.code,
      entering: false,
      dyingTimer: 0,
      root: null,
      pos: new THREE.Vector3(0, 8, -155),
      phase: 1,
      leftGunTimer: 1.5,
      rightPodTimer: 2.3,
      corePatternTimer: 3.0,
      cloakTeleportTimer: 4.2,
      laserState: 'idle',
      laserTimer: 0,
      laserAngle: 0,
      laserMeshes: [],
      telegraphLines: [],
      weakpoints: {
        left: {
          key: 'weakpoint_left_gun',
          label: s.leftLabel,
          node: null,
          worldPos: new THREE.Vector3(),
          hp: s.wingHp,
          maxHp: s.wingHp,
          radius: 3.1,
          destroyed: false,
          flashTimer: 0,
        },
        right: {
          key: 'weakpoint_right_pod',
          label: s.rightLabel,
          node: null,
          worldPos: new THREE.Vector3(),
          hp: s.wingHp,
          maxHp: s.wingHp,
          radius: 3.1,
          destroyed: false,
          flashTimer: 0,
        },
        core: {
          key: 'weakpoint_core',
          label: s.coreLabel,
          node: null,
          worldPos: new THREE.Vector3(),
          hp: s.coreHp,
          maxHp: s.coreHp,
          radius: 3.1,
          destroyed: false,
          flashTimer: 0,
        },
      },
    }
  }

  private initBulletPool(): void {
    for (let i = 0; i < 200; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      const mesh = new THREE.Mesh(this.playerBulletGeo, mat)
      mesh.visible = false
      this.entityGroup.add(mesh)
      this.bullets.push({
        active: false,
        isPlayer: true,
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        damage: 10,
        radius: 0.45,
        pierceLeft: 0,
        homing: false,
        hitIds: new Set(),
        grazed: false,
        life: 0,
        isSplitChild: false,
      })
    }
  }

  private onResize(): void {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    this.cameraRig.resize(w / h)
    this.composer?.setSize(w, h)
    this.bloomPass?.setSize(w, h)
  }

  public applyQuality(tier: QualityTier): void {
    this.quality = tier
    const dprCap = tier === 'high' ? 2.0 : tier === 'medium' ? 1.5 : 1.0
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
    this.world.setQualityTier(tier)
    this.vfx.setQualityTier(tier)

    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    if (tier === 'low') {
      this.composer = null
      this.bloomPass = null
      return
    }

    const composer = new EffectComposer(this.renderer)
    const renderPass = new RenderPass(this.scene, this.cameraRig.camera)
    const bloomRes = tier === 'high' ? new THREE.Vector2(w, h) : new THREE.Vector2(w * 0.5, h * 0.5)
    const bloom = new UnrealBloomPass(
      bloomRes,
      tier === 'high' ? 0.4 : 0.28,
      tier === 'high' ? 0.35 : 0.25,
      0.86,
    )
    composer.addPass(renderPass)
    composer.addPass(bloom)
    this.composer = composer
    this.bloomPass = bloom
  }

  public async mountShipModel(shipId: ShipId): Promise<void> {
    this.activeShip = SHIP_MAP[shipId]
    const immediate = this.assetManager.instantiateModelSync(this.activeShip.modelKey)
    this.replacePlayerMesh(immediate.root, immediate.sockets)

    const remote = await this.assetManager.instantiateModelAsync(this.activeShip.modelKey)
    if (this.activeShip.id === shipId) {
      this.replacePlayerMesh(remote.root, remote.sockets)
    }
  }

  private replacePlayerMesh(root: THREE.Group, sockets: ExtractedSockets): void {
    if (this.playerModel) {
      this.playerRoot.remove(this.playerModel)
      disposeObject3D(this.playerModel)
    }
    this.playerModel = root
    this.playerSockets = sockets
    this.playerRoot.add(root)
  }

  public async reloadGitHubConfig(owner: string, repo: string, branch: string): Promise<void> {
    this.assetManager.updateGitHubConfig(owner, repo, branch)
    await this.mountShipModel(this.activeShip.id)
  }

  public async testCustomModel(key: string, url: string): Promise<boolean> {
    const ok = await this.assetManager.testCustomModelUrl(key, url)
    if (key === this.activeShip.modelKey) {
      await this.mountShipModel(this.activeShip.id)
    }
    return ok
  }

  // ==================== FLOW CONTROLS ====================

  public startChapter1(): void {
    this.startChapter('ch1_neon_canyon')
  }

  public startChapter(chapterId: ChapterId): void {
    this.audio.unlock()
    const profile = useGameStore.getState().profile
    this.activeShip = SHIP_MAP[profile.selectedShip]
    this.activeChapter = CHAPTER_MAP[chapterId]
    this.currentTheme = this.activeChapter.themeIndex
    this.distanceMeters = 0
    this.endlessWaveNumber = 1
    this.endlessBossCycle = 0
    this.awaitingEndlessBoss = false

    const bossKeys = this.activeChapter.isEndless
      ? ['boss_colossus_k09', 'boss_phantom_vx', 'boss_omega_core']
      : [
          this.activeChapter.bossArchetype === 'k09'
            ? 'boss_colossus_k09'
            : this.activeChapter.bossArchetype === 'vx'
              ? 'boss_phantom_vx'
              : 'boss_omega_core',
        ]

    void this.assetManager.preloadChapterModels([
      this.activeShip.modelKey,
      'wingman_drone',
      'enemy_wasp',
      'enemy_bastion',
      'enemy_sniper',
      'enemy_seeker',
      ...bossKeys,
    ])
    void this.audio.preloadRemoteAudioKeys(['bgm_ch1', 'bgm_ch2', 'bgm_ch3', 'bgm_boss'])

    this.clearBattlefield()
    this.world.setMode('flight')
    this.world.setTheme(this.currentTheme)
    this.cameraRig.setMode('flight')
    this.input.setMode('flight')

    const u = profile.upgrades
    const shdMult = 1 + (u.shd ?? 0) * 0.08
    const mobFactor = Math.max(0.55, 1 - (u.mob ?? 0) * 0.04)

    this.maxShield = Math.round(this.activeShip.baseStats.shield * shdMult)
    this.shield = this.maxShield
    this.maxArmor = Math.round(this.activeShip.baseStats.armor * shdMult)
    this.armor = this.maxArmor
    this.weaponLevel = 1
    this.fireTimer = 0
    this.swarmTimer = 1.6
    this.focusedBeamTimer = 3.2
    this.pointDefenseTimer = 0.45
    this.overdrive = 20
    this.isOverdrive = false
    this.overdriveTimer = 0
    this.overdriveMaxDuration = this.activeShip.baseStats.overdriveDuration + (u.ovr ?? 0) * 0.5
    this.empCount = 1 + ((u.mob ?? 0) >= 5 ? 1 : 0) + ((u.mob ?? 0) >= 10 ? 1 : 0)
    this.rollMaxCooldown = this.activeShip.baseStats.rollCooldown * mobFactor
    this.rollCooldown = 0
    this.rollTimer = 0
    this.invulnTimer = 0
    this.shieldRegenDelay = 0
    this.timeDilationTimer = 0

    this.score = 0
    this.combo = 0
    this.maxCombo = 0
    this.comboTimer = 0
    this.creditsEarned = 0
    this.kills = 0
    this.grazeCount = 0
    this.deflectCount = 0
    this.weakpointsBroken = 0
    this.activeRelics = {}
    this.rerollsLeft = 1

    this.playerPos.set(0, 0, 0)
    this.playerVel.set(0, 0, 0)
    this.playerRoot.position.set(0, 0, 0)
    this.playerRoot.rotation.set(0, 0, 0)

    this.waveIndex = 0
    this.waveSpawnTimer = 0.8
    this.obstacleTimer = 4.2
    this.waveEnemiesSpawned = 0
    this.waveEnemiesQuota = this.activeChapter.index === 3 ? 13 : 11
    this.warningText = null
    this.warningTimer = 0
    this.showToast(`${this.activeChapter.subtitle} — ${this.activeChapter.name} 启动突防！`)

    this.engineMode = 'playing'
    useGameStore.getState().resetHud()
    useGameStore.getState().setScreen('playing')
    this.audio.setMusicMode('cruise')
    this.syncHudNow()
  }

  public restartCurrentChapter(): void {
    this.startChapter(this.activeChapter.id)
  }

  public returnToHangar(): void {
    this.clearBattlefield()
    this.assetManager.disposeChapterAssets([this.activeShip.modelKey])

    this.world.setMode('hangar')
    this.cameraRig.setMode('hangar')
    this.input.setMode('hangar')

    this.playerPos.set(0, 0, 0)
    this.playerRoot.position.set(0, 0.25, 0)
    this.playerRoot.rotation.set(0, 0, 0)
    this.rollShieldMesh.visible = false
    if (this.playerSockets?.overdriveWings) {
      this.playerSockets.overdriveWings.visible = false
    }

    this.engineMode = 'hangar'
    useGameStore.getState().setScreen('hangar')
    this.audio.setMusicMode('hangar')
  }

  public togglePause(): void {
    if (this.engineMode === 'playing') {
      this.engineMode = 'paused'
      useGameStore.getState().setScreen('paused')
    } else if (this.engineMode === 'paused') {
      this.engineMode = 'playing'
      useGameStore.getState().setScreen('playing')
    }
  }

  public selectRelic(relicId: string): void {
    if (this.engineMode !== 'roguelike') return
    this.activeRelics[relicId] = (this.activeRelics[relicId] ?? 0) + 1
    this.audio.playPickup(true)

    if (relicId === 'laser_wingman' || relicId === 'point_defense') {
      this.addWingmanDrone()
    } else if (relicId === 'nano_armor') {
      this.maxArmor = Math.round(this.maxArmor * 1.25)
      this.armor = Math.min(this.maxArmor, this.armor + Math.round(this.maxArmor * 0.4))
    } else if (relicId === 'shield_capacitor') {
      this.maxShield = Math.round(this.maxShield * 1.35)
      this.shield = this.maxShield
    } else if (relicId === 'emp_overload') {
      this.empCount = Math.min(3, this.empCount + 1)
    } else if (relicId === 'bounty_hacker') {
      this.weaponLevel = Math.min(5, this.weaponLevel + 1)
    } else if (relicId === 'vector_thruster') {
      this.rollMaxCooldown = Math.max(0.85, this.rollMaxCooldown * 0.76)
    }

    if (this.activeChapter.isEndless) {
      if (this.awaitingEndlessBoss) {
        this.awaitingEndlessBoss = false
        this.triggerBossWarning()
      } else {
        this.endlessWaveNumber++
        this.waveIndex = 0
        this.waveEnemiesSpawned = 0
        this.waveEnemiesQuota = 10 + Math.min(18, this.endlessWaveNumber * 2)
        this.waveSpawnTimer = 0.9
        this.showToast(`赛博插件载入完成 // 无尽波次 WAVE ${this.endlessWaveNumber}`)
      }
    } else {
      this.waveIndex++
      this.waveEnemiesSpawned = 0
      this.waveSpawnTimer = 1.0
      this.waveEnemiesQuota = this.waveIndex === 1 ? 14 : 17
      this.showToast(`赛博插件已载入 // 进入 WAVE ${this.waveIndex + 1}`)
    }

    this.engineMode = 'playing'
    useGameStore.getState().setScreen('playing')
    this.syncHudNow()
  }

  public rerollRelicDraft(): void {
    if (this.engineMode !== 'roguelike' || this.rerollsLeft <= 0) return
    this.rerollsLeft--
    const nextDraft = drawRelicDraft(this.activeRelics, 3)
    useGameStore.getState().openRoguelikeDraft(nextDraft, this.rerollsLeft)
  }

  // ==================== ACTIVE ABILITIES ====================

  public triggerBarrelRoll(): void {
    if (this.engineMode !== 'playing') return
    if (this.rollCooldown > 0 || this.rollTimer > 0) return
    this.rollTimer = this.rollDuration
    this.rollCooldown = this.rollMaxCooldown
    this.rollShieldMesh.visible = true
    this.audio.playBarrelRoll()

    if ((this.activeRelics['quantum_dilation'] ?? 0) > 0) {
      this.timeDilationTimer = 1.6
    }
  }

  public triggerOverdrive(): void {
    if (this.engineMode !== 'playing') return
    if (this.isOverdrive || this.overdrive < 100) return

    this.isOverdrive = true
    this.overdrive = 0
    this.overdriveTimer = this.overdriveMaxDuration
    this.hitStopTimer = 0.08
    this.cameraRig.addShake(0.45)
    this.audio.playOverdrive()
    if (!this.boss.active) {
      this.audio.setMusicMode('overdrive')
    }
    this.vfx.spawnShockwave(this.playerPos, 0xff1e6e, 14, 0.5)
    this.showToast(`⚡ ${this.activeShip.overdriveName} // 赛博超频暴走激活！`)
  }

  public triggerEmp(): void {
    if (this.engineMode !== 'playing') return
    if (this.empCount <= 0) return

    this.empCount--
    this.cameraRig.addShake(0.9)
    this.hitStopTimer = 0.09
    this.audio.playEmpBomb()
    this.vfx.spawnEmpWave(this.playerPos)

    let clearedBullets = 0
    for (const b of this.bullets) {
      if (b.active && !b.isPlayer) {
        b.active = false
        b.mesh.visible = false
        clearedBullets++
      }
    }
    if ((this.activeRelics['emp_overload'] ?? 0) > 0 && clearedBullets > 0) {
      this.addOverdrive(clearedBullets * 3)
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.damageEnemy(this.enemies[i], 175)
    }

    if (this.boss.active && this.boss.dyingTimer <= 0) {
      this.damageBossWeakpoint(this.boss.weakpoints.left, 155)
      this.damageBossWeakpoint(this.boss.weakpoints.right, 155)
      this.damageBossWeakpoint(this.boss.weakpoints.core, 140)
    }

    this.showToast(`EMP 电磁脉冲清屏 // 清除 ${clearedBullets} 发敌方弹幕！`)
  }

  private addWingmanDrone(): void {
    if (this.wingmenNodes.length >= 2) return
    const { root } = this.assetManager.instantiateModelSync('wingman_drone')
    this.entityGroup.add(root)
    this.wingmenNodes.push(root)
    this.showToast(`3D 僚机无人机挂载完成 (${this.wingmenNodes.length}/2)`)
  }

  private addOverdrive(amount: number): void {
    if (this.isOverdrive) return
    const upgOvr = useGameStore.getState().profile.upgrades.ovr ?? 0
    const mult = 1 + upgOvr * 0.04
    this.overdrive = Math.min(100, this.overdrive + amount * mult)
    if (this.overdrive >= 100 && useGameStore.getState().profile.settings.autoOverdrive) {
      this.triggerOverdrive()
    }
  }

  private showToast(msg: string): void {
    this.toastText = msg
    this.toastTimer = 2.5
  }

  // ==================== MAIN 60FPS GAME LOOP ====================

  private loop = (now: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop)
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += rawDt

    this.fpsAccum += rawDt
    this.fpsFrames++
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum)
      this.fpsAccum = 0
      this.fpsFrames = 0
    }

    if (this.engineMode === 'hangar') {
      this.updateHangar(rawDt)
    } else if (this.engineMode === 'playing') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt
      } else {
        this.updateFlight(rawDt)
      }
    } else if (this.engineMode === 'roguelike' || this.engineMode === 'paused') {
      this.world.updateFlight(rawDt * 0.14, 55)
      this.vfx.update(rawDt * 0.25)
    }

    if (this.composer && this.quality !== 'low') {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.cameraRig.camera)
    }
  }

  private updateHangar(dt: number): void {
    this.world.updateHangar(dt, this.elapsed)
    this.cameraRig.updateHangar(dt, this.elapsed)
    if (this.playerRoot) {
      this.playerRoot.position.y = 0.25 + Math.sin(this.elapsed * 2.0) * 0.14
      this.playerRoot.rotation.z = Math.sin(this.elapsed * 1.1) * 0.05
    }
  }

  private updateFlight(dt: number): void {
    const enemyTimeScale = this.timeDilationTimer > 0 ? 0.4 : 1.0
    if (this.timeDilationTimer > 0) {
      this.timeDilationTimer = Math.max(0, this.timeDilationTimer - dt)
    }

    const themeBaseSpeed = this.currentTheme === 1 ? 92 : this.currentTheme === 2 ? 84 : 74
    const forwardSpeed = this.isOverdrive ? themeBaseSpeed + 34 : this.boss.active ? themeBaseSpeed + 10 : themeBaseSpeed
    this.distanceMeters += forwardSpeed * dt * 0.42

    // Endless Mode seamless zone cycling every 3,000 meters!
    if (this.activeChapter.isEndless) {
      const nextTheme = (Math.floor(this.distanceMeters / 3000) % 3) as 0 | 1 | 2
      if (nextTheme !== this.currentTheme) {
        this.currentTheme = nextTheme
        this.world.setTheme(nextTheme)
        const zoneNames = ['霓虹雨夜峡谷', '高空数据高速', '企业核心塔']
        this.showToast(`🌐 无尽航道跃迁 → 进入空域【${zoneNames[nextTheme]}】`)
      }
    }

    // 1. Player input & movement
    const mobilityMult = 1 + (this.activeRelics['vector_thruster'] ?? 0) * 0.15
    this.input.update(dt, mobilityMult)

    const targetX = this.input.targetNormX * CORRIDOR_MAX_X
    const targetY = this.input.targetNormY * CORRIDOR_MAX_Y

    const responsiveness = (this.activeShip.baseStats.moveSpeed / 2.2) * mobilityMult
    const prevX = this.playerPos.x
    const prevY = this.playerPos.y
    const damp = 1 - Math.exp(-responsiveness * dt)
    this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, targetX, damp)
    this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, targetY, damp)
    this.playerVel.set((this.playerPos.x - prevX) / dt, (this.playerPos.y - prevY) / dt, 0)
    this.playerRoot.position.copy(this.playerPos)

    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt)
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt)
      const p = 1 - this.rollTimer / this.rollDuration
      this.playerRoot.rotation.z = p * Math.PI * 2 * (this.playerVel.x >= 0 ? -1 : 1)
      this.rollShieldMesh.rotation.y += dt * 10
      this.rollShieldMesh.visible = this.rollTimer > 0
    } else {
      const targetRoll = THREE.MathUtils.clamp(-this.playerVel.x * 0.026, -0.66, 0.66)
      const targetPitch = THREE.MathUtils.clamp(this.playerVel.y * 0.018, -0.34, 0.34)
      this.playerRoot.rotation.z = THREE.MathUtils.lerp(this.playerRoot.rotation.z, targetRoll, Math.min(1, dt * 12))
      this.playerRoot.rotation.x = THREE.MathUtils.lerp(this.playerRoot.rotation.x, targetPitch, Math.min(1, dt * 12))
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt)
      if (this.playerModel) {
        this.playerModel.visible = Math.floor(this.invulnTimer * 18) % 2 === 0 || this.invulnTimer <= 0
      }
    } else if (this.playerModel) {
      this.playerModel.visible = true
    }

    if (this.isOverdrive) {
      this.overdriveTimer -= dt
      if (this.playerSockets?.overdriveWings) {
        this.playerSockets.overdriveWings.visible = true
        this.playerSockets.overdriveWings.scale.x = THREE.MathUtils.lerp(
          this.playerSockets.overdriveWings.scale.x,
          1,
          Math.min(1, dt * 14),
        )
      }
      if (this.overdriveTimer <= 0) {
        this.isOverdrive = false
        if (!this.boss.active) this.audio.setMusicMode('cruise')
      }
    } else if (this.playerSockets?.overdriveWings) {
      this.playerSockets.overdriveWings.scale.x = THREE.MathUtils.lerp(
        this.playerSockets.overdriveWings.scale.x,
        0.01,
        Math.min(1, dt * 10),
      )
      if (this.playerSockets.overdriveWings.scale.x < 0.04) {
        this.playerSockets.overdriveWings.visible = false
      }
    }

    const regenWait = (this.activeRelics['shield_capacitor'] ?? 0) > 0 ? 3.0 : 5.0
    if (this.shield < this.maxShield) {
      this.shieldRegenDelay += dt
      if (this.shieldRegenDelay >= regenWait) {
        this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.065 * dt)
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) {
        this.combo = 0
        this.comboTimer = 0
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt
      if (this.toastTimer <= 0) this.toastText = null
    }

    this.world.updateFlight(dt * (0.4 + 0.6 * enemyTimeScale), forwardSpeed)
    this.cameraRig.updateFlight(dt, this.playerPos, this.playerVel.x, this.isOverdrive, this.boss.active)

    const lockTarget = this.findAimAssistTarget()
    this.updateWeapons(dt, lockTarget)
    this.updateWingmen(dt, lockTarget)

    this.updateWaveAndBoss(dt, enemyTimeScale)
    this.updateBullets(dt, enemyTimeScale)
    this.updateEnemies(dt * enemyTimeScale)
    this.updateObstacleCollisions()
    this.updatePickups(dt)
    this.vfx.update(dt)

    this.hudSyncTimer += dt
    if (this.hudSyncTimer >= 0.05) {
      this.hudSyncTimer = 0
      this.syncHudNow(lockTarget)
    }
  }

  // ==================== AIM ASSIST & WEAPONS ====================

  private findAimAssistTarget(): { pos: THREE.Vector3; label: string; hpRatio: number } | null {
    const aimOrigin = this.tmpVecA.copy(this.playerPos)
    const forward = this.tmpVecB.set(0, 0, -1)
    const maxCos = Math.cos(THREE.MathUtils.degToRad(this.input.isMobileTouch() ? 7.8 : 5.2))

    let bestScore = -1
    let bestResult: { pos: THREE.Vector3; label: string; hpRatio: number } | null = null

    const evaluateCandidate = (pos: THREE.Vector3, label: string, hpRatio: number) => {
      if (pos.z > -5 || pos.z < -145) return
      const dir = this.tmpVecC.subVectors(pos, aimOrigin)
      const dist = dir.length()
      if (dist < 1) return
      dir.divideScalar(dist)
      const dot = dir.dot(forward)
      if (dot >= maxCos) {
        const score = dot * 100 - dist * 0.08
        if (score > bestScore) {
          bestScore = score
          bestResult = { pos: pos.clone(), label, hpRatio }
        }
      }
    }

    for (const e of this.enemies) {
      evaluateCandidate(e.pos, e.kind.toUpperCase(), Math.max(0, e.hp / e.maxHp))
    }
    if (this.boss.active && this.boss.dyingTimer <= 0) {
      const wps = [this.boss.weakpoints.left, this.boss.weakpoints.right, this.boss.weakpoints.core]
      for (const wp of wps) {
        if (!wp.destroyed) {
          evaluateCandidate(wp.worldPos, wp.label, Math.max(0, wp.hp / wp.maxHp))
        }
      }
    }

    return bestResult
  }

  private updateWeapons(
    dt: number,
    lockTarget: { pos: THREE.Vector3; label: string; hpRatio: number } | null,
  ): void {
    const upgAtk = useGameStore.getState().profile.upgrades.atk ?? 0
    const rofStacks = this.activeRelics['overclock_rof'] ?? 0
    const pierceStacks = this.activeRelics['piercing_rail'] ?? 0

    const fireRate =
      this.activeShip.baseStats.fireRate *
      (1 + rofStacks * 0.22) *
      (this.isOverdrive ? 1.55 : 1.0)
    const bulletSpeed = (this.activeShip.archetype === 'railgun' ? 215 : 175) * (1 + rofStacks * 0.2)
    const baseDamage =
      this.activeShip.baseStats.damage *
      (1 + upgAtk * 0.06) *
      (1 + (this.weaponLevel - 1) * 0.16) *
      (1 + pierceStacks * 0.18) *
      (this.isOverdrive ? 1.45 : 1.0)

    this.fireTimer -= dt
    if (this.fireTimer <= 0) {
      this.fireTimer = 1 / fireRate
      const isRail = this.activeShip.archetype === 'railgun'
      this.audio.playLaser(this.weaponLevel, isRail, this.isOverdrive)

      const aimPoint = lockTarget
        ? lockTarget.pos
        : new THREE.Vector3(this.playerPos.x, this.playerPos.y, -90)

      const streamCount = this.isOverdrive
        ? Math.min(7, this.weaponLevel + 2)
        : Math.min(5, this.weaponLevel + (this.weaponLevel >= 2 ? 1 : 0))

      const colorHex = this.isOverdrive
        ? 0xff1e6e
        : isRail
          ? 0xffb800
          : this.activeShip.archetype === 'swarm'
            ? 0x00f59b
            : 0x00f0ff

      const pierceCount = (isRail ? 2 : 0) + pierceStacks * 2 + (this.isOverdrive ? 1 : 0)

      for (let i = 0; i < streamCount; i++) {
        const spreadIdx = i - (streamCount - 1) / 2
        const origin = new THREE.Vector3(
          this.playerPos.x + spreadIdx * 0.72,
          this.playerPos.y,
          this.playerPos.z - 1.7,
        )
        const targetOffset = aimPoint.clone()
        targetOffset.x += spreadIdx * (lockTarget ? 0.55 : 2.2)

        const dir = targetOffset.sub(origin).normalize()
        this.spawnBullet({
          isPlayer: true,
          pos: origin,
          vel: dir.multiplyScalar(bulletSpeed),
          damage: baseDamage / (streamCount > 3 ? 1.18 : 1.0),
          colorHex,
          radius: isRail || this.isOverdrive ? 0.75 : 0.52,
          pierceLeft: pierceCount,
          homing: false,
          scaleZ: isRail ? 2.4 : this.isOverdrive ? 2.0 : 1.15,
        })
      }
    }

    // Relic: Focused Hyper Rail Beam (periodic instant piercing mega-beam!)
    const beamStacks = this.activeRelics['focused_beam'] ?? 0
    if (beamStacks > 0) {
      this.focusedBeamTimer -= dt
      if (this.focusedBeamTimer <= 0) {
        this.focusedBeamTimer = Math.max(2.0, 3.6 - (beamStacks - 1) * 0.8)
        const targetPos = lockTarget
          ? lockTarget.pos
          : new THREE.Vector3(this.playerPos.x, this.playerPos.y, -110)
        this.vfx.spawnLightning(this.playerPos.clone().add(new THREE.Vector3(0, 0, -2)), targetPos, 0x00f0ff)
        this.vfx.spawnShockwave(targetPos, 0x00f0ff, 7, 0.3)
        this.audio.playLaser(5, true, true)

        const beamDmg = baseDamage * (5.2 + beamStacks * 2.2)
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i]
          if (e.pos.distanceTo(targetPos) < 11) {
            this.damageEnemy(e, beamDmg)
          }
        }
        if (this.boss.active && this.boss.dyingTimer <= 0) {
          for (const wp of [this.boss.weakpoints.left, this.boss.weakpoints.right, this.boss.weakpoints.core]) {
            if (!wp.destroyed && wp.worldPos.distanceTo(targetPos) < 9) {
              this.damageBossWeakpoint(wp, beamDmg * 0.9)
            }
          }
        }
      }
    }

    // Homing Swarm Missiles
    const swarmStacks = (this.activeRelics['swarm_missiles'] ?? 0) + (this.activeShip.archetype === 'swarm' ? 1 : 0)
    if (swarmStacks > 0 || this.isOverdrive) {
      this.swarmTimer -= dt
      const interval = this.isOverdrive ? 0.75 : Math.max(1.1, 2.2 - swarmStacks * 0.35)
      if (this.swarmTimer <= 0) {
        this.swarmTimer = interval
        const count = Math.min(6, 2 + swarmStacks + (this.isOverdrive ? 2 : 0))
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? -1 : 1
          const origin = new THREE.Vector3(
            this.playerPos.x + side * (1.2 + i * 0.2),
            this.playerPos.y + 0.2,
            this.playerPos.z - 0.5,
          )
          const vel = new THREE.Vector3(side * (12 + Math.random() * 10), (Math.random() - 0.5) * 10, -85)
          this.spawnBullet({
            isPlayer: true,
            pos: origin,
            vel,
            damage: baseDamage * 1.15,
            colorHex: 0xc04dff,
            radius: 0.65,
            pierceLeft: 0,
            homing: true,
            scaleZ: 1.0,
          })
        }
      }
    }
  }

  private updateWingmen(
    dt: number,
    lockTarget: { pos: THREE.Vector3; label: string; hpRatio: number } | null,
  ): void {
    if (this.wingmenNodes.length === 0) return

    for (let i = 0; i < this.wingmenNodes.length; i++) {
      const side = i === 0 ? -1 : 1
      const drone = this.wingmenNodes[i]
      const targetPos = new THREE.Vector3(
        this.playerPos.x + side * 3.15,
        this.playerPos.y + 0.35 + Math.sin(this.elapsed * 4.5 + i * Math.PI) * 0.3,
        this.playerPos.z + 0.35,
      )
      drone.position.lerp(targetPos, Math.min(1, dt * 11))
      drone.rotation.z += dt * 2.8
    }

    // Relic: Point-Defense Interceptor Drones actively shoot down incoming enemy bullets!
    const pdStacks = this.activeRelics['point_defense'] ?? 0
    if (pdStacks > 0) {
      this.pointDefenseTimer -= dt
      if (this.pointDefenseTimer <= 0) {
        this.pointDefenseTimer = Math.max(0.22, 0.52 - (pdStacks - 1) * 0.16)
        for (const b of this.bullets) {
          if (b.active && !b.isPlayer && b.pos.distanceTo(this.playerPos) < 16) {
            b.active = false
            b.mesh.visible = false
            this.vfx.spawnLightning(this.wingmenNodes[0].position, b.pos, 0x00f59b)
            this.vfx.spawnBurst(b.pos, 0x00f59b, 4, 10, 0.5)
            this.addOverdrive(2.5)
            break
          }
        }
      }
    }

    const matrixStacks = this.activeRelics['laser_wingman'] ?? 0
    this.wingmanFireTimer -= dt
    if (this.wingmanFireTimer <= 0) {
      this.wingmanFireTimer = Math.max(0.18, 0.42 / (1 + matrixStacks * 0.45))
      for (const drone of this.wingmenNodes) {
        const target = lockTarget
          ? lockTarget.pos
          : new THREE.Vector3(drone.position.x, drone.position.y, -90)
        const dir = target.clone().sub(drone.position).normalize()
        this.spawnBullet({
          isPlayer: true,
          pos: drone.position.clone().add(new THREE.Vector3(0, 0, -0.8)),
          vel: dir.multiplyScalar(160),
          damage: this.activeShip.baseStats.damage * (0.75 + matrixStacks * 0.35),
          colorHex: 0x00f59b,
          radius: 0.45,
          pierceLeft: 0,
          homing: false,
          scaleZ: 0.9,
        })
      }
    }
  }

  private spawnBullet(cfg: {
    isPlayer: boolean
    pos: THREE.Vector3
    vel: THREE.Vector3
    damage: number
    colorHex: number
    radius: number
    pierceLeft: number
    homing: boolean
    scaleZ?: number
    isSplitChild?: boolean
  }): void {
    for (const b of this.bullets) {
      if (b.active) continue
      b.active = true
      b.isPlayer = cfg.isPlayer
      b.pos.copy(cfg.pos)
      b.vel.copy(cfg.vel)
      b.damage = cfg.damage
      b.radius = cfg.radius
      b.pierceLeft = cfg.pierceLeft
      b.homing = cfg.homing
      b.hitIds.clear()
      b.grazed = false
      b.life = cfg.isPlayer ? 2.4 : 4.2
      b.isSplitChild = cfg.isSplitChild ?? false

      b.mesh.geometry = cfg.homing
        ? this.missileGeo
        : cfg.isPlayer
          ? this.playerBulletGeo
          : this.enemyBulletGeo
      ;(b.mesh.material as THREE.MeshBasicMaterial).color.setHex(cfg.colorHex)
      b.mesh.position.copy(cfg.pos)
      if (cfg.isPlayer) {
        b.mesh.scale.set(cfg.radius * 1.4, cfg.radius * 1.4, cfg.scaleZ ?? 1.1)
      } else {
        b.mesh.scale.setScalar(cfg.radius * 2.1)
      }
      b.mesh.visible = true
      return
    }
  }

  // ==================== WAVE SCRIPT, ENDLESS & 3 BOSSES ====================

  private getDifficultyHpMultiplier(): number {
    if (this.activeChapter.isEndless) {
      const w = this.endlessWaveNumber - 1
      return 1 + 0.22 * w + 0.018 * w * w
    }
    const chBase = this.activeChapter.index === 1 ? 1.0 : this.activeChapter.index === 2 ? 1.32 : 1.65
    return chBase * (1 + this.waveIndex * 0.22)
  }

  private triggerBossWarning(): void {
    const arch = this.getNextBossArchetype()
    const bossTitles: Record<BossArchetype, string> = {
      k09: 'WARNING // 巨像哨兵 · K-09 接近中',
      vx: 'WARNING // 幻影织网者 · VX 隐形突入',
      omega: 'WARNING // 天幕主脑 · OMEGA 终极唤醒',
    }
    this.waveIndex = 3
    this.warningTimer = 2.7
    this.warningText = bossTitles[arch]
    this.world.clearObstacles()
    this.audio.playBossWarning()
    this.audio.setMusicMode('boss')
    this.syncHudNow()
  }

  private getNextBossArchetype(): BossArchetype {
    if (!this.activeChapter.isEndless) return this.activeChapter.bossArchetype
    const order: BossArchetype[] = ['k09', 'vx', 'omega']
    return order[this.endlessBossCycle % order.length]
  }

  private updateWaveAndBoss(dt: number, enemyTimeScale: number): void {
    const scaledDt = dt * enemyTimeScale

    if (this.waveIndex < 3) {
      // Chapter-themed 3D Obstacles & Bonus Data Arches
      this.obstacleTimer -= scaledDt
      if (this.obstacleTimer <= 0) {
        this.obstacleTimer =
          this.currentTheme === 1 ? 3.2 : this.currentTheme === 2 ? 3.8 : this.waveIndex === 0 ? 5.2 : 4.0
        const roll = Math.random()
        let pick: ObstacleKind = 'overpass'
        if (roll < 0.27) {
          pick = 'data_arch'
        } else if (this.currentTheme === 1) {
          pick = roll < 0.78 ? 'hover_traffic' : 'pylon'
        } else if (this.currentTheme === 2) {
          pick = roll < 0.62 ? 'rotating_laser' : roll < 0.84 ? 'laser_gate' : 'pylon'
        } else {
          pick = roll < 0.55 ? 'overpass' : roll < 0.8 ? 'pylon' : 'laser_gate'
        }
        this.world.spawnObstacle(pick, -195)
      }

      if (this.waveEnemiesSpawned < this.waveEnemiesQuota) {
        this.waveSpawnTimer -= scaledDt
        if (this.waveSpawnTimer <= 0) {
          this.spawnWaveFormation()
          this.waveSpawnTimer = Math.max(1.25, 2.3 - (this.activeChapter.index - 1) * 0.25 - this.waveIndex * 0.25)
        }
      } else if (this.enemies.length === 0) {
        if (this.activeChapter.isEndless) {
          // Endless Mode: Draft after EVERY wave; Boss every 3 waves!
          this.world.clearObstacles()
          this.awaitingEndlessBoss = this.endlessWaveNumber % 3 === 0
          const options = drawRelicDraft(this.activeRelics, 3)
          this.engineMode = 'roguelike'
          useGameStore.getState().openRoguelikeDraft(options, this.rerollsLeft)
        } else if (this.waveIndex < 2) {
          this.world.clearObstacles()
          const options = drawRelicDraft(this.activeRelics, 3)
          this.engineMode = 'roguelike'
          useGameStore.getState().openRoguelikeDraft(options, this.rerollsLeft)
        } else {
          this.triggerBossWarning()
        }
      }
      return
    }

    if (this.waveIndex === 3) {
      this.warningTimer -= dt
      if (this.warningTimer <= 0) {
        this.warningText = null
        this.waveIndex = 4
        this.spawnBoss(this.getNextBossArchetype())
      }
      return
    }

    if (this.waveIndex === 4) {
      this.updateBoss(dt, enemyTimeScale)
    }
  }

  private spawnWaveFormation(): void {
    const remaining = this.waveEnemiesQuota - this.waveEnemiesSpawned
    if (remaining <= 0) return

    const roll = Math.random()
    const intensity = this.activeChapter.isEndless ? Math.min(2, Math.floor(this.endlessWaveNumber / 2)) : Math.max(this.waveIndex, this.activeChapter.index - 1)

    if (intensity === 0) {
      if (roll < 0.65) {
        const n = Math.min(3, remaining)
        const baseX = (Math.random() - 0.5) * 9
        for (let i = 0; i < n; i++) {
          this.spawnEnemy('wasp', baseX + (i - 1) * 3.4, (Math.random() - 0.5) * 4, -145 - i * 10)
        }
      } else {
        this.spawnEnemy('bastion', (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 3.5, -155)
      }
    } else if (intensity === 1) {
      if (roll < 0.35) {
        const n = Math.min(3, remaining)
        for (let i = 0; i < n; i++) {
          this.spawnEnemy('wasp', (i - 1) * 5, (Math.random() - 0.5) * 4.5, -145 - i * 8)
        }
      } else if (roll < 0.65) {
        this.spawnEnemy('sniper', (Math.random() > 0.5 ? 1 : -1) * 7.8, (Math.random() - 0.5) * 4, -140)
      } else if (roll < 0.85) {
        this.spawnEnemy('bastion', (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 3, -155)
      } else {
        const n = Math.min(2, remaining)
        for (let i = 0; i < n; i++) {
          this.spawnEnemy('seeker', (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 6, -150 - i * 12)
        }
      }
    } else {
      if (roll < 0.3) {
        this.spawnEnemy('bastion', -5.5, 1.5, -150)
        if (remaining > 1) this.spawnEnemy('bastion', 5.5, -1.5, -155)
      } else if (roll < 0.6) {
        this.spawnEnemy('sniper', -8, 2.5, -140)
        if (remaining > 1) this.spawnEnemy('sniper', 8, -2.5, -145)
      } else if (roll < 0.82) {
        const n = Math.min(3, remaining)
        for (let i = 0; i < n; i++) {
          this.spawnEnemy('seeker', (i - 1) * 5.2, (Math.random() - 0.5) * 4, -145 - i * 9)
        }
      } else {
        const n = Math.min(3, remaining)
        for (let i = 0; i < n; i++) {
          this.spawnEnemy('wasp', (i - 1) * 4.5, (Math.random() - 0.5) * 4, -140 - i * 8)
        }
      }
    }
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number, z: number, countAgainstQuota = true): void {
    if (countAgainstQuota) this.waveEnemiesSpawned++
    const modelKey =
      kind === 'wasp'
        ? 'enemy_wasp'
        : kind === 'bastion'
          ? 'enemy_bastion'
          : kind === 'sniper'
            ? 'enemy_sniper'
            : 'enemy_seeker'

    const { root } = this.assetManager.instantiateModelSync(modelKey)
    const pos = new THREE.Vector3(x, y, z)
    root.position.copy(pos)
    this.entityGroup.add(root)

    const hpMult = this.getDifficultyHpMultiplier()
    const hp =
      kind === 'wasp'
        ? Math.round(35 * hpMult)
        : kind === 'bastion'
          ? Math.round(140 * hpMult)
          : kind === 'sniper'
            ? Math.round(66 * hpMult)
            : Math.round(42 * hpMult)

    const radius = kind === 'bastion' ? 2.4 : kind === 'sniper' ? 1.8 : 1.55
    const targetZ = kind === 'bastion' ? -48 : kind === 'sniper' ? -58 : -38

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      root,
      pos,
      vel: new THREE.Vector3(0, 0, kind === 'seeker' ? 54 : 38),
      targetPos: new THREE.Vector3(
        THREE.MathUtils.clamp(x, -9.5, 9.5),
        THREE.MathUtils.clamp(y, -4.8, 4.8),
        targetZ,
      ),
      hp,
      maxHp: hp,
      radius,
      fireTimer: 1.0 + Math.random() * 1.0,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      telegraphTimer: 0,
      beamTimer: 0,
      beamTargetPos: new THREE.Vector3(),
      scoreValue: kind === 'bastion' ? 450 : kind === 'sniper' ? 320 : kind === 'seeker' ? 260 : 180,
    })
  }

  private spawnBoss(archetype: BossArchetype): void {
    const scaleMult = this.activeChapter.isEndless ? 1 + this.endlessBossCycle * 0.35 : 1.0
    this.boss = this.createInitialBossState(archetype, scaleMult)
    const modelKey =
      archetype === 'k09'
        ? 'boss_colossus_k09'
        : archetype === 'vx'
          ? 'boss_phantom_vx'
          : 'boss_omega_core'

    const { root, sockets } = this.assetManager.instantiateModelSync(modelKey)
    this.boss.root = root
    this.boss.active = true
    this.boss.entering = true
    this.boss.pos.set(0, 12, -165)
    root.position.copy(this.boss.pos)
    this.entityGroup.add(root)

    this.boss.weakpoints.left.node = sockets.weakpoints.get('weakpoint_left_gun') ?? null
    this.boss.weakpoints.right.node = sockets.weakpoints.get('weakpoint_right_pod') ?? null
    this.boss.weakpoints.core.node = sockets.weakpoints.get('weakpoint_core') ?? null

    const beamGeo = new THREE.CylinderGeometry(0.45, 0.45, 110, 10)
    beamGeo.rotateX(Math.PI / 2)
    for (let i = 0; i < 2; i++) {
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: archetype === 'vx' ? 0xc04dff : 0xff1e4d,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      beam.visible = false
      this.entityGroup.add(beam)
      this.boss.laserMeshes.push(beam)

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, 100),
      ])
      const line = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xff2a54, transparent: true, opacity: 0.9 }),
      )
      line.visible = false
      this.entityGroup.add(line)
      this.boss.telegraphLines.push(line)
    }

    const hintMap: Record<BossArchetype, string> = {
      k09: '优先摧毁 K-09 左右翼武装可瘫痪弹幕并爆出补给！',
      vx: '击毁 VX 左侧「光学迷彩发生器」可打断瞬移，右侧击破可停止无人机群！',
      omega: 'OMEGA 三阶段决战！务必先击破左侧「外环护盾发生器」解除核心高额减伤！',
    }
    this.showToast(hintMap[archetype])
  }

  private cleanupBossVisuals(): void {
    if (this.boss.root) {
      this.entityGroup.remove(this.boss.root)
      disposeObject3D(this.boss.root)
    }
    this.boss.laserMeshes.forEach((m) => {
      this.entityGroup.remove(m)
      m.geometry.dispose()
    })
    this.boss.telegraphLines.forEach((l) => {
      this.entityGroup.remove(l)
      l.geometry.dispose()
    })
    this.boss = this.createInitialBossState('k09')
  }

  private updateBoss(dt: number, enemyTimeScale: number): void {
    const b = this.boss
    if (!b.active || !b.root) return
    const sdt = dt * enemyTimeScale

    if (b.dyingTimer > 0) {
      b.dyingTimer -= dt
      if (Math.random() < dt * 14) {
        const offset = new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 6,
        )
        this.vfx.spawnBurst(b.pos.clone().add(offset), 0xff1e6e, 14, 28, 1.5)
        this.vfx.spawnShockwave(b.pos.clone().add(offset), 0xffb800, 10, 0.35)
        this.audio.playExplosion(true)
        this.cameraRig.addShake(0.4)
      }
      b.root.rotation.z += dt * 0.45
      b.pos.y -= dt * 3.5
      b.root.position.copy(b.pos)
      if (b.dyingTimer <= 0) {
        if (this.activeChapter.isEndless) {
          // Endless Mode: Boss slain -> heal 30% armor, return to cruise, open Roguelike draft, continue endless!
          this.cleanupBossVisuals()
          this.endlessBossCycle++
          this.armor = Math.min(this.maxArmor, this.armor + Math.round(this.maxArmor * 0.3))
          this.shield = this.maxShield
          this.audio.setMusicMode('cruise')
          this.showToast(`🏆 无尽 Boss 击破！装甲修复 +30%，迎战更强波次！`)
          const options = drawRelicDraft(this.activeRelics, 3)
          this.engineMode = 'roguelike'
          useGameStore.getState().openRoguelikeDraft(options, this.rerollsLeft)
        } else {
          this.completeRun(true)
        }
      }
      return
    }

    if (b.entering) {
      b.pos.lerp(new THREE.Vector3(0, 1.2, -48), Math.min(1, dt * 2.4))
      b.root.position.copy(b.pos)
      if (b.pos.distanceTo(new THREE.Vector3(0, 1.2, -48)) < 1.2) {
        b.entering = false
      }
    } else {
      // VX Optical Cloak Teleportation (stops when weakpoint_left_gun is broken!)
      if (b.archetype === 'vx' && !b.weakpoints.left.destroyed) {
        b.cloakTeleportTimer -= sdt
        if (b.cloakTeleportTimer <= 0) {
          b.cloakTeleportTimer = b.phase === 2 ? 3.2 : 4.2
          this.vfx.spawnShockwave(b.pos, 0xc04dff, 12, 0.35)
          b.pos.x = (Math.random() > 0.5 ? 1 : -1) * (3.5 + Math.random() * 3.5)
          b.pos.y = (Math.random() - 0.5) * 4.2
          this.vfx.spawnShockwave(b.pos, 0x00f59b, 10, 0.3)
          this.audio.playBarrelRoll()
        }
      } else {
        const speedMult = b.phase === 3 ? 1.55 : b.phase === 2 ? 1.3 : 0.85
        b.pos.x = Math.sin(this.elapsed * 0.72 * speedMult) * 5.2
        b.pos.y = 1.0 + Math.cos(this.elapsed * 1.05 * speedMult) * 1.9
      }
      b.root.position.copy(b.pos)
      b.root.rotation.z = -Math.cos(this.elapsed * 0.72) * 0.1
    }

    const coreRing = b.root.getObjectByName('boss_core_ring')
    if (coreRing) {
      coreRing.rotation.z += sdt * (b.phase >= 2 ? 4.5 : 1.8)
    }

    const wps = [b.weakpoints.left, b.weakpoints.right, b.weakpoints.core]
    for (const wp of wps) {
      if (wp.node) {
        wp.node.getWorldPosition(wp.worldPos)
      } else {
        const fallbackOffset =
          wp.key === 'weakpoint_left_gun'
            ? new THREE.Vector3(-8.2, 0, 1.2)
            : wp.key === 'weakpoint_right_pod'
              ? new THREE.Vector3(8.2, 0, 1.2)
              : new THREE.Vector3(0, 0, 3.2)
        wp.worldPos.copy(b.pos).add(fallbackOffset)
      }
      if (wp.flashTimer > 0) {
        wp.flashTimer -= dt
        if (wp.node) wp.node.scale.setScalar(wp.flashTimer > 0 ? 1.07 : 1.0)
      }
    }

    if (b.entering) return

    // Phase Transitions (2-phase for K-09 & VX; 3-phase for OMEGA!)
    const totalHp =
      (b.weakpoints.left.destroyed ? 0 : b.weakpoints.left.hp) +
      (b.weakpoints.right.destroyed ? 0 : b.weakpoints.right.hp) +
      b.weakpoints.core.hp
    const totalMax = b.weakpoints.left.maxHp + b.weakpoints.right.maxHp + b.weakpoints.core.maxHp

    if (b.archetype === 'omega') {
      if (b.phase === 1 && (totalHp <= totalMax * 0.65 || b.weakpoints.left.destroyed)) {
        b.phase = 2
        this.cameraRig.addShake(0.65)
        this.vfx.spawnShockwave(b.weakpoints.core.worldPos, 0xffb800, 18, 0.55)
        this.audio.playBossWarning()
        this.showToast('⚠ OMEGA PHASE 2 // 火力压制协议启动！')
      } else if (b.phase === 2 && totalHp <= totalMax * 0.32) {
        b.phase = 3
        this.cameraRig.addShake(0.9)
        this.vfx.spawnShockwave(b.weakpoints.core.worldPos, 0xff1e4d, 22, 0.65)
        this.audio.playBossWarning()
        this.showToast('🔥 OMEGA PHASE 3 // 天幕终极超载狂潮！！')
      }
    } else if (
      b.phase === 1 &&
      (totalHp <= totalMax * 0.5 || (b.weakpoints.left.destroyed && b.weakpoints.right.destroyed))
    ) {
      b.phase = 2
      this.cameraRig.addShake(0.65)
      this.vfx.spawnShockwave(b.weakpoints.core.worldPos, 0xff1e6e, 18, 0.6)
      this.audio.playBossWarning()
      this.showToast(`⚠ PHASE 2 // ${b.name} 进入狂暴形态！`)
    }

    // Left Weakpoint Attack
    if (!b.weakpoints.left.destroyed) {
      b.leftGunTimer -= sdt
      if (b.leftGunTimer <= 0) {
        b.leftGunTimer = b.phase >= 2 ? 1.5 : 2.1
        const origin = b.weakpoints.left.worldPos.clone()
        const toPlayer = this.playerPos.clone().sub(origin).normalize()
        const fan = b.archetype === 'omega' ? 3 : 2
        for (let i = -fan; i <= fan; i++) {
          const dir = toPlayer.clone()
          dir.x += i * 0.11
          dir.normalize()
          this.spawnBullet({
            isPlayer: false,
            pos: origin,
            vel: dir.multiplyScalar(b.archetype === 'omega' ? 46 : 42),
            damage: 18,
            colorHex: b.archetype === 'vx' ? 0xc04dff : 0xffb800,
            radius: 0.52,
            pierceLeft: 0,
            homing: false,
          })
        }
      }
    }

    // Right Weakpoint Attack (VX spawns Seeker drones! K-09 fires homing missiles! OMEGA fires rail salvos!)
    if (!b.weakpoints.right.destroyed) {
      b.rightPodTimer -= sdt
      if (b.rightPodTimer <= 0) {
        if (b.archetype === 'vx') {
          b.rightPodTimer = b.phase >= 2 ? 3.2 : 4.2
          const origin = b.weakpoints.right.worldPos
          this.spawnEnemy('seeker', origin.x - 2, origin.y, origin.z + 3, false)
          this.spawnEnemy('seeker', origin.x + 2, origin.y, origin.z + 3, false)
        } else if (b.archetype === 'omega') {
          b.rightPodTimer = b.phase >= 2 ? 1.8 : 2.4
          const origin = b.weakpoints.right.worldPos.clone()
          for (let row = -1; row <= 1; row++) {
            const target = new THREE.Vector3(this.playerPos.x + row * 2.4, this.playerPos.y, 0)
            const dir = target.sub(origin).normalize()
            this.spawnBullet({
              isPlayer: false,
              pos: origin,
              vel: dir.multiplyScalar(54),
              damage: 22,
              colorHex: 0xff2a54,
              radius: 0.62,
              pierceLeft: 0,
              homing: false,
            })
          }
        } else {
          b.rightPodTimer = b.phase >= 2 ? 2.2 : 2.9
          const origin = b.weakpoints.right.worldPos.clone()
          for (let i = 0; i < 3; i++) {
            const dir = this.playerPos.clone().sub(origin).normalize()
            dir.x += (i - 1) * 0.22
            dir.y += (Math.random() - 0.5) * 0.16
            dir.normalize()
            this.spawnBullet({
              isPlayer: false,
              pos: origin,
              vel: dir.multiplyScalar(36),
              damage: 20,
              colorHex: 0xff2a54,
              radius: 0.58,
              pierceLeft: 0,
              homing: true,
            })
          }
        }
      }
    }

    // Core Radial Ring Barrage & Sweeping Cross-Lasers
    b.corePatternTimer -= sdt
    if (b.corePatternTimer <= 0) {
      b.corePatternTimer = b.phase === 3 ? 1.7 : b.phase === 2 ? 2.4 : 3.4
      const origin = b.weakpoints.core.worldPos.clone()
      const ringCount = b.phase === 3 ? 13 : b.phase === 2 ? 10 : 7
      for (let i = 0; i < ringCount; i++) {
        const ang = (i / ringCount) * Math.PI * 2 + this.elapsed * (b.phase === 3 ? 1.6 : 1.0)
        const target = new THREE.Vector3(Math.cos(ang) * 9.5, Math.sin(ang) * 5.2, 0)
        const dir = target.sub(origin).normalize()
        this.spawnBullet({
          isPlayer: false,
          pos: origin,
          vel: dir.multiplyScalar(b.phase === 3 ? 44 : 39),
          damage: 16,
          colorHex: b.archetype === 'vx' ? 0x00f59b : 0xff1e6e,
          radius: 0.48,
          pierceLeft: 0,
          homing: false,
        })
      }

      if (b.phase >= 2 && b.laserState === 'idle') {
        b.laserState = 'telegraph'
        b.laserTimer = 1.0
        b.laserAngle = Math.random() > 0.5 ? -0.35 : 0.35
      }
    }

    // Sweeping Cross-Lasers
    if (b.laserState === 'telegraph') {
      b.laserTimer -= sdt
      const origin = b.weakpoints.core.worldPos
      for (let i = 0; i < 2; i++) {
        const line = b.telegraphLines[i]
        line.visible = true
        const side = i === 0 ? -1 : 1
        const end = new THREE.Vector3(side * 10 * Math.cos(b.laserAngle), side * 5.2 * Math.sin(b.laserAngle), 6)
        const arr = line.geometry.attributes.position.array as Float32Array
        arr[0] = origin.x
        arr[1] = origin.y
        arr[2] = origin.z
        arr[3] = end.x
        arr[4] = end.y
        arr[5] = end.z
        line.geometry.attributes.position.needsUpdate = true
      }
      if (b.laserTimer <= 0) {
        b.laserState = 'firing'
        b.laserTimer = b.phase === 3 ? 1.85 : 1.55
        b.telegraphLines.forEach((l) => {
          l.visible = false
        })
        this.cameraRig.addShake(0.38)
        this.audio.playLaser(5, true, true)
      }
    } else if (b.laserState === 'firing') {
      b.laserTimer -= sdt
      b.laserAngle += sdt * (b.phase === 3 ? 0.95 : 0.72)
      const origin = b.weakpoints.core.worldPos
      for (let i = 0; i < 2; i++) {
        const beam = b.laserMeshes[i]
        beam.visible = true
        const end = new THREE.Vector3(
          Math.cos(b.laserAngle + i * Math.PI) * 10.5,
          Math.sin(b.laserAngle + i * Math.PI) * 5.5,
          4,
        )
        const mid = origin.clone().lerp(end, 0.5)
        beam.position.copy(mid)
        beam.lookAt(end)

        const t = THREE.MathUtils.clamp((0 - origin.z) / (end.z - origin.z), 0, 1)
        const crossPoint = origin.clone().lerp(end, t)
        const distToPlayer = Math.hypot(this.playerPos.x - crossPoint.x, this.playerPos.y - crossPoint.y)
        if (distToPlayer < 1.35) {
          this.damagePlayer(24)
        } else if (distToPlayer < 2.6) {
          this.triggerGraze(crossPoint)
        }
      }
      if (b.laserTimer <= 0) {
        b.laserState = 'idle'
        b.laserMeshes.forEach((m) => {
          m.visible = false
        })
      }
    }
  }

  private damageBossWeakpoint(wp: BossWeakpointState, damage: number): void {
    if (!this.boss.active || wp.destroyed || this.boss.dyingTimer > 0) return

    let finalDmg = damage
    if (wp.key === 'weakpoint_core') {
      if (this.boss.archetype === 'omega' && !this.boss.weakpoints.left.destroyed) {
        // OMEGA's outer shield ring blocks 80% core damage until destroyed!
        finalDmg *= 0.2
      } else if (!this.boss.weakpoints.left.destroyed && !this.boss.weakpoints.right.destroyed) {
        finalDmg *= 0.45
      }
    }

    wp.hp = Math.max(0, wp.hp - finalDmg)
    wp.flashTimer = 0.08
    this.audio.playHit()

    if (wp.hp <= 0) {
      wp.destroyed = true
      this.weakpointsBroken++
      this.hitStopTimer = 0.09
      this.cameraRig.addShake(0.85)
      this.audio.playExplosion(true)
      this.vfx.spawnBurst(wp.worldPos, 0xffb800, 32, 34, 1.8)
      this.vfx.spawnShockwave(wp.worldPos, 0xff1e6e, 16, 0.55)

      if (wp.key === 'weakpoint_core') {
        this.score += Math.round(5500 * this.getScoreMultiplier())
        this.creditsEarned += this.boss.archetype === 'omega' ? 600 : this.boss.archetype === 'vx' ? 460 : 380
        this.boss.dyingTimer = 1.6
        this.boss.laserMeshes.forEach((m) => {
          m.visible = false
        })
        this.boss.telegraphLines.forEach((l) => {
          l.visible = false
        })
        this.showToast(`🔥 ${this.boss.name} 核心击破！！`)
      } else {
        if (wp.node) wp.node.visible = false
        this.score += Math.round(2000 * this.getScoreMultiplier())
        this.creditsEarned += 140
        this.addOverdrive(24)
        this.spawnPickup(wp.worldPos.clone().add(new THREE.Vector3(-1.5, 0, 2)), 'pwr')
        this.spawnPickup(wp.worldPos.clone().add(new THREE.Vector3(1.5, 0, 2)), 'shd')
        this.showToast(`💥 部位破坏：${wp.label} 已瘫痪！掉落强化补给！`)
      }
    }
  }

  // ==================== BULLETS, ENEMIES, OBSTACLES, PICKUPS ====================

  private updateBullets(dt: number, enemyTimeScale: number): void {
    const grazeRadius = 1.95 * (1 + (this.activeRelics['graze_overdrive'] ?? 0) * 0.35)
    const reflectBoost = (this.activeRelics['reflect_prism'] ?? 0) > 0

    for (const b of this.bullets) {
      if (!b.active) continue
      const stepDt = b.isPlayer ? dt : dt * enemyTimeScale
      b.life -= stepDt
      if (b.life <= 0 || b.pos.z < -175 || b.pos.z > 24) {
        b.active = false
        b.mesh.visible = false
        continue
      }

      if (b.homing) {
        if (b.isPlayer) {
          const target = this.findNearestHostilePosition(b.pos)
          if (target) {
            const desired = target.clone().sub(b.pos).normalize().multiplyScalar(115)
            b.vel.lerp(desired, Math.min(1, stepDt * 6.5))
          }
        } else if (b.pos.z < -8) {
          const desired = this.playerPos.clone().sub(b.pos).normalize().multiplyScalar(38)
          b.vel.lerp(desired, Math.min(1, stepDt * 1.45))
        }
      }

      b.pos.addScaledVector(b.vel, stepDt)
      b.mesh.position.copy(b.pos)

      if (b.isPlayer) {
        let consumed = false
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i]
          if (b.hitIds.has(e.id)) continue
          const hitRad = e.radius + b.radius
          if (b.pos.distanceToSquared(e.pos) <= hitRad * hitRad) {
            b.hitIds.add(e.id)
            this.vfx.spawnBurst(b.pos, 0x00f0ff, 5, 14, 0.7)
            this.onPlayerBulletHit(b, e.pos, e.id)
            this.damageEnemy(e, b.damage)
            if (b.pierceLeft > 0) b.pierceLeft--
            else {
              consumed = true
              break
            }
          }
        }

        if (!consumed && this.boss.active && !this.boss.entering && this.boss.dyingTimer <= 0) {
          const wps = [this.boss.weakpoints.left, this.boss.weakpoints.right, this.boss.weakpoints.core]
          for (const wp of wps) {
            if (wp.destroyed) continue
            const wpId = wp.key === 'weakpoint_left_gun' ? -1 : wp.key === 'weakpoint_right_pod' ? -2 : -3
            if (b.hitIds.has(wpId)) continue
            const hitRad = wp.radius + b.radius
            if (b.pos.distanceToSquared(wp.worldPos) <= hitRad * hitRad) {
              b.hitIds.add(wpId)
              this.vfx.spawnBurst(b.pos, 0xffb800, 6, 16, 0.85)
              this.damageBossWeakpoint(wp, b.damage)
              if (b.pierceLeft > 0) b.pierceLeft--
              else {
                consumed = true
                break
              }
            }
          }
        }

        if (consumed) {
          b.active = false
          b.mesh.visible = false
        }
      } else {
        const dist = b.pos.distanceTo(this.playerPos)
        if (this.rollTimer > 0 && dist < 2.85) {
          b.isPlayer = true
          b.homing = reflectBoost
          b.damage = reflectBoost ? 95 : 42
          b.life = 2.2
          b.hitIds.clear()
          const target = this.findNearestHostilePosition(this.playerPos)
          const dir = target ? target.clone().sub(this.playerPos).normalize() : new THREE.Vector3(0, 0, -1)
          b.vel.copy(dir.multiplyScalar(135))
          ;(b.mesh.material as THREE.MeshBasicMaterial).color.setHex(0x00f0ff)
          this.deflectCount++
          this.addOverdrive(8)
          this.addCombo(1)
          this.score += Math.round(150 * this.getScoreMultiplier())
          this.audio.playDeflect()
          this.vfx.spawnBurst(b.pos, 0x00f0ff, 9, 20, 0.9)
          continue
        }

        if (dist < 0.62 + b.radius * 0.65) {
          b.active = false
          b.mesh.visible = false
          this.damagePlayer(b.damage)
        } else if (!b.grazed && dist < grazeRadius + b.radius) {
          b.grazed = true
          this.triggerGraze(b.pos)
        }
      }
    }
  }

  private onPlayerBulletHit(b: BulletEntity, hitPos: THREE.Vector3, primaryEnemyId: number): void {
    const chainStacks = this.activeRelics['chain_lightning'] ?? 0
    if (chainStacks > 0 && Math.random() < 0.42) {
      let jumps = 0
      const maxJumps = 2 + chainStacks
      for (let i = this.enemies.length - 1; i >= 0 && jumps < maxJumps; i--) {
        const other = this.enemies[i]
        if (other.id === primaryEnemyId) continue
        if (other.pos.distanceTo(hitPos) < 16) {
          this.vfx.spawnLightning(hitPos, other.pos, 0x00f0ff)
          this.damageEnemy(other, b.damage * (0.55 + chainStacks * 0.12))
          jumps++
        }
      }
    }

    const splitStacks = this.activeRelics['prism_split'] ?? 0
    if (splitStacks > 0 && !b.isSplitChild) {
      for (const side of [-1, 1]) {
        this.spawnBullet({
          isPlayer: true,
          pos: hitPos.clone(),
          vel: new THREE.Vector3(side * 38, (Math.random() - 0.5) * 8, -95),
          damage: b.damage * (0.45 + splitStacks * 0.12),
          colorHex: 0xff1e6e,
          radius: 0.42,
          pierceLeft: 0,
          homing: false,
          scaleZ: 0.8,
          isSplitChild: true,
        })
      }
    }
  }

  private findNearestHostilePosition(from: THREE.Vector3): THREE.Vector3 | null {
    let bestDist = Infinity
    let best: THREE.Vector3 | null = null
    for (const e of this.enemies) {
      if (e.pos.z > 4) continue
      const d = from.distanceToSquared(e.pos)
      if (d < bestDist) {
        bestDist = d
        best = e.pos
      }
    }
    if (this.boss.active && !this.boss.entering && this.boss.dyingTimer <= 0) {
      const wps = [this.boss.weakpoints.left, this.boss.weakpoints.right, this.boss.weakpoints.core]
      for (const wp of wps) {
        if (wp.destroyed) continue
        const d = from.distanceToSquared(wp.worldPos)
        if (d < bestDist) {
          bestDist = d
          best = wp.worldPos
        }
      }
    }
    return best
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.phase += dt

      if (e.flashTimer > 0) {
        e.flashTimer -= dt
        e.root.scale.setScalar(e.flashTimer > 0 ? 1.1 : 1.0)
      }

      if (e.kind === 'seeker') {
        const dir = this.playerPos.clone().sub(e.pos)
        const dist = dir.length()
        if (e.pos.z < -8) {
          dir.normalize().multiplyScalar(48)
          e.vel.lerp(dir, Math.min(1, dt * 2.4))
        }
        e.pos.addScaledVector(e.vel, dt)
        e.root.rotation.x += dt * 7
        e.root.rotation.y += dt * 5

        if (dist < 1.8) {
          this.damagePlayer(26)
          this.destroyEnemyAt(i, false)
          continue
        } else if (dist < 3.4 && e.pos.z > -3) {
          this.triggerGraze(e.pos)
        }
      } else {
        if (e.pos.z < e.targetPos.z) {
          e.pos.z += (e.kind === 'wasp' ? 46 : 36) * dt
        } else {
          e.pos.z += (e.kind === 'wasp' ? 11 : 4.5) * dt
          e.pos.x += Math.sin(e.phase * 1.9) * (e.kind === 'wasp' ? 5.5 : 2.5) * dt
          e.pos.y += Math.cos(e.phase * 1.4) * 1.6 * dt
          e.pos.x = THREE.MathUtils.clamp(e.pos.x, -10.5, 10.5)
          e.pos.y = THREE.MathUtils.clamp(e.pos.y, -5.2, 5.2)
        }
      }

      e.root.position.copy(e.pos)

      if (e.kind === 'sniper' && e.pos.z > -95 && e.pos.z < -12) {
        this.updateSniperLaser(e, dt)
      } else if (e.kind !== 'seeker' && e.pos.z > -105 && e.pos.z < -10) {
        e.fireTimer -= dt
        if (e.fireTimer <= 0) {
          e.fireTimer = e.kind === 'bastion' ? 1.85 : 1.75
          const dir = this.playerPos.clone().sub(e.pos).normalize()
          if (e.kind === 'bastion') {
            for (let s = -1; s <= 1; s++) {
              const d = dir.clone()
              d.x += s * 0.14
              d.normalize()
              this.spawnBullet({
                isPlayer: false,
                pos: e.pos.clone(),
                vel: d.multiplyScalar(38),
                damage: 16,
                colorHex: 0xffb800,
                radius: 0.48,
                pierceLeft: 0,
                homing: false,
              })
            }
          } else {
            this.spawnBullet({
              isPlayer: false,
              pos: e.pos.clone(),
              vel: dir.multiplyScalar(42),
              damage: 13,
              colorHex: 0xff2a54,
              radius: 0.42,
              pierceLeft: 0,
              homing: false,
            })
          }
        }
      }

      if (e.pos.z > 16) {
        this.cleanupEnemyVisuals(e)
        this.enemies.splice(i, 1)
      }
    }
  }

  private updateSniperLaser(e: EnemyEntity, dt: number): void {
    if (e.telegraphTimer <= 0 && e.beamTimer <= 0) {
      e.fireTimer -= dt
      if (e.fireTimer <= 0) {
        e.telegraphTimer = 1.0
        e.beamTargetPos.copy(this.playerPos)
        if (!e.telegraphLine) {
          const geo = new THREE.BufferGeometry().setFromPoints([e.pos.clone(), this.playerPos.clone()])
          e.telegraphLine = new THREE.Line(
            geo,
            new THREE.LineBasicMaterial({ color: 0xff0044, transparent: true, opacity: 0.9 }),
          )
          this.entityGroup.add(e.telegraphLine)
        }
        e.telegraphLine.visible = true
      }
      return
    }

    if (e.telegraphTimer > 0) {
      e.telegraphTimer -= dt
      if (e.telegraphTimer > 0.25) {
        e.beamTargetPos.lerp(this.playerPos, Math.min(1, dt * 7))
      }
      if (e.telegraphLine) {
        const arr = e.telegraphLine.geometry.attributes.position.array as Float32Array
        arr[0] = e.pos.x
        arr[1] = e.pos.y
        arr[2] = e.pos.z
        arr[3] = e.beamTargetPos.x
        arr[4] = e.beamTargetPos.y
        arr[5] = 4
        e.telegraphLine.geometry.attributes.position.needsUpdate = true
      }
      if (e.telegraphTimer <= 0) {
        if (e.telegraphLine) e.telegraphLine.visible = false
        e.beamTimer = 0.28
        e.fireTimer = 2.8
        this.audio.playLaser(4, true, false)

        const end = new THREE.Vector3(e.beamTargetPos.x, e.beamTargetPos.y, 4)
        const dist = e.pos.distanceTo(end)
        if (!e.beamMesh) {
          const geo = new THREE.CylinderGeometry(0.28, 0.28, 1, 8)
          geo.rotateX(Math.PI / 2)
          e.beamMesh = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({
              color: 0xff0055,
              transparent: true,
              opacity: 0.95,
              blending: THREE.AdditiveBlending,
            }),
          )
          this.entityGroup.add(e.beamMesh)
        }
        e.beamMesh.scale.set(1, 1, dist)
        e.beamMesh.position.copy(e.pos).lerp(end, 0.5)
        e.beamMesh.lookAt(end)
        e.beamMesh.visible = true

        const d = Math.hypot(this.playerPos.x - e.beamTargetPos.x, this.playerPos.y - e.beamTargetPos.y)
        if (d < 1.25 && this.rollTimer <= 0) {
          this.damagePlayer(24)
        } else if (d < 2.6) {
          this.triggerGraze(e.beamTargetPos)
        }
      }
    } else if (e.beamTimer > 0) {
      e.beamTimer -= dt
      if (e.beamTimer <= 0 && e.beamMesh) {
        e.beamMesh.visible = false
      }
    }
  }

  private damageEnemy(e: EnemyEntity, dmg: number): void {
    e.hp -= dmg
    e.flashTimer = 0.07
    this.audio.playHit()

    if (e.kind === 'bastion' && e.hp < e.maxHp * 0.5) {
      const shell = e.root.getObjectByName('enemy_shield_shell')
      if (shell) shell.visible = false
    }

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e)
      if (idx !== -1) this.destroyEnemyAt(idx, true)
    }
  }

  private destroyEnemyAt(idx: number, killedByPlayer: boolean): void {
    const e = this.enemies[idx]
    if (!e) return

    this.vfx.spawnBurst(e.pos, e.kind === 'bastion' ? 0xffb800 : 0xff1e6e, 16, 24, 1.15)
    this.vfx.spawnShockwave(e.pos, 0x00f0ff, e.kind === 'bastion' ? 7 : 4.5, 0.34)
    this.audio.playExplosion(e.kind === 'bastion')

    if (killedByPlayer) {
      this.kills++
      this.addCombo(1)
      this.addOverdrive(e.kind === 'bastion' ? 11 : 4.5)
      this.score += Math.round(e.scoreValue * this.getScoreMultiplier())

      const bountyMult = 1 + (this.activeRelics['bounty_hacker'] ?? 0) * 0.45
      this.creditsEarned += Math.round((e.kind === 'bastion' ? 35 : 14) * bountyMult)

      const dropRoll = Math.random()
      if (e.kind === 'bastion') {
        this.spawnPickup(e.pos, dropRoll < 0.5 ? 'pwr' : dropRoll < 0.8 ? 'drone' : 'shd')
      } else if (dropRoll < 0.24) {
        const table: PickupKind[] = ['pwr', 'shd', 'cr', 'cr', 'bomb']
        this.spawnPickup(e.pos, table[Math.floor(Math.random() * table.length)])
      } else if (dropRoll < 0.48) {
        this.spawnPickup(e.pos, 'cr')
      }
    }

    this.cleanupEnemyVisuals(e)
    this.enemies.splice(idx, 1)
  }

  private cleanupEnemyVisuals(e: EnemyEntity): void {
    this.entityGroup.remove(e.root)
    disposeObject3D(e.root)
    if (e.telegraphLine) {
      this.entityGroup.remove(e.telegraphLine)
      e.telegraphLine.geometry.dispose()
    }
    if (e.beamMesh) {
      this.entityGroup.remove(e.beamMesh)
      e.beamMesh.geometry.dispose()
    }
  }

  private updateObstacleCollisions(): void {
    for (const obs of this.world.obstacles) {
      if (obs.triggered) continue
      const dz = Math.abs(obs.center.z - this.playerPos.z)
      if (dz > obs.halfExtents.z + 1.0) continue

      const dx = Math.abs(obs.center.x - this.playerPos.x)
      const dy = Math.abs(obs.center.y - this.playerPos.y)

      if (obs.kind === 'data_arch') {
        if (dx < obs.halfExtents.x && dy < obs.halfExtents.y) {
          obs.triggered = true
          this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.16)
          this.addOverdrive(14)
          this.addCombo(2)
          this.score += Math.round(500 * this.getScoreMultiplier())
          this.audio.playPickup(true)
          this.vfx.spawnShockwave(this.playerPos, 0x00f0ff, 9, 0.4)
          this.showToast('⚡ 穿过数据拱门 // 护盾 +16% · 超频充能！')
        }
      } else if (obs.kind === 'rotating_laser') {
        // Rotate player coords into obstacle local frame to test perpendicular cross-laser beams!
        const cos = Math.cos(-obs.angle)
        const sin = Math.sin(-obs.angle)
        const lx = this.playerPos.x * cos - this.playerPos.y * sin
        const ly = this.playerPos.x * sin + this.playerPos.y * cos
        const hitArm = Math.abs(lx) < 1.15 || Math.abs(ly) < 1.15
        if (hitArm) {
          obs.triggered = true
          this.damagePlayer(28)
          this.vfx.spawnBurst(this.playerPos, 0xff2a54, 18, 22, 1.2)
        } else if (!obs.grazed && (Math.abs(lx) < 2.5 || Math.abs(ly) < 2.5)) {
          obs.grazed = true
          this.triggerGraze(this.playerPos)
        }
      } else {
        if (dx < obs.halfExtents.x - 0.5 && dy < obs.halfExtents.y - 0.5) {
          obs.triggered = true
          this.damagePlayer(28)
          this.vfx.spawnBurst(this.playerPos, 0xff2a54, 18, 22, 1.2)
        } else if (!obs.grazed && dx < obs.halfExtents.x + 1.4 && dy < obs.halfExtents.y + 1.4) {
          obs.grazed = true
          this.triggerGraze(this.playerPos)
        }
      }
    }
  }

  private spawnPickup(origin: THREE.Vector3, kind: PickupKind): void {
    const g = new THREE.Group()
    const colorMap: Record<PickupKind, number> = {
      pwr: 0xffb800,
      drone: 0x00f59b,
      shd: 0x00f0ff,
      bomb: 0xff1e6e,
      cr: 0xfacc15,
    }
    const col = colorMap[kind]
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(kind === 'cr' ? 0.55 : 0.8, 0),
      new THREE.MeshBasicMaterial({ color: col }),
    )
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(kind === 'cr' ? 0.8 : 1.15, 0.08, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    )
    g.add(core, halo)
    g.position.copy(origin)
    this.entityGroup.add(g)

    this.pickups.push({
      kind,
      mesh: g,
      pos: origin.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, 28),
      life: 9.0,
    })
  }

  private updatePickups(dt: number): void {
    const magnetRange = this.isOverdrive ? 40 : 12
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]
      p.life -= dt
      p.mesh.rotation.y += dt * 3.8
      p.mesh.rotation.x += dt * 2.1

      const dist = p.pos.distanceTo(this.playerPos)
      if (dist < magnetRange) {
        const pull = this.playerPos.clone().sub(p.pos).normalize().multiplyScalar(54)
        p.vel.lerp(pull, Math.min(1, dt * 8))
      }
      p.pos.addScaledVector(p.vel, dt)
      p.mesh.position.copy(p.pos)

      if (dist < 2.2) {
        this.collectPickup(p.kind)
        this.entityGroup.remove(p.mesh)
        disposeObject3D(p.mesh)
        this.pickups.splice(i, 1)
        continue
      }

      if (p.life <= 0 || p.pos.z > 16) {
        this.entityGroup.remove(p.mesh)
        disposeObject3D(p.mesh)
        this.pickups.splice(i, 1)
      }
    }
  }

  private collectPickup(kind: PickupKind): void {
    if (kind === 'pwr') {
      if (this.weaponLevel < 5) {
        this.weaponLevel++
        this.showToast(`🔥 主炮火力升级 → LV.${this.weaponLevel}`)
      } else {
        this.addOverdrive(25)
        this.score += Math.round(600 * this.getScoreMultiplier())
        this.showToast('⚡ 主炮满级溢出 → 超频充能 +25%')
      }
      this.audio.playPickup(true)
    } else if (kind === 'drone') {
      if (this.wingmenNodes.length < 2) this.addWingmanDrone()
      else {
        this.addOverdrive(18)
        this.score += 500
      }
      this.audio.playPickup(true)
    } else if (kind === 'shd') {
      this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.35)
      this.audio.playPickup(false)
      this.showToast('🛡️ 能量护盾充能 +35%')
    } else if (kind === 'bomb') {
      this.empCount = Math.min(3, this.empCount + 1)
      this.audio.playPickup(true)
      this.showToast(`💣 EMP 清屏核弹 +1 (${this.empCount}/3)`)
    } else {
      const bountyMult = 1 + (this.activeRelics['bounty_hacker'] ?? 0) * 0.45
      this.creditsEarned += Math.round(25 * bountyMult)
      this.score += 120
      this.audio.playPickup(false)
    }
  }

  // ==================== DAMAGE, GRAZE, COMBO, RESULT ====================

  private triggerGraze(sourcePos: THREE.Vector3): void {
    this.grazeCount++
    this.addCombo(1)
    const grazeBonus = (this.activeRelics['graze_overdrive'] ?? 0) > 0
    this.addOverdrive(grazeBonus ? 6.5 : 3.2)
    if (grazeBonus) {
      this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.04)
    }
    this.score += Math.round(80 * this.getScoreMultiplier())
    this.audio.playGraze()
    this.vfx.spawnBurst(sourcePos.clone().lerp(this.playerPos, 0.5), 0x00f0ff, 5, 16, 0.65)
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.engineMode !== 'playing') return
    this.shieldRegenDelay = 0
    this.cameraRig.addShake(0.6)

    if (this.shield > 0) {
      this.shield -= amount
      if (this.shield <= 0) {
        this.shield = 0
        this.invulnTimer = 1.25
        this.glitchNonce++
        this.audio.playShieldBreak()
        this.vfx.spawnShockwave(this.playerPos, 0xff1e6e, 11, 0.45)
        if ((this.activeRelics['quantum_dilation'] ?? 0) > 0) {
          this.timeDilationTimer = 1.6
        }
        for (const b of this.bullets) {
          if (b.active && !b.isPlayer && b.pos.distanceTo(this.playerPos) < 10) {
            b.active = false
            b.mesh.visible = false
          }
        }
        this.showToast('⚠ 能量护盾击碎！进入紧急无敌保护')
      } else {
        this.audio.playHit()
      }
      return
    }

    this.armor = Math.max(0, this.armor - amount)
    this.invulnTimer = 0.65
    this.glitchNonce++
    this.combo = Math.floor(this.combo * 0.5)
    this.audio.playShieldBreak()

    if (this.armor <= 0) {
      this.vfx.spawnBurst(this.playerPos, 0xff2a54, 42, 34, 1.8)
      this.audio.playExplosion(true)
      this.completeRun(false)
    }
  }

  private addCombo(delta: number): void {
    this.combo += delta
    if (this.combo > this.maxCombo) this.maxCombo = this.combo
    this.comboTimer = 4.5
  }

  private getScoreMultiplier(): number {
    const comboMult = 1 + Math.min(4.0, this.combo * 0.1)
    return comboMult * (this.isOverdrive ? 2.0 : 1.0)
  }

  private completeRun(victory: boolean): void {
    this.engineMode = 'result'
    this.audio.setMusicMode('hangar')

    const totalBonusCredits = victory ? 280 * this.activeChapter.index : 0
    const finalCredits = this.creditsEarned + totalBonusCredits
    const finalScore = this.score + this.grazeCount * 60 + this.weakpointsBroken * 500
    const distanceKm = Number((this.distanceMeters / 1000).toFixed(2))

    let rank: 'S' | 'A' | 'B' | 'C' = 'C'
    if (victory && finalScore >= 18000) rank = 'S'
    else if (victory && finalScore >= 11000) rank = 'A'
    else if (victory || finalScore >= 6500 || distanceKm >= 4.0) rank = 'B'

    useGameStore.getState().finishRun({
      victory,
      chapterId: this.activeChapter.id,
      chapterName: this.activeChapter.isEndless
        ? `无尽超频 · ${distanceKm.toFixed(2)} km`
        : `Ch.${this.activeChapter.index} ${this.activeChapter.name}`,
      isEndless: this.activeChapter.isEndless,
      distanceKm,
      shipId: this.activeShip.id,
      score: finalScore,
      creditsEarned: finalCredits,
      kills: this.kills,
      maxCombo: this.maxCombo,
      grazeCount: this.grazeCount,
      deflectCount: this.deflectCount,
      weakpointsBroken: this.weakpointsBroken,
      rank,
      relicCount: Object.values(this.activeRelics).reduce((a, b) => a + b, 0),
    })
  }

  private clearBattlefield(): void {
    for (const b of this.bullets) {
      b.active = false
      b.mesh.visible = false
    }
    for (const e of this.enemies) {
      this.cleanupEnemyVisuals(e)
    }
    this.enemies = []

    for (const p of this.pickups) {
      this.entityGroup.remove(p.mesh)
      disposeObject3D(p.mesh)
    }
    this.pickups = []

    for (const w of this.wingmenNodes) {
      this.entityGroup.remove(w)
      disposeObject3D(w)
    }
    this.wingmenNodes = []

    this.cleanupBossVisuals()
    this.world.clearObstacles()
    this.vfx.clear()
  }

  // ==================== HUD PROJECTION & SYNC ====================

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    const projected = worldPos.clone().project(this.cameraRig.camera)
    return {
      x: (projected.x + 1) * 0.5,
      y: (1 - projected.y) * 0.5,
    }
  }

  private syncHudNow(
    lockTarget: { pos: THREE.Vector3; label: string; hpRatio: number } | null = null,
  ): void {
    const nearWorld = new THREE.Vector3(this.playerPos.x, this.playerPos.y, -24)
    const farWorld = lockTarget
      ? lockTarget.pos
      : new THREE.Vector3(this.playerPos.x * 1.15, this.playerPos.y * 1.12, -72)

    const near2D = this.projectToScreen(nearWorld)
    const far2D = this.projectToScreen(farWorld)
    const distanceKm = Number((this.distanceMeters / 1000).toFixed(2))

    const waveLabel = this.activeChapter.isEndless
      ? `ENDLESS // WAVE ${this.endlessWaveNumber} · ${distanceKm.toFixed(2)} km`
      : this.waveIndex >= 3
        ? `BOSS BATTLE // ${this.boss.name}`
        : `SECTOR 0${this.activeChapter.index} // WAVE ${this.waveIndex + 1} · ${this.activeChapter.name}`

    const chapterProgress = this.activeChapter.isEndless
      ? Math.min(0.99, this.waveEnemiesSpawned / Math.max(1, this.waveEnemiesQuota))
      : this.waveIndex >= 3
        ? 1
        : Math.min(
            0.98,
            (this.waveIndex + this.waveEnemiesSpawned / Math.max(1, this.waveEnemiesQuota)) / 3,
          )

    const bossTotalHp =
      (this.boss.weakpoints.left.destroyed ? 0 : this.boss.weakpoints.left.hp) +
      (this.boss.weakpoints.right.destroyed ? 0 : this.boss.weakpoints.right.hp) +
      this.boss.weakpoints.core.hp
    const bossTotalMax =
      this.boss.weakpoints.left.maxHp +
      this.boss.weakpoints.right.maxHp +
      this.boss.weakpoints.core.maxHp

    useGameStore.getState().updateHud({
      chapterId: this.activeChapter.id,
      isEndless: this.activeChapter.isEndless,
      distanceKm,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      weaponLevel: this.weaponLevel,
      wingmenCount: this.wingmenNodes.length,
      overdrive: Math.round(this.overdrive),
      isOverdrive: this.isOverdrive,
      overdriveRemaining: Number(this.overdriveTimer.toFixed(1)),
      empCount: this.empCount,
      rollCooldownRatio: this.rollMaxCooldown > 0 ? this.rollCooldown / this.rollMaxCooldown : 0,
      score: this.score,
      combo: this.combo,
      comboTimerRatio: Math.max(0, this.comboTimer / 4.5),
      creditsEarned: this.creditsEarned,
      grazeCount: this.grazeCount,
      deflectCount: this.deflectCount,
      kills: this.kills,
      progressRatio: chapterProgress,
      waveLabel,
      activeRelics: { ...this.activeRelics },
      reticle: {
        nearX: near2D.x,
        nearY: near2D.y,
        farX: far2D.x,
        farY: far2D.y,
        locked: Boolean(lockTarget),
        lockedLabel: lockTarget?.label ?? '',
        lockedHpRatio: lockTarget?.hpRatio ?? 0,
      },
      boss: {
        active: this.boss.active,
        name: this.boss.name,
        codeName: this.boss.codeName,
        phase: this.boss.phase,
        totalHp: Math.round(bossTotalHp),
        totalMaxHp: bossTotalMax,
        leftLabel: this.boss.weakpoints.left.label,
        leftGunHp: Math.round(this.boss.weakpoints.left.hp),
        leftGunMaxHp: this.boss.weakpoints.left.maxHp,
        rightLabel: this.boss.weakpoints.right.label,
        rightPodHp: Math.round(this.boss.weakpoints.right.hp),
        rightPodMaxHp: this.boss.weakpoints.right.maxHp,
        coreLabel: this.boss.weakpoints.core.label,
        coreHp: Math.round(this.boss.weakpoints.core.hp),
        coreMaxHp: this.boss.weakpoints.core.maxHp,
      },
      warningText: this.warningText,
      toastText: this.toastText,
      glitchNonce: this.glitchNonce,
      isPortrait: this.cameraRig.isPortrait(),
      fps: this.currentFps,
    })
  }

  public dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId)
    window.removeEventListener('resize', this.handleResizeBound)
    this.clearBattlefield()
    this.input.dispose()
    this.audio.dispose()
    this.assetManager.disposeAllRuntimeAssets()
    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
