// The routine editor's Warm-up section (lib/prep.ts): the moves done before this routine's first
// lift, each a name, reps or a hold, per side or not, and a cue. A tap on a move opens its sheet;
// the arrows reorder. These moves are never sets of the workout.

import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { cleanPrepMove, prepOf, PREP_MAX, PREP_NAME_MAX, PREP_NOTE_MAX } from '../lib/prep.ts'
import { prepSummary } from '../views/Warmup.jsx'
import { Button, Row, Segmented, Stepper, Switch, TextField } from './ui.jsx'
import Icon from './Icon.jsx'

function PrepMoveSheet({ move, onSave, onRemove, close }) {
  const [name, setName] = useState(move?.name || '')
  const [kind, setKind] = useState(move?.sec ? 'hold' : 'reps')
  const [reps, setReps] = useState(move?.reps || 10)
  const [sec, setSec] = useState(move?.sec || 30)
  const [side, setSide] = useState(!!move?.side)
  const [note, setNote] = useState(move?.note || '')
  const save = () => {
    const m = cleanPrepMove({ name, side, note, ...(kind === 'hold' ? { sec } : { reps }) })
    if (!m) return
    onSave(m); close()
  }
  return <>
    <h3>{move ? t('Edit warm-up move') : t('Add warm-up move')}</h3>
    <TextField autoFocus={!move} value={name} maxLength={PREP_NAME_MAX} placeholder={t('Move, e.g. Hip CARs')} aria-label={t('Name')}
      onChange={e => setName(e.target.value)} />
    <Segmented className="seg-inline" value={kind} onChange={setKind}
      options={[{ value: 'reps', label: t('Reps') }, { value: 'hold', label: t('Hold') }]} />
    <div className="row cfgrow" style={{ margin: '10px 0' }}>
      {kind === 'hold'
        ? <Stepper label={t('Seconds')} value={sec} step={5} min={5} max={600} decimal={false} onChange={setSec} />
        : <Stepper label={t('Reps')} value={reps} step={1} min={1} max={100} decimal={false} onChange={setReps} />}
    </div>
    <div className="list menu-list" style={{ marginBottom: 10 }}>
      <Row title={t('Per side')} subtitle={t('Each leg or each arm')}><Switch checked={side} onChange={setSide} /></Row>
    </div>
    <TextField value={note} maxLength={PREP_NOTE_MAX} placeholder={t('Cue (optional)')} aria-label={t('Cue')}
      onChange={e => setNote(e.target.value)} />
    <div className="row" style={{ gap: 8, marginTop: 14 }}>
      {onRemove && <Button variant="plain" icon="trash" className="danger" onClick={() => { onRemove(); close() }}>{t('Remove')}</Button>}
      <Button variant="primary" disabled={!name.trim()} onClick={save}>{t('Save')}</Button>
    </div>
  </>
}

export default function PrepEditor({ routineId }) {
  const r = useStore(s => s.S.routines.find(x => x.id === routineId))
  const update = useStore(s => s.update)
  if (!r) return null
  const moves = prepOf(r)
  const put = fn => update(s => {
    const x = s.routines.find(y => y.id === routineId)
    if (!x) return
    const next = fn(prepOf(x))
    if (next.length) x.prep = next; else delete x.prep
  })
  const open = (j = -1) => useUI.getState().openSheet(close => <PrepMoveSheet close={close} move={moves[j]}
    onSave={m => put(list => (j < 0 ? [...list, m] : list.map((y, k) => (k === j ? m : y))))}
    onRemove={j < 0 ? null : () => put(list => list.filter((_, k) => k !== j))} />)
  const move = (j, d) => put(list => {
    const k = j + d
    if (k < 0 || k >= list.length) return list
    const out = [...list]; [out[j], out[k]] = [out[k], out[j]]
    return out
  })
  return <>
    <div className="row between plan-sec-h">
      <h4 className="sec">{t('Warm-up')}</h4>
      <Button size="sm" variant="tinted" icon="plus" disabled={moves.length >= PREP_MAX} onClick={() => open()}>{t('Add move')}</Button>
    </div>
    {moves.length > 0 && <div className="list routine-list" data-testid="prep-list">{moves.map((m, j) =>
      <div key={j + m.name} className="item tap-host">
        <span className="lrow-i"><Icon name={m.sec ? 'timer' : 'stretch'} /></span>
        <button type="button" className="grow item-open tap-main" aria-haspopup="dialog" onClick={() => open(j)}>
          <span className="tt">{m.name}</span><span className="ss">{prepSummary(m)}</span>
          {m.note && <span className="small dim" style={{ marginTop: 2 }}>{m.note}</span>}
        </button>
        <div className="re-rail">
          <span className="re-link" aria-hidden="true" />
          <button className="vh re-up" aria-label={t('Move {0} up', m.name)} disabled={j === 0} onClick={() => move(j, -1)}><Icon name="chevronUp" /></button>
          <button className="vh re-down" aria-label={t('Move {0} down', m.name)} disabled={j === moves.length - 1} onClick={() => move(j, 1)}><Icon name="chevronDown" /></button>
        </div>
      </div>)}</div>}
    <p className="small dim" style={{ margin: '6px 4px 18px' }}>{moves.length
      ? t('Done before the first lift. Never counted as sets, volume or progression.')
      : t('Moves to do before the first lift, made for this day. Never counted as sets.')}</p>
  </>
}
