import { useEffect, useRef, useState } from 'react'
import type { Calculator } from '../hooks/useCalculator'
import { formatEuro } from '../lib/format'

export function Toolbar({ calc }: { calc: Calculator }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(t)
  }, [toast])

  const downloadPdf = async () => {
    setBusy(true)
    try {
      const { downloadPdf } = await import('../lib/pdf')
      downloadPdf(calc.safeInputs, calc.result, calc.config)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="toolbar">
      <div className="saved" ref={ref}>
        <button type="button" className="btn btn--ghost-light" aria-expanded={open} onClick={() => setOpen(!open)}>
          Saved ({calc.scenarios.length})
        </button>
        {open && (
          <div className="saved__panel" role="dialog" aria-label="Saved calculations">
            <form
              className="saved__form"
              onSubmit={(e) => {
                e.preventDefault()
                calc.save(name || `${formatEuro(calc.inputs.property.price, 0)} apartment`)
                setName('')
                setToast('Calculation saved')
              }}
            >
              <input className="field__input saved__input" placeholder="Name, e.g. Vrolikstraat 423-D" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name for this calculation" />
              <button type="submit" className="btn btn--primary btn--sm">Save current</button>
            </form>
            {calc.scenarios.length === 0 ? (
              <p className="saved__empty">No saved calculations yet. They're stored in this browser only.</p>
            ) : (
              <ul className="saved__list">
                {calc.scenarios.map((s) => (
                  <li key={s.id}>
                    <div>
                      <div className="saved__name">{s.name}</div>
                      <div className="saved__meta">
                        {formatEuro(s.inputs.property.price, 0)} · {new Date(s.savedAt).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })}
                      </div>
                    </div>
                    <div className="saved__actions">
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => { calc.load(s); setOpen(false); setToast(`Loaded "${s.name}"`) }}>Load</button>
                      <button type="button" className="btn btn--ghost btn--sm btn--danger" aria-label={`Delete ${s.name}`} onClick={() => calc.remove(s.id)}>Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn btn--ghost-light"
        onClick={() => {
          if (window.confirm('Reset all inputs and rules to the default values?')) {
            calc.reset()
            setToast('Calculator reset')
          }
        }}
      >
        Reset
      </button>
      <button type="button" className="btn btn--primary" onClick={downloadPdf} disabled={busy}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0l-3-3m3 3l3-3M3 12.5h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {busy ? 'Preparing…' : 'Download PDF'}
      </button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
