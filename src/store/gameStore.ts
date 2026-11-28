import { create } from 'zustand'
import { ACHIEVEMENTS } from '../data/chapters'
import type { ChapterId } from '../data/chapters'
import type { RelicDefinition } from '../data/relics'
import { SHIP_MAP, UPGRADE_SPECS, getUpgradeCost } from '../data/ships'
import type { ShipId, UpgradeKey } from '../data/ships'
import type { AssetDiagnosticRecord, GitHubAssetConfig } from '../engine/assets/RemoteAssetManager'

export type AppScreen = 'hangar' | 'playing' | 'paused' | 'roguelike' | 'result'
export type QualityTier = 'high' | 'medium' | 'low'

export interface ReticleProjection {
  nearX: number
  nearY: number
  farX: number
  farY: number
  locked: boolean
  lockedLabel: string
  lockedHpRatio: number
}

export interface BossHudSnapshot {
  active: boolean
  name: string
  codeName: string
  phase: 1 | 2 | 3
  totalHp: number
  totalMaxHp: number
  leftLabel: string
  leftGunHp: number
  leftGunMaxHp: number
  rightLabel: string
  rightPodHp: number
  rightPodMaxHp: number
  coreLabel: string
  coreHp: number
  coreMaxHp: number
}

export interface HudSnapshot {
  chapterId: ChapterId
  isEndless: boolean
  distanceKm: number
  shield: number
  maxShield: number
  armor: number
  maxArmor: number
  weaponLevel: number
  wingmenCount: number
  overdrive: number
  isOverdrive: boolean
  overdriveRemaining: number
  empCount: number
  rollCooldownRatio: number
  score: number
  combo: number
  comboTimerRatio: number
  creditsEarned: number
  grazeCount: number
  deflectCount: number
  kills: number
  progressRatio: number
  waveLabel: string
  activeRelics: Record<string, number>
  reticle: ReticleProjection
  boss: BossHudSnapshot
  warningText: string | null
  toastText: string | null
  glitchNonce: number
  isPortrait: boolean
  fps: number
}

export interface LeaderboardEntry {
  id: string
  chapterId: ChapterId
  chapterName: string
  score: number
  distanceKm: number
  shipId: ShipId
  rank: 'S' | 'A' | 'B' | 'C'
  victory: boolean
  maxCombo: number
  date: string
}

export interface RunResultSummary {
  victory: boolean
  chapterId: ChapterId
  chapterName: string
  isEndless: boolean
  distanceKm: number
  shipId: ShipId
  score: number
  creditsEarned: number
  achievementBonus: number
  newlyUnlockedAchievements: string[]
  kills: number
  maxCombo: number
  grazeCount: number
  deflectCount: number
  weakpointsBroken: number
  rank: 'S' | 'A' | 'B' | 'C'
  relicCount: number
}

export interface PlayerProfile {
  schemaVersion: 2
  credits: number
  unlockedShips: ShipId[]
  selectedShip: ShipId
  upgrades: Record<UpgradeKey, number>
  clearedChapters: ChapterId[]
  bestEndlessKm: number
  achievements: string[]
  leaderboard: LeaderboardEntry[]
  settings: {
    quality: QualityTier
    muted: boolean
    volume: number
    autoOverdrive: boolean
  }
}

const PROFILE_KEY = 'neon_thunder_profile_v2'

function detectDefaultQuality(): QualityTier {
  if (typeof window === 'undefined') return 'high'
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  return isMobile ? 'medium' : 'high'
}

const DEFAULT_PROFILE: PlayerProfile = {
  schemaVersion: 2,
  credits: 450,
  unlockedShips: ['neon_falcon'],
  selectedShip: 'neon_falcon',
  upgrades: { atk: 0, shd: 0, ovr: 0, mob: 0 },
  clearedChapters: [],
  bestEndlessKm: 0,
  achievements: [],
  leaderboard: [],
  settings: {
    quality: detectDefaultQuality(),
    muted: false,
    volume: 0.65,
    autoOverdrive: false,
  },
}

function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY)
    if (!raw) return structuredClone(DEFAULT_PROFILE)
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>
    return {
      ...structuredClone(DEFAULT_PROFILE),
      ...parsed,
      upgrades: { ...DEFAULT_PROFILE.upgrades, ...(parsed.upgrades ?? {}) },
      settings: { ...DEFAULT_PROFILE.settings, ...(parsed.settings ?? {}) },
    }
  } catch {
    return structuredClone(DEFAULT_PROFILE)
  }
}

function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  } catch {
    // ignore storage quota errors
  }
}

const INITIAL_HUD: HudSnapshot = {
  chapterId: 'ch1_neon_canyon',
  isEndless: false,
  distanceKm: 0,
  shield: 100,
  maxShield: 100,
  armor: 100,
  maxArmor: 100,
  weaponLevel: 1,
  wingmenCount: 0,
  overdrive: 0,
  isOverdrive: false,
  overdriveRemaining: 0,
  empCount: 1,
  rollCooldownRatio: 0,
  score: 0,
  combo: 0,
  comboTimerRatio: 0,
  creditsEarned: 0,
  grazeCount: 0,
  deflectCount: 0,
  kills: 0,
  progressRatio: 0,
  waveLabel: 'SECTOR 01 // WAVE 1',
  activeRelics: {},
  reticle: {
    nearX: 0.5,
    nearY: 0.5,
    farX: 0.5,
    farY: 0.5,
    locked: false,
    lockedLabel: '',
    lockedHpRatio: 0,
  },
  boss: {
    active: false,
    name: '巨像哨兵 · K-09',
    codeName: 'COLOSSUS SENTINEL K-09',
    phase: 1,
    totalHp: 0,
    totalMaxHp: 1,
    leftLabel: '左翼机炮',
    leftGunHp: 0,
    leftGunMaxHp: 1,
    rightLabel: '右翼导弹',
    rightPodHp: 0,
    rightPodMaxHp: 1,
    coreLabel: '中央核心',
    coreHp: 0,
    coreMaxHp: 1,
  },
  warningText: null,
  toastText: null,
  glitchNonce: 0,
  isPortrait: false,
  fps: 60,
}

interface GameStoreState {
  screen: AppScreen
  profile: PlayerProfile
  hud: HudSnapshot
  draftOptions: RelicDefinition[]
  draftRerollsLeft: number
  lastResult: RunResultSummary | null
  assetDiagnostics: AssetDiagnosticRecord[]
  assetRamBytes: number
  githubConfig: GitHubAssetConfig

  setScreen: (screen: AppScreen) => void
  updateHud: (partial: Partial<HudSnapshot>) => void
  resetHud: () => void
  openRoguelikeDraft: (options: RelicDefinition[], rerollsLeft: number) => void
  finishRun: (summary: Omit<RunResultSummary, 'achievementBonus' | 'newlyUnlockedAchievements'>) => void
  selectShip: (id: ShipId) => void
  unlockShip: (id: ShipId) => boolean
  buyUpgrade: (key: UpgradeKey) => boolean
  updateSettings: (partial: Partial<PlayerProfile['settings']>) => void
  setAssetTelemetry: (
    diagnostics: AssetDiagnosticRecord[],
    ramBytes: number,
    github: GitHubAssetConfig,
  ) => void
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'hangar',
  profile: loadProfile(),
  hud: structuredClone(INITIAL_HUD),
  draftOptions: [],
  draftRerollsLeft: 1,
  lastResult: null,
  assetDiagnostics: [],
  assetRamBytes: 0,
  githubConfig: {
    owner: 'Jasper0807',
    repo: 'cyber-thunder-3d-assets',
    branch: 'v2.0-quaternius',
    cdnTemplate: 'https://cdn.jsdelivr.net/gh/{owner}/{repo}@{branch}/{path}',
    rawFallbackTemplate: 'https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}',
  },

  setScreen: (screen) => set({ screen }),

  updateHud: (partial) =>
    set((state) => ({
      hud: { ...state.hud, ...partial },
    })),

  resetHud: () => set({ hud: structuredClone(INITIAL_HUD) }),

  openRoguelikeDraft: (options, rerollsLeft) =>
    set({
      screen: 'roguelike',
      draftOptions: options,
      draftRerollsLeft: rerollsLeft,
    }),

  finishRun: (rawSummary) => {
    const prev = get().profile
    const clearedSet = new Set<ChapterId>(prev.clearedChapters)
    if (rawSummary.victory && !rawSummary.isEndless) {
      clearedSet.add(rawSummary.chapterId)
    }
    const bestEndlessKm = rawSummary.isEndless
      ? Math.max(prev.bestEndlessKm, rawSummary.distanceKm)
      : prev.bestEndlessKm

    // Evaluate achievements
    const achSet = new Set<string>(prev.achievements)
    const newlyUnlocked: string[] = []
    let achBonus = 0
    const checkAch = (id: string, condition: boolean) => {
      if (condition && !achSet.has(id)) {
        achSet.add(id)
        newlyUnlocked.push(id)
        const def = ACHIEVEMENTS.find((a) => a.id === id)
        if (def) achBonus += def.rewardCredits
      }
    }

    checkAch('clear_ch1', clearedSet.has('ch1_neon_canyon'))
    checkAch('clear_ch2', clearedSet.has('ch2_data_highway'))
    checkAch('clear_ch3', clearedSet.has('ch3_omega_spire'))
    checkAch('graze_master', rawSummary.grazeCount >= 25)
    checkAch('deflect_ace', rawSummary.deflectCount >= 12)
    checkAch('part_breaker', rawSummary.weakpointsBroken >= 3)
    checkAch('endless_5k', bestEndlessKm >= 5.0)
    checkAch('full_hangar', prev.unlockedShips.length >= 3)

    const summary: RunResultSummary = {
      ...rawSummary,
      achievementBonus: achBonus,
      newlyUnlockedAchievements: newlyUnlocked,
    }

    const entry: LeaderboardEntry = {
      id: `${Date.now()}`,
      chapterId: summary.chapterId,
      chapterName: summary.chapterName,
      score: summary.score,
      distanceKm: summary.distanceKm,
      shipId: summary.shipId,
      rank: summary.rank,
      victory: summary.victory,
      maxCombo: summary.maxCombo,
      date: new Date().toLocaleDateString('zh-CN'),
    }
    const nextLeaderboard = [...prev.leaderboard, entry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)

    const nextProfile: PlayerProfile = {
      ...prev,
      credits: prev.credits + summary.creditsEarned + achBonus,
      clearedChapters: Array.from(clearedSet),
      bestEndlessKm,
      achievements: Array.from(achSet),
      leaderboard: nextLeaderboard,
    }
    saveProfile(nextProfile)
    set({
      profile: nextProfile,
      lastResult: summary,
      screen: 'result',
    })
  },

  selectShip: (id) => {
    const prev = get().profile
    if (!prev.unlockedShips.includes(id)) return
    const nextProfile: PlayerProfile = { ...prev, selectedShip: id }
    saveProfile(nextProfile)
    set({ profile: nextProfile })
  },

  unlockShip: (id) => {
    const prev = get().profile
    if (prev.unlockedShips.includes(id)) return true
    const ship = SHIP_MAP[id]
    if (prev.credits < ship.unlockCost) return false
    const nextUnlocked = [...prev.unlockedShips, id]
    const nextAch = new Set(prev.achievements)
    let bonus = 0
    if (nextUnlocked.length >= 3 && !nextAch.has('full_hangar')) {
      nextAch.add('full_hangar')
      bonus = 500
    }
    const nextProfile: PlayerProfile = {
      ...prev,
      credits: prev.credits - ship.unlockCost + bonus,
      unlockedShips: nextUnlocked,
      selectedShip: id,
      achievements: Array.from(nextAch),
    }
    saveProfile(nextProfile)
    set({ profile: nextProfile })
    return true
  },

  buyUpgrade: (key) => {
    const prev = get().profile
    const spec = UPGRADE_SPECS.find((u) => u.key === key)
    if (!spec) return false
    const curLevel = prev.upgrades[key] ?? 0
    if (curLevel >= spec.maxLevel) return false
    const cost = getUpgradeCost(spec, curLevel)
    if (prev.credits < cost) return false
    const nextProfile: PlayerProfile = {
      ...prev,
      credits: prev.credits - cost,
      upgrades: {
        ...prev.upgrades,
        [key]: curLevel + 1,
      },
    }
    saveProfile(nextProfile)
    set({ profile: nextProfile })
    return true
  },

  updateSettings: (partial) => {
    const prev = get().profile
    const nextProfile: PlayerProfile = {
      ...prev,
      settings: { ...prev.settings, ...partial },
    }
    saveProfile(nextProfile)
    set({ profile: nextProfile })
  },

  setAssetTelemetry: (diagnostics, ramBytes, github) =>
    set({
      assetDiagnostics: diagnostics,
      assetRamBytes: ramBytes,
      githubConfig: github,
    }),
}))
