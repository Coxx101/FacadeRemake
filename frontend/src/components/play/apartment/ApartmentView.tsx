import { useEffect, useRef, useState } from 'react'
import type { Role } from '../moods'
import type { Performance } from './stage'
import { usePlayStore } from '../../../store/usePlayStore'
import './apartment.css'

export default function ApartmentView({
  cue,
  title,
  close,
}: {
  cue: Performance
  title: string
  close: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const performance = useRef(cue)
  const [expanded, setExpanded] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const text = usePlayStore((s) => s.draft)
  const setText = usePlayStore((s) => s.setDraft)
  const message = usePlayStore((s) => s.messages.at(-1))
  const disabled = usePlayStore((s) => !s.connected || s.gameEnded || s.restoring)
  useEffect(() => {
    performance.current = cue
  }, [cue])
  useEffect(() => {
    const node = canvas.current!
    let alive = true
    let dispose: (() => void) | undefined
    const focusChat = (role?: Role) => {
      const field = input.current ?? document.querySelector<HTMLInputElement>('[data-play-input]')
      if (!field || field.disabled) return
      if (role) {
        const { draft, style, setDraft } = usePlayStore.getState()
        const name = role === 'trip' ? 'Trip' : 'Grace'
        const address = name + (style === 'live-en' ? ', ' : '，')
        setDraft(address + draft.replace(/^(Trip|Grace)[，,]\s*/i, ''))
      }
      field.focus()
    }
    const fail = () => {
      if (alive) setFailed(true)
    }
    node.addEventListener('webglcontextlost', fail)
    import('./stage')
      .then(({ mount }) => {
        if (!alive) return
        if (!node.getContext('webgl2', { antialias: true, alpha: false })) {
          fail()
          return
        }
        dispose = mount(node, () => performance.current, focusChat)
        setReady(true)
      })
      .catch((error) => {
        console.error('3D stage:', error)
        fail()
      })
    const sync = () => setExpanded(document.fullscreenElement === panel.current)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) setExpanded(false)
    }
    document.addEventListener('fullscreenchange', sync)
    window.addEventListener('keydown', escape)
    return () => {
      alive = false
      dispose?.()
      node.removeEventListener('webglcontextlost', fail)
      document.removeEventListener('fullscreenchange', sync)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  function toggle() {
    if (expanded) {
      if (document.fullscreenElement === panel.current) void document.exitFullscreen()
      setExpanded(false)
    } else {
      setExpanded(true)
      void panel.current?.requestFullscreen?.().catch(() => {
        /* Keep the in-page view on restricted browsers. */
      })
    }
    canvas.current?.focus()
  }

  return (
    <div className={'apartment' + (expanded ? ' expanded' : '')} ref={panel}>
      <div className="panel-header">
        <span>{title}</span>
        <small>拖动环视 · WASD 移动 · R 归位 · 点击人物或 Enter 对话</small>
        <button className="bevel-out" onClick={close}>
          2D 立绘
        </button>
        <button className="bevel-out" onClick={toggle}>
          {expanded ? '退出全屏' : '全屏'}
        </button>
      </div>
      <div className="apartment-frame">
        <canvas ref={canvas} tabIndex={0} aria-label="3D 公寓，拖动环视，WASD 移动，回车对话" />
      </div>
      {!ready && !failed && <div className="room-note">正在布置公寓…</div>}
      {failed && (
        <button className="room-note bevel-out" onClick={close}>
          3D 加载失败，点击返回 2D 立绘
        </button>
      )}
      {expanded && (
        <div className="room-chat">
          {message && (
            <div aria-live="polite">
              <b>{message.role.toUpperCase()}</b> {message.speech}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (disabled) return
              usePlayStore.getState().sendMessage(text.trim())
              setText('')
              canvas.current?.focus()
            }}
          >
            <label htmlFor="room-input">INPUT&gt;</label>
            <input
              ref={input}
              id="room-input"
              className="bevel-in"
              value={text}
              disabled={disabled}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
              }}
              placeholder="按 Enter 说话，留空表示沉默"
            />
            <button type="submit" className="bevel-out" disabled={disabled}>
              发送
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
