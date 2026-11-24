import { useState, useEffect } from 'react'
import type { Landmark, LandmarkTransition, Condition } from '../../types'
import { inputStyle, selectStyle, addBtnStyle, removeBtnStyle } from './Inspector'
import { StateKey, RuleValue } from '../shared/StoryRuleFields'

const EDGE_COLORS = {
  condition: '#00AA00',
  count: '#FF8000',
  fallback: '#FF0000',
  turnlimit: '#0000FF',
}

export default function TransitionsTab({
  landmark,
  onUpdate,
  landmarks,
}: {
  landmark: Landmark
  onUpdate: (id: string, patch: Partial<Landmark>) => void
  landmarks: Landmark[]
}) {
  const [transitions, setTransitions] = useState<LandmarkTransition[]>(landmark.transitions)

  // 同步外部变化（切换节点 / 撤销重做 / 导入等）
  useEffect(() => { setTransitions(landmark.transitions) }, [landmark.id, landmark.transitions])

  const save = (newTransitions: LandmarkTransition[]) => {
    setTransitions(newTransitions)
    onUpdate(landmark.id, { transitions: newTransitions })
  }

  const addTransition = () => save([
    ...transitions,
    { target_id: '', conditions: [], label: '' },
  ])

  const updateTransition = (i: number, patch: Partial<LandmarkTransition>) => {
    save(transitions.map((t, idx) => idx === i ? { ...t, ...patch } : t))
  }

  const removeTransition = (i: number) => save(transitions.filter((_, idx) => idx !== i))

  const getEdgeType = (_t: LandmarkTransition) => 'condition' as const

  const otherLandmarks = landmarks.filter((l) => l.id !== landmark.id)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ color: '#444', fontSize: '11px', fontFamily: '"MS Sans Serif", sans-serif' }}>
        按从上到下的顺序检查，满足全部条件后进入下一阶段。
      </div>

      {transitions.map((t, i) => {
        const type = getEdgeType(t)
        const color = EDGE_COLORS[type]
        return (
          <div key={i} className="bevel-out" style={{
            background: '#C0C0C0',
            padding: '10px',
          }}>
            {/* 头部：标签 + 目标 + 删除 */}
            <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', alignItems: 'center' }}>
              <span className="bevel-out" style={{
                background: '#d0d0ff', color, fontSize: '10px',
                padding: '1px 5px', fontWeight: 600,
                flexShrink: 0,
              }}>
                满足条件时
              </span>
              <input
                value={t.label}
                onChange={(e) => updateTransition(i, { label: e.target.value })}
                style={{ ...inputStyle, flex: 1, fontSize: '11px' }}
                placeholder="标签（可选）"
              />
              <button onClick={() => removeTransition(i)} style={removeBtnStyle}>×</button>
            </div>

            {/* 接下来去哪里？ */}
            <div style={{ marginBottom: '8px' }}>
              <div style={{ color: '#444', fontSize: '11px', marginBottom: '3px' }}>接下来去哪里？</div>
              <select
                value={t.target_id}
                onChange={(e) => updateTransition(i, { target_id: e.target.value })}
                style={{ ...selectStyle, width: '100%' }}
              >
                <option value="">-- 选择目标 --</option>
                {otherLandmarks.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.is_ending ? '🏁 ' : ''}{l.title}
                  </option>
                ))}
              </select>
            </div>

            <ConditionListEditor
              conditions={t.conditions}
              onChange={(conds) => updateTransition(i, { conditions: conds })}
            />

          </div>
        )
      })}

      <button onClick={addTransition} style={addBtnStyle}>+ 新增出边</button>
    </div>
  )
}

function ConditionListEditor({
  conditions,
  onChange,
}: {
  conditions: Condition[]
  onChange: (c: Condition[]) => void
}) {
  const add = () => onChange([...conditions, { type: 'flag_check', key: '', op: '==', value: true }])
  const update = (i: number, patch: Partial<Condition>) =>
    onChange(conditions.map((c, idx) => idx === i ? { ...c, ...patch } : c))
  const remove = (i: number) => onChange(conditions.filter((_, idx) => idx !== i))

  return (
    <div>
      <div style={{ color: '#4a5070', fontSize: '11px', marginBottom: '6px', fontWeight: 600 }}>
        需要同时满足
      </div>
      {conditions.map((c, i) => (
        <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid #aaa' }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <select aria-label="条件类型" value={c.type} onChange={(e) => update(i, { type: e.target.value as Condition['type'], key: '', op: '==', value: e.target.value === 'flag_check' ? true : 0, input_hint: undefined })} style={selectStyle}>
              <option value="flag_check">事件状态</option><option value="quality_check">数值</option>
              {c.type === 'player_input_keyword' && <option value="player_input_keyword">旧版关键词</option>}
            </select>
            <StateKey value={c.key} kind={c.type === 'quality_check' ? 'quality' : 'flag'} onChange={(key) => update(i, { key })} />
            <button aria-label="删除条件" onClick={() => remove(i)} style={removeBtnStyle}>×</button>
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
            <select aria-label="比较方式" value={c.op} onChange={(e) => update(i, { op: e.target.value as Condition['op'] })} style={selectStyle}>
              {(c.type === 'flag_check' ? ['==', '!='] : ['==', '!=', '>', '>=', '<', '<=']).map((op) => <option key={op} value={op}>{op === '==' ? '是' : op === '!=' ? '不是' : op}</option>)}
            </select>
            <RuleValue value={c.value} kind={c.type === 'quality_check' ? 'quality' : 'flag'} stateKey={c.key} onChange={(value) => update(i, { value })} />
          </div>
          {c.type === 'flag_check' && c.op === '==' && typeof c.value === 'boolean' && <details open={c.input_hint ? true : undefined} style={{ marginTop: 8, fontSize: 11 }}>
            <summary style={{ cursor: 'pointer' }}>由玩家回应设置（可选）</summary>
            <textarea aria-label="玩家回应规则" rows={3} style={{ ...inputStyle, marginTop: 6, resize: 'vertical' }} placeholder="例如：玩家明确愿意帮忙。留空时只检查已有状态。" value={c.input_hint ?? ''} onChange={(e) => update(i, { input_hint: e.target.value || undefined })} />
            <p>仅更新这一项状态；其余条件仍需满足。沉默不会触发。</p>
          </details>}
        </div>
      ))}
      <button onClick={add} style={{ ...addBtnStyle, padding: '4px 10px', fontSize: '11px' }}>
        + 条件
      </button>
    </div>
  )
}
