import { useStore } from '../../store/useStore'
import { inputStyle, selectStyle } from '../inspector/Inspector'

export function StateKey({ value, kind, onChange }: { value: string; kind: 'flag' | 'quality'; onChange: (value: string) => void }) {
  const definition = useStore((s) => s.worldStateDefinition)
  const options = kind === 'flag' ? definition.flags : definition.qualities
  return <select aria-label="故事状态" value={value} onChange={(e) => onChange(e.target.value)} style={{ ...selectStyle, flex: 1, minWidth: 0 }}>
    <option value="">选择状态…</option>
    {value && !options.some((o) => o.key === value) && <option value={value}>{value}（未定义）</option>}
    {options.map((o) => <option key={o.key} value={o.key}>{o.label || o.key}</option>)}
  </select>
}

export function RuleValue({ value, kind, stateKey, onChange }: { value: string | number | boolean; kind: 'flag' | 'quality'; stateKey: string; onChange: (value: string | number | boolean) => void }) {
  const flags = useStore((s) => s.worldStateDefinition.flags)
  const definition = flags.find((f) => f.key === stateKey)
  const booleanValue = kind === 'flag' && (definition ? typeof definition.initial === 'boolean' : typeof value === 'boolean')
  if (booleanValue && (typeof value === 'boolean' || value === 'true' || value === 'false')) return <select aria-label="状态值" value={String(value)} onChange={(e) => onChange(e.target.value === 'true')} style={selectStyle}><option value="true">已发生 / 是</option><option value="false">未发生 / 否</option></select>
  return <input aria-label="状态值" type={kind === 'quality' ? 'number' : 'text'} step="any" value={String(value)} onChange={(e) => onChange(kind === 'quality' ? Number(e.target.value) : parseValue(e.target.value))} style={{ ...inputStyle, width: 110 }} />
}

function parseValue(raw: string): string | number | boolean {
  if (raw === 'true') return true
  if (raw === 'false') return false
  return raw.trim() && Number.isFinite(Number(raw)) ? Number(raw) : raw
}
