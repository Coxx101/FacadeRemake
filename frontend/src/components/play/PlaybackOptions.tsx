import { useState } from 'react'
import { useStore } from '../../store/useStore'
import { usePlayStore, type PlayStyle } from '../../store/usePlayStore'
import * as defaults from '../../data/defaults'
import { enableAudio, stopSpeech } from './speech'

// Only offer the built-in performance for an unchanged dinner template.
// An edited/imported scene always goes through the original director.
function isDinnerTemplate() {
  const s = useStore.getState()
  return [
    [s.landmarks, defaults.defaultLandmarks], [s.storylets, defaults.defaultStorylets],
    [s.characters, defaults.defaultCharacters], [s.sharedContext, defaults.defaultSharedContext],
    [s.worldStateDefinition, defaults.defaultWorldStateDefinition],
    [s.actionLibrary, defaults.defaultActionLibrary], [s.expressionLibrary, defaults.defaultExpressionLibrary],
    [s.propLibrary, defaults.defaultPropLibrary], [s.locationLibrary, defaults.defaultLocationLibrary],
  ].every(([current, original]) => JSON.stringify(current) === JSON.stringify(original))
}

export default function PlaybackOptions() {
  const [builtIn] = useState(isDinnerTemplate)
  const style = usePlayStore(s => s.style)
  const voiced = usePlayStore(s => s.voiced)
  function switchStyle(next: PlayStyle) {
    if (!window.confirm('切换模式将重新开始本局，继续吗？')) return
    usePlayStore.setState({ style: next })
    usePlayStore.getState().resetGame(useStore.getState().worldStateDefinition, '')
  }
  function toggleVoice(enabled: boolean) {
    if (enabled) enableAudio()
    else stopSpeech()
    usePlayStore.setState({ voiced: enabled })
    usePlayStore.getState()._sendWs({ type: 'voice', voice: enabled })
  }
  return <>
    {builtIn && <select className="bevel-in" aria-label="游玩模式" value={style}
      onChange={e => switchStyle(e.target.value as PlayStyle)}>
      <option value="standard">标准模式</option>
      <option value="live-zh">即兴对话 · 中文</option>
      <option value="live-en">即兴对话 · EN</option>
    </select>}
    <label className="status-cell"><input type="checkbox" checked={voiced}
      onChange={e => toggleVoice(e.target.checked)}/>语音</label>
  </>
}
