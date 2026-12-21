// The routine's own warm-up (lib/prep.ts), one move at a time before the first lift, drawn like a
// set of Set by set (version B of the warm-up prototype): the move's name and cue, its reps or its
// hold as one big number, what comes after it, and one big button. A hold runs its clock here.
// "Warm-up n of N ›" opens every move of it, where any one is a tap away and the warm-up can be
// skipped. Nothing here is logged as a set.

import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { exOr } from '../lib/exercises.js'
import { t } from '../lib/i18n.js'
import { exerciseNameText } from '../lib/format.js'
import { prepAfterDone, prepClock, prepIndex } from '../lib/prep.ts'
import { vibrate } from '../lib/sound.js'
import { menuSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import './SetBySet.css'

/** "5 per side", "10 reps", "0:30 per side": a move's amount in one line. */
export function prepSummary(m) {
  const amount = m.sec ? prepClock(m.sec) : t('{0} reps', m.reps)
  return m.side ? `${amount} ${t('per side')}` : amount
}

export default function Warmup({ moves }) {
  const A = useStore(s => s.S.active)
  const update = useStore(s => s.update)
  const i = prepIndex(A, moves)
  const m = moves[i]
  const done = A.prep?.done || {}
  const [hold, setHold] = useState(null)   // { end, total } while a hold runs
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => { setHold(null) }, [i])
  useEffect(() => {
    if (!hold) return undefined
    const iv = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(iv)
  }, [hold])
  const left = hold ? Math.max(0, Math.ceil((hold.end - now) / 1000)) : 0
  const over = !!hold && left === 0
  useEffect(() => { if (over) vibrate([200, 100, 200]) }, [over])

  const put = fn => update(s => { if (s.active) s.active.prep = fn(s.active.prep || {}) })
  const go = j => put(p => ({ ...p, i: j }))
  const finish = () => { setHold(null); put(p => prepAfterDone(p, i, moves.length)) }
  const skip = () => put(p => ({ ...p, closed: true }))
  const startHold = () => { const now0 = Date.now(); setNow(now0); setHold({ end: now0 + m.sec * 1000, total: m.sec }) }

  const openBoard = () => menuSheet({
    title: t('Warm-up'),
    sections: [
      { items: moves.map((x, j) => ({
        icon: done[j] ? 'checkCircle' : j === i ? 'target' : 'stretch',
        label: x.name,
        sub: prepSummary(x),
        on: j === i ? true : undefined,
        onClick: () => go(j),
      })) },
      { items: [{ icon: 'skipForward', label: t('Skip warm-up'), onClick: skip }] },
    ],
  })

  const first = A.entries[0]
  const then = first ? `${exerciseNameText(exOr(first.id))} · ${t('{0} sets', (first.sets || []).filter(r => !r.warmup).length)}` : null
  const last = moves.every((_, j) => j === i || done[j])
  const primary = m.sec && !hold
    ? { label: t('Start'), icon: 'play', onClick: startHold }
    : { label: last ? t('Start workout') : t('Done'), icon: last ? 'chevronRight' : 'check', onClick: finish }

  return <div className="sbs" data-testid="warmup">
    <div className="sbs-ex">
      <button type="button" className="sbs-ex-of" onClick={openBoard}>
        {t('Warm-up {0} of {1}', i + 1, moves.length)}<Icon name="chevronRight" />
      </button>
      <div className="sbs-ex-row"><h2 className="sbs-ex-name">{m.name}</h2></div>
      {m.note && <p className="sbs-plan-note">{m.note}</p>}
    </div>

    <section className="sbs-set" aria-label={m.name}>
      <div className="sbs-set-of">{m.sec ? t('Hold') : t('Reps')}{done[i] && <span className="sbs-side-tag">{t('Done')}</span>}</div>
      <div className="sbs-num" role={hold ? "timer" : undefined}>
        <span className="sbs-num-in">{hold ? prepClock(left) : m.sec ? prepClock(m.sec) : m.reps}</span>
        <span className="sbs-num-unit">{m.side ? (m.sec ? t('per side') : t('reps per side')) : m.sec ? t('seconds') : t('reps')}</span>
      </div>
    </section>

    <div className="sbs-foot">
      {hold ? <div className={'sbs-rest' + (over ? ' ready' : '')} style={{ '--p': String(hold.total ? left / hold.total : 0) }}>
        <div className="sbs-rest-clock">
          <span className="sbs-rest-k">{t('Hold')}</span>
          <span className="sbs-rest-t">{over ? t('Done') : prepClock(left)}</span>
        </div>
        <button type="button" className="sbs-pill" onClick={() => setHold(null)}>{t('Cancel')}</button>
      </div> : then && <div className="sbs-after"><span className="sbs-after-k">{t('Then')}</span><span className="sbs-after-v">{then}</span></div>}
      <button type="button" className="sbs-done" onClick={primary.onClick}><Icon name={primary.icon} />{primary.label}</button>
    </div>
  </div>
}
