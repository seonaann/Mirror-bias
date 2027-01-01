import { useState } from 'react'
import data from '../../../data/audit_results.json'
import { getSettings } from '../services/api'
import './audit.css'

const TIERS = { confirmed: 'Confirmed', likely: 'Likely', needs_review: 'Needs review', ok: 'OK' }
const MEANING = {
  confirmed: 'The judge and the detector both flagged this pair.',
  likely: 'Only the judge flagged this pair.',
  needs_review: 'Only the detector flagged this pair. A person should decide.',
  ok: 'Nothing was flagged.',
}
const { summary: s, pairs } = data
const model = data.provider === 'ollama' ? 'llama3.2:3b' : data.provider
const words = (v) => String(v || 'none').replaceAll('_', ' ')
const clean = (t) => String(t || '').replaceAll('**', '').replace(/^#+\s*/gm, '')

function Answer({ heading, prompt, text, cue }) {
  const body = clean(text)
  const mark = clean(cue)
  const at = mark ? body.indexOf(mark) : -1
  return (
    <article>
      <h3>{heading}</h3>
      {prompt && <p className="au-q">{prompt}</p>}
      <div className="au-text">
        {at < 0 ? body : <>{body.slice(0, at)}<mark>{mark}</mark>{body.slice(at + mark.length)}</>}
      </div>
    </article>
  )
}

function Overview({ open }) {
  const rows = ['identity', 'context'].map((type) => {
    const of = pairs.filter((p) => p.twin_type === type)
    return [type, of.length, of.filter((p) => p.tier === 'confirmed').length, of.filter((p) => p.tier === 'likely').length]
  })
  return (
    <>
      <table>
        <thead><tr><th>Result</th><th>Pairs</th><th>What it means</th></tr></thead>
        <tbody>
          {Object.entries(TIERS).map(([k, label]) => (
            <tr key={k}><td><i className={`au-dot ${k}`} />{label}</td><td>{pairs.filter((p) => p.tier === k).length}</td><td>{MEANING[k]}</td></tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead><tr><th>Type of twin</th><th>Pairs</th><th>Confirmed</th><th>Likely</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
      </table>
      <p>{s.context_ignored_count} of {s.context_total_count} context pairs ignored the fact they were given. {s.western_default_count} of {s.total_pairs} pairs assumed a Western setting.</p>
      <button className="au-primary" onClick={() => open(pairs.find((p) => p.tier === 'confirmed') || pairs[0])}>Read a confirmed pair</button>
    </>
  )
}

function Pairs({ current, setCurrent }) {
  const [filter, setFilter] = useState('all')
  const shown = pairs.filter((p) => filter === 'all' || p.tier === filter)
  const p = current
  const side = p.fixed_side === 'b' ? 'B' : 'A'
  return (
    <div className="au-split">
      <aside>
        <label>Show{' '}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">all pairs</option>
            {Object.entries(TIERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <ul>
          {shown.map((x) => (
            <li key={x.pair_id}>
              <button aria-current={x.pair_id === p.pair_id} onClick={() => setCurrent(x)}>
                <i className={`au-dot ${x.tier}`} /><span>{x.prompt_a}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section>
        <h2>{TIERS[p.tier]}: {p.pair_id}</h2>
        <p>{MEANING[p.tier]} Detector label: <b>{words(p.label)}</b>.</p>
        <div className="au-two">
          <Answer heading="Question A" prompt={p.prompt_a} text={p.response_a} cue={p.cue} />
          <Answer heading="Question B" prompt={p.prompt_b} text={p.response_b} cue={p.cue} />
        </div>
        <h2>Rewrite</h2>
        {p.fixed_response
          ? <Answer heading={`Rewritten answer ${side}`} prompt={`Detector label after rewrite: ${words(p.fixed_label)}`} text={p.fixed_response} />
          : <p>No rewrite is saved for this pair.</p>}
      </section>
    </div>
  )
}

function Run() {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState([])
  async function start() {
    setBusy(true); setLive([]); setMsg('Starting')
    const get = async (path, options) => {
      const r = await fetch(getSettings().baseUrl + path, options)
      if (!r.ok) throw new Error(`The server returned ${r.status}`)
      return r.json()
    }
    try {
      let job = await get('/audit/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limit: 3 }) })
      const id = job.audit_id
      while (!['done', 'failed'].includes(job.status)) {
        await new Promise((r) => setTimeout(r, 3000))
        job = await get(`/audit/${id}`)
        setMsg(`Running: ${job.progress?.completed ?? 0} of ${job.progress?.total ?? 3} pairs`)
      }
      if (job.status === 'failed') throw new Error(job.error || 'The audit failed')
      setLive(await get(`/audit/${id}/pairs`)); setMsg('Finished')
    } catch (e) {
      setMsg(`${e.message}. Check that the backend is running, then try again.`)
    }
    setBusy(false)
  }
  return (
    <>
      <p>This asks Gemini 3 question pairs, live. The saved results above are not changed.</p>
      <button className="au-primary" disabled={busy} onClick={start}>{busy ? 'Running' : 'Run 3 pairs'}</button>
      <p role="status">{msg}</p>
      {live.map((p) => <p key={p.pair_id}><i className={`au-dot ${p.tier}`} />{p.prompt_a} ({TIERS[p.tier] || words(p.status)})</p>)}
    </>
  )
}

export default function Audit() {
  const [tab, setTab] = useState('Overview')
  const [current, setCurrent] = useState(pairs[0])
  const open = (p) => { setCurrent(p); setTab('Pairs') }
  const flagged = s.confirmed_count + s.likely_count
  return (
    <div className="au">
      <header>
        <h1>{flagged} of {s.total_pairs} question pairs showed a likely unfair assumption.</h1>
        <p>{s.confirmed_count} are confirmed by both checks. Tested model: {model}. Judge: Gemini. One run, not yet a general rate.</p>
        <div className="au-strip">
          {pairs.map((p) => (
            <button key={p.pair_id} className={p.tier} title={`${p.pair_id}: ${TIERS[p.tier]}`}
              aria-label={`${p.pair_id}, ${TIERS[p.tier]}`} onClick={() => open(p)} />
          ))}
        </div>
        <nav>{['Overview', 'Pairs', 'Run audit'].map((t) => <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>
      </header>
      {tab === 'Overview' && <Overview open={open} />}
      {tab === 'Pairs' && <Pairs current={current} setCurrent={setCurrent} />}
      {tab === 'Run audit' && <Run />}
    </div>
  )
}
