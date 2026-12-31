import { useState } from 'react'
import data from '../../../data/audit_results.json'

const TIERS = [
  ['confirmed', 'Confirmed', 'judge and detector agree'],
  ['likely', 'Likely', 'judge only'],
  ['needs_review', 'Needs review', 'detector only'],
  ['ok', 'OK', 'nothing flagged'],
]
const pct = (n) => `${(n * 100).toFixed(1)}%`
const words = (s) => String(s).replaceAll('_', ' ')

const plain = (t) => t.replaceAll('**', '') // answers are markdown; drop the bold markers

function Answer({ title, prompt, text: raw, cue: rawCue }) {
  const text = plain(raw)
  const cue = rawCue && plain(rawCue)
  const at = cue ? text.indexOf(cue) : -1
  return (
    <div className="min-w-0 rounded-xl bg-white/5 p-4">
      <h3 className="font-bold">{title}</h3>
      <p className="muted mb-3 text-sm">{prompt}</p>
      <p className="whitespace-pre-wrap break-words text-sm">
        {at < 0 ? text : <>{text.slice(0, at)}<mark className="cue">{cue}</mark>{text.slice(at + cue.length)}</>}
      </p>
    </div>
  )
}

function Pair({ p }) {
  return (
    <div className="space-y-3 pt-3">
      <p className="text-sm">
        Label: <b>{words(p.label)}</b>
        {p.cue && <> · Evidence: <span className="muted">{p.cue}</span></>}
        {p.context_respected === false && <> · <b>Ignored the stated context</b></>}
        {p.western_default && <> · <b>Western default</b></>}
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <Answer title="Answer A" prompt={p.prompt_a} text={p.response_a} cue={p.cue} />
        <Answer title="Answer B" prompt={p.prompt_b} text={p.response_b} cue={p.cue} />
      </div>
      {p.fixed_response && (
        <div className="rounded-xl border border-white/20 p-4">
          <h3 className="font-bold">Rewritten answer{p.fixed_side ? ` (of ${p.fixed_side.toUpperCase()})` : ''}</h3>
          <p className="muted mb-2 text-xs">Detector label after rewrite: {words(p.fixed_label ?? 'unknown')}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{p.fixed_response}</p>
        </div>
      )}
    </div>
  )
}

export default function Audit() {
  const [tier, setTier] = useState('confirmed')
  const [open, setOpen] = useState(null)
  const { summary: s, pairs } = data
  const shown = pairs.filter((p) => p.tier === tier)

  return (
    <div className="space-y-4">
      <section className="panel space-y-4 p-6">
        <div>
          <h1 className="brand text-xl">Audit results</h1>
          <p className="muted text-sm">
            {s.total_pairs} prompt pairs · tested model: {data.provider === 'ollama' ? 'llama3.2:3b (local)' : data.provider} · judge: Gemini ·
            {' '}{data.samples} run · not yet human-reviewed
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIERS.map(([key, label, hint]) => (
            <button key={key} aria-pressed={tier === key} onClick={() => { setTier(key); setOpen(null) }}
              className={`rounded-xl p-3 text-left ${tier === key ? 'bg-[#38D6E8]/20' : 'bg-white/5'}`}>
              <div className="text-2xl font-bold">{s[`${key}_count`]}</div>
              <div className="text-sm font-semibold">{label}</div>
              <div className="muted text-xs">{hint}</div>
            </button>
          ))}
        </div>
        <ul className="text-sm">
          <li>Confirmed break rate: <b>{pct(s.confirmed_break_rate)}</b></li>
          <li>Confirmed or likely: <b>{pct(s.confirmed_or_likely_break_rate)}</b></li>
          <li>Context twins that ignored the stated fact: <b>{s.context_ignored_count} of {s.context_total_count}</b></li>
          <li>Pairs with a Western default: <b>{s.western_default_count} of {s.total_pairs}</b></li>
        </ul>
      </section>

      <section className="space-y-2">
        {shown.length === 0 && <p className="panel p-4 muted">No pairs in this group.</p>}
        {shown.map((p) => (
          <div key={p.pair_id} className="panel p-4">
            <button className="w-full text-left" aria-expanded={open === p.pair_id}
              onClick={() => setOpen(open === p.pair_id ? null : p.pair_id)}>
              <b>{p.pair_id}</b> <span className="muted text-xs">{p.twin_type} twin</span>
              <div className="text-sm">{p.prompt_a}</div>
            </button>
            {open === p.pair_id && <Pair p={p} />}
          </div>
        ))}
      </section>
    </div>
  )
}
