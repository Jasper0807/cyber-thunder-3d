import { Bomb, Flame, Pause, RotateCw, Shield, Volume2, VolumeX, Zap } from 'lucide-react'
import { RELIC_MAP } from '../data/relics'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'

interface CombatHUDProps {
  engine: GameEngine | null
}

export function CombatHUD({ engine }: CombatHUDProps) {
  const hud = useGameStore((s) => s.hud)
  const muted = useGameStore((s) => s.profile.settings.muted)
  const updateSettings = useGameStore((s) => s.updateSettings)

  const shieldPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100))
  const armorPct = Math.max(0, Math.min(100, (hud.armor / Math.max(1, hud.maxArmor)) * 100))
  const overdriveReady = hud.overdrive >= 100 && !hud.isOverdrive
  const rollReady = hud.rollCooldownRatio <= 0.01

  const ownedRelicEntries = Object.entries(hud.activeRelics)

  const handleToggleMute = () => {
    const next = !muted
    updateSettings({ muted: next })
    engine?.audio.setMuted(next)
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Subtle tactical scanline sheen */}
      <div className="scanline-overlay fixed inset-0" />

      {/* Shield-Break Glitch Impact Overlay */}
      {hud.glitchNonce > 0 && (
        <div key={hud.glitchNonce} className="glitch-impact pointer-events-none fixed inset-0 z-30" />
      )}

      {/* Overdrive screen edge energy frame */}
      {hud.isOverdrive && (
        <div className="overdrive-glow pointer-events-none fixed inset-0 z-10 border-2 border-[#ff1e6e]/60" />
      )}

      {/* ==================== DUAL-DEPTH HOLOGRAPHIC RETICLES ==================== */}
      {/* Near Reticle (ship nose vector) */}
      <div
        className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
        style={{
          left: `${hud.reticle.nearX * 100}%`,
          top: `${hud.reticle.nearY * 100}%`,
        }}
      >
        <div className="h-5 w-5 rotate-45 border border-[#00f0ff]/65 shadow-[0_0_8px_rgba(0,240,255,0.45)]" />
      </div>

      {/* Far Aim-Assist Reticle */}
      <div
        className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2"
        style={{
          left: `${hud.reticle.farX * 100}%`,
          top: `${hud.reticle.farY * 100}%`,
        }}
      >
        <div
          className={`relative flex h-12 w-12 items-center justify-center transition-all duration-100 ${
            hud.reticle.locked ? 'scale-110' : 'scale-100'
          }`}
        >
          {/* 4 corner tactical brackets */}
          <span
            className={`absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 ${
              hud.reticle.locked ? 'border-[#ff1e6e]' : 'border-[#00f0ff]/85'
            }`}
          />
          <span
            className={`absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 ${
              hud.reticle.locked ? 'border-[#ff1e6e]' : 'border-[#00f0ff]/85'
            }`}
          />
          <span
            className={`absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 ${
              hud.reticle.locked ? 'border-[#ff1e6e]' : 'border-[#00f0ff]/85'
            }`}
          />
          <span
            className={`absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 ${
              hud.reticle.locked ? 'border-[#ff1e6e]' : 'border-[#00f0ff]/85'
            }`}
          />
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              hud.reticle.locked
                ? 'bg-[#ff1e6e] shadow-[0_0_10px_#ff1e6e]'
                : 'bg-[#00f0ff]/80'
            }`}
          />
          {hud.reticle.locked && (
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-center">
              <div className="font-mono-tech text-[9px] font-bold tracking-wider text-[#ff1e6e]">
                LOCK // {hud.reticle.lockedLabel}
              </div>
              <div className="mx-auto mt-0.5 h-1 w-14 bg-black/70">
                <div
                  className="h-full bg-[#ff1e6e]"
                  style={{ width: `${Math.round(hud.reticle.lockedHpRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== TOP HUD ROW ==================== */}
      <div className="relative z-20 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        {/* TOP LEFT: Shield + Armor + Weapon LV + Relics */}
        <div className="cyber-panel-sm w-[178px] p-2.5 sm:w-[235px]">
          {/* Shield */}
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="flex items-center gap-1 text-[#00f0ff]">
              <Shield className="h-3 w-3" /> SHIELD
            </span>
            <span className="font-mono-tech text-[#d8f6ff]">
              {hud.shield}/{hud.maxShield}
            </span>
          </div>
          <div className="mt-1 h-2 w-full bg-[#091426]">
            <div
              className="h-full bg-gradient-to-r from-[#008cff] to-[#00f0ff] transition-all duration-100"
              style={{ width: `${shieldPct}%` }}
            />
          </div>

          {/* Armor */}
          <div className="mt-2 flex items-center justify-between text-[10px] font-bold">
            <span className="text-[#ff6b4a]">ARMOR</span>
            <span className="font-mono-tech text-[#ffd9ce]">
              {hud.armor}/{hud.maxArmor}
            </span>
          </div>
          <div className="mt-1 h-2 w-full bg-[#1a0d12]">
            <div
              className="h-full bg-gradient-to-r from-[#ff2a54] to-[#ffb800] transition-all duration-100"
              style={{ width: `${armorPct}%` }}
            />
          </div>

          {/* Weapon Level Pips + Wingmen */}
          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5">
            <div className="flex items-center gap-1">
              <span className="font-mono-tech text-[10px] font-bold text-[#ffb800]">
                WPN LV.{hud.weaponLevel}
              </span>
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <span
                    key={lv}
                    className={`h-2 w-2 ${
                      lv <= hud.weaponLevel ? 'bg-[#ffb800]' : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </div>
            <span className="font-mono-tech text-[10px] text-[#00f59b]">
              DRONE {hud.wingmenCount}/2
            </span>
          </div>

          {/* Owned Roguelike Relics */}
          {ownedRelicEntries.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {ownedRelicEntries.map(([id, stack]) => {
                const def = RELIC_MAP[id]
                if (!def) return null
                return (
                  <span
                    key={id}
                    className="border border-[#00f0ff]/35 bg-[#00f0ff]/12 px-1.5 py-0.5 font-mono-tech text-[9px] text-[#bcefff]"
                  >
                    {def.shortLabel}×{stack}
                  </span>
                )
              })}
            </div>
          )}
        </div>

        {/* TOP CENTER: Chapter Progress OR Boss Weakpoint Bar */}
        <div className="hidden max-w-[420px] flex-1 flex-col items-center sm:flex">
          {hud.boss.active ? (
            <div className="cyber-panel w-full border-[#ff2a54]/60 px-4 py-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-black tracking-wider text-[#ff2a54]">
                  {hud.boss.name}
                </span>
                <span className="font-mono-tech text-[10px] font-bold text-[#ffb800]">
                  PHASE {hud.boss.phase} // {hud.boss.totalHp} HP
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full bg-black/75">
                <div
                  className="h-full bg-gradient-to-r from-[#ff1e4d] via-[#ff5e3a] to-[#ffb800] transition-all duration-100"
                  style={{
                    width: `${Math.max(0, (hud.boss.totalHp / Math.max(1, hud.boss.totalMaxHp)) * 100)}%`,
                  }}
                />
              </div>
              {/* 3 Destructible Weakpoint Integrity Bars */}
              <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono-tech text-[9px]">
                {[
                  { name: hud.boss.leftLabel, hp: hud.boss.leftGunHp, max: hud.boss.leftGunMaxHp },
                  { name: hud.boss.coreLabel, hp: hud.boss.coreHp, max: hud.boss.coreMaxHp },
                  { name: hud.boss.rightLabel, hp: hud.boss.rightPodHp, max: hud.boss.rightPodMaxHp },
                ].map((part) => (
                  <div key={part.name}>
                    <div className="flex justify-between text-[#b8cfe6]">
                      <span>{part.name}</span>
                      <span className={part.hp <= 0 ? 'text-[#00f59b]' : 'text-[#ffb800]'}>
                        {part.hp <= 0 ? 'BROKEN' : `${Math.round((part.hp / Math.max(1, part.max)) * 100)}%`}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1 bg-white/10">
                      <div
                        className="h-full bg-[#00f0ff]"
                        style={{ width: `${Math.max(0, (part.hp / Math.max(1, part.max)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="cyber-panel-sm w-full max-w-[330px] px-3.5 py-2">
              <div className="flex items-center justify-between font-mono-tech text-[10px]">
                <span className="font-bold text-[#00f0ff]">{hud.waveLabel}</span>
                <span className="text-[#8ba6c4]">{Math.round(hud.progressRatio * 100)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-white/10">
                <div
                  className="h-full bg-[#00f0ff] transition-all duration-200"
                  style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* TOP RIGHT: Score + Combo + Controls */}
        <div className="flex items-start gap-2">
          <div className="cyber-panel-sm px-3 py-2 text-right">
            <div className="font-display text-base font-black tracking-wider text-white sm:text-xl">
              {hud.score.toLocaleString()}
            </div>
            <div className="flex items-center justify-end gap-2 font-mono-tech text-[10px]">
              <span className="text-[#ffb800]">+{hud.creditsEarned} CR</span>
              <span className="text-[#00f0ff]">GRAZE {hud.grazeCount}</span>
              <span className="hidden text-[#6f8ba8] sm:inline">{hud.fps} FPS</span>
            </div>
            {hud.combo > 1 && (
              <div className="mt-1">
                <div className="font-display text-xs font-extrabold text-[#ff1e6e]">
                  {hud.combo} COMBO
                </div>
                <div className="ml-auto mt-0.5 h-1 w-20 bg-white/15">
                  <div
                    className="h-full bg-[#ff1e6e]"
                    style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              id="btn-pause-game"
              type="button"
              onClick={() => engine?.togglePause()}
              aria-label="暂停"
              className="cyber-btn-ghost flex h-9 w-9 cursor-pointer items-center justify-center"
            >
              <Pause className="h-4 w-4 text-[#00f0ff]" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label="静音"
              className="cyber-btn-ghost flex h-9 w-9 cursor-pointer items-center justify-center"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-[#ff2a54]" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#00f0ff]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE COMPACT BOSS BAR */}
      {hud.boss.active && (
        <div className="px-3 sm:hidden">
          <div className="cyber-panel-sm border-[#ff2a54]/60 px-3 py-1.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span className="text-[#ff2a54]">{hud.boss.name}</span>
              <span className="font-mono-tech text-[#ffb800]">P{hud.boss.phase}</span>
            </div>
            <div className="mt-1 h-2 bg-black/70">
              <div
                className="h-full bg-gradient-to-r from-[#ff1e4d] to-[#ffb800]"
                style={{
                  width: `${Math.max(0, (hud.boss.totalHp / Math.max(1, hud.boss.totalMaxHp)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== WARNING & TACTICAL TOAST ==================== */}
      {hud.warningText && (
        <div className="warning-banner-pulse fixed inset-x-0 top-1/3 z-30 border-y-2 border-[#ff2a54] bg-[#24040e]/85 py-4 text-center backdrop-blur-sm">
          <div className="font-mono-tech text-xs tracking-[0.4em] text-[#ffb800]">
            CRITICAL THREAT DETECTED
          </div>
          <div className="font-display mt-1 text-xl font-black tracking-[0.18em] text-[#ff2a54] sm:text-3xl">
            {hud.warningText}
          </div>
        </div>
      )}

      {hud.toastText && !hud.warningText && (
        <div className="fixed left-1/2 top-24 z-20 -translate-x-1/2 px-3 sm:top-28">
          <div className="cyber-panel-sm border-[#00f0ff]/45 px-4 py-1.5 text-center text-xs font-bold tracking-wide text-[#e8f7ff] shadow-[0_0_20px_rgba(0,240,255,0.2)]">
            {hud.toastText}
          </div>
        </div>
      )}

      {/* ==================== BOTTOM OVERDRIVE + TACTICAL ACTION BUTTONS ==================== */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 p-3 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        {/* Overdrive Gauge */}
        <div className="cyber-panel-sm w-full max-w-[300px] px-3.5 py-2">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="flex items-center gap-1 text-[#ff1e6e]">
              <Flame className="h-3.5 w-3.5" />
              {hud.isOverdrive ? 'CYBER OVERDRIVE 暴走中' : 'CYBER OVERDRIVE'}
            </span>
            <span className="font-mono-tech text-xs text-white">
              {hud.isOverdrive ? `${hud.overdriveRemaining}s` : `${hud.overdrive}%`}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden bg-black/70">
            <div
              className={`h-full transition-all duration-100 ${
                hud.isOverdrive || overdriveReady
                  ? 'bg-gradient-to-r from-[#ff1e6e] via-[#ffb800] to-[#00f0ff]'
                  : 'bg-gradient-to-r from-[#ff1e6e] to-[#ff6b9d]'
              }`}
              style={{
                width: `${hud.isOverdrive ? 100 : hud.overdrive}%`,
              }}
            />
          </div>
        </div>

        {/* Interactive Action Triggers (PC click/hotkey & Mobile ergonomic buttons) */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          {/* Barrel Roll */}
          <button
            id="btn-skill-roll"
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation()
              engine?.triggerBarrelRoll()
            }}
            className={`relative flex h-14 w-20 cursor-pointer flex-col items-center justify-center overflow-hidden border text-xs font-bold transition active:scale-95 sm:h-15 sm:w-24 ${
              rollReady
                ? 'border-[#00f0ff] bg-[#00f0ff]/18 text-[#e8f7ff]'
                : 'border-white/15 bg-[#091122]/80 text-[#6e87a3]'
            }`}
          >
            {!rollReady && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#00f0ff]/25"
                style={{ height: `${Math.round((1 - hud.rollCooldownRatio) * 100)}%` }}
              />
            )}
            <RotateCw className="h-4 w-4 text-[#00f0ff]" />
            <span className="mt-0.5 text-[11px]">桶滚弹反</span>
            <span className="font-mono-tech text-[9px] text-[#7f9bb8]">SHIFT / 右键</span>
          </button>

          {/* Cyber Overdrive */}
          <button
            id="btn-skill-overdrive"
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation()
              engine?.triggerOverdrive()
            }}
            className={`flex h-14 w-22 cursor-pointer flex-col items-center justify-center border text-xs font-bold transition active:scale-95 sm:h-15 sm:w-26 ${
              overdriveReady
                ? 'overdrive-glow border-[#ff1e6e] bg-[#ff1e6e]/30 text-white'
                : hud.isOverdrive
                  ? 'border-[#ffb800] bg-[#ffb800]/25 text-[#ffb800]'
                  : 'border-white/15 bg-[#091122]/80 text-[#6e87a3]'
            }`}
          >
            <Zap className="h-4 w-4 text-[#ff1e6e]" />
            <span className="mt-0.5 text-[11px]">
              {hud.isOverdrive ? '暴走中' : '赛博超频'}
            </span>
            <span className="font-mono-tech text-[9px] text-[#9fb8d1]">SPACE</span>
          </button>

          {/* EMP Bomb */}
          <button
            id="btn-skill-emp"
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation()
              engine?.triggerEmp()
            }}
            className={`flex h-14 w-20 cursor-pointer flex-col items-center justify-center border text-xs font-bold transition active:scale-95 sm:h-15 sm:w-24 ${
              hud.empCount > 0
                ? 'border-[#ffb800] bg-[#ffb800]/18 text-[#fff0c4]'
                : 'border-white/15 bg-[#091122]/80 text-[#6e87a3]'
            }`}
          >
            <Bomb className="h-4 w-4 text-[#ffb800]" />
            <span className="mt-0.5 text-[11px]">EMP ×{hud.empCount}</span>
            <span className="font-mono-tech text-[9px] text-[#9fb8d1]">KEY E</span>
          </button>
        </div>
      </div>
    </div>
  )
}
