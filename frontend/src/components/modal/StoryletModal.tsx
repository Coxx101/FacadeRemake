import { useState, useEffect } from 'react'
import './StoryletModal.css'
import { StateKey, RuleValue } from '../shared/StoryRuleFields'
import { useStore } from '../../store/useStore'
import type { Storylet, Condition, WorldStateEffect, SalienceModifier } from '../../types'
import { inputStyle, selectStyle, addBtnStyle, removeBtnStyle } from '../inspector/Inspector'
import KeyInput from '../shared/KeyInput'

const TABS = [
  { key: 'conditions', label: '何时进入', hint: '阶段与前提' },
  { key: 'basic', label: '这一幕', hint: '目标与演出' },
  { key: 'effects', label: '完成之后', hint: '结果与去向' },
] as const

type TabKey = typeof TABS[number]['key']
type SetFn = <K extends keyof Storylet>(key: K, value: Storylet[K]) => void

export default function StoryletModal() {
  const isOpen = useStore((s) => s.isStoryletModalOpen)
  const selectedId = useStore((s) => s.selectedStoryletId)
  const storylets = useStore((s) => s.storylets)
  const saveStorylet = useStore((s) => s.saveStorylet)
  const closeModal = useStore((s) => s.closeStoryletModal)
  const original = storylets.find((sl) => sl.id === selectedId)
  const [form, setForm] = useState<Storylet | null>(null)
  const [tab, setTab] = useState<TabKey>('conditions')
  useEffect(() => {
    if (isOpen && original) {
      setForm(structuredClone(original))
      setTab('conditions')
    }
  }, [isOpen, selectedId, original])
  useEffect(() => {
    if (!isOpen) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeModal() } }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [isOpen, closeModal])
  if (!isOpen || !form) return null
  const set: SetFn = (key, value) => setForm((f) => f ? { ...f, [key]: value } : f)
  const valid = form.title.trim() && form.narrative_goal.trim() && form.phase_tags.length > 0
    && form.conditions.every((c) => c.type !== 'player_input_keyword' && c.key.trim())
    && form.effects.every((e) => e.key.trim())
  return (
    <div className="story-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeModal() }}>
      <div className="story-dialog bevel-out" role="dialog" aria-modal="true" aria-label="编辑剧情片段">
        <header className="panel-header" style={{ padding: '12px 18px', justifyContent: 'space-between' }}>
          <div><small>剧情片段 · Storylet</small><div style={{ fontSize: 18, marginTop: 4 }}>{form.title || '新片段'}</div></div>
          <button onClick={closeModal} aria-label="关闭编辑" className="title-bar-btn">×</button>
        </header>
        <div className="story-steps" role="tablist" aria-label="片段设计步骤">
          {TABS.map(({ key, label, hint }, index) => (
            <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={tab === key ? 'active' : ''}>
              <span className="story-step-number">{index + 1}</span><span>{label}<small>{hint}</small></span>
            </button>
          ))}
        </div>
        <div className="story-content" role="tabpanel">
          {tab === 'conditions' && <ConditionsTab form={form} set={set} />}
          {tab === 'basic' && <BasicTab form={form} set={set} />}
          {tab === 'effects' && <EffectsTab form={form} set={set} />}
        </div>
        <footer className="story-footer">
          <span>{!valid ? '请填写标题、目标、阶段和规则；旧版关键词需改成状态条件。' : '保存后生效；取消将放弃本次修改。'}</span>
          <button className="bevel-out" onClick={closeModal}>取消</button>
          <button className="bevel-out" disabled={!valid} onClick={() => { saveStorylet(form); closeModal() }}>保存片段</button>
        </footer>
      </div>
    </div>
  )
}

function BasicTab({ form, set }: { form: Storylet; set: SetFn }) {
  const characters = useStore((s) => s.characters)
  const instructions = (form.content.character_instructions ?? {}) as Record<string, string>
  const content = (key: string, value: unknown) => set('content', { ...form.content, [key]: value })
  return (
    <div className="story-stack">
      <SectionHint>一个片段只推进一件事。写清楚可观察的完成目标，让角色围绕它自然回应玩家。</SectionHint>
      <Field label="片段标题"><input aria-label="片段标题" value={form.title} onChange={(e) => set('title', e.target.value)} style={inputStyle} /></Field>
      <Field label="这一幕要达成什么？">
        <textarea aria-label="这一幕要达成什么" rows={3} value={form.narrative_goal} onChange={(e) => set('narrative_goal', e.target.value)} style={inputStyle} placeholder="例如：两人说出对装修的不同期待，玩家看出分歧。" />
      </Field>
      <Field label="演出提示（可选）"><textarea aria-label="演出提示" rows={3} value={String(form.content.director_note ?? '')} onChange={(e) => content('director_note', e.target.value)} style={inputStyle} placeholder="交代导演需要注意的冲突与节奏，避免预写玩家的行动。" /></Field>
      <Field label="气氛（可选）"><input aria-label="气氛" value={String(form.content.tone ?? '')} onChange={(e) => content('tone', e.target.value)} style={inputStyle} placeholder="例如：表面轻松，话里有刺" /></Field>
      <details className="story-details"><summary>给角色的单独提示（可选）</summary>
        <SectionHint>仅交给对应角色。不要在另一人的提示里写入他尚不知道的秘密。</SectionHint>
        {characters.map((c) => <Field key={c.id} label={c.name}><textarea aria-label={`${c.name} 的演出提示`} rows={2} style={inputStyle} value={instructions[c.id] ?? ''} onChange={(e) => content('character_instructions', { ...instructions, [c.id]: e.target.value })} /></Field>)}
      </details>
      <details className="story-details"><summary>高级设置 · 时长与调度</summary>
        <SectionHint>通常保留默认值。只有多个片段同时符合条件时，分值才用于排序。</SectionHint>
        <Field label="最多等待的玩家回合"><input aria-label="最多等待的玩家回合" type="number" min={1} max={99} value={form.max_turns ?? 8} onChange={(e) => set('max_turns', Math.min(99, Math.max(1, Number(e.target.value))))} style={inputStyle} /></Field>
        <SectionHint>达到回合上限时，引擎会强制完成片段并应用结果。</SectionHint>
        <ScheduleSalienceTab form={form} set={set} />
        <Field label="内部标识"><input readOnly value={form.id} style={inputStyle} /></Field>
      </details>
    </div>
  )
}

function PhasePicker({ form, set }: { form: Storylet; set: SetFn }) {
  const landmarks = useStore((s) => s.landmarks)
  const phases = [...new Set(landmarks.filter((l) => !l.is_ending).map((l) => l.phase_tag))]
  const unknown = form.phase_tags.filter((tag) => !phases.includes(tag))
  return <Field label="在哪个故事阶段发生？">
    <div className="story-phase-list">{phases.map((tag) => <label key={tag}>
      <input type="checkbox" checked={form.phase_tags.includes(tag)} onChange={(e) => set('phase_tags', e.target.checked ? [...form.phase_tags, tag] : form.phase_tags.filter((t) => t !== tag))} />
      {landmarks.filter((l) => l.phase_tag === tag && !l.is_ending).map((l) => l.title).join(' / ')}
    </label>)}</div>
    {!phases.length && <SectionHint>先在画布上创建一个故事阶段。</SectionHint>}
    <details className="story-details"><summary>自定义阶段标签{unknown.length ? `（${unknown.join('、')}）` : ''}</summary><TagInput tags={form.phase_tags} onChange={(tags) => set('phase_tags', tags)} /></details>
  </Field>
}

function ConditionsTab({ form, set }: { form: Storylet; set: SetFn }) {
  const updateCond = (i: number, patch: Partial<Condition>) =>
    set('conditions', form.conditions.map((c, idx) => idx === i ? { ...c, ...patch } : c))
  const addCond = () =>
    set('conditions', [...form.conditions, { type: 'flag_check', key: '', op: '==', value: true }])
  const removeCond = (i: number) =>
    set('conditions', form.conditions.filter((_, idx) => idx !== i))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <PhasePicker form={form} set={set} /><SectionHint>下面的条件全部满足，片段才进入候选。没有条件时，只受所属阶段限制。</SectionHint>

      {form.conditions.length === 0 && (
        <div style={emptyHint}>在所选阶段内，不需要额外前提</div>
      )}

      {form.conditions.map((c, i) => (
        <div key={i} className="bevel-in" style={{
          background: '#ffffff',
          padding: '8px',
        }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={c.type}
              onChange={(e) => updateCond(i, { type: e.target.value as Condition['type'], key: '', op: '==', value: e.target.value === 'flag_check' ? true : e.target.value === 'quality_check' ? 0 : '' })}
              style={{ ...selectStyle, width: '130px' }}
            >
              <option value="flag_check">事件状态</option>
              <option value="quality_check">数值</option>
              {c.type === 'player_input_keyword' && <option value="player_input_keyword">旧版关键词（请改为状态条件）</option>}
            </select>
            <StateKey value={c.key} kind={c.type === 'quality_check' ? 'quality' : 'flag'} onChange={(key) => updateCond(i, { key })} />
            <select
              value={c.op}
              onChange={(e) => updateCond(i, { op: e.target.value as Condition['op'] })}
              style={{ ...selectStyle }}
            >
              {(c.type === 'flag_check' ? ['==', '!='] : ['==', '!=', '>', '>=', '<', '<=']).map((op) => (
                <option key={op} value={op}>{{'==': '是', '!=': '不是', '>': '大于', '>=': '至少', '<': '小于', '<=': '至多'}[op]}</option>
              ))}
            </select>
            <RuleValue kind={c.type === 'quality_check' ? 'quality' : 'flag'} stateKey={c.key} value={c.value} onChange={(value) => updateCond(i, { value })} />
            <button onClick={() => removeCond(i)} style={removeBtnStyle}>×</button>
          </div>
        </div>
      ))}

      <button onClick={addCond} style={addBtnStyle}>+ 添加条件</button>

      <div style={{ marginTop: '8px', paddingTop: '12px', borderTop: '2px solid #808080' }}>
        <div style={{ color: '#444', fontSize: '11px', marginBottom: '4px', fontWeight: 600 }}>
          可以重复发生吗？
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            value={form.repeatability}
            onChange={(e) => set('repeatability', e.target.value as Storylet['repeatability'])}
            style={{ ...selectStyle }}
          >
            <option value="never">只发生一次</option>
            <option value="unlimited">可以重复</option>
            <option value="cooldown">间隔几回合后重复</option>
          </select>
          {form.repeatability === 'cooldown' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: '#444', fontSize: '12px' }}>间隔回合：</span>
              <input
                type="number" min={1}
                value={form.cooldown ?? 5}
                onChange={(e) => set('cooldown', Number(e.target.value))}
                style={{ ...inputStyle, width: '70px' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function EffectsTab({ form, set }: { form: Storylet; set: SetFn }) {
  const updateEffect = (i: number, patch: Partial<WorldStateEffect>) =>
    set('effects', form.effects.map((e, idx) => idx === i ? { ...e, ...patch } : e))
  const addEffect = () =>
    set('effects', [...form.effects, { type: 'set_flag', key: '', value: true }])
  const removeEffect = (i: number) =>
    set('effects', form.effects.filter((_, idx) => idx !== i))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <SectionHint>目标达成或达到回合上限后，才应用以下结果。进入片段时不会立即执行。</SectionHint>

      {form.effects.length === 0 && <div style={emptyHint}>完成后不改变故事状态</div>}

      {form.effects.map((e, i) => (
        <div key={i} className="bevel-in" style={{
          display: 'flex', gap: '8px', alignItems: 'center',
          background: '#ffffff',
          padding: '8px',
        }}>
          <select
            value={e.type}
            onChange={(ev) => updateEffect(i, { type: ev.target.value as WorldStateEffect['type'], key: '', value: ev.target.value === 'set_flag' ? true : 0, amount: 1 })}
            style={{ ...selectStyle, width: '150px' }}
          >
            <option value="set_flag">更新事件状态</option>
            <option value="set_quality">设为数值</option>
            <option value="increment_quality">数值增加</option>
            <option value="decrement_quality">数值减少</option>
          </select>
          <StateKey value={e.key} kind={e.type === 'set_flag' ? 'flag' : 'quality'} onChange={(key) => updateEffect(i, { key })} />
          {(e.type === 'set_flag' || e.type === 'set_quality') ? (
            <RuleValue kind={e.type === 'set_flag' ? 'flag' : 'quality'} stateKey={e.key} value={e.value ?? (e.type === 'set_flag' ? true : 0)} onChange={(value) => updateEffect(i, { value })} />
          ) : (
            <input
              type="number"
              value={e.amount ?? 1}
              onChange={(ev) => updateEffect(i, { amount: Number(ev.target.value) })}
              style={{ ...inputStyle, width: '70px' }}
            />
          )}
          <button onClick={() => removeEffect(i)} style={removeBtnStyle}>×</button>
        </div>
      ))}

      <button onClick={addEffect} style={addBtnStyle}>+ 添加完成结果</button>
      <NextStages form={form} />
    </div>
  )
}

// ── 调度与分值（合并原 Schedule + Salience）──

function ScheduleSalienceTab({ form, set }: { form: Storylet; set: SetFn }) {
  const base = form.salience.base
  const mods = form.salience.modifiers

  const setBase = (v: number) => set('salience', { ...form.salience, base: v })
  const updateMod = (i: number, patch: Partial<SalienceModifier>) =>
    set('salience', {
      ...form.salience,
      modifiers: mods.map((m, idx) => idx === i ? { ...m, ...patch } : m),
    })
  const addMod = () =>
    set('salience', {
      ...form.salience,
      modifiers: [...mods, { key: '', threshold: 0, bonus: 0, penalty: 0 }],
    })
  const removeMod = (i: number) =>
    set('salience', { ...form.salience, modifiers: mods.filter((_, idx) => idx !== i) })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Field label="额外优先分（可选）"><input type="number" value={form.priority_override ?? ''} onChange={(e) => set('priority_override', e.target.value ? Number(e.target.value) : undefined)} style={inputStyle} placeholder="留空时不额外加分" /></Field>

      {/* ── Salience ── */}
      <div>
        <div style={{ color: '#444', fontSize: '12px', fontWeight: 700, marginBottom: '10px' }}>候选片段排序</div>
        <Field label="基础优先分">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <input
              type="range" min={0} max={20} value={base}
              onChange={(e) => setBase(Number(e.target.value))}
              style={{ flex: 1, accentColor: '#000080' }}
            />
            <span style={{ color: '#000080', fontWeight: 700, fontSize: '18px', minWidth: '30px' }}>
              {base}
            </span>
          </div>
        </Field>

        <div style={{ marginTop: '10px' }}>
          <div style={{
            color: '#444', fontSize: '11px', marginBottom: '10px', fontWeight: 600,
            display: 'flex', justifyContent: 'space-between',
          }}>
            <span>根据数值调整优先分</span>
            <span style={{ color: '#808080' }}>key ≥ threshold → +bonus / -penalty</span>
          </div>

          {mods.length === 0 && <div style={emptyHint}>无修正器（使用固定基础分）</div>}

          {mods.map((m, i) => (
            <div key={i} style={{
              display: 'grid', gridTemplateColumns: '1fr 70px 60px 60px 24px',
              gap: '6px', marginBottom: '8px', alignItems: 'center',
            }}>
              <KeyInput
                value={m.key} onChange={(key) => updateMod(i, { key })}
                filter="quality"
                style={{ fontSize: '11px' }}
                placeholder="quality key"
              />
              <input
                type="number" value={m.threshold}
                onChange={(e) => updateMod(i, { threshold: Number(e.target.value) })}
                style={{ ...inputStyle, fontSize: '11px' }} placeholder="≥"
              />
              <input
                type="number" value={m.bonus}
                onChange={(e) => updateMod(i, { bonus: Number(e.target.value) })}
                style={{ ...inputStyle, fontSize: '11px', color: '#008000' }} placeholder="+bonus"
              />
              <input
                type="number" value={m.penalty}
                onChange={(e) => updateMod(i, { penalty: Number(e.target.value) })}
                style={{ ...inputStyle, fontSize: '11px', color: '#FF0000' }} placeholder="-penalty"
              />
              <button onClick={() => removeMod(i)} style={removeBtnStyle}>×</button>
            </div>
          ))}
          <button onClick={addMod} style={addBtnStyle}>+ 添加分值规则</button>
        </div>
      </div>
    </div>
  )
}

// ── 小工具组件 ────────────────────────────────────────────────────────────────

function NextStages({ form }: { form: Storylet }) {
  const landmarks = useStore((s) => s.landmarks)
  const definition = useStore((s) => s.worldStateDefinition)
  const label = (key: string) => [...definition.flags, ...definition.qualities].find((v) => v.key === key)?.label || key
  const stages = landmarks.filter((l) => !l.is_ending && form.phase_tags.includes(l.phase_tag))
  return <div className="story-details"><strong>完成后可能去哪里？</strong>
    <SectionHint>片段结果改变状态；阶段是否跳转，取决于画布上的连线条件全部满足。</SectionHint>
    {stages.flatMap((l) => l.transitions.map((t, i) => <p key={`${l.id}-${i}`} style={{ fontSize: 12, lineHeight: 1.7 }}>
      {l.title} → <b>{landmarks.find((next) => next.id === t.target_id)?.title ?? t.target_id}</b><br />
      {t.conditions.length ? t.conditions.map((c) => `${label(c.key)} ${c.op === '==' ? '是' : c.op} ${c.value === true ? '已发生' : c.value === false ? '未发生' : c.value}`).join('，并且 ') : '无条件跳转（请检查是否符合预期）'}
    </p>))}
    {!stages.some((l) => l.transitions.length) && <SectionHint>没有阶段跳转规则，完成后继续选择本阶段的片段。</SectionHint>}
  </div>
}

function Field({ label, children, style }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={style}>
      <div style={{ color: '#444', fontSize: '11px', marginBottom: '5px', fontWeight: 600 }}>{label}</div>
      {children}
    </div>
  )
}

function SectionHint({ children }: { children: React.ReactNode }) {
  return <div style={{ color: '#808080', fontSize: '11px', lineHeight: 1.5 }}>{children}</div>
}

function TagInput({ tags, onChange, placeholder }: { tags: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [input, setInput] = useState('')
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '6px' }}>
        {tags.map((t) => (
          <span key={t} className="bevel-out" style={{
            background: '#d0d0ff',
            padding: '1px 6px',
            fontSize: '11px', color: '#000080',
            display: 'flex', alignItems: 'center', gap: '4px',
          }}>
            {t}
            <button onClick={() => onChange(tags.filter((x) => x !== t))}
              style={{ background: 'none', border: 'none', color: '#808080', cursor: 'pointer', fontSize: '13px', lineHeight: 1 }}>×</button>
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <input
          value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
              onChange([...tags, input.trim()]); setInput(''); e.preventDefault()
            }
          }}
          style={{ ...inputStyle, flex: 1 }}
          placeholder={placeholder ?? '输入后按 Enter 添加'}
        />
        <button onClick={() => { if (input.trim()) { onChange([...tags, input.trim()]); setInput('') } }} style={addBtnStyle}>+</button>
      </div>
    </div>
  )
}

const emptyHint: React.CSSProperties = {
  color: '#808080', fontSize: '12px', textAlign: 'center',
  padding: '16px', border: '1px dashed #808080',
}
