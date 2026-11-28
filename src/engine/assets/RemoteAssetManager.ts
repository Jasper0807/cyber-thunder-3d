import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import rawManifest from '../../data/assets-manifest.json'
import { createProceduralModel, disposeObject3D, extractModelSockets } from './ProceduralAssetFactory'
import type { ExtractedSockets } from './ProceduralAssetFactory'

export type AssetSourceState =
  | 'idle'
  | 'loading'
  | 'remote-cdn'
  | 'remote-raw'
  | 'remote-custom'
  | 'procedural-fallback'

export interface GitHubAssetConfig {
  owner: string
  repo: string
  branch: string
  cdnTemplate: string
  rawFallbackTemplate: string
}

export interface ModelAssetManifestEntry {
  label: string
  path: string | null
  fallback: string
  scale: number
  rotationOffset: number[]
  emissiveIntensity?: number
}

export interface AudioAssetManifestEntry {
  label: string
  path: string | null
  fallback: string
  loop: boolean
  volume: number
}

export interface AssetManifestSchema {
  version: string
  storagePolicy: 'memory-only'
  github: GitHubAssetConfig
  dracoDecoderPath: string
  models: Record<string, ModelAssetManifestEntry>
  audio: Record<string, AudioAssetManifestEntry>
}

export interface AssetDiagnosticRecord {
  key: string
  kind: 'model' | 'audio'
  label: string
  remotePath: string | null
  resolvedUrl: string | null
  source: AssetSourceState
  ramBytes: number
  lastMessage: string
}

interface CachedModelPrototype {
  scene: THREE.Group
  source: AssetSourceState
  ramBytes: number
  resolvedUrl: string | null
}

/**
 * RemoteAssetManager:
 * Strictly implements GitHub-hosted streaming asset loading with ZERO local persistent storage.
 * - Never writes binary assets to LocalStorage, IndexedDB, or CacheStorage.
 * - Fetches directly from jsDelivr CDN -> GitHub Raw fallback with `cache: 'no-store'`.
 * - Caches prototypes strictly in volatile RAM and disposes GPU resources on chapter exit.
 * - Gracefully falls back to ProceduralAssetFactory / WebAudio Synth whenever remote asset isn't uploaded yet.
 */
export class RemoteAssetManager {
  private manifest: AssetManifestSchema
  private gltfLoader: GLTFLoader
  private dracoLoader: DRACOLoader
  private modelCache = new Map<string, CachedModelPrototype>()
  private audioBufferCache = new Map<string, { buffer: ArrayBuffer; source: AssetSourceState; url: string }>()
  private diagnostics = new Map<string, AssetDiagnosticRecord>()
  private customUrlOverrides = new Map<string, string>()
  private listeners = new Set<() => void>()

  constructor() {
    this.manifest = structuredClone(rawManifest) as unknown as AssetManifestSchema

    this.dracoLoader = new DRACOLoader()
    this.dracoLoader.setDecoderPath(this.manifest.dracoDecoderPath)

    this.gltfLoader = new GLTFLoader()
    this.gltfLoader.setDRACOLoader(this.dracoLoader)

    this.initDiagnostics()
  }

  private initDiagnostics(): void {
    this.diagnostics.clear()
    for (const [key, entry] of Object.entries(this.manifest.models)) {
      this.diagnostics.set(key, {
        key,
        kind: 'model',
        label: entry.label,
        remotePath: entry.path,
        resolvedUrl: entry.path ? this.buildUrls(entry.path).cdn : null,
        source: 'idle',
        ramBytes: 0,
        lastMessage: '按需远程拉取（未加载）',
      })
    }
    for (const [key, entry] of Object.entries(this.manifest.audio)) {
      this.diagnostics.set(key, {
        key,
        kind: 'audio',
        label: entry.label,
        remotePath: entry.path,
        resolvedUrl: entry.path ? this.buildUrls(entry.path).cdn : null,
        source: 'idle',
        ramBytes: 0,
        lastMessage: '按需远程拉取（未加载）',
      })
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn())
  }

  public getGitHubConfig(): GitHubAssetConfig {
    return { ...this.manifest.github }
  }

  public getDiagnostics(): AssetDiagnosticRecord[] {
    return Array.from(this.diagnostics.values())
  }

  public getTotalRamBytes(): number {
    let total = 0
    this.diagnostics.forEach((d) => {
      total += d.ramBytes
    })
    return total
  }

  public buildUrls(relativePath: string): { cdn: string; raw: string } {
    const { owner, repo, branch, cdnTemplate, rawFallbackTemplate } = this.manifest.github
    const cleanPath = relativePath.replace(/^\/+/, '')
    const fill = (tpl: string) =>
      tpl
        .replace('{owner}', encodeURIComponent(owner))
        .replace('{repo}', encodeURIComponent(repo))
        .replace('{branch}', encodeURIComponent(branch))
        .replace('{path}', cleanPath)
    return {
      cdn: fill(cdnTemplate),
      raw: fill(rawFallbackTemplate),
    }
  }

  /**
   * Update GitHub repo coordinates at runtime and purge volatile RAM cache so next fetch pulls fresh remote assets.
   */
  public updateGitHubConfig(owner: string, repo: string, branch: string): void {
    this.manifest.github.owner = owner.trim() || 'Jasper0807'
    this.manifest.github.repo = repo.trim() || 'cyber-thunder-3d-assets'
    this.manifest.github.branch = branch.trim() || 'main'
    this.disposeAllRuntimeAssets()
    this.initDiagnostics()
    this.notify()
  }

  /**
   * Override a specific model slot with any direct HTTPS GitHub/CDN `.glb` URL for instant live hot-swap testing!
   */
  public async testCustomModelUrl(key: string, directUrl: string): Promise<boolean> {
    const trimmed = directUrl.trim()
    if (!trimmed) {
      this.customUrlOverrides.delete(key)
    } else {
      this.customUrlOverrides.set(key, trimmed)
    }
    const old = this.modelCache.get(key)
    if (old) {
      disposeObject3D(old.scene)
      this.modelCache.delete(key)
    }
    await this.loadModelPrototype(key)
    const diag = this.diagnostics.get(key)
    return diag?.source === 'remote-custom' || diag?.source === 'remote-cdn' || diag?.source === 'remote-raw'
  }

  private async fetchArrayBufferNoStore(url: string, timeoutMs = 4500): Promise<ArrayBuffer> {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store', // Strictly NO browser disk cache persistence
        signal: controller.signal,
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      return await res.arrayBuffer()
    } finally {
      window.clearTimeout(timer)
    }
  }

  private augmentExternalCyberSockets(key: string, wrapper: THREE.Group): void {
    const sockets = extractModelSockets(wrapper)

    // 1. Player Ships: attach plasma thruster jets & hidden Overdrive holographic energy wings
    if (key.startsWith('ship_')) {
      const thrusterColor =
        key === 'ship_iron_hammer' ? 0xffb800 : key === 'ship_ghost_wasp' ? 0x00f59b : 0x00f0ff
      const wingColor =
        key === 'ship_iron_hammer' ? 0xffb800 : key === 'ship_ghost_wasp' ? 0xc04dff : 0xff1e6e

      for (const thruster of sockets.thrusters) {
        if (thruster.children.length === 0) {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.18, 1.15, 10),
            new THREE.MeshBasicMaterial({
              color: thrusterColor,
              transparent: true,
              opacity: 0.88,
            }),
          )
          cone.rotation.x = Math.PI / 2
          cone.position.z = 0.55
          thruster.add(cone)
        }
      }

      if (!sockets.overdriveWings) {
        const overdriveWings = new THREE.Group()
        overdriveWings.name = 'overdrive_wings'
        const mat = new THREE.MeshBasicMaterial({
          color: wingColor,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.15), mat)
          wing.rotation.x = -Math.PI / 2
          wing.rotation.z = side * 0.22
          wing.position.set(side * 3.1, 0.08, 0.35)
          overdriveWings.add(wing)
        }
        overdriveWings.visible = false
        overdriveWings.scale.set(0.01, 1, 1)
        wrapper.add(overdriveWings)
      }
    }

    // 2. Bastion Gunship: attach translucent cyan wireframe shield shell
    if (key === 'enemy_bastion' && !wrapper.getObjectByName('enemy_shield_shell')) {
      const shell = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.55, 1),
        new THREE.MeshBasicMaterial({
          color: 0x00d9ff,
          wireframe: true,
          transparent: true,
          opacity: 0.36,
        }),
      )
      shell.name = 'enemy_shield_shell'
      wrapper.add(shell)
    }

    // 3. Capital Bosses: mount glowing destructible cyber weakpoint modules onto empty weakpoint_* sockets
    if (key.startsWith('boss_')) {
      const isVx = key === 'boss_phantom_vx'
      const isOmega = key === 'boss_omega_core'
      const primaryHex = isVx ? 0xc04dff : isOmega ? 0xff1e4d : 0xffb800
      const accentHex = isVx ? 0x00f59b : isOmega ? 0xe0f7ff : 0x00f0ff

      const leftNode = sockets.weakpoints.get('weakpoint_left_gun')
      if (leftNode && leftNode.children.length === 0) {
        const pod = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.5, 1),
          new THREE.MeshStandardMaterial({
            color: primaryHex,
            emissive: primaryHex,
            emissiveIntensity: 2.0,
          }),
        )
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.14, 8, 20),
          new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: 1.8,
          }),
        )
        leftNode.add(pod, ring)
      }

      const rightNode = sockets.weakpoints.get('weakpoint_right_pod')
      if (rightNode && rightNode.children.length === 0) {
        const pod = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.5, 1),
          new THREE.MeshStandardMaterial({
            color: 0xff2a54,
            emissive: 0xff2a54,
            emissiveIntensity: 2.0,
          }),
        )
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.14, 8, 20),
          new THREE.MeshStandardMaterial({
            color: primaryHex,
            emissive: primaryHex,
            emissiveIntensity: 1.8,
          }),
        )
        rightNode.add(pod, ring)
      }

      const coreNode = sockets.weakpoints.get('weakpoint_core')
      if (coreNode && coreNode.children.length === 0) {
        const orb = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.75, 1),
          new THREE.MeshStandardMaterial({
            color: 0xff1e4d,
            emissive: 0xff1e4d,
            emissiveIntensity: 2.3,
          }),
        )
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(2.55, 0.16, 8, 28),
          new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: 2.0,
          }),
        )
        halo.name = 'boss_core_ring'
        coreNode.add(orb, halo)
      }
    }
  }

  private async parseGlbBuffer(
    buffer: ArrayBuffer,
    entry: ModelAssetManifestEntry,
    key: string,
  ): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.parse(
        buffer,
        '',
        (gltf) => {
          const wrapper = new THREE.Group()
          const model = gltf.scene
          model.scale.setScalar(entry.scale || 1)
          model.rotation.set(
            entry.rotationOffset[0] || 0,
            entry.rotationOffset[1] || 0,
            entry.rotationOffset[2] || 0,
          )

          model.traverse((obj) => {
            if (obj.name === 'overdrive_wings') {
              obj.visible = false
              obj.scale.set(0.01, 1, 1)
            }
            if (
              entry.emissiveIntensity !== undefined &&
              obj instanceof THREE.Mesh &&
              obj.material instanceof THREE.MeshStandardMaterial
            ) {
              if (obj.material.emissiveIntensity > 0 || obj.material.emissiveMap) {
                obj.material.emissiveIntensity = entry.emissiveIntensity
              }
            }
          })
          wrapper.add(model)
          this.augmentExternalCyberSockets(key, wrapper)
          resolve(wrapper)
        },
        (err) => reject(err),
      )
    })
  }

  /**
   * Loads model prototype into RAM (from GitHub CDN -> Raw -> Procedural Fallback) and returns a ready clone + extracted sockets.
   */
  public async loadModelPrototype(key: string): Promise<CachedModelPrototype> {
    const existing = this.modelCache.get(key)
    if (existing) return existing

    const entry = this.manifest.models[key]
    if (!entry) {
      const fallbackScene = createProceduralModel('procedural_ship_falcon')
      return {
        scene: fallbackScene,
        source: 'procedural-fallback',
        ramBytes: 0,
        resolvedUrl: null,
      }
    }

    const diag = this.diagnostics.get(key)
    if (diag) {
      diag.source = 'loading'
      diag.lastMessage = '正在从 GitHub 拉取远程 GLB...'
      this.notify()
    }

    const customUrl = this.customUrlOverrides.get(key)
    const candidates: Array<{ url: string; source: AssetSourceState }> = []
    if (customUrl) {
      candidates.push({ url: customUrl, source: 'remote-custom' })
    } else if (entry.path) {
      const urls = this.buildUrls(entry.path)
      candidates.push({ url: urls.cdn, source: 'remote-cdn' })
      candidates.push({ url: urls.raw, source: 'remote-raw' })
    }

    let lastErr = '远程路径未配置'
    for (const candidate of candidates) {
      try {
        const buffer = await this.fetchArrayBufferNoStore(candidate.url, 7000)
        const parsed = await this.parseGlbBuffer(buffer, entry, key)
        const cached: CachedModelPrototype = {
          scene: parsed,
          source: candidate.source,
          ramBytes: buffer.byteLength,
          resolvedUrl: candidate.url,
        }
        this.modelCache.set(key, cached)
        if (diag) {
          diag.source = candidate.source
          diag.resolvedUrl = candidate.url
          diag.ramBytes = buffer.byteLength
          diag.lastMessage = `已流式加载至运行内存 (${(buffer.byteLength / 1024).toFixed(1)} KB)`
        }
        this.notify()
        return cached
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err)
      }
    }

    // Graceful procedural fallback (zero white-screen, zero error block)
    const fallbackScene = createProceduralModel(entry.fallback)
    const cached: CachedModelPrototype = {
      scene: fallbackScene,
      source: 'procedural-fallback',
      ramBytes: 0,
      resolvedUrl: candidates[0]?.url ?? null,
    }
    this.modelCache.set(key, cached)
    if (diag) {
      diag.source = 'procedural-fallback'
      diag.ramBytes = 0
      diag.lastMessage = `GitHub 暂未上传 (${lastErr}) → 程序化赛博模型兜底`
    }
    this.notify()
    return cached
  }

  /**
   * Synchronously instantiates a model clone (from RAM cache if loaded, otherwise immediately from procedural fallback while kicking off async remote load).
   */
  public instantiateModelSync(key: string): { root: THREE.Group; sockets: ExtractedSockets } {
    const cached = this.modelCache.get(key)
    if (cached) {
      const clone = cached.scene.clone(true)
      return { root: clone, sockets: extractModelSockets(clone) }
    }
    const entry = this.manifest.models[key]
    const fallback = createProceduralModel(entry?.fallback ?? 'procedural_ship_falcon')
    return { root: fallback, sockets: extractModelSockets(fallback) }
  }

  public async instantiateModelAsync(key: string): Promise<{ root: THREE.Group; sockets: ExtractedSockets }> {
    const proto = await this.loadModelPrototype(key)
    const clone = proto.scene.clone(true)
    return { root: clone, sockets: extractModelSockets(clone) }
  }

  /**
   * Fetch remote audio ArrayBuffer from GitHub (no-store, RAM-only). Returns null to trigger WebAudio Synth fallback.
   */
  public async fetchRemoteAudio(key: string): Promise<ArrayBuffer | null> {
    const cached = this.audioBufferCache.get(key)
    if (cached) return cached.buffer.slice(0)

    const entry = this.manifest.audio[key]
    if (!entry || !entry.path) {
      const diag = this.diagnostics.get(key)
      if (diag) {
        diag.source = 'procedural-fallback'
        diag.lastMessage = '使用 Web Audio Synthwave 合成引擎'
        this.notify()
      }
      return null
    }

    const diag = this.diagnostics.get(key)
    const urls = this.buildUrls(entry.path)
    const candidates: Array<{ url: string; source: AssetSourceState }> = [
      { url: urls.cdn, source: 'remote-cdn' },
      { url: urls.raw, source: 'remote-raw' },
    ]

    let lastErr = '未上传'
    for (const c of candidates) {
      try {
        const buffer = await this.fetchArrayBufferNoStore(c.url, 3800)
        this.audioBufferCache.set(key, { buffer, source: c.source, url: c.url })
        if (diag) {
          diag.source = c.source
          diag.resolvedUrl = c.url
          diag.ramBytes = buffer.byteLength
          diag.lastMessage = `GitHub 远程音轨已加载 (${(buffer.byteLength / 1024).toFixed(1)} KB)`
        }
        this.notify()
        return buffer.slice(0)
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err)
      }
    }

    if (diag) {
      diag.source = 'procedural-fallback'
      diag.ramBytes = 0
      diag.lastMessage = `GitHub 暂未上传 (${lastErr}) → Synthwave 实时合成`
      this.notify()
    }
    return null
  }

  /**
   * Preload a batch of model keys in parallel without blocking rendering.
   */
  public async preloadChapterModels(keys: string[]): Promise<void> {
    await Promise.allSettled(keys.map((k) => this.loadModelPrototype(k)))
  }

  /**
   * Explicitly release volatile RAM & GPU buffers on chapter exit (zero residual memory/storage).
   */
  public disposeChapterAssets(keepKeys: string[] = []): void {
    const keep = new Set(keepKeys)
    for (const [key, cached] of this.modelCache.entries()) {
      if (!keep.has(key)) {
        disposeObject3D(cached.scene)
        this.modelCache.delete(key)
        const diag = this.diagnostics.get(key)
        if (diag) {
          diag.ramBytes = 0
          diag.source = 'idle'
          diag.lastMessage = '切关已释放显存与内存'
        }
      }
    }
    this.notify()
  }

  public disposeAllRuntimeAssets(): void {
    for (const cached of this.modelCache.values()) {
      disposeObject3D(cached.scene)
    }
    this.modelCache.clear()
    this.audioBufferCache.clear()
    this.notify()
  }
}
