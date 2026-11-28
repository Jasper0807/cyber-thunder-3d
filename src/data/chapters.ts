export type ChapterId =
  | 'ch1_neon_canyon'
  | 'ch2_data_highway'
  | 'ch3_omega_spire'
  | 'endless_overdrive'

export type BossArchetype = 'k09' | 'vx' | 'omega'

export interface ChapterMeta {
  id: ChapterId
  index: number
  themeIndex: 0 | 1 | 2
  name: string
  englishName: string
  subtitle: string
  bossArchetype: BossArchetype
  bossName: string
  bossCode: string
  playable: boolean
  isEndless: boolean
  accentColor: string
  description: string
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 'ch1_neon_canyon',
    index: 1,
    themeIndex: 0,
    name: '霓虹雨夜峡谷',
    englishName: 'NEON RAIN CANYON',
    subtitle: 'SECTOR 01 // 下城区摩天峡谷',
    bossArchetype: 'k09',
    bossName: '巨像哨兵 · K-09',
    bossCode: 'COLOSSUS SENTINEL K-09',
    playable: true,
    isEndless: false,
    accentColor: '#00f0ff',
    description:
      '高速穿梭于暴雨摩天楼群、全息广告幕墙与激光防空闸门之间，击溃重装浮空堡垒「巨像哨兵·K-09」的双翼武装与核心。',
  },
  {
    id: 'ch2_data_highway',
    index: 2,
    themeIndex: 1,
    name: '高空数据高速',
    englishName: 'SKYLINE DATA HIGHWAY',
    subtitle: 'SECTOR 02 // 磁悬浮立体高速',
    bossArchetype: 'vx',
    bossName: '幻影织网者 · VX',
    bossCode: 'PHANTOM WEAVER VX',
    playable: true,
    isEndless: false,
    accentColor: '#c04dff',
    description:
      '穿行在紫色云海与迎面呼啸的悬浮车流之间，击破光学迷彩发生器与无人机母巢，迎战高速瞬移隐形母舰「幻影织网者·VX」。',
  },
  {
    id: 'ch3_omega_spire',
    index: 3,
    themeIndex: 2,
    name: '企业核心塔',
    englishName: 'OMEGA CORE SPIRE',
    subtitle: 'SECTOR 03 // 天幕能源反应穹顶',
    bossArchetype: 'omega',
    bossName: '天幕主脑 · OMEGA',
    bossCode: 'SKYNET CORE OMEGA',
    playable: true,
    isEndless: false,
    accentColor: '#ff2a54',
    description:
      '突入猩红警报的企业总塔，突破旋转激光防空栅栏，粉碎外环护盾发生器与双臂电磁巨炮，终结三阶段核心机甲「天幕主脑·OMEGA」。',
  },
  {
    id: 'endless_overdrive',
    index: 4,
    themeIndex: 0,
    name: '无尽超频航道',
    englishName: 'ENDLESS OVERDRIVE',
    subtitle: 'INFINITE // 三大空域无缝循环',
    bossArchetype: 'k09',
    bossName: '三代 Boss 轮番强化',
    bossCode: 'DYNAMIC APEX SCALING',
    playable: true,
    isEndless: true,
    accentColor: '#ffb800',
    description:
      '每 3,000m 无缝切换赛博空域，每波必出肉鸽三选一，每 3 波迎战动态强化 Boss，向极限里程与最高分发起挑战！',
  },
]

export const CHAPTER_MAP: Record<ChapterId, ChapterMeta> = {
  ch1_neon_canyon: CHAPTERS[0],
  ch2_data_highway: CHAPTERS[1],
  ch3_omega_spire: CHAPTERS[2],
  endless_overdrive: CHAPTERS[3],
}

export interface AchievementDef {
  id: string
  title: string
  description: string
  rewardCredits: number
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'clear_ch1', title: '雨夜破晓', description: '通关第 1 章「霓虹雨夜峡谷」', rewardCredits: 300 },
  { id: 'clear_ch2', title: '高速幽灵', description: '通关第 2 章「高空数据高速」', rewardCredits: 450 },
  { id: 'clear_ch3', title: '天幕终结者', description: '击败三阶段 Boss 通关第 3 章「企业核心塔」', rewardCredits: 800 },
  { id: 'graze_master', title: '刀尖舞者', description: '单局触发擦弹（Graze）累计 25 次', rewardCredits: 350 },
  { id: 'deflect_ace', title: '棱镜弹反王', description: '单局通过 3D 桶滚成功弹反 12 发敌弹', rewardCredits: 350 },
  { id: 'part_breaker', title: '精密解体专家', description: '单局击破 3 个 Boss 弱点部位', rewardCredits: 400 },
  { id: 'endless_5k', title: '无尽行者', description: '在无尽超频模式突破 5.0 km 飞行里程', rewardCredits: 600 },
  { id: 'full_hangar', title: '赛博王牌编队', description: '在 3D 机库解锁全部 3 架赛博战机', rewardCredits: 500 },
]
