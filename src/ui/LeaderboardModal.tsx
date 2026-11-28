import { Trophy, X } from 'lucide-react'
import { SHIP_MAP } from '../data/ships'
import { useGameStore } from '../store/gameStore'

interface LeaderboardModalProps {
  onClose: () => void
}

export function LeaderboardModal({ onClose }: LeaderboardModalProps) {
  const entries = useGameStore((s) => s.profile.leaderboard)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="cyber-panel w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#ffb800]" />
            <h2 className="font-display text-base font-black tracking-wider text-white">
              高分战绩榜 // TOP 10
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

        <div className="max-h-[60vh] overflow-y-auto p-4">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#7f9bb8]">
              暂无出击记录 — 立即启动第 1 章创下首条赛博战绩！
            </div>
          ) : (
            <div className="space-y-2">
              {entries.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between border border-white/10 bg-[#060c1a] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-display w-6 text-sm font-black text-[#00f0ff]">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-display text-sm font-bold text-white">
                        {row.score.toLocaleString()}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#7f9bb8]">
                        {SHIP_MAP[row.shipId]?.name ?? row.shipId} · MAX {row.maxCombo}x ·{' '}
                        {row.date}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                        row.victory
                          ? 'bg-[#00f59b]/20 text-[#00f59b]'
                          : 'bg-[#ff2a54]/20 text-[#ff6688]'
                      }`}
                    >
                      {row.victory ? 'CLEAR' : 'FALL'}
                    </span>
                    <span className="font-display text-lg font-black text-[#ffb800]">
                      {row.rank}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
