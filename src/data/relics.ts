export type RelicCategory = 'weapon' | 'subweapon' | 'mobility' | 'survival'
export type RelicRarity = 'common' | 'rare' | 'legendary'

export interface RelicDefinition {
  id: string
  name: string
  englishName: string
  category: RelicCategory
  rarity: RelicRarity
  maxStack: number
  shortLabel: string
  description: string
  synergyHint: string
}

export const RELICS: RelicDefinition[] = [
  {
    id: 'piercing_rail',
    name: '穿透电磁轨炮',
    englishName: 'PIERCING RAIL',
    category: 'weapon',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '穿透',
    description: '主炮弹道获得穿透效果，可贯穿直线上的多个敌机与护盾，伤害 +18%。',
    synergyHint: '电弧穿透流',
  },
  {
    id: 'chain_lightning',
    name: '链式高压电弧',
    englishName: 'CHAIN ARC',
    category: 'weapon',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '电弧',
    description: '命中敌机有 40% 概率激发赛博高压闪电链，向周围 3 个目标跳跃造成溅射伤害。',
    synergyHint: '电弧穿透流',
  },
  {
    id: 'prism_split',
    name: '分裂棱镜弹头',
    englishName: 'PRISM SPLIT',
    category: 'weapon',
    rarity: 'common',
    maxStack: 3,
    shortLabel: '分裂',
    description: '主炮命中目标时向左右两侧分裂出 2 枚高爆次级脉冲弹。',
    synergyHint: '宽幅清屏流',
  },
  {
    id: 'overclock_rof',
    name: '过载射速芯片',
    englishName: 'OVERCLOCK ROF',
    category: 'weapon',
    rarity: 'common',
    maxStack: 3,
    shortLabel: '射速',
    description: '主炮射速 +22%，弹道飞行速度 +20%，火力倾泻更凶猛。',
    synergyHint: '通用火力核心',
  },
  {
    id: 'swarm_missiles',
    name: '蜂群追踪导弹舱',
    englishName: 'SWARM PODS',
    category: 'subweapon',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '蜂群',
    description: '每 2.0 秒自动锁定前方至多 4 个目标并齐射高追踪霓虹微导弹。',
    synergyHint: '无人蜂群流',
  },
  {
    id: 'focused_beam',
    name: '蓄力聚能轨道炮',
    englishName: 'HYPER RAIL BEAM',
    category: 'subweapon',
    rarity: 'legendary',
    maxStack: 2,
    shortLabel: '聚能炮',
    description: '每 3.6 秒沿主准星发射一道瞬发贯穿超高能激光束，对直线敌机与 Boss 弱点造成巨额爆发伤害。',
    synergyHint: '电弧穿透流',
  },
  {
    id: 'point_defense',
    name: '拦截激光僚机',
    englishName: 'POINT DEFENSE',
    category: 'subweapon',
    rarity: 'rare',
    maxStack: 2,
    shortLabel: '拦截',
    description: '立即补发 1 架僚机（上限 2），僚机周期性发射近防激光自动击毁逼近机身的敌方导弹与弹幕。',
    synergyHint: '无人蜂群流',
  },
  {
    id: 'laser_wingman',
    name: '双倍僚机矩阵',
    englishName: 'DRONE MATRIX',
    category: 'subweapon',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '僚机',
    description: '立即补发 1 架 3D 伴飞僚机（上限 2），僚机攻击频率与火力 +45%。',
    synergyHint: '无人蜂群流',
  },
  {
    id: 'quantum_dilation',
    name: '量子时停矩阵',
    englishName: 'QUANTUM SLOW',
    category: 'mobility',
    rarity: 'legendary',
    maxStack: 2,
    shortLabel: '时停',
    description: '触发桶滚或破盾瞬间启动 1.6 秒局部时间膨胀，敌弹与敌机减速 60%。',
    synergyHint: '永动超频流',
  },
  {
    id: 'graze_overdrive',
    name: '擦弹超频引擎',
    englishName: 'GRAZE CORE',
    category: 'mobility',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '擦弹',
    description: '擦弹感知半径 +35%，每次擦弹回复 4% 护盾并获得双倍赛博超频充能。',
    synergyHint: '永动超频流',
  },
  {
    id: 'reflect_prism',
    name: '反射棱镜力场',
    englishName: 'REFLECT FIELD',
    category: 'mobility',
    rarity: 'rare',
    maxStack: 2,
    shortLabel: '弹反',
    description: '3D 桶滚弹反的敌方弹幕伤害提升至 300%，并自动追踪附近敌机或 Boss 弱点。',
    synergyHint: '永动超频流',
  },
  {
    id: 'vector_thruster',
    name: '矢量推进器',
    englishName: 'VECTOR BOOST',
    category: 'mobility',
    rarity: 'common',
    maxStack: 3,
    shortLabel: '机动',
    description: '桶滚冷却 -24%，战机横纵闪避机动响应提升 +15%。',
    synergyHint: '高机动走位',
  },
  {
    id: 'nano_armor',
    name: '纳米装甲再生',
    englishName: 'NANO REPAIR',
    category: 'survival',
    rarity: 'rare',
    maxStack: 3,
    shortLabel: '再生',
    description: '立即修复 40% 机身装甲，且最大装甲上限 +25%。',
    synergyHint: '重甲续航',
  },
  {
    id: 'shield_capacitor',
    name: '应急护盾电容',
    englishName: 'SHIELD CAP',
    category: 'survival',
    rarity: 'common',
    maxStack: 3,
    shortLabel: '护盾',
    description: '最大能量护盾 +35% 并立即充满，脱战回充启动时间大幅缩短。',
    synergyHint: '容错续航',
  },
  {
    id: 'emp_overload',
    name: 'EMP 连锁过载',
    englishName: 'EMP OVERLOAD',
    category: 'survival',
    rarity: 'legendary',
    maxStack: 2,
    shortLabel: 'EMP+',
    description: '立即获得 +1 枚 EMP 核爆弹；释放 EMP 清除弹幕时每颗子弹返还 3% 超频能量。',
    synergyHint: '核爆清屏流',
  },
  {
    id: 'bounty_hacker',
    name: '赏金黑客协议',
    englishName: 'BOUNTY HACK',
    category: 'survival',
    rarity: 'common',
    maxStack: 2,
    shortLabel: '赏金',
    description: '击杀掉落信用点 +45%，并立即将当前主炮火力等级 +1。',
    synergyHint: '经济速成',
  },
]

export const RELIC_MAP: Record<string, RelicDefinition> = Object.fromEntries(
  RELICS.map((r) => [r.id, r]),
)

export function drawRelicDraft(
  ownedStacks: Record<string, number>,
  count = 3,
): RelicDefinition[] {
  const pool = RELICS.filter((r) => (ownedStacks[r.id] ?? 0) < r.maxStack)
  const weighted: RelicDefinition[] = []
  for (const r of pool) {
    const w = r.rarity === 'common' ? 5 : r.rarity === 'rare' ? 3 : 2
    for (let i = 0; i < w; i++) weighted.push(r)
  }

  const picked: RelicDefinition[] = []
  const usedIds = new Set<string>()
  let guard = 0
  while (picked.length < count && usedIds.size < pool.length && guard < 160) {
    guard++
    const candidate = weighted[Math.floor(Math.random() * weighted.length)]
    if (candidate && !usedIds.has(candidate.id)) {
      usedIds.add(candidate.id)
      picked.push(candidate)
    }
  }
  return picked
}
