import type { Landmark, Storylet, CharacterProfile, SharedContext, WorldStateDefinition, ActionEntry, ExpressionEntry, PropEntry, LocationEntry } from '../types'
import template from '../../../prototype/facade_remake/data/dinner_party_template.json'

// 浏览器项目与内置场景共用同一份叙事模板，避免条件和完成结果漂移。
export const defaultLandmarks = template.landmarks as Landmark[]
export const defaultStorylets = template.storylets as Storylet[]
export const defaultCharacters = template.characters as CharacterProfile[]
export const defaultSharedContext = template.shared_context as SharedContext
export const defaultWorldStateDefinition = template.world_state_definition as WorldStateDefinition

// ─── 默认库数据（Design 模式可编辑）───────────────────────────────────

export const defaultActionLibrary: ActionEntry[] = [
  { id: 'walk_to', label: '走到', description: '移动到目标地点', parameters: ['target_location'] },
  { id: 'pick_up', label: '拿起', description: '拾取物品', parameters: ['prop'] },
  { id: 'put_down', label: '放下', description: '放下物品', parameters: ['prop'] },
  { id: 'give', label: '递给', description: '将物品递给某人', parameters: ['prop', 'target'] },
  { id: 'gesture', label: '手势', description: '做出手势', parameters: ['gesture_type'] },
  { id: 'look_at', label: '看向', description: '注视目标', parameters: ['target'] },
  { id: 'sit_down', label: '坐下', description: '坐下', parameters: [] },
  { id: 'stand_up', label: '站起来', description: '站立', parameters: [] },
  { id: 'pour', label: '倒', description: '倒饮料', parameters: ['prop'] },
  { id: 'sigh', label: '叹气', description: '叹气', parameters: [] },
  { id: 'laugh', label: '笑', description: '笑', parameters: [] },
  { id: 'say', label: '说话', description: '说出对话内容，触发唇形动画', parameters: ['dialogue'] },
  { id: 'pause', label: '停顿', description: '停顿思考', parameters: [] },
]

export const defaultExpressionLibrary: ExpressionEntry[] = [
  { id: 'neutral', label: '中性', animation_name: 'neutral' },
  { id: 'happy', label: '开心', animation_name: 'smile' },
  { id: 'sad', label: '难过', animation_name: 'sad' },
  { id: 'angry', label: '生气', animation_name: 'angry' },
  { id: 'thinking', label: '思考', animation_name: 'thinking' },
  { id: 'embarrassed', label: '尴尬', animation_name: 'embarrassed' },
  { id: 'smirk', label: '得意', animation_name: 'smirk' },
  { id: 'confused', label: '困惑', animation_name: 'confused' },
]

export const defaultPropLibrary: PropEntry[] = [
  { id: 'wine_glass', label: '酒杯' },
  { id: 'bottle', label: '酒瓶' },
  { id: 'plate', label: '盘子' },
  { id: 'napkin', label: '餐巾' },
  { id: 'cushion', label: '靠垫' },
]

export const defaultLocationLibrary: LocationEntry[] = [
  { id: 'living_room', label: '客厅', adjacent: ['kitchen', 'dining_room', 'balcony'], props: ['cushion'] },
  { id: 'kitchen', label: '厨房', adjacent: ['living_room'], props: ['bottle', 'wine_glass'] },
  { id: 'dining_room', label: '餐厅', adjacent: ['living_room'], props: ['plate', 'napkin'] },
  { id: 'balcony', label: '阳台', adjacent: ['living_room'] },
]
