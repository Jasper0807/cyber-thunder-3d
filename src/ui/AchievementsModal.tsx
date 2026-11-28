import { Award, CheckCircle2, Lock, Sparkles, X } from 'lucide-react'
import { ACHIEVEMENTS } from '../data/chapters'
import { useGameStore } from '../store/gameStore'

interface AchievementsModalProps {
  onClose: () => void
}

export function AchievementsModal({ onClose }: AchievementsModalProps) {
  const unlocked = useGameStore((s) => s.profile.achievements)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="cyber-panel w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#00f59b]" />
            <h2 className="font-display text-base font-black tracking-wider text-white">
              赛博勋章成就 // ACHIEVEMENTS ({unlocked.length}/{ACHIEVEMENTS.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="cyber-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[65vh] grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2">
          {ACHIEVEMENTS.map((ach) => {
            const done = unlocked.includes(ach.id)
            return (
              <div
                key={ach.id}
                className={`border p-3 transition ${
                  done
                    ? 'border-[#00f59b]/55 bg-[#00f59b]/10'
                    : 'border-white/10 bg-[#060c1a]/75 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00f59b]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#6e87a3]" />
                    )}
                    <span className="font-display text-sm font-bold text-white">{ach.title}</span>
                  </div>
                  <span className="flex items-center gap-0.5 font-mono-tech text-[10px] font-bold text-[#ffb800]">
                    <Sparkles className="h-3 w-3" />+{ach.rewardCredits}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#9cb6d1]">{ach.description}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
