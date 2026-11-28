import { Award, Home, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import { ACHIEVEMENTS } from '../data/chapters'
import { SHIP_MAP } from '../data/ships'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'

interface ResultScreenProps {
  engine: GameEngine | null
}

export function ResultScreen({ engine }: ResultScreenProps) {
  const result = useGameStore((s) => s.lastResult)
  if (!result) return null

  const ship = SHIP_MAP[result.shipId]
  const rankColors: Record<typeof result.rank, string> = {
    S: 'text-[#ffb800] drop-shadow-[0_0_24px_rgba(255,184,0,0.75)]',
    A: 'text-[#00f0ff] drop-shadow-[0_0_20px_rgba(0,240,255,0.65)]',
    B: 'text-[#00f59b]',
    C: 'text-[#a5bdd4]',
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/84 p-4 backdrop-blur-md">
      <div className="cyber-panel w-full max-w-xl p-6">
        <div className="flex items-start justify-between border-b border-white/10 pb-4">
          <div>
            <div
              className={`font-mono-tech text-xs font-bold tracking-[0.3em] ${
                result.victory ? 'text-[#00f59b]' : 'text-[#ff2a54]'
              }`}
            >
              {result.victory
                ? 'MISSION ACCOMPLISHED // 突防成功'
                : result.isEndless
                  ? 'ENDLESS RUN COMPLETED // 无尽记录结算'
                  : 'HULL DESTROYED // 战机损毁'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-black text-white sm:text-3xl">
              {result.chapterName}
            </h2>
            <p className="mt-1 font-mono-tech text-xs text-[#8ba5c4]">
              出击战机：{ship.name} ({ship.codeName}) · 飞行里程 {result.distanceKm.toFixed(2)} km
            </p>
          </div>

          <div className="text-center">
            <div className="font-mono-tech text-[10px] text-[#7f9bb8]">RANK</div>
            <div className={`font-display text-5xl font-black ${rankColors[result.rank]}`}>
              {result.rank}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="border border-[#00f0ff]/30 bg-[#050b18] p-3">
            <div className="flex items-center gap-1.5 text-xs text-[#7f9bb8]">
              <Trophy className="h-3.5 w-3.5 text-[#00f0ff]" /> 最终战绩得分
            </div>
            <div className="font-display mt-1 text-2xl font-black text-white">
              {result.score.toLocaleString()}
            </div>
          </div>
          <div className="border border-[#ffb800]/35 bg-[#120d05] p-3">
            <div className="flex items-center gap-1.5 text-xs text-[#d6be89]">
              <Sparkles className="h-3.5 w-3.5 text-[#ffb800]" /> 获得赛博信用点
            </div>
            <div className="font-display mt-1 text-2xl font-black text-[#ffb800]">
              +{(result.creditsEarned + result.achievementBonus).toLocaleString()} CR
            </div>
          </div>
        </div>

        {result.newlyUnlockedAchievements.length > 0 && (
          <div className="mt-3 border border-[#00f59b]/45 bg-[#00f59b]/10 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[#00f59b]">
              <Award className="h-4 w-4" />
              新解锁成就勋章（额外奖励 +{result.achievementBonus} CR）
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {result.newlyUnlockedAchievements.map((id) => {
                const def = ACHIEVEMENTS.find((a) => a.id === id)
                return def ? (
                  <span
                    key={id}
                    className="bg-[#00f59b]/20 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#d5ffef]"
                  >
                    ★ {def.title}
                  </span>
                ) : null
              })}
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2 text-center font-mono-tech text-xs">
          {[
            { label: '击毁敌机', val: result.kills },
            { label: '最高连击', val: `${result.maxCombo}x` },
            { label: '擦弹 Graze', val: result.grazeCount },
            { label: '桶滚弹反', val: result.deflectCount },
            { label: 'Boss 部位破坏', val: result.weakpointsBroken },
            { label: '装配插件', val: result.relicCount },
          ].map((stat) => (
            <div key={stat.label} className="border border-white/10 bg-[#070e1e]/80 py-2">
              <div className="text-[10px] text-[#7f9bb8]">{stat.label}</div>
              <div className="mt-0.5 text-sm font-bold text-[#e8f7ff]">{stat.val}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => engine?.returnToHangar()}
            className="cyber-btn-ghost flex flex-1 cursor-pointer items-center justify-center gap-2 py-3 text-sm font-bold"
          >
            <Home className="h-4 w-4 text-[#00f0ff]" />
            返回 3D 机库强化
          </button>
          <button
            type="button"
            onClick={() => engine?.restartCurrentChapter()}
            className="cyber-btn-primary flex flex-1 cursor-pointer items-center justify-center gap-2 py-3 text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            再次出击
          </button>
        </div>
      </div>
    </div>
  )
}
