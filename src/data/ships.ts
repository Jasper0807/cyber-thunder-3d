export type ShipId = 'neon_falcon' | 'iron_hammer' | 'ghost_wasp'

export type WeaponArchetype = 'pulse' | 'railgun' | 'swarm'

export interface ShipConfig {
  id: ShipId
  modelKey: string
  name: string
  codeName: string
  role: string
  description: string
  overdriveName: string
  overdriveDesc: string
  archetype: WeaponArchetype
  primaryColor: string
  accentColor: string
  unlockCost: number
  baseStats: {
    shield: number
    armor: number
    damage: number
    fireRate: number // shots per second
    moveSpeed: number
    rollCooldown: number
    overdriveDuration: number
  }
  ratings: {
    firepower: number // 1..5
    mobility: number // 1..5
    defense: number // 1..5
  }
}

export const SHIPS: ShipConfig[] = [
  {
    id: 'neon_falcon',
    modelKey: 'ship_neon_falcon',
    name: '霓虹隼',
    codeName: 'MK-IV FALCON',
    role: '均衡速射全能型',
    description: '前掠翼赛博拦截机，搭载高射速双联等离子脉冲炮，手感稳定流畅，适配任意肉鸽流派。',
    overdriveName: '超频光翼',
    overdriveDesc: '展开全息等离子羽翼，全宽高频脉冲洪流覆盖前方航道。',
    archetype: 'pulse',
    primaryColor: '#00f0ff',
    accentColor: '#ff1e6e',
    unlockCost: 0,
    baseStats: {
      shield: 100,
      armor: 100,
      damage: 16,
      fireRate: 8.5,
      moveSpeed: 28,
      rollCooldown: 2.8,
      overdriveDuration: 8.0,
    },
    ratings: {
      firepower: 4,
      mobility: 4,
      defense: 3,
    },
  },
  {
    id: 'iron_hammer',
    modelKey: 'ship_iron_hammer',
    name: '铁幕重锤',
    codeName: 'TITAN-09',
    role: '重甲穿透重炮型',
    description: '重型双机身工业炮艇，自带线性穿透电磁轨炮与厚重相位护盾，专克精英炮艇与 Boss 装甲。',
    overdriveName: '轨道天罚',
    overdriveDesc: '发射超高伤害贯穿电浆重炮束，瞬间撕裂护盾与弱点。',
    archetype: 'railgun',
    primaryColor: '#ffb800',
    accentColor: '#ff4400',
    unlockCost: 1500,
    baseStats: {
      shield: 140,
      armor: 135,
      damage: 34,
      fireRate: 4.8,
      moveSpeed: 23,
      rollCooldown: 3.1,
      overdriveDuration: 8.5,
    },
    ratings: {
      firepower: 5,
      mobility: 3,
      defense: 5,
    },
  },
  {
    id: 'ghost_wasp',
    modelKey: 'ship_ghost_wasp',
    name: '幽灵蜂',
    codeName: 'PHANTOM-X',
    role: '高机动追踪蜂群型',
    description: '隐身三角刃翼高速机，极速桶滚冷却并内置高频追踪微导弹槽，擅长擦弹充能与全自动锁敌。',
    overdriveName: '蜂群风暴',
    overdriveDesc: '多目标同时锁定，连续倾泻追踪霓虹微导弹风暴。',
    archetype: 'swarm',
    primaryColor: '#c04dff',
    accentColor: '#00f59b',
    unlockCost: 3500,
    baseStats: {
      shield: 85,
      armor: 90,
      damage: 14,
      fireRate: 10.2,
      moveSpeed: 33,
      rollCooldown: 2.1,
      overdriveDuration: 7.5,
    },
    ratings: {
      firepower: 4,
      mobility: 5,
      defense: 3,
    },
  },
]

export const SHIP_MAP: Record<ShipId, ShipConfig> = {
  neon_falcon: SHIPS[0],
  iron_hammer: SHIPS[1],
  ghost_wasp: SHIPS[2],
}

export type UpgradeKey = 'atk' | 'shd' | 'ovr' | 'mob'

export interface UpgradeSpec {
  key: UpgradeKey
  name: string
  shortTag: string
  desc: string
  maxLevel: number
  baseCost: number
  growthFactor: number
  perLevelText: string
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'atk',
    name: '武器超导核心',
    shortTag: 'ATK',
    desc: '提升所有战机基础武器伤害',
    maxLevel: 10,
    baseCost: 120,
    growthFactor: 1.42,
    perLevelText: '+6% 火力 / 级',
  },
  {
    key: 'shd',
    name: '相位护盾矩阵',
    shortTag: 'SHD',
    desc: '提升最大护盾与机身装甲上限',
    maxLevel: 10,
    baseCost: 110,
    growthFactor: 1.4,
    perLevelText: '+8% 生存 / 级',
  },
  {
    key: 'ovr',
    name: '超频同步电容',
    shortTag: 'OVR',
    desc: '延长暴走时长并加快超频充能',
    maxLevel: 10,
    baseCost: 140,
    growthFactor: 1.45,
    perLevelText: '+0.5s 时长 +4% 充能',
  },
  {
    key: 'mob',
    name: '矢量机动引擎',
    shortTag: 'MOB',
    desc: '缩短桶滚冷却，Lv.5/10 额外 +1 开局 EMP',
    maxLevel: 10,
    baseCost: 130,
    growthFactor: 1.42,
    perLevelText: '-4% 桶滚冷却 / 级',
  },
]

export function getUpgradeCost(spec: UpgradeSpec, currentLevel: number): number {
  return Math.round(spec.baseCost * Math.pow(spec.growthFactor, currentLevel))
}
