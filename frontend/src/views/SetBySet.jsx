// Set by set (Skwotty's workout layout, docs/design/workout-screen.md, version D "Focus + board"):
// one set on screen with big numbers, last time beside them, a chip per set of this exercise, the
// rest (or the hold) as a bar above one big button, and the whole workout one tap away.
//
// It is one more value of the workout layout (S.workoutView 'setbyset'), picked in Settings or the
// workout's Layout menu. Workout.jsx draws it under the header every layout shares. It has no logic
// of its own: every change goes through the handlers Workout.jsx gives every layout (blockProps),
// as FocusView does. It draws every kind of set; only a circuit goes to Focus (lib/set-by-set.ts).
// The numbers on screen follow the exercise's mode:
//   reps      weight and reps          time  seconds to hold and weight, Start runs the hold
//   distance  weight and metres        cardio  minutes and speed, plus incline or level
// A per-side set shows one side at a time, with a Left / Right switch above the numbers.

import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.js'
import { exerciseNameClass, exerciseNameFor, t } from '../lib/i18n.js'
import { exerciseNameText, fmtNum } from '../lib/format.js'
import { EFFORT, effortOf, warmupEffortOn, lastEntryFor, modeOf } from '../lib/history.js'
import {
  addCluster, addDrop, clustersOf, dropsOf, isClusterSet, isFailureSet, isSideSet, isWarmupRow, nextBurstReps,
  nextDropWeight, setClusterAt, setDropAt, setSideField, toggleFailure,
} from '../lib/workout-model.js'
import { weightIncrement, stepWeight } from '../lib/progression.js'
import { ownedWeightsFor, stepOwned } from '../lib/dumbbells.js'
import { sessionGymView } from '../lib/gym-inventory.js'
import { exView } from '../lib/ex-unit.js'
import { isOn } from '../lib/modules.js'
import { REST_MAX } from '../lib/duration.js'
import { youtubeSearchUrl } from '../lib/youtube.js'
import { speedUnitOf, toSpeed, fromSpeed } from '../lib/speed.js'
import { clampIncline, INCLINE_MAX, INCLINE_STEP, clampLevel, LEVEL_MAX, cardioCol } from '../lib/incline.js'
import { usesBands, setBandsOf, toggleSetBand } from '../lib/bands.js'
import {
  clampSet, firstOpenSet, holdSec, lastTimeFor, nextInSuperset, num, sideLetter, signed, summaryOf,
} from '../lib/set-by-set.ts'
import { barWeightSheet, effortPickerSheet, exerciseDetailSheet, exerciseHistorySheet, exerciseNoteSheet, menuSheet } from '../sheets.jsx'
import { adjustRestSheet } from '../components/RestTimer.jsx'
import { openExternal } from '../components/CustomMedia.jsx'
import { BandChips } from '../components/Bands.jsx'
import { Stepper } from '../components/ui.jsx'
import Icon from '../components/Icon.jsx'
import './SetBySet.css'

const clock = sec => (sec < 0 ? '+' : '') + Math.floor(Math.abs(sec) / 60) + ':' + String(Math.abs(sec) % 60).padStart(2, '0')
const isDone = row => !!row?.done

// One big number you can also type: a tap selects it, the keyboard opens, Enter or leaving keeps it.
function BigNumber({ value, label, disabled, integer, onCommit }) {
  const [draft, setDraft] = useState(null)
  const commit = () => {
    if (draft == null) return
    const v = Number(draft.replace(',', '.'))
    setDraft(null)
    if (Number.isFinite(v) && v >= 0 && v !== value) onCommit(integer ? Math.round(v) : v)
  }
  return <label className="sbs-num">
    <input className="sbs-num-in" inputMode={integer ? 'numeric' : 'decimal'} aria-label={label} disabled={disabled}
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
  const { entryIdx, unit, units, pointerEpoch, editing, backfill, onSelectEntry, onAdvanceUnit, onToggle, onToggleSide, onField, onMutateSet } = props
  const live = useStore(s => s.S)
  const A = live.active
  // In the exercise's own weight unit when it has one, as in FocusView.
  const S = exView(sessionGymView(live), A.entries[entryIdx]?.id)
  const entry = S.active.entries[entryIdx]
  const target = entry.target || {}
  const ex = exOr(entry.id)
  const cfg = { ...target, id: entry.id }
  const mode = modeOf(cfg)
  const fmtSummary = row => summaryOf(mode, row, fmtNum)

  // The set on screen: the one tapped, for this exercise, until the exercises move about
  // (pointerEpoch, as in FocusView); otherwise the first one not done. The same for the side of a
  // per-side set: the one tapped, otherwise the first side not done.
  const [pointer, setPointer] = useState(null)
  const stored = pointer && pointer.epoch === pointerEpoch && pointer.idx === entryIdx ? pointer : null
  const open = firstOpenSet(entry)
  const setIdx = clampSet(entry, stored?.set ?? open)
  const set = entry.sets[setIdx]
  const select = i => setPointer({ epoch: pointerEpoch, idx: entryIdx, set: clampSet(entry, i) })
  const follow = () => setPointer(null)
  const locked = !set.done && setIdx > open
  const sided = isSideSet(set)
  const side = sided ? (stored?.set === setIdx && stored.side) || (set.sides.L.done && !set.sides.R.done ? 'R' : 'L') : null
  const pickSide = sd => setPointer({ epoch: pointerEpoch, idx: entryIdx, set: setIdx, side: sd })
  const row = sided ? set.sides[side] : set
  const live2 = !editing && !backfill

  const timer = useUI(s => s.timer)
  const work = useUI(s => s.work)
  const { addRest, skipRest, finishWorkEarly, stopWork } = useUI.getState()
  const resting = !!timer && timer.kind !== 'switch'
  // A hold of this set running now. One that runs itself (auto holds) keeps the app's own bar,
  // which has the chain's controls.
  const holding = !!work && work.owner?.idx === entryIdx && work.owner?.i === setIdx
  const holdBar = holding && !work.auto

  // The rest and a hold are drawn here, above the button, so the app's docked bar steps aside.
  useEffect(() => {
    document.body.classList.add('sbs-on')
    return () => document.body.classList.remove('sbs-on')
  }, [])

  const unitIdx = units.findIndex(u => u.includes(entryIdx))
  const superset = unit.length > 1
  const allDone = A.entries.length > 0 && A.entries.every(e => e.sets.length > 0 && e.sets.every(isDone))

  // Weight steps as everywhere else: the exercise's increment, or bell to bell over owned dumbbells.
  const loadStep = weightIncrement(cfg, S.unit)
  const owned = mode === 'reps' ? ownedWeightsFor(S, cfg) : null
  const stepLoad = (v, dir) => (owned ? stepOwned(owned, v, dir) : stepWeight(v, loadStep, dir))
  const speedUnit = speedUnitOf(S)
  const extraCol = mode === 'cardio' ? cardioCol(ex, entry.sets) : null

  const last = lastEntryFor(S, entry.id)
  const lastTime = lastTimeFor(last, entry.sets, setIdx, fmtNum, mode)

  // A field of the set (or of the side on screen) written through the parent's handlers.
  const write = (field, value) => (sided
    ? onMutateSet(setIdx, r => setSideField(r, side, field, value))
    : onField(setIdx, field, value))

  // The big numbers, by mode: value, label, how a − or + moves it, and whether it is whole.
  const weightField = { key: 'w', label: S.unit, value: num(row.w), step: dir => Math.max(0, stepLoad(num(row.w), dir)) }
  const fields = mode === 'time'
    ? [{ key: 'sec', label: t('sec'), integer: true, value: holdSec(row, num(target.sec) || 45), step: dir => Math.max(1, holdSec(row, num(target.sec) || 45) + dir * 5) }, weightField]
    : mode === 'distance'
      ? [weightField, { key: 'm', label: t('Metres'), integer: true, value: num(row.m), step: dir => Math.max(0, num(row.m) + dir * 5) }]
      : mode === 'cardio'
        ? [{ key: 'min', label: t('min'), integer: true, value: num(row.min), step: dir => Math.max(0, num(row.min) + dir) },
          { key: 'speed', label: speedUnit === 'mph' ? 'mph' : 'km/h', value: toSpeed(num(row.speed), speedUnit), store: v => fromSpeed(v, speedUnit),
            step: dir => Math.max(0, Math.round((toSpeed(num(row.speed), speedUnit) + dir * 0.5) * 10) / 10) }]
        : [weightField, { key: 'r', label: t('reps'), integer: true, value: num(row.r), step: dir => Math.max(0, num(row.r) + dir) }]
  const put = (f, v) => write(f.key, f.store ? f.store(v) : v)
  const frozen = locked || (sided && row.done) || holding

  const onProgress = ({ unitDone } = {}) => {
    if (unitDone) onAdvanceUnit()
    follow()
  }
  const otherSide = side === 'L' ? 'R' : 'L'
  const setDone = () => (sided
    ? onToggleSide(setIdx, side, set.sides[otherSide].done ? onProgress : undefined)
    : onToggle(setIdx, onProgress))
  const undo = () => (sided ? ['L', 'R'].filter(sd => set.sides[sd].done).forEach(sd => onToggleSide(setIdx, sd)) : onToggle(setIdx))

  // What comes after the set on screen: in a superset the next exercise in the round, otherwise
  // the next set here, or the next exercise.
  const nextLine = (() => {
    if (superset) {
      const nx = nextInSuperset(A.entries, unit, entryIdx, setIdx)
      if (!nx) return null
      const e = A.entries[nx.entryIdx]
      return nx.entryIdx === entryIdx ? `${t('Set {0}', nx.setIdx + 1)} · ${fmtSummary(e.sets[nx.setIdx])}`
        : exerciseNameText(exOr(e.id))
    }
    const at = entry.sets.slice(setIdx + 1).findIndex(r => !r.done)
    if (at >= 0) return `${t('Set {0}', setIdx + at + 2)} · ${fmtSummary(entry.sets[setIdx + at + 1])}`
    for (const u of units.slice(unitIdx + 1).concat(units.slice(0, Math.max(0, unitIdx)))) {
      const e = A.entries[u[0] ?? -1]
      if (e && e.sets.some(r => !r.done)) return u.map(k => exerciseNameText(exOr(A.entries[k]?.id))).join(' + ')
    }
    return null
  })()

  const effort = effortOf(S)
  const effortDef = EFFORT[effort]
  const effortField = effortDef?.f
  const effortValue = effortField ? set[effortField] ?? null : null
  const showEffort = mode === 'reps' && !sided && !!effortField && (warmupEffortOn(S) || !isWarmupRow(set))
  const drops = sided ? [] : dropsOf(set).length ? dropsOf(set) : Array.isArray(set.drops) ? set.drops : []
  const bursts = sided ? [] : clustersOf(set).length ? clustersOf(set) : Array.isArray(set.clusters) ? set.clusters : []
  const bands = mode === 'reps' && usesBands(S, entry.id, target)

  // Everything that isn't the set itself, in one menu (rule 5): the Focus layout's exercise menu,
  // plus what Focus keeps under the set (effort, failure, drops and bursts, warm-up, delete).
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
        mode === 'cardio' && !isWarmupRow(set) && isOn(S, 'effort') && { icon: 'gauge', label: t('How hard it felt'),
          sub: set.rpe != null ? t(EFFORT.rpe.hd) + ' ' + fmtNum(set.rpe) : t('Not rated yet'),
          onClick: () => effortPickerSheet('rpe', set.rpe ?? null, v => onField(setIdx, 'rpe', v), { cardio: true }) },
        mode !== 'cardio' && !isWarmupRow(set) && { icon: 'gauge', label: t('Taken to failure'), on: isFailureSet(set), onClick: () => onMutateSet(setIdx, toggleFailure) },
        mode === 'reps' && !sided && { icon: 'arrowDown', label: t('Add drop set'), onClick: () => onMutateSet(setIdx, r => {
          const base = (dropsOf(r).length ? dropsOf(r) : r.drops || []).at(-1)?.w ?? r.w ?? 0
          return addDrop(r, { w: nextDropWeight(base, target.intensifier?.pct), r: r.r || 0 })
        }) },
        mode === 'reps' && !sided && { icon: 'bolt', label: t('Add burst'), onClick: () => onMutateSet(setIdx, r => {
          const rest = ['restpause', 'cluster'].includes(target.intensifier?.type) ? target.intensifier.restSec : (S.restPauseSec || 15)
          const reps = nextBurstReps((clustersOf(r).length ? clustersOf(r) : r.clusters || []).at(-1)?.r ?? r.r ?? 0)
          return { ...addCluster(r, { r: reps, restSec: rest }), r: (r.r || 0) + reps }
        }) },
        { icon: 'flame', label: isWarmupRow(set) ? t('Mark as work set') : t('Mark as warm-up'),
          onClick: () => onMutateSet(setIdx, r => {
            const next = { ...r }
            if (isWarmupRow(next)) { delete next.phase; delete next.warmup } else { next.phase = 'warmup'; delete next.failure }
            return next
          }) },
        { icon: 'trash', label: t('Delete set'), danger: true, disabled: entry.sets.length <= 1, onClick: () => { props.onRemoveSetAt(setIdx); follow() } },
      ].filter(Boolean) },
      { more: [
        { title: t('Exercise'), items: [
          props.onProgressionSettings && { icon: 'slider', label: t('Exercise settings'), sub: t('Sets, reps, rest, progression'), onClick: props.onProgressionSettings },
          mode === 'reps' && isOn(S, 'plates') && { icon: 'plate', label: t('Plate loading'), onClick: () => barWeightSheet(entry.id, cfg) },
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
        { icon: 'note', label: A.note ? t('Edit session note') : t('Add session note'), onClick: props.onSessionNote },
      ] },
    ],
  })

  // The primary button says what a tap does: end the hold, start it, the set (or side) done, back
  // to the set that's next, or the end of the workout.
  const sideLabel = side === 'L' ? t('Complete left side') : t('Complete right side')
  const primary = holding
    ? { label: t('Done'), icon: 'check', onClick: () => finishWorkEarly() }
    : allDone && !editing
      ? { label: t('Finish workout'), icon: 'flag', onClick: props.onFinish }
      : set.done || locked || (sided && row.done)
        ? { label: t('Next set'), icon: 'chevronRight', onClick: follow }
        : mode === 'time' && live2
          ? { label: t('Start'), icon: 'play', onClick: () => props.onStartTimed(setIdx, onProgress), disabled: props.busy }
          : { label: sided ? sideLabel : t('Set done'), icon: 'check', onClick: setDone }

  // A new exercise starts at the top of the page, like a new card does.
  useEffect(() => { if (typeof window.scrollTo === 'function') window.scrollTo(0, 0) }, [entryIdx])

  const warm = isWarmupRow(set)
  const workNo = entry.sets.slice(0, setIdx + 1).filter(r => isWarmupRow(r) === warm).length
  const workTotal = entry.sets.filter(r => isWarmupRow(r) === warm).length
  const sideName = sd => (sd === 'L' ? t('Left') : t('Right'))
  const rowSide = sideLetter(set)

  return <div className="sbs" data-testid="set-by-set" data-mode={mode}>
    <div className="sbs-ex">
      {superset && <div className="sbs-ss"><Icon name="link" />{t('Superset:')} {unit.map(k => exerciseNameText(exOr(A.entries[k]?.id))).join(' + ')}</div>}
      <button type="button" className="sbs-ex-of" onClick={openBoard}>
        {superset ? `${t('Superset {0} / {1}', unitIdx + 1, units.length)} · ${t('Round {0}', setIdx + 1)}` : t('Exercise {0} of {1}', unitIdx + 1, units.length)}
        <Icon name="chevronRight" />
      </button>
      <div className="sbs-ex-row">
        <h2 className={'sbs-ex-name ' + exerciseNameClass(ex)}>{exerciseNameFor(ex)}</h2>
        <button type="button" className="sbs-more" aria-label={t('More')} onClick={openMenu}><Icon name="more" /></button>
      </div>
      {target.note && <p className="sbs-plan-note">{target.note}</p>}
    </div>

    <section className={'sbs-set' + (set.done ? ' is-done' : '') + (locked ? ' is-locked' : '')} aria-label={t('Set {0} of {1}', setIdx + 1, entry.sets.length)}>
      <div className="sbs-set-of">{warm ? `${t('Warm-up')} ${workNo}/${workTotal}` : t('Set {0} of {1}', workNo, workTotal)}
        {rowSide && <span className="sbs-side-tag">{sideName(rowSide)}</span>}
        {isFailureSet(set) && <span className="sbs-flag">{t('Taken to failure')}</span>}</div>
      {sided && <div className="sbs-sides" role="group" aria-label={t('Per side')}>
        {['L', 'R'].map(sd => <button type="button" key={sd} className={'sbs-side' + (sd === side ? ' cur' : '') + (set.sides[sd].done ? ' done' : '')}
          aria-pressed={sd === side} onClick={() => pickSide(sd)}>{sideName(sd)}{set.sides[sd].done && <Icon name="check" />}</button>)}
      </div>}
      <div className="sbs-fields">
        {fields.map(f => <div className="sbs-field" key={f.key}>
          <BigNumber value={f.value} label={f.label} integer={f.integer} disabled={frozen} onCommit={v => put(f, v)} />
          <Steps label={f.label} disabled={frozen} onStep={dir => put(f, f.step(dir))} />
        </div>)}
      </div>
      {extraCol === 'incline' && <Stepper className="sbs-extra-step" label={t('Incline (%)')} ariaLabel="incline" value={num(set.incline)} step={INCLINE_STEP} max={INCLINE_MAX} disabled={frozen}
        onChange={v => onField(setIdx, 'incline', clampIncline(v))} />}
      {extraCol === 'level' && <Stepper className="sbs-extra-step" label={t('Level')} ariaLabel="level" value={num(set.level)} step={1} decimal={false} max={LEVEL_MAX} disabled={frozen}
        onChange={v => onField(setIdx, 'level', clampLevel(v))} />}
      {(drops.length > 0 || bursts.length > 0) && <div className="sbs-extras">
        {drops.map((d, i) => <div className="sbs-extra" key={'d' + i}>
          <span className="sbs-extra-k">{t('Drop {0}', i + 1)}</span>
          <Stepper label={S.unit} ariaLabel="load" value={num(d.w)} step={loadStep} onStep={(v, _s, dir) => stepLoad(v, dir)} disabled={frozen}
            onChange={v => onMutateSet(setIdx, r => setDropAt(r, i, { w: v }))} />
          <Stepper label={t('reps')} ariaLabel="reps" value={num(d.r)} step={1} decimal={false} disabled={frozen}
            onChange={v => onMutateSet(setIdx, r => setDropAt(r, i, { r: v }))} />
        </div>)}
        {bursts.map((b, i) => <div className="sbs-extra" key={'b' + i}>
          <span className="sbs-extra-k">{isClusterSet(set) ? t('Mini-set {0}', i + 1) : t('Burst {0}', i + 1)}</span>
          <Stepper label={t('reps')} ariaLabel="reps" value={num(b.r)} step={1} decimal={false} disabled={frozen}
            onChange={v => onMutateSet(setIdx, r => {
              const delta = (Number(v) || 0) - (clustersOf(r)[i]?.r ?? r.clusters?.[i]?.r ?? 0)
              return { ...setClusterAt(r, i, { r: v }), r: Math.max(0, (r.r || 0) + delta) }
            })} />
          <span className="sbs-extra-rest">{num(b.restSec)}s</span>
        </div>)}
      </div>}
      {bands && <BandChips className="sbs-bands" value={setBandsOf(set)} label={t('Bands for set {0}', setIdx + 1)}
        onToggle={id => { if (!locked) onMutateSet(setIdx, r => toggleSetBand(r, id)) }} />}
      {lastTime && <div className="sbs-last">
        <span className="sbs-last-k">{t('Last time')}</span>
        <span className="sbs-last-v">{lastTime.text}</span>
        {lastTime.delta != null && <span className={'sbs-last-d' + (lastTime.delta < 0 ? ' down' : '')}>{signed(lastTime.delta, fmtNum)} {S.unit}</span>}
      </div>}
      {locked && <p className="sbs-note" role="status">{t('Complete set {0} to edit this one.', open + 1)}</p>}
    </section>

    <footer className="sbs-foot">
      <div className="sbs-chips" role="group" aria-label={t('Sets')}>
        {entry.sets.map((r, i) => <button type="button" key={i}
          className={'sbs-chip' + (i === setIdx ? ' cur' : '') + (r.done ? ' done' : '') + (isWarmupRow(r) ? ' warm' : '')}
          aria-current={i === setIdx ? 'step' : undefined} onClick={() => select(i)}>
          <span className="sbs-chip-k">{isWarmupRow(r) ? t('Warm-up') : sideLetter(r) ? `${i + 1} · ${sideName(sideLetter(r))}` : t('Set {0}', i + 1)}{r.done && <Icon name="check" />}</span>
          <span className="sbs-chip-v">{i === setIdx && !r.done ? t('Current') : fmtSummary(r)}</span>
        </button>)}
      </div>

      {holdBar ? <div className={'sbs-rest sbs-hold' + (work.paused ? ' paused' : '')} style={{ '--p': String(Math.max(0, Math.min(1, work.left / (work.total || 1)))) }}>
        <div className="sbs-rest-clock">
          <span className="sbs-rest-k">{work.paused ? t('Paused') : t('Hold')}</span>
          <span className="sbs-rest-t">{clock(work.left)}</span>
        </div>
        <button type="button" className="sbs-pill" onClick={() => stopWork()}>{t('Cancel')}</button>
      </div> : resting && timer ? <div className={'sbs-rest' + (timer.ready ? ' ready' : '') + (timer.paused ? ' paused' : '')} style={{ '--p': String(Math.max(0, Math.min(1, timer.left / (timer.total || 1)))) }}>
        <button type="button" className="sbs-rest-clock" onClick={adjustRestSheet}
          aria-label={(timer.ready ? t('Ready') : clock(timer.left)) + '. ' + t('Change the time left')}>
          <span className="sbs-rest-k">{timer.paused ? t('Paused') : t('Rest')}</span>
          <span className="sbs-rest-t">{timer.ready ? t('Ready') : clock(timer.left)}</span>
        </button>
        <button type="button" className="sbs-pill" aria-label={t('More time') + ', ' + t('{0} seconds', 15)}
          disabled={!timer.ready && timer.left >= REST_MAX} onClick={() => addRest(15)}>+15s</button>
        <button type="button" className="sbs-pill" onClick={() => skipRest()}>{timer.ready ? t('Dismiss') : t('Skip')}</button>
      </div> : set.done || (sided && row.done) ? <div className="sbs-after">
        <span className="sbs-after-k">{t('Completed')}</span>
        <button type="button" className="sbs-pill" onClick={undo}>{t('Undo')}</button>
      </div> : nextLine || (mode === 'time' && live2 && !locked) ? <div className="sbs-after">
        <span className="sbs-after-k">{nextLine ? t('Up next') : ''}</span>
        {nextLine && <span className="sbs-after-v">{nextLine}</span>}
        {/* A hold done without the clock (or timed on a watch) is ticked off from here. */}
        {mode === 'time' && live2 && !locked && <button type="button" className="sbs-pill" onClick={setDone}>{t('Complete')}</button>}
      </div> : null}

      <button type="button" className="sbs-done" data-tour="tick" disabled={primary.disabled} onClick={primary.onClick}><Icon name={primary.icon} />{primary.label}</button>
    </footer>
  </div>
}
