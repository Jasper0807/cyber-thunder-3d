import { RefreshCw, Sparkles } from 'lucide-react'
import type { RelicRarity } from '../data/relics'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'

interface RoguelikeModalProps {
  engine: GameEngine | null
}

const RARITY_STYLES: Record<
  RelicRarity,
  { badge: string; border: string; label: string; glow: string }
> = {
  common: {
    badge: 'bg-[#00f0ff]/20 text-[#00f0ff]',
    border: 'border-[#00f0ff]/45 hover:border-[#00f0ff]',
    label: '标准插件',
    glow: 'hover:shadow-[0_0_26px_rgba(0,240,255,0.28)]',
  },
  rare: {
    badge: 'bg-[#ff1e6e]/20 text-[#ff6ea3]',
    border: 'border-[#ff1e6e]/50 hover:border-[#ff1e6e]',
    label: '稀有义体',
    glow: 'hover:shadow-[0_0_26px_rgba(255,30,110,0.3)]',
  },
  legendary: {
    badge: 'bg-[#ffb800]/25 text-[#ffb800]',
    border: 'border-[#ffb800]/65 hover:border-[#ffb800]',
    label: '传说协议',
    glow: 'hover:shadow-[0_0_30px_rgba(255,184,0,0.38)]',
  },
}

export function RoguelikeModal({ engine }: RoguelikeModalProps) {
  const options = useGameStore((s) => s.draftOptions)
  const rerollsLeft = useGameStore((s) => s.draftRerollsLeft)
  const owned = useGameStore((s) => s.hud.activeRelics)

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/78 p-4 backdrop-blur-md">
      <div className="w-full max-w-4xl">
        <div className="mb-5 text-center">
          <div className="font-mono-tech text-xs tracking-[0.35em] text-[#00f0ff]">
            NEURAL LINK UPGRADE // WAVE CLEARED
          </div>
          <h2 className="font-display mt-1 text-2xl font-black tracking-wider text-white sm:text-3xl">
            选择一项赛博插件强化构筑
          </h2>
          <p className="mt-1 text-xs text-[#8ba5c4]">
            波次敌群已肃清 — 实时接入义体模块并继续突防
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {options.map((relic) => {
            const st = RARITY_STYLES[relic.rarity]
            const currentStack = owned[relic.id] ?? 0
            return (
              <button
                key={relic.id}
                type="button"
                onClick={() => engine?.selectRelic(relic.id)}
                className={`cyber-panel flex cursor-pointer flex-col justify-between p-4 text-left transition duration-150 hover:-translate-y-1 ${st.border} ${st.glow}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 text-[10px] font-bold ${st.badge}`}>
                      {st.label}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#9fb8d1]">
                      Lv.{currentStack + 1}/{relic.maxStack}
                    </span>
                  </div>

                  <h3 className="font-display mt-3 text-lg font-bold text-white">
                    {relic.name}
                  </h3>
                  <div className="font-mono-tech text-[10px] tracking-widest text-[#7f9bb8]">
                    {relic.englishName}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#d1e5f7]">
                    {relic.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px]">
                  <span className="flex items-center gap-1 text-[#00f59b]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {relic.synergyHint}
                  </span>
                  <span className="font-display text-xs font-bold text-[#00f0ff]">安装 →</span>
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-5 flex justify-center">
          <button
            type="button"
            disabled={rerollsLeft <= 0}
            onClick={() => engine?.rerollRelicDraft()}
            className={`cyber-btn-ghost flex cursor-pointer items-center gap-2 px-4 py-2 text-xs font-bold ${
              rerollsLeft <= 0 ? 'cursor-not-allowed opacity-40' : ''
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#00f0ff]" />
            刷新赛博插件池（剩余 {rerollsLeft} 次）
          </button>
        </div>
      </div>
    </div>
  )
}
