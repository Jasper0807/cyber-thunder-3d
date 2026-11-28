import { useState } from 'react'
import { CheckCircle2, Cloud, Cpu, ExternalLink, RefreshCw, X } from 'lucide-react'
import { SHIP_MAP } from '../data/ships'
import type { GameEngine } from '../engine/GameEngine'
import { useGameStore } from '../store/gameStore'

interface AssetPipelineModalProps {
  engine: GameEngine | null
  onClose: () => void
}

export function AssetPipelineModal({ engine, onClose }: AssetPipelineModalProps) {
  const diagnostics = useGameStore((s) => s.assetDiagnostics)
  const ramBytes = useGameStore((s) => s.assetRamBytes)
  const githubConfig = useGameStore((s) => s.githubConfig)
  const selectedShip = useGameStore((s) => s.profile.selectedShip)

  const [owner, setOwner] = useState(githubConfig.owner)
  const [repo, setRepo] = useState(githubConfig.repo)
  const [branch, setBranch] = useState(githubConfig.branch)
  const [customGlbUrl, setCustomGlbUrl] = useState('')
  const [testing, setTesting] = useState(false)
  const [testNotice, setTestNotice] = useState<string | null>(null)

  const activeShipModelKey = SHIP_MAP[selectedShip].modelKey

  const handleReloadRepo = async () => {
    if (!engine) return
    setTesting(true)
    setTestNotice(null)
    await engine.reloadGitHubConfig(owner, repo, branch)
    setTesting(false)
    setTestNotice(`已切换远程资产源至 github.com/${owner}/${repo}@${branch} 并重新拉取`)
  }

  const handleTestCustomGlb = async () => {
    if (!engine || !customGlbUrl.trim()) return
    setTesting(true)
    setTestNotice(null)
    const ok = await engine.testCustomModel(activeShipModelKey, customGlbUrl.trim())
    setTesting(false)
    setTestNotice(
      ok
        ? `热替换成功！已将远程 GLB 渲染到 3D 机库（零本地缓存）`
        : `拉取或解析失败（请检查链接支持 CORS 且为有效 .glb），已自动回退程序化赛博模型`,
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-6">
      <div className="cyber-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-[#00f0ff]" />
            <div>
              <h2 className="font-display text-sm font-black tracking-wider text-white sm:text-base">
                GITHUB 远程资产管线 // ZERO LOCAL STORAGE
              </h2>
              <p className="font-mono-tech text-[10px] text-[#7f9bb8]">
                jsDelivr CDN 主通道 + GitHub Raw 备用 · fetch(no-store) 纯运行内存加载
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭面板"
            className="cyber-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Zero Local Storage Verification Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#00f59b]/35 bg-[#00f59b]/10 px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#00f59b]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>零本地资产存储策略已启用（不写入 IndexedDB / CacheStorage / 本地磁盘）</span>
            </div>
            <div className="font-mono-tech text-[11px] text-[#d5ffef]">
              本地资产占用: <b>0 B</b> · 易失内存占用:{' '}
              <b>{(ramBytes / 1024).toFixed(1)} KB</b>
            </div>
          </div>

          {/* GitHub Repository Config */}
          <div className="border border-white/10 bg-[#050a16]/75 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#00f0ff]">GitHub 公开资产仓库坐标</span>
              <a
                href={`https://github.com/${owner}/${repo}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 font-mono-tech text-[10px] text-[#8ba5c4] hover:text-[#00f0ff]"
              >
                github.com/{owner}/{repo} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="GitHub Owner"
                className="border border-white/15 bg-[#081022] px-2.5 py-1.5 font-mono-tech text-xs text-white outline-none focus:border-[#00f0ff]"
              />
              <input
                type="text"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                placeholder="Assets Repo"
                className="border border-white/15 bg-[#081022] px-2.5 py-1.5 font-mono-tech text-xs text-white outline-none focus:border-[#00f0ff]"
              />
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="Branch (main)"
                className="border border-white/15 bg-[#081022] px-2.5 py-1.5 font-mono-tech text-xs text-white outline-none focus:border-[#00f0ff]"
              />
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleReloadRepo()}
                className="cyber-btn-primary flex cursor-pointer items-center justify-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                应用重载
              </button>
            </div>
          </div>

          {/* Direct GLB Hot-Swap Tester */}
          <div className="border border-white/10 bg-[#050a16]/75 p-3.5">
            <div className="mb-1.5 text-xs font-bold text-[#ffb800]">
              单槽位远程 GLB 实时热替换测试（目标：{activeShipModelKey}）
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={customGlbUrl}
                onChange={(e) => setCustomGlbUrl(e.target.value)}
                placeholder="粘贴任意公开 GitHub Raw / jsDelivr .glb 模型 URL 立即在 3D 机库预览..."
                className="flex-1 border border-white/15 bg-[#081022] px-3 py-1.5 font-mono-tech text-xs text-white outline-none focus:border-[#ffb800]"
              />
              <button
                type="button"
                disabled={testing || !customGlbUrl.trim()}
                onClick={() => void handleTestCustomGlb()}
                className="cyber-btn-ghost cursor-pointer px-4 py-1.5 text-xs font-bold text-[#ffb800] disabled:opacity-45"
              >
                流式加载预览
              </button>
            </div>
            {testNotice && (
              <p className="mt-2 font-mono-tech text-[11px] text-[#00f0ff]">{testNotice}</p>
            )}
          </div>

          {/* Manifest Asset Table */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#cfe6fa]">
              <Cpu className="h-3.5 w-3.5 text-[#00f0ff]" />
              资产清单状态（{diagnostics.length} 项）
            </div>
            <div className="overflow-x-auto border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#091224] font-mono-tech text-[10px] text-[#7f9bb8]">
                  <tr>
                    <th className="px-3 py-2">资产键 / 名称</th>
                    <th className="px-3 py-2">GitHub 相对路径</th>
                    <th className="px-3 py-2">当前来源</th>
                    <th className="px-3 py-2 text-right">内存</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-[#050a16]/65">
                  {diagnostics.map((item) => {
                    const isRemote =
                      item.source === 'remote-cdn' ||
                      item.source === 'remote-raw' ||
                      item.source === 'remote-custom'
                    return (
                      <tr key={item.key}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-white">{item.label}</div>
                          <div className="font-mono-tech text-[10px] text-[#6d89a6]">{item.key}</div>
                        </td>
                        <td className="px-3 py-2 font-mono-tech text-[10px] text-[#9fb8d1]">
                          {item.remotePath ?? '—'}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                              isRemote
                                ? 'bg-[#00f59b]/20 text-[#00f59b]'
                                : item.source === 'loading'
                                  ? 'bg-[#ffb800]/20 text-[#ffb800]'
                                  : 'bg-[#00f0ff]/15 text-[#7fefff]'
                            }`}
                          >
                            {isRemote
                              ? 'GITHUB STREAM'
                              : item.source === 'loading'
                                ? 'LOADING...'
                                : item.source === 'idle'
                                  ? 'LAZY IDLE'
                                  : 'PROCEDURAL兜底'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tech text-[10px] text-[#b4cce3]">
                          {item.ramBytes > 0 ? `${(item.ramBytes / 1024).toFixed(1)} KB` : '0 B'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
