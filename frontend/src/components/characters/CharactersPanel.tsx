import { useState, useEffect, useCallback } from 'react'
import { Users, ChevronLeft } from 'lucide-react'
import { useStore } from '../../store/useStore'
import type { CharacterProfile, MonologueTemplate } from '../../types'
import ImageUpload from '../shared/ImageUpload'
import {
  inputStyle, addBtnStyle, removeBtnStyle,
} from '../inspector/Inspector'

// ── 主面板 ──────────────────────────────────────────────────────────────────

export default function CharactersPanel() {
  const characters = useStore((s) => s.characters)
  const selectedId = useStore((s) => s.selectedCharacterId)
  const selectCharacter = useStore((s) => s.selectCharacter)
  const addCharacter = useStore((s) => s.addCharacter)
  const deleteCharacter = useStore((s) => s.deleteCharacter)
  const inspectorWidth = useStore((s) => s.inspectorWidth)

  const selected = characters.find((c) => c.id === selectedId)

  const handleAdd = () => {
    const id = `char_${Date.now()}`
    addCharacter({
      id, name: '新角色', identity: '', personality: '',
      background: [], secret_knowledge: [], ng_words: [], monologues: [],
    })
    selectCharacter(id)
  }

  const handleDelete = (id: string) => {
    const ch = characters.find((c) => c.id === id)
    if (!ch) return
    if (window.confirm(`确认删除角色「${ch.name}」？`)) {
      deleteCharacter(id)
    }
  }

  return (
    <div className="bevel-out" style={{
      width: inspectorWidth, flexShrink: 0,
      background: '#C0C0C0',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden', height: '100%',
    }}>
      {/* 标题栏 — 90s */}
      <div className="panel-header" style={{ padding: '4px 10px', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Users size={14} color="#ffffff" />
          <span>角色设定</span>
        </div>
        <button onClick={handleAdd} className="bevel-out" style={{ ...addBtnStyle, padding: '2px 8px', fontSize: '11px', background: '#C0C0C0', color: '#0000FF', border: '2px solid', borderColor: '#ffffff #808080 #808080 #ffffff' }}>+ 新建角色</button>
      </div>

      {/* 内容区 */}
      {selected ? (
        <CharacterEditor character={selected} />
      ) : (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          overflow: 'auto', padding: '12px',
        }}>
          {characters.length === 0 ? (
            <div style={{ color: '#808080', fontSize: '13px', textAlign: 'center', marginTop: '40px' }}>
              暂无角色，点击上方按钮新建
            </div>
          ) : (
            characters.map((ch) => (
              <CharacterCard
                key={ch.id}
                character={ch}
                isSelected={ch.id === selectedId}
                onSelect={() => selectCharacter(ch.id)}
                onDelete={() => handleDelete(ch.id)}
              />
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ── 角色卡片 ────────────────────────────────────────────────────────────────

function CharacterCard({
  character,
  isSelected,
  onSelect,
  onDelete,
}: {
  character: CharacterProfile
  isSelected: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  return (
    <div
      onClick={onSelect}
      className={isSelected ? 'bevel-in' : 'bevel-out'}
      style={{
        padding: '10px', marginBottom: '6px',
        background: isSelected ? '#d0d0ff' : '#C0C0C0',
        cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ color: '#000', fontWeight: 600, fontSize: '13px' }}>
            {character.name || character.id}
          </div>
          <div style={{ color: '#808080', fontSize: '11px', fontFamily: '"Courier New", monospace' }}>
            {character.id}
          </div>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete() }}
          style={{ ...removeBtnStyle, width: '20px', height: '20px', fontSize: '12px' }}
          title="删除角色"
        >×</button>
      </div>
      {character.personality && (
        <div style={{ color: '#444', fontSize: '11px', marginTop: '6px', lineHeight: 1.4 }}>
          {character.personality.slice(0, 60)}{character.personality.length > 60 ? '...' : ''}
        </div>
      )}
      <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
        <span className="bevel-out" style={{ fontSize: '10px', color: '#000080', padding: '1px 6px' }}>
          {character.secret_knowledge.length} 条私密想法
        </span>

      </div>
    </div>
  )
}

// ── 角色编辑器 ──────────────────────────────────────────────────────────────

function CharacterEditor({ character }: { character: CharacterProfile }) {
  const updateCharacter = useStore((s) => s.updateCharacter)
  const selectCharacter = useStore((s) => s.selectCharacter)

  const undoCount = useStore((s) => s._undoCount)
  const redoCount = useStore((s) => s._redoCount)

  const [form, setForm] = useState({ ...character })

  // 切换角色 或 撤销/重做时 同步表单
  useEffect(() => { setForm({ ...character }) }, [character.id, character, undoCount, redoCount])

  const save = useCallback(() => {
    updateCharacter(character.id, form)
  }, [character.id, form, updateCharacter])

  const set = <K extends keyof CharacterProfile>(key: K, value: CharacterProfile[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
  }

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    identity: true,
    personality: true,
    background: false,
    secrets: true,
    monologues: false,
  })

  const toggleSection = (key: string) => {
    setExpandedSections((s) => ({ ...s, [key]: !s[key] }))
  }

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* 返回按钮 + 角色名 */}
      <div style={{
        padding: '6px 10px', borderBottom: '2px solid #808080',
        display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0,
        background: '#d0d0d0',
      }}>
        <button
          onClick={() => selectCharacter(null)}
          className="bevel-out"
          style={{
            background: '#C0C0C0', fontSize: '11px', padding: '2px 8px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '4px',
            color: '#000', fontWeight: 600,
          }}
        ><ChevronLeft size={12} /> 返回</button>
        <input
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          onBlur={save}
          placeholder="角色名称"
          style={{ ...inputStyle, flex: 1, fontWeight: 600 }}
        />
        <span style={{ color: '#808080', fontSize: '11px', fontFamily: '"Courier New",monospace' }}>
          {form.id}
        </span>
      </div>

      {/* 编辑表单（flex 填满剩余空间，自然滚动） */}
      <div style={{
        flex: 1, minHeight: 0,
        overflowY: 'auto', padding: '12px 16px',
      }}>
        <details style={{ marginBottom: 14 }}><summary style={{ fontSize: 12, cursor: 'pointer' }}>外观与立绘（可选）</summary>
        {/* 立绘上传 */}
        <div style={{ marginBottom: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <ImageUpload
            value={form.portrait_url}
            onChange={(url) => {
              set('portrait_url', url)
              updateCharacter(character.id, { ...form, portrait_url: url })
            }}
            width={120} height={160}
            placeholder="上传立绘"
          />
          <div style={{ fontSize: 10, color: '#808080' }}>
            <div>PNG 透明底</div>
            <div>建议 400×550</div>
          </div>
        </div>

        </details>
        {/* 身份描述 */}
        <CollapsibleSection title="角色身份" subtitle="他是谁，与其他人是什么关系" expanded={expandedSections.identity} onToggle={() => toggleSection('identity')}>
          <textarea
            value={form.identity}
            onChange={(e) => set('identity', e.target.value)}
            onBlur={save}
            rows={4}
            style={{ ...inputStyle, resize: 'vertical', fontSize: '12px', lineHeight: 1.6 }}
            placeholder="角色的身份、处境和内心状态描述..."
          />
        </CollapsibleSection>

        {/* 性格 */}
        <CollapsibleSection title="性格特征" expanded={expandedSections.personality} onToggle={() => toggleSection('personality')}>
          <textarea
            rows={3}
            value={form.personality}
            onChange={(e) => set('personality', e.target.value)}
            onBlur={save}
            style={inputStyle}
            placeholder="简短描述角色性格..."
          />
        </CollapsibleSection>

        {/* 背景条目 */}
        <CollapsibleSection title={`补充背景（可选 · ${form.background.length}）`} expanded={expandedSections.background} onToggle={() => toggleSection('background')}>
          <StringListEditor
            items={form.background}
            onChange={(items) => { set('background', items); updateCharacter(character.id, { ...form, background: items }) }}
            placeholder="输入背景信息..."
          />
        </CollapsibleSection>

        <CollapsibleSection title="私密想法" subtitle="只交给这个角色：秘密、顾虑，以及不愿说出口的话" expanded={expandedSections.secrets} onToggle={() => toggleSection('secrets')}>
          <PrivateNotes value={form.secret_knowledge} onSave={(notes) => updateCharacter(character.id, { ...form, secret_knowledge: notes })} />
          <p style={{ fontSize: 11, lineHeight: 1.6, color: '#555' }}>每行一条。不必再写独白编号、关联秘密或情绪标签。不要填写这个角色尚不知道的事实。</p>
        </CollapsibleSection>
        {form.monologues.length > 0 && <CollapsibleSection title={`旧版独白备忘（${form.monologues.length}）`} subtitle="旧数据保留；合入私密想法后才用于角色演出" expanded={expandedSections.monologues} onToggle={() => toggleSection('monologues')}>
          <MonologueListEditor monologues={form.monologues} onChange={(monologues) => updateCharacter(character.id, { ...form, monologues })} />
          <button style={{ ...addBtnStyle, marginTop: 8 }} onClick={() => updateCharacter(character.id, {
            ...form,
            secret_knowledge: [...new Set([...form.secret_knowledge, ...form.monologues.map((m) => m.monologue).filter((m) => m.trim())])],
            monologues: [],
          })}>合入私密想法（可撤销）</button>
        </CollapsibleSection>}
        <details style={{ fontSize: 12, marginTop: 12 }}><summary style={{ cursor: 'pointer' }}>高级 · 禁用词</summary>
          <StringListEditor items={form.ng_words} onChange={(ng_words) => updateCharacter(character.id, { ...form, ng_words })} placeholder="不希望角色说出的词" />
        </details>

      </div>
    </div>
  )
}

// ── 独白列表编辑器 ──────────────────────────────────────────────────────────

function PrivateNotes({ value, onSave }: { value: string[]; onSave: (notes: string[]) => void }) {
  const [text, setText] = useState(value.join('\n'))
  useEffect(() => setText(value.join('\n')), [value])
  return <textarea aria-label="私密想法" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => {
    const notes = text.split('\n').map((line) => line.trim()).filter(Boolean)
    if (JSON.stringify(notes) !== JSON.stringify(value)) onSave(notes)
  }} rows={7} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.7 }} placeholder="我曾经做过什么，又为什么不愿说出口？" />
}

function MonologueListEditor({ monologues, onChange }: {
  monologues: MonologueTemplate[]; onChange: (items: MonologueTemplate[]) => void
}) {
  return <div style={{ display: 'grid', gap: 8 }}>{monologues.map((m, i) => <textarea key={m.id} aria-label={`旧版独白 ${i + 1}`} rows={3} value={m.monologue} style={inputStyle} onChange={(e) => onChange(monologues.map((item, index) => index === i ? { ...item, monologue: e.target.value } : item))} />)}</div>
}

// ── 字符串列表编辑器（用于 background、secret_knowledge） ──────────────────

function StringListEditor({
  items,
  onChange,
  placeholder,
}: {
  items: string[]
  onChange: (items: string[]) => void
  placeholder: string
}) {
  const [input, setInput] = useState('')
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')

  const addItem = () => {
    if (input.trim()) {
      onChange([...items, input.trim()])
      setInput('')
    }
  }

  const startEdit = (idx: number) => {
    setEditingIdx(idx)
    setEditValue(items[idx])
  }

  const confirmEdit = () => {
    if (editingIdx !== null) {
      const updated = items.map((item, i) => i === editingIdx ? editValue.trim() : item)
      onChange(updated)
      setEditingIdx(null)
    }
  }

  const cancelEdit = () => {
    setEditingIdx(null)
    setEditValue('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          {editingIdx === i ? (
            <input
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { confirmEdit(); e.preventDefault() }
                if (e.key === 'Escape') cancelEdit()
              }}
              onBlur={confirmEdit}
              autoFocus
              style={{ ...inputStyle, flex: 1, fontSize: '11px' }}
            />
          ) : (
            <span
              onDoubleClick={() => startEdit(i)}
              className="bevel-in"
              style={{
                flex: 1, fontSize: '11px', color: '#000',
                background: '#fff', padding: '4px 8px',
                wordBreak: 'break-all', cursor: 'text',
                fontFamily: '"MS Sans Serif", sans-serif',
              }}
              title="双击编辑"
            >
              {item}
            </span>
          )}
          <button onClick={() => onChange(items.filter((_, idx) => idx !== i))} style={removeBtnStyle}>×</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: '6px' }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && input.trim()) {
              addItem()
              e.preventDefault()
            }
          }}
          style={{ ...inputStyle, flex: 1, fontSize: '11px' }}
          placeholder={placeholder}
        />
        <button onClick={addItem} style={addBtnStyle}>+</button>
      </div>
    </div>
  )
}

function CollapsibleSection({
  title,
  subtitle,
  expanded,
  onToggle,
  children,
}: {
  title: string
  subtitle?: string
  expanded: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="bevel-out" style={{ overflow: 'hidden', marginBottom: '6px' }}>
      <div
        onClick={onToggle}
        style={{
          padding: '5px 10px', cursor: 'pointer',
          background: expanded ? '#d0d0ff' : '#C0C0C0',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          fontFamily: '"MS Sans Serif", sans-serif',
        }}
      >
        <span style={{ color: '#000', fontSize: '11px', fontWeight: 600 }}>
          {expanded ? '▼ ' : '▶ '}{title}
        </span>
        {subtitle && <span style={{ color: '#808080', fontSize: '10px' }}>{subtitle}</span>}
      </div>
      {expanded && (
        <div style={{ padding: '10px 12px', borderTop: '2px solid #808080' }}>
          {children}
        </div>
      )}
    </div>
  )
}
