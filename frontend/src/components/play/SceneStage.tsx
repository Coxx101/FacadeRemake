/**
 * SceneStage v2 — 角色立绘舞台
 * 背景图从 locationLibrary 的 background_url 读取
 * 立绘从 characters 的 portrait_url 读取
 */
import { useEffect, useState } from 'react'
import ApartmentView from './apartment/ApartmentView'
import { rooms } from './apartment/layout'
import LinePortrait from './LinePortrait'
import { moods, type Mood, type Role } from './moods'
import { usePlayStore } from '../../store/usePlayStore'
import { useStore } from '../../store/useStore'

export default function SceneStage() {
  const currentLandmark = usePlayStore((s) => s.currentLandmark)
  const playerLocation = usePlayStore((s) => s.playerLocation)
  const entityLocations = usePlayStore(s => s.entityLocations)
  const messages = usePlayStore(s => s.messages)
  const cue = messages.findLast(m => m.role === 'trip' || m.role === 'grace' || m.role === 'player')
  const [finished, setFinished] = useState('')
  const spokenId = usePlayStore(s => s.spokenId)
  const voiced = usePlayStore(s => s.voiced)
  useEffect(() => {
    if (!cue?.speech || cue.role === 'player') return
    const duration = voiced ? 30000 : Math.min(7000, 600 + cue.speech.length * 90)
    const timer = setTimeout(() => setFinished(cue.id), duration)
    return () => clearTimeout(timer)
  }, [cue, voiced])
  const speaking = cue && cue.id !== finished && cue.id !== spokenId && cue.speech ? cue.role : null
  function expression(role: Role): Mood {
    if (!cue || cue.role === 'player') return 'neutral'
    if (cue.role !== role && cue.listener) return cue.listener
    const last = messages.findLast(m => m.role === role)
    const mood = last?.face ?? last?.action?.split(']').at(-1)
    return mood && Object.hasOwn(moods, mood) ? mood as Mood : 'neutral'
  }

  // 从Design模式数据查背景图
  const designLocations = useStore((s) => s.locationLibrary)
  const designCharacters = useStore((s) => s.characters)

  const currentLoc = designLocations.find(l => l.id === playerLocation)
  const bgUrl = currentLoc?.background_url

  const present = (role: Role) => !playerLocation || !entityLocations[role] || entityLocations[role] === playerLocation
  const tripProfile = designCharacters.find(c => c.id === 'trip')
  const graceProfile = designCharacters.find(c => c.id === 'grace')

  const compatible = designLocations.length === 4 && Object.keys(rooms).every(id =>
    designLocations.some(l => l.id === id)) && !!tripProfile && !!graceProfile
  const [spatial, setSpatial] = useState(() => !designLocations.some(l=>l.background_url) &&
    !designCharacters.some(c=>c.portrait_url) && localStorage.getItem('facade.view') !== '2d')
  function switchView(enabled:boolean) {
    localStorage.setItem('facade.view',enabled?'3d':'2d')
    setSpatial(enabled)
  }
  const title = ['THE STAGE',currentLandmark?.title,currentLoc?.label].filter(Boolean).join(' / ')

  return (
    <div style={{
      flex: 2.2,
      position: 'relative',
      background: '#808080',
      display: 'flex', justifyContent: 'center', alignItems: 'flex-end',
      overflow: 'hidden',
      border: '2px solid',
      borderColor: '#808080 #ffffff #ffffff #808080',
      minHeight: 0,
    }}>
      {compatible && spatial && playerLocation ? <ApartmentView title={title} close={()=>switchView(false)}
        cue={{ speaking, trip:expression('trip'), grace:expression('grace') }} /> : <>
      {/* ── 背景图 ── */}
      {bgUrl ? (
        <img src={bgUrl} alt=""
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%',
            objectFit: 'cover',
          }}
        />
      ) : (
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: [
            'linear-gradient(to right, rgba(0,0,0,0.12) 1px, transparent 1px)',
            'linear-gradient(to bottom, rgba(0,0,0,0.12) 1px, transparent 1px)',
          ].join(','),
          backgroundSize: '40px 40px',
        }} />
      )}

      {/* Stage Header */}
      <div className="panel-header" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}>
        {title}
        {compatible && <button className="room-switch bevel-out" style={{marginLeft:'auto'}} onClick={()=>switchView(true)}>3D 公寓</button>}
      </div>

      {/* 角色容器 */}
      <div style={{ display: 'flex', gap: '40px', paddingBottom: '20px', zIndex: 5, alignItems: 'flex-end' }}>
        {!present('trip') && !present('grace') && (
          <span className="bevel-in" style={{ background: '#c0c0c0', padding: '4px 8px', fontSize: 11 }}>
            这里没有其他人
          </span>
        )}
        {present('trip') && <CharPortrait
          role="trip" mood={expression("trip")} listening={speaking === "grace"}
          color="var(--trip-color)"
          speaking={speaking === 'trip'}
          src={tripProfile?.portrait_url}
        />}
        {present('grace') && <CharPortrait
          role="grace" mood={expression("grace")} listening={speaking === "trip"}
          color="var(--grace-color)"
          speaking={speaking === 'grace'}
          src={graceProfile?.portrait_url}
        />}
      </div>
      </>}
    </div>
  )
}

function CharPortrait({ role, mood, listening, color, speaking, src }: {
  role: Role; mood: Mood; listening: boolean; color: string; speaking: boolean; src?: string
}) {
  const name = role.toUpperCase()
  return (
    <div className="bevel-out" style={{
      width: 160, height: 220,
      background: '#d0ccc8',
      position: 'relative',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      {src ? (
        <img src={src} alt={name}
          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
        />
      ) : (
        <LinePortrait role={role} mood={mood} listening={listening} speaking={speaking} />
      )}

      {/* 名字（框内底部，说话时闪烁角色色） */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        textAlign: 'center', padding: '2px 0',
        background: 'rgba(0,0,0,0.45)',
      }}>
        <span style={{
          fontSize: 14, fontWeight: 900,
          fontFamily: '"Arial Black", Impact, "MS Sans Serif", sans-serif',
          color: speaking ? color : '#ffffff',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          transition: 'color 0.15s',
          animation: speaking ? 'namePulse 0.7s ease-in-out infinite' : undefined,
        }}>
          {name}
        </span>
      </div>
    </div>
  )
}
