// Set by set (Skwotty's workout layout, docs/design/workout-screen.md, version D "Focus + board"):
// one set on screen with big weight and reps, last time beside them, a chip per set of this
// exercise, the rest as a bar above one big Set done, and the whole workout one tap away.
//
// It is one more value of the workout layout (S.workoutView 'setbyset'), picked in Settings or the
// workout's Layout menu; it is never the default. It draws nothing of its own logic: every change
// goes through the handlers Workout.jsx gives every layout (blockProps), as FocusView does. An
// exercise it has no design for (lib/set-by-set.ts fitsSetBySet) is drawn by Focus instead.

import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.js'
import { exerciseNameClass, exerciseNameFor, t } from '../lib/i18n.js'
import { exerciseNameText, fmtNum } from '../lib/format.js'
import { EFFORT, effortOf, warmupEffortOn, lastEntryFor, modeOf, setUnitsTotal, setsDoneActive } from '../lib/history.js'
import { isFailureSet, isWarmupRow, toggleFailure } from '../lib/workout-model.js'
import { weightIncrement, stepWeight } from '../lib/progression.js'
import { ownedWeightsFor, stepOwned } from '../lib/dumbbells.js'
import { sessionGymView } from '../lib/gym-inventory.js'
import { exView } from '../lib/ex-unit.js'
import { isOn } from '../lib/modules.js'
import { REST_MAX } from '../lib/duration.js'
import { youtubeSearchUrl } from '../lib/youtube.js'
import { clampSet, firstOpenSet, lastTimeFor, signed } from '../lib/set-by-set.ts'
import { barWeightSheet, effortPickerSheet, exerciseDetailSheet, exerciseHistorySheet, exerciseNoteSheet, menuSheet } from '../sheets.jsx'
import { adjustRestSheet } from '../components/RestTimer.jsx'
import { openExternal } from '../components/CustomMedia.jsx'
import Elapsed from '../components/Elapsed.jsx'
import Icon from '../components/Icon.jsx'
import './SetBySet.css'

const clock = sec => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const isDone = row => !!row?.done

// One big number you can also type: a tap selects it, the keyboard opens, Enter or leaving keeps it.
function BigNumber({ value, label, disabled, onCommit }) {
  const [draft, setDraft] = useState(null)
  const commit = () => {
    if (draft == null) return
    const v = Number(draft.replace(',', '.'))
    setDraft(null)
    if (Number.isFinite(v) && v >= 0 && v !== value) onCommit(v)
  }
  return <label className="sbs-num">
    <input className="sbs-num-in" inputMode="decimal" aria-label={label} disabled={disabled}
      value={draft ?? fmtNum(value)}
      onFocus={e => { setDraft(fmtNum(value)); e.currentTarget.select() }}
      onChange={e => setDraft(e.currentTarget.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    <span className="sbs-num-unit">{label}</span>
  </label>
}

function Steps({ label, disabled, onStep }) {
  return <div className="sbs-steps">
    <button type="button" className="sbs-step" aria-label={`${label} −`} disabled={disabled} onClick={() => onStep(-1)}><Icon name="minus" /></button>
    <button type="button" className="sbs-step" aria-label={`${label} +`} disabled={disabled} onClick={() => onStep(1)}><Icon name="plus" /></button>
  </div>
}

export default function SetBySet(props) {
  const { entryIdx, units, pointerEpoch, onSelectEntry, onAdvanceUnit, onToggle, onField, onMutateSet } = props
  const live = useStore(s => s.S)
  const A = live.active
  // In the exercise's own weight unit when it has one, as in FocusView.
  const S = exView(sessionGymView(live), A.entries[entryIdx]?.id)
  const entry = S.active.entries[entryIdx]
  const target = entry.target || {}
  const ex = exOr(entry.id)
  const cfg = { ...target, id: entry.id }

  // The set on screen: the one tapped, for this exercise, until the exercises move about
  // (pointerEpoch, as in FocusView); otherwise the first one not done.
  const [pointer, setPointer] = useState(null)
  const stored = pointer && pointer.epoch === pointerEpoch && pointer.idx === entryIdx ? pointer.set : null
  const open = firstOpenSet(entry)
  const setIdx = clampSet(entry, stored ?? open)
  const set = entry.sets[setIdx]
  const select = i => setPointer({ epoch: pointerEpoch, idx: entryIdx, set: clampSet(entry, i) })
  const follow = () => setPointer(null)
  const locked = !set.done && setIdx > open

  const timer = useUI(s => s.timer)
  const { addRest, skipRest } = useUI.getState()
  const resting = !!timer && timer.kind !== 'switch'

  // The rest is drawn here, above Set done, so the app's docked rest bar steps aside meanwhile.
  useEffect(() => {
    document.body.classList.add('sbs-on')
    return () => document.body.classList.remove('sbs-on')
  }, [])

  const unitIdx = units.findIndex(u => u.includes(entryIdx))
  const total = setUnitsTotal(A.entries)
  const done = setsDoneActive(A)
  const allDone = A.entries.length > 0 && A.entries.every(e => e.sets.length > 0 && e.sets.every(isDone))

  // Weight steps as everywhere else: the exercise's increment, or bell to bell over owned dumbbells.
  const loadStep = weightIncrement(cfg, S.unit)
  const owned = ownedWeightsFor(S, cfg)
  const stepLoad = (v, dir) => (owned ? stepOwned(owned, v, dir) : stepWeight(v, loadStep, dir))

  const last = lastEntryFor(S, entry.id)
  const lastTime = lastTimeFor(last, entry.sets, setIdx, fmtNum)

  const onProgress = ({ unitDone }) => {
    if (unitDone) onAdvanceUnit()
    follow()
  }
  const setDone = () => onToggle(setIdx, onProgress)
  const undo = () => onToggle(setIdx)

  // What comes after the set on screen: the next set here, or the next exercise's first open set.
  const nextLine = (() => {
    const row = entry.sets.slice(setIdx + 1).find(r => !r.done)
    if (row) return `${t('Set {0}', entry.sets.indexOf(row) + 1)} · ${fmtNum(num(row.w))} × ${fmtNum(num(row.r))}`
    for (const u of units.slice(unitIdx + 1).concat(units.slice(0, Math.max(0, unitIdx)))) {
      const e = A.entries[u[0] ?? -1]
      if (e && e.sets.some(r => !r.done)) return t('Next: {0}', exerciseNameText(exOr(e.id)))
    }
    return null
  })()

  const effort = effortOf(S)
  const effortDef = EFFORT[effort]
  const effortField = effortDef?.f
  const effortValue = effortField ? set[effortField] ?? null : null
  const showEffort = !!effortField && (warmupEffortOn(S) || !isWarmupRow(set))

  // Everything that isn't the set itself, in one menu (rule 5): the Focus layout's exercise menu,
  // plus what Focus keeps under the set (effort, failure, warm-up, delete).
  const openMenu = () => menuSheet({
    title: exerciseNameFor(ex),
    titleClass: exerciseNameClass(ex),
    sections: [
      { items: [
        { icon: 'plus', label: t('Add set'), onClick: () => { props.onAddSet(); follow() } },
        { icon: 'sunrise', label: t('Add warm-up set'), onClick: () => { props.onAddWarmup(); follow() } },
        { icon: 'note', label: entry.note ? t('Edit note') : t('Add note'), onClick: () => exerciseNoteSheet(entryIdx) },
        { icon: 'swap', label: t('Swap exercise'), onClick: props.onSwap, disabled: props.busy },
        { icon: 'history', label: t('History'), onClick: () => exerciseHistorySheet(entry.id) },
        { icon: 'info', label: t('Details'), onClick: () => exerciseDetailSheet(ex) },
      ] },
      { title: t('Set {0}', setIdx + 1), items: [
        showEffort && { icon: 'gauge', label: t(effortDef.hd),
          sub: effortValue != null ? fmtNum(effortValue) : undefined,
          onClick: () => effortPickerSheet(effort, effortValue, v => onField(setIdx, effortField, v)) },
        !isWarmupRow(set) && { icon: 'gauge', label: t('Taken to failure'), on: isFailureSet(set), onClick: () => onMutateSet(setIdx, toggleFailure) },
        { icon: 'flame', label: isWarmupRow(set) ? t('Mark as work set') : t('Mark as warm-up'),
          onClick: () => onMutateSet(setIdx, row => {
            const next = { ...row }
            if (isWarmupRow(next)) { delete next.phase; delete next.warmup } else { next.phase = 'warmup'; delete next.failure }
            return next
          }) },
        { icon: 'trash', label: t('Delete set'), danger: true, disabled: entry.sets.length <= 1, onClick: () => { props.onRemoveSetAt(setIdx); follow() } },
      ].filter(Boolean) },
      { more: [
        { title: t('Exercise'), items: [
          props.onProgressionSettings && { icon: 'slider', label: t('Exercise settings'), sub: t('Sets, reps, rest, progression'), onClick: props.onProgressionSettings },
          isOn(S, 'plates') && { icon: 'plate', label: t('Plate loading'), onClick: () => barWeightSheet(entry.id, cfg) },
          youtubeSearchUrl(ex) && { icon: 'play', label: t('Watch on YouTube'), sub: t('Opens a search for good form'), onClick: () => openExternal(youtubeSearchUrl(ex)) },
        ] },
        { title: t('This session'), items: [
          props.onNoProg && { icon: 'chartLineSlash', label: t('Don’t count for progression'), sub: t('This exercise, this session only'), on: entry.noProg === true, onClick: () => props.onNoProg?.(entry.noProg !== true) },
        ] },
      ] },
      { items: [{ icon: 'trash', label: t('Remove exercise'), onClick: props.onRemoveExercise, danger: true, disabled: props.busy }] },
    ],
  })

  // The whole workout (version B's board as a list): where each exercise stands, a tap goes there.
  const openBoard = () => menuSheet({
    title: A.name || t('Workout'),
    subtitle: t('{0} sets', done + '/' + total),
    sections: [
      { items: units.map((u, i) => {
        const names = u.map(k => exerciseNameText(exOr(A.entries[k]?.id))).join(' + ')
        const sets = u.flatMap(k => A.entries[k]?.sets || [])
        const finished = sets.length > 0 && sets.every(isDone)
        return {
          icon: finished ? 'checkCircle' : u.includes(entryIdx) ? 'target' : 'dumbbell',
          label: names,
          sub: `${u.length > 1 ? t('Superset {0} / {1}', i + 1, units.length) : t('Exercise {0} / {1}', i + 1, units.length)} · ${t('{0} sets', sets.filter(isDone).length + '/' + sets.length)}`,
          on: u.includes(entryIdx) ? true : undefined,
          onClick: () => { onSelectEntry(u[0] ?? 0); follow() },
        }
      }) },
      { items: [
        { icon: 'plusCircle', label: t('Add exercise'), onClick: props.onAddExercise },
        { icon: 'note', label: t('Add session note'), onClick: props.onSessionNote },
        { icon: 'more', label: t('Workout options'), onClick: props.onWorkoutOptions },
        { icon: 'chevronDown', label: t('Minimize'), onClick: props.onMinimize },
      ] },
      { items: [{ icon: 'flag', label: allDone ? t('Finish workout') : t('Finish workout early · {0} exercises', units.filter(u => u.every(k => (A.entries[k]?.sets || []).every(isDone))).length + '/' + units.length), onClick: props.onFinish }] },
    ],
  })

  // The primary button says what a tap does: the set on screen done, back to the set that's next,
  // or the end of the workout.
  const primary = allDone
    ? { label: t('Finish workout'), icon: 'flag', onClick: props.onFinish }
    : set.done || locked
      ? { label: t('Next set'), icon: 'chevronRight', onClick: follow }
      : { label: t('Set done'), icon: 'check', onClick: setDone }

  // A new exercise starts at the top of the page, like a new card does.
  useEffect(() => { if (typeof window.scrollTo === 'function') window.scrollTo(0, 0) }, [entryIdx])

  const warm = isWarmupRow(set)
  const workNo = entry.sets.slice(0, setIdx + 1).filter(r => isWarmupRow(r) === warm).length
  const workTotal = entry.sets.filter(r => isWarmupRow(r) === warm).length

  return <div className="sbs" data-testid="set-by-set">
    <header className="sbs-hdr">
      <button type="button" className="sbs-board" aria-label={t('Exercises')} onClick={openBoard}><Icon name="list" /></button>
      <span className="sbs-title">{A.name || t('Workout')}</span>
      <span className="sbs-meta">{t('{0} sets', done + '/' + total)}</span>
      <span className="sbs-meta sbs-clock"><Elapsed start={A.start} pausedAt={A.pausedAt || 0} /></span>
    </header>
    <div className="sbs-prog" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'done' : i === done ? 'cur' : ''} />)}
    </div>

    <div className="sbs-ex">
      <div className="sbs-ex-of">{t('Exercise {0} of {1}', unitIdx + 1, units.length)}</div>
      <div className="sbs-ex-row">
        <h2 className={'sbs-ex-name ' + exerciseNameClass(ex)}>{exerciseNameFor(ex)}</h2>
        <button type="button" className="sbs-more" aria-label={t('More')} onClick={openMenu}><Icon name="more" /></button>
      </div>
    </div>

    <section className={'sbs-set' + (set.done ? ' is-done' : '') + (locked ? ' is-locked' : '')} aria-label={t('Set {0} of {1}', setIdx + 1, entry.sets.length)}>
      <div className="sbs-set-of">{warm ? `${t('Warm-up')} ${workNo}/${workTotal}` : t('Set {0} of {1}', workNo, workTotal)}
        {isFailureSet(set) && <span className="sbs-flag">{t('Taken to failure')}</span>}</div>
      <div className="sbs-fields">
        <div className="sbs-field">
          <BigNumber value={num(set.w)} label={S.unit} disabled={locked} onCommit={v => onField(setIdx, 'w', v)} />
          <Steps label={S.unit} disabled={locked} onStep={dir => onField(setIdx, 'w', Math.max(0, stepLoad(num(set.w), dir)))} />
        </div>
        <div className="sbs-field">
          <BigNumber value={num(set.r)} label={t('reps')} disabled={locked} onCommit={v => onField(setIdx, 'r', Math.round(v))} />
          <Steps label={t('reps')} disabled={locked} onStep={dir => onField(setIdx, 'r', Math.max(0, num(set.r) + dir))} />
        </div>
      </div>
      {lastTime && <div className="sbs-last">
        <span className="sbs-last-k">{t('Last time')}</span>
        <span className="sbs-last-v">{lastTime.text}</span>
        {lastTime.delta != null && <span className={'sbs-last-d' + (lastTime.delta < 0 ? ' down' : '')}>{signed(lastTime.delta, fmtNum)} {S.unit}</span>}
      </div>}
      {locked && <p className="sbs-note" role="status">{t('Complete set {0} to edit this one.', open + 1)}</p>}
    </section>

    <footer className="sbs-foot">
      <div className="sbs-chips" role="group" aria-label={t('Sets')}>
        {entry.sets.map((row, i) => <button type="button" key={i}
          className={'sbs-chip' + (i === setIdx ? ' cur' : '') + (row.done ? ' done' : '') + (isWarmupRow(row) ? ' warm' : '')}
          aria-current={i === setIdx ? 'step' : undefined} onClick={() => select(i)}>
          <span className="sbs-chip-k">{isWarmupRow(row) ? t('Warm-up') : t('Set {0}', i + 1)}{row.done && <Icon name="check" />}</span>
          <span className="sbs-chip-v">{i === setIdx && !row.done ? t('Current') : `${fmtNum(num(row.w))} × ${fmtNum(num(row.r))}`}</span>
        </button>)}
      </div>

      {resting && timer ? <div className={'sbs-rest' + (timer.ready ? ' ready' : '') + (timer.paused ? ' paused' : '')} style={{ '--p': String(Math.max(0, Math.min(1, timer.left / (timer.total || 1)))) }}>
        <button type="button" className="sbs-rest-clock" onClick={adjustRestSheet}
          aria-label={(timer.ready ? t('Ready') : clock(timer.left)) + '. ' + t('Change the time left')}>
          <span className="sbs-rest-k">{timer.paused ? t('Paused') : t('Rest')}</span>
          <span className="sbs-rest-t">{timer.ready ? t('Ready') : clock(timer.left)}</span>
        </button>
        <button type="button" className="sbs-pill" aria-label={t('More time') + ', ' + t('{0} seconds', 15)}
          disabled={!timer.ready && timer.left >= REST_MAX} onClick={() => addRest(15)}>+15s</button>
        <button type="button" className="sbs-pill" onClick={() => skipRest()}>{timer.ready ? t('Dismiss') : t('Skip')}</button>
      </div> : set.done ? <div className="sbs-after">
        <span className="sbs-after-k">{t('Completed')}</span>
        <button type="button" className="sbs-pill" onClick={undo}>{t('Undo')}</button>
      </div> : nextLine ? <div className="sbs-after">
        <span className="sbs-after-k">{t('Up next')}</span>
        <span className="sbs-after-v">{nextLine}</span>
      </div> : null}

      <button type="button" className="sbs-done" data-tour="tick" onClick={primary.onClick}><Icon name={primary.icon} />{primary.label}</button>
    </footer>
  </div>
}
