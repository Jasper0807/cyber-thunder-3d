import { useEffect, useRef, useState } from 'react'
import { GameEngine } from './engine/GameEngine'
import { useGameStore } from './store/gameStore'
import { AchievementsModal } from './ui/AchievementsModal'
import { AssetPipelineModal } from './ui/AssetPipelineModal'
import { CombatHUD } from './ui/CombatHUD'
import { HangarOverlay } from './ui/HangarOverlay'
import { LeaderboardModal } from './ui/LeaderboardModal'
import { PauseModal } from './ui/PauseModal'
import { ResultScreen } from './ui/ResultScreen'
import { RoguelikeModal } from './ui/RoguelikeModal'

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const [engine, setEngine] = useState<GameEngine | null>(null)
  const [showAssetsModal, setShowAssetsModal] = useState(false)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const [showAchievements, setShowAchievements] = useState(false)

  const screen = useGameStore((s) => s.screen)

  useEffect(() => {
    const host = canvasHostRef.current
    if (!host) return
    const instance = new GameEngine(host)
    setEngine(instance)
    return () => {
      instance.dispose()
      setEngine(null)
    }
  }, [])

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#05070e]">
      <div ref={canvasHostRef} id="cyber-thunder-canvas-host" className="fixed inset-0 z-0" />

      {screen === 'hangar' && (
        <HangarOverlay
          engine={engine}
          onOpenAssets={() => setShowAssetsModal(true)}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onOpenAchievements={() => setShowAchievements(true)}
        />
      )}

      {(screen === 'playing' || screen === 'paused' || screen === 'roguelike') && (
        <CombatHUD engine={engine} />
      )}

      {screen === 'roguelike' && <RoguelikeModal engine={engine} />}
      {screen === 'paused' && <PauseModal engine={engine} />}
      {screen === 'result' && <ResultScreen engine={engine} />}

      {showAssetsModal && (
        <AssetPipelineModal engine={engine} onClose={() => setShowAssetsModal(false)} />
      )}
      {showLeaderboard && <LeaderboardModal onClose={() => setShowLeaderboard(false)} />}
      {showAchievements && <AchievementsModal onClose={() => setShowAchievements(false)} />}
    </main>
  )
}

export default App
