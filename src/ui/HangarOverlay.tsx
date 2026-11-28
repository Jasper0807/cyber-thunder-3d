import { useState } from 'react'
import {
  Award,
  Cpu,
  Database,
  Infinity as InfinityIcon,
  Lock,
  Maximize2,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { CHAPTERS } from '../data/chapters'
import type { ChapterId } from '../data/chapters'
import { SHIPS, UPGRADE_SPECS, getUpgradeCost } from '../data/ships'
import type { ShipId } from '../data/ships'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'
import type { QualityTier } from '../store/gameStore'

interface HangarOverlayProps {
  engine: GameEngine | null
  onOpenAssets: () => void
  onOpenLeaderboard: () => void
  onOpenAchievements: () => void
}

export function HangarOverlay({
  engine,
  onOpenAssets,
  onOpenLeaderboard,
  onOpenAchievements,
}: HangarOverlayProps) {
  const profile = useGameStore((s) => s.profile)
  const selectShip = useGameStore((s) => s.selectShip)
  const unlockShip = useGameStore((s) => s.unlockShip)
  const buyUpgrade = useGameStore((s) => s.buyUpgrade)
  const updateSettings = useGameStore((s) => s.updateSettings)
  const assetDiagnostics = useGameStore((s) => s.assetDiagnostics)
  const assetRamBytes = useGameStore((s) => s.assetRamBytes)

  const [leftTab, setLeftTab] = useState<'ships' | 'upgrades'>('ships')
  const [previewShipId, setPreviewShipId] = useState<ShipId>(profile.selectedShip)
  const [selectedChapterId, setSelectedChapterId] = useState<ChapterId>('ch1_neon_canyon')

  const previewShip = SHIPS.find((s) => s.id === previewShipId) ?? SHIPS[0]
  const isUnlocked = profile.unlockedShips.includes(previewShip.id)
  const selectedChapter = CHAPTERS.find((c) => c.id === selectedChapterId) ?? CHAPTERS[0]
  const remoteLoadedCount = assetDiagnostics.filter(
    (d) => d.source === 'remote-cdn' || d.source === 'remote-raw' || d.source === 'remote-custom',
  ).length

  const handleSelectShipCard = (id: ShipId) => {
    setPreviewShipId(id)
    if (profile.unlockedShips.includes(id)) {
      selectShip(id)
    }
    void engine?.mountShipModel(id)
  }

  const handleUnlockShip = (id: ShipId) => {
    const ok = unlockShip(id)
    if (ok) {
      void engine?.mountShipModel(id)
    }
  }

  const handleQualityChange = (tier: QualityTier) => {
    updateSettings({ quality: tier })
    engine?.applyQuality(tier)
  }

  const handleToggleMute = () => {
    const next = !profile.settings.muted
    updateSettings({ muted: next })
    engine?.audio.setMuted(next)
  }

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.()
    } else {
      void document.exitFullscreen?.()
    }
  }

  const handleLaunch = () => {
    if (!isUnlocked) {
      void engine?.mountShipModel(profile.selectedShip)
    }
    engine?.startChapter(selectedChapter.id)
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* TOP BAR */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
        <div className="cyber-panel-sm flex items-center gap-3 px-4 py-2">
          <div className="h-8 w-1.5 bg-[#00f0ff] shadow-[0_0_12px_#00f0ff]" />
          <div>
            <h1 className="font-display text-base font-black tracking-[0.16em] text-[#e8f7ff] sm:text-xl">
              霓虹雷霆<span className="ml-2 text-xs font-semibold text-[#00f0ff] sm:text-sm">NEON THUNDER</span>
            </h1>
            <p className="font-mono-tech text-[10px] tracking-widest text-[#7f9bb8]">
              CYBER APEX // 3 CHAPTERS + ENDLESS · 拖拽旋转检视战机
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="cyber-panel-sm flex items-center gap-2 px-3 py-1.5">
            <Sparkles className="h-4 w-4 text-[#ffb800]" />
            <span className="font-mono-tech text-xs text-[#7f9bb8]">CR</span>
            <span className="font-display text-sm font-bold text-[#ffb800]">
              {profile.credits.toLocaleString()}
            </span>
          </div>

          <button
            id="btn-open-github-assets"
            type="button"
            onClick={onOpenAssets}
            className="cyber-btn-ghost flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
          >
            <Database className="h-3.5 w-3.5 text-[#00f0ff]" />
            <span>GitHub 资产</span>
            <span className="font-mono-tech text-[10px] text-[#00f59b]">
              {remoteLoadedCount > 0 ? `${(assetRamBytes / 1024).toFixed(0)}KB` : '0B 本地'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAchievements}
            className="cyber-btn-ghost flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
          >
            <Award className="h-3.5 w-3.5 text-[#00f59b]" />
            <span className="hidden sm:inline">成就</span>
            <span className="font-mono-tech text-[10px] text-[#00f59b]">
              {profile.achievements.length}/8
            </span>
          </button>

          <button
            id="btn-open-leaderboard"
            type="button"
            onClick={onOpenLeaderboard}
            className="cyber-btn-ghost flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
          >
            <Trophy className="h-3.5 w-3.5 text-[#ffb800]" />
            <span className="hidden sm:inline">战绩榜</span>
          </button>

          <div className="cyber-panel-sm flex items-center gap-1 px-1.5 py-1">
            {(['low', 'medium', 'high'] as QualityTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => handleQualityChange(tier)}
                className={`cursor-pointer px-2 py-0.5 text-[11px] font-bold transition ${
                  profile.settings.quality === tier
                    ? 'bg-[#00f0ff] text-[#03101c]'
                    : 'text-[#7f9bb8] hover:text-white'
                }`}
              >
                {tier === 'low' ? '流畅' : tier === 'medium' ? '均衡' : '极致'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label="切换全屏"
            title="切换全屏"
            className="cyber-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#00f0ff]" />
          </button>

          <button
            id="btn-toggle-mute-hangar"
            type="button"
            onClick={handleToggleMute}
            aria-label="切换声音"
            className="cyber-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
          >
            {profile.settings.muted ? (
              <VolumeX className="h-4 w-4 text-[#ff2a54]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#00f0ff]" />
            )}
          </button>
        </div>
      </header>

      {/* MIDDLE AREA */}
      <div className="mt-auto flex flex-col justify-end gap-2.5 py-2 lg:my-auto lg:flex-row lg:items-center lg:justify-between">
        {/* LEFT PANEL */}
        <aside className="pointer-events-auto cyber-panel max-h-[34vh] w-full overflow-y-auto p-3 sm:max-h-none sm:max-w-[340px] sm:p-4">
          <div className="mb-3 flex gap-1.5 border-b border-white/10 pb-2">
            <button
              type="button"
              onClick={() => setLeftTab('ships')}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-1.5 text-xs font-bold tracking-wider transition ${
                leftTab === 'ships'
                  ? 'border border-[#00f0ff]/50 bg-[#00f0ff]/18 text-[#00f0ff]'
                  : 'text-[#7f9bb8] hover:text-white'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              战机机库 (3)
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('upgrades')}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-1.5 text-xs font-bold tracking-wider transition ${
                leftTab === 'upgrades'
                  ? 'border border-[#00f0ff]/50 bg-[#00f0ff]/18 text-[#00f0ff]'
                  : 'text-[#7f9bb8] hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              机库强化
            </button>
          </div>

          {leftTab === 'ships' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                {SHIPS.map((ship) => {
                  const unlocked = profile.unlockedShips.includes(ship.id)
                  const selected = previewShip.id === ship.id
                  const equipped = profile.selectedShip === ship.id
                  return (
                    <button
                      key={ship.id}
                      type="button"
                      onClick={() => handleSelectShipCard(ship.id)}
                      className={`relative cursor-pointer border p-2 text-left transition ${
                        selected
                          ? 'border-[#00f0ff] bg-[#00f0ff]/14'
                          : 'border-white/10 bg-[#080f1f]/70 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: ship.primaryColor }}
                        />
                        {!unlocked && <Lock className="h-3 w-3 text-[#ffb800]" />}
                        {equipped && (
                          <span className="font-mono-tech text-[9px] text-[#00f59b]">ON</span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-bold text-white">{ship.name}</div>
                      <div className="font-mono-tech text-[9px] text-[#7f9bb8]">
                        {ship.archetype.toUpperCase()}
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="border border-white/10 bg-[#050a16]/75 p-2.5">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-sm font-bold text-white">
                    {previewShip.name}
                    <span className="ml-1.5 font-mono-tech text-[10px] text-[#00f0ff]">
                      {previewShip.codeName}
                    </span>
                  </h2>
                  <span className="text-[11px] font-semibold text-[#ffb800]">
                    {previewShip.role}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#a8c3dc]">
                  {previewShip.description}
                </p>

                <div className="mt-2.5 space-y-1.5">
                  {[
                    { label: '火力输出', val: previewShip.ratings.firepower, color: '#ff1e6e' },
                    { label: '机动响应', val: previewShip.ratings.mobility, color: '#00f0ff' },
                    { label: '护盾装甲', val: previewShip.ratings.defense, color: '#00f59b' },
                  ].map((st) => (
                    <div key={st.label} className="flex items-center gap-2 text-[11px]">
                      <span className="w-14 text-[#7f9bb8]">{st.label}</span>
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <div
                            key={n}
                            className="h-1.5 flex-1"
                            style={{
                              backgroundColor: n <= st.val ? st.color : 'rgba(255,255,255,0.1)',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {!isUnlocked && (
                  <button
                    type="button"
                    disabled={profile.credits < previewShip.unlockCost}
                    onClick={() => handleUnlockShip(previewShip.id)}
                    className={`mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 py-1.5 text-xs font-bold transition ${
                      profile.credits >= previewShip.unlockCost
                        ? 'bg-[#ffb800] text-[#05070e] hover:brightness-110'
                        : 'cursor-not-allowed bg-white/10 text-[#7f9bb8]'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    解锁战机 ({previewShip.unlockCost} 信用点)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
              {UPGRADE_SPECS.map((spec) => {
                const lvl = profile.upgrades[spec.key] ?? 0
                const isMax = lvl >= spec.maxLevel
                const cost = getUpgradeCost(spec, lvl)
                const canAfford = profile.credits >= cost && !isMax
                return (
                  <div
                    key={spec.key}
                    className="flex items-center justify-between gap-2 border border-white/10 bg-[#050a16]/75 p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-tech text-[10px] font-bold text-[#00f0ff]">
                          {spec.shortTag}
                        </span>
                        <span className="text-xs font-bold text-white">{spec.name}</span>
                        <span className="font-mono-tech text-[10px] text-[#00f59b]">
                          Lv.{lvl}/{spec.maxLevel}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-[#7f9bb8]">{spec.perLevelText}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => buyUpgrade(spec.key)}
                      className={`shrink-0 cursor-pointer px-2.5 py-1 font-mono-tech text-[11px] font-bold transition ${
                        isMax
                          ? 'bg-[#00f59b]/15 text-[#00f59b]'
                          : canAfford
                            ? 'bg-[#00f0ff] text-[#04111d] hover:brightness-110'
                            : 'cursor-not-allowed bg-white/10 text-[#667c96]'
                      }`}
                    >
                      {isMax ? 'MAX' : `${cost} CR`}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </aside>

        {/* RIGHT PANEL: All 3 Chapters + Endless Mode */}
        <aside className="pointer-events-auto cyber-panel w-full p-3 lg:max-w-[325px] lg:p-3.5">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-display text-xs font-bold tracking-widest text-[#00f0ff]">
              航道任务选择 // SORTIE
            </span>
            <span className="font-mono-tech text-[10px] text-[#00f59b]">全章节 + 无尽已解锁</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:space-y-1.5 lg:gap-0">
            {CHAPTERS.map((ch) => {
              const active = selectedChapter.id === ch.id
              const cleared = profile.clearedChapters.includes(ch.id)
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChapterId(ch.id)}
                  className={`w-full cursor-pointer border p-2 text-left transition ${
                    active
                      ? 'border-[#00f0ff] bg-[#00f0ff]/14'
                      : 'border-white/10 bg-[#050a16]/65 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="flex items-center gap-1 font-mono-tech text-[10px] font-bold"
                      style={{ color: ch.accentColor }}
                    >
                      {ch.isEndless ? (
                        <>
                          <InfinityIcon className="h-3 w-3" /> ENDLESS
                        </>
                      ) : (
                        `CHAPTER 0${ch.index}`
                      )}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 font-mono-tech text-[9px] font-bold ${
                        cleared
                          ? 'bg-[#00f59b]/20 text-[#00f59b]'
                          : ch.isEndless
                            ? 'bg-[#ffb800]/20 text-[#ffb800]'
                            : 'bg-[#00f0ff]/15 text-[#7fefff]'
                      }`}
                    >
                      {cleared
                        ? 'CLEAR'
                        : ch.isEndless
                          ? `${profile.bestEndlessKm.toFixed(1)}km`
                          : 'READY'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-white sm:text-sm">{ch.name}</div>
                  <div className="hidden text-[11px] text-[#8ba5c2] lg:block">
                    BOSS: {ch.bossName}
                  </div>
                </button>
              )
            })}
          </div>

          <p className="mt-2 hidden text-[11px] leading-relaxed text-[#9db6cf] lg:block">
            {selectedChapter.description}
          </p>
        </aside>
      </div>

      {/* BOTTOM ACTION BAR */}
      <footer className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
        <div className="cyber-panel-sm hidden items-center gap-4 px-3.5 py-2 text-[11px] text-[#9fb8d1] md:flex">
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-[#00f0ff]" />
            <b>鼠标 / WASD / 单指拖拽</b> 飞行与瞄准
          </span>
          <span className="flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-[#ff1e6e]" />
            <b>右键 / Shift</b> 桶滚弹反 · <b>Space</b> 超频暴走 · <b>E</b> EMP清屏
          </span>
        </div>

        <button
          id="btn-launch-sortie"
          type="button"
          onClick={handleLaunch}
          className="cyber-btn-primary ml-auto flex w-full cursor-pointer items-center justify-center gap-2.5 px-7 py-3 text-sm sm:w-auto sm:text-base"
        >
          <Play className="h-5 w-5 fill-current" />
          <span className="font-display">启动突防 · {selectedChapter.name}</span>
        </button>
      </footer>
    </div>
  )
}
