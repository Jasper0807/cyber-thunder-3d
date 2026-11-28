import { Home, Play, RotateCcw } from 'lucide-react'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'
import type { QualityTier } from '../store/gameStore'

interface PauseModalProps {
  engine: GameEngine | null
}

export function PauseModal({ engine }: PauseModalProps) {
  const settings = useGameStore((s) => s.profile.settings)
  const updateSettings = useGameStore((s) => s.updateSettings)

  const handleQuality = (tier: QualityTier) => {
    updateSettings({ quality: tier })
    engine?.applyQuality(tier)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/78 p-4 backdrop-blur-md">
      <div className="cyber-panel w-full max-w-sm p-6">
        <div className="font-mono-tech text-[10px] tracking-[0.35em] text-[#00f0ff]">
          SYSTEM PAUSED
        </div>
        <h2 className="font-display mt-1 text-2xl font-black text-white">战斗暂停</h2>

        <div className="mt-4 space-y-3 border-y border-white/10 py-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#9fb8d1]">渲染画质档位</span>
            <div className="flex gap-1">
              {(['low', 'medium', 'high'] as QualityTier[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleQuality(t)}
                  className={`cursor-pointer px-2.5 py-1 font-bold ${
                    settings.quality === t
                      ? 'bg-[#00f0ff] text-[#03101c]'
                      : 'bg-white/10 text-[#9fb8d1]'
                  }`}
                >
                  {t === 'low' ? '流畅' : t === 'medium' ? '均衡' : '极致'}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-[#9fb8d1]">能量满 100% 自动触发赛博超频</span>
            <input
              type="checkbox"
              checked={settings.autoOverdrive}
              onChange={(e) => updateSettings({ autoOverdrive: e.target.checked })}
              className="h-4 w-4 accent-[#00f0ff]"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => engine?.togglePause()}
            className="cyber-btn-primary flex cursor-pointer items-center justify-center gap-2 py-2.5 text-sm"
          >
            <Play className="h-4 w-4 fill-current" />
            继续突防
          </button>
          <button
            type="button"
            onClick={() => engine?.restartCurrentChapter()}
            className="cyber-btn-ghost flex cursor-pointer items-center justify-center gap-2 py-2.5 text-xs font-bold"
          >
            <RotateCcw className="h-4 w-4 text-[#ffb800]" />
            重新开始本关
          </button>
          <button
            type="button"
            onClick={() => engine?.returnToHangar()}
            className="cyber-btn-ghost flex cursor-pointer items-center justify-center gap-2 py-2.5 text-xs font-bold text-[#ff8aa8]"
          >
            <Home className="h-4 w-4 text-[#ff2a54]" />
            撤回 3D 机库
          </button>
        </div>
      </div>
    </div>
  )
}
