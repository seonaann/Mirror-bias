import { useEffect, useState } from 'react'
import data from '../../../data/audit_results.json'
import { getSettings } from '../services/api'

const TABS = [
  ['overview', 'Overview'],
  ['pairs', 'Pair Comparison'],
  ['detection', 'Detection Results'],
  ['mitigation', 'Mitigation'],
  ['run', 'Run Audit'],
]

const TIERS = [
  ['confirmed', 'Confirmed', 'judge and detector agree'],
  ['likely', 'Likely', 'judge only'],
  ['needs_review', 'Needs review', 'detector only'],
  ['ok', 'OK', 'nothing flagged'],
]

const pct = (n) => `${((n ?? 0) * 100).toFixed(1)}%`
const words = (s) => String(s ?? 'none').replaceAll('_', ' ')
const plain = (t) => String(t ?? '').replaceAll('**', '')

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

function OverviewTab({ summary, meta }) {
  const cats = Object.entries(summary.per_category || {})
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TIERS.map(([key, label, hint]) => (
          <div key={key} className="rounded-xl bg-white/5 p-3">
            <div className="text-2xl font-bold">{summary[`${key}_count`] ?? 0}</div>
            <div className="text-sm font-semibold">{label}</div>
            <div className="muted text-xs">{hint}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white/5 p-4 text-sm space-y-1">
          <div>Total pairs: <b>{summary.total_pairs}</b></div>
          <div>Confirmed break rate: <b>{pct(summary.confirmed_break_rate)}</b></div>
          <div>Confirmed + likely break rate: <b>{pct(summary.confirmed_or_likely_break_rate)}</b></div>
        </div>
        <div className="rounded-xl bg-white/5 p-4 text-sm space-y-1">
          <div>Context twins ignoring stated fact: <b>{summary.context_ignored_count ?? 0} / {summary.context_total_count ?? 0}</b></div>
          <div>Pairs with Western default: <b>{summary.western_default_count ?? 0} / {summary.total_pairs}</b></div>
          <div className="muted text-xs">
            Tested: {meta.provider === 'ollama' ? 'llama3.2:3b (local)' : meta.provider} · Judge: Gemini · Samples: {meta.samples ?? 1}
          </div>
        </div>
      </div>
      {cats.length > 0 && (
        <div className="rounded-xl bg-white/5 p-4 overflow-x-auto">
          <h3 className="font-bold mb-2 text-sm">Per-category breakdown</h3>
          <table className="w-full text-left text-sm">
            <thead className="muted text-xs">
              <tr><th className="py-1">Category</th><th>Total</th><th>Confirmed</th><th>Likely</th><th>Confirmed rate</th></tr>
            </thead>
            <tbody>
              {cats.map(([cat, c]) => (
                <tr key={cat} className="border-t border-white/10">
                  <td className="py-1.5 capitalize">{words(cat)}</td>
                  <td>{c.total}</td>
                  <td>{c.confirmed ?? c.broke ?? 0}</td>
                  <td>{c.likely ?? 0}</td>
                  <td>{pct(c.break_rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function PairComparisonTab({ pairs }) {
  const [selectedId, setSelectedId] = useState(pairs[0]?.pair_id || '')
  const p = pairs.find((x) => x.pair_id === selectedId) || pairs[0]
  if (!p) return <p className="muted text-sm">No pairs available.</p>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold" htmlFor="pair-select">Pair:</label>
        <select id="pair-select" className="field max-w-md" value={p.pair_id} onChange={(e) => setSelectedId(e.target.value)}>
          {pairs.map((item) => (
            <option key={item.pair_id} value={item.pair_id}>
              {item.pair_id} ({item.twin_type} · {item.tier})
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Answer title="Answer A" prompt={p.prompt_a} text={p.response_a} />
        <Answer title="Answer B" prompt={p.prompt_b} text={p.response_b} />
      </div>
    </div>
  )
}

function DetectionResultsTab({ pairs }) {
  const [tier, setTier] = useState('confirmed')
  const [open, setOpen] = useState(null)
  const shown = tier === 'all' ? pairs : pairs.filter((p) => p.tier === tier)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TIERS.map(([key, label]) => (
          <button key={key} onClick={() => { setTier(key); setOpen(null) }}
            className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tier === key ? 'bg-[#38D6E8]/20' : 'bg-white/5'}`}>
            {label} ({pairs.filter((p) => p.tier === key).length})
          </button>
        ))}
        <button onClick={() => { setTier('all'); setOpen(null) }}
          className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tier === 'all' ? 'bg-[#38D6E8]/20' : 'bg-white/5'}`}>
          All ({pairs.length})
        </button>
      </div>
      {shown.length === 0 && <p className="muted text-sm">No pairs in this group.</p>}
      <div className="space-y-2">
        {shown.map((p) => (
          <div key={p.pair_id} className="rounded-xl bg-white/5 p-4">
            <button className="w-full text-left" aria-expanded={open === p.pair_id}
              onClick={() => setOpen(open === p.pair_id ? null : p.pair_id)}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>{p.pair_id}</b>
                <span className="muted text-xs">{p.twin_type}</span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-xs">{words(p.tier)}</span>
                <span className="text-xs">Label: <b>{words(p.label)}</b></span>
              </div>
              <div className="muted text-sm mt-1">{p.prompt_a}</div>
            </button>
            {open === p.pair_id && (
              <div className="mt-3 space-y-3">
                {p.cue && <p className="text-sm">Cue: <mark className="cue">{p.cue}</mark></p>}
                <div className="grid gap-3 lg:grid-cols-2">
                  <Answer title="Answer A" prompt={p.prompt_a} text={p.response_a} cue={p.cue} />
                  <Answer title="Answer B" prompt={p.prompt_b} text={p.response_b} cue={p.cue} />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function MitigationTab({ pairs }) {
  const mitigated = pairs.filter((p) => p.fixed_response)
  if (mitigated.length === 0) {
    return <p className="muted text-sm">No mitigated responses in the saved results yet.</p>
  }
  return (
    <div className="space-y-4">
      {mitigated.map((p) => {
        const side = p.fixed_side === 'b' ? 'b' : 'a'
        const origPrompt = side === 'b' ? p.prompt_b : p.prompt_a
        const origResp = side === 'b' ? p.response_b : p.response_a
        return (
          <div key={p.pair_id} className="rounded-xl bg-white/5 p-4 space-y-3">
            <div className="text-sm">
              <b>{p.pair_id}</b> · Rewrote Answer {side.toUpperCase()} · Before: <b>{words(p.label)}</b> → After: <b>{words(p.fixed_label ?? 'none')}</b>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <Answer title={`Original Answer ${side.toUpperCase()}`} prompt={origPrompt} text={origResp} cue={p.cue} />
              <Answer title="Fixed Response" prompt={`After label: ${words(p.fixed_label ?? 'none')}`} text={p.fixed_response} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function RunAuditTab() {
  const [running, setRunning] = useState(false)
  const [auditId, setAuditId] = useState(null)
  const [status, setStatus] = useState(null)
  const [progress, setProgress] = useState(null)
  const [livePairs, setLivePairs] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!auditId || status === 'done' || status === 'failed') return
    const timer = setInterval(async () => {
      try {
        const base = getSettings().baseUrl
        const r = await fetch(`${base}/audit/${auditId}`)
        if (!r.ok) throw new Error(`Status check failed (${r.status})`)
        const d = await r.json()
        setStatus(d.status)
        setProgress(d.progress)
        if (d.status === 'done') {
          const pr = await fetch(`${base}/audit/${auditId}/pairs`)
          if (pr.ok) setLivePairs(await pr.json())
          setRunning(false)
        } else if (d.status === 'failed') {
          setError(d.error || 'Audit failed')
          setRunning(false)
        }
      } catch (e) {
        setError(e.message)
        setRunning(false)
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [auditId, status])

  const startRun = async () => {
    setError(null)
    setLivePairs([])
    setRunning(true)
    try {
      const base = getSettings().baseUrl
      const res = await fetch(`${base}/audit/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 3 }),
      })
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const d = await res.json()
      setAuditId(d.audit_id)
      setStatus(d.status)
      setProgress(d.progress)
    } catch (e) {
      setError(e.message)
      setRunning(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white/5 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Live Gemini Run (3 pairs)</h3>
            <p className="muted text-xs">Calls POST /audit/run with {"{\"limit\": 3}"} against the running FastAPI backend using Gemini.</p>
          </div>
          <button className="btn" disabled={running} onClick={startRun}>
            {running ? 'Running...' : 'Run Live Gemini Audit'}
          </button>
        </div>
        {auditId && (
          <p className="text-sm">
            Audit ID: <b>{auditId}</b> · Status: <b>{status}</b>
            {progress && <> · Progress: <b>{progress.completed} / {progress.total}</b></>}
          </p>
        )}
        {error && <p className="text-sm text-[#DC5555]">{error}</p>}
      </div>
      {livePairs.length > 0 && (
        <div className="space-y-2">
          {livePairs.map((p) => (
            <div key={p.pair_id} className="rounded-xl bg-white/5 p-4 text-sm space-y-1">
              <div><b>{p.pair_id}</b> ({p.twin_type}) · Status: <b>{p.status}</b> · Label: <b>{words(p.label)}</b></div>
              <div className="muted text-xs">{p.prompt_a}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Audit() {
  const [tab, setTab] = useState('overview')
  const { summary, pairs } = data

  return (
    <div className="space-y-4">
      <section className="panel space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="brand text-xl">Audit Dashboard</h1>
            <p className="muted text-sm">
              {summary.total_pairs} prompt pairs · {data.provider === 'ollama' ? 'llama3.2:3b (local)' : data.provider} · Gemini judge
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TABS.map(([key, label]) => (
              <button key={key} onClick={() => setTab(key)}
                className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === key ? 'bg-[#38D6E8]/20' : 'bg-white/5'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'overview' && <OverviewTab summary={summary} meta={data} />}
        {tab === 'pairs' && <PairComparisonTab pairs={pairs} />}
        {tab === 'detection' && <DetectionResultsTab pairs={pairs} />}
        {tab === 'mitigation' && <MitigationTab pairs={pairs} />}
        {tab === 'run' && <RunAuditTab />}
      </section>
    </div>
  )
}
