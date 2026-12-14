import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { explain, type InfoKey } from '../../lib/explanations'
import { useInfoCtx } from './infoContext'

const GAP = 8
const MARGIN = 8

/**
 * Small (i) button that explains a term. Opens on hover or keyboard focus,
 * and toggles on click or tap so it also works on touch screens.
 */
export function InfoTip({ k }: { k: InfoKey }) {
  const ctx = useInfoCtx()
  const id = useId()
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null)
  const open = hover || focus || pinned

  const close = useCallback(() => {
    setHover(false)
    setFocus(false)
    setPinned(false)
  }, [])

  const place = useCallback(() => {
    const btn = btnRef.current
    const pop = popRef.current
    if (!btn || !pop) return
    const b = btn.getBoundingClientRect()
    const w = pop.offsetWidth
    const h = pop.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const fitsBelow = b.bottom + GAP + h <= vh - MARGIN
    const above = !fitsBelow && b.top - GAP - h >= MARGIN
    const top = above ? b.top - GAP - h : Math.min(b.bottom + GAP, Math.max(MARGIN, vh - MARGIN - h))
    const left = Math.min(Math.max(b.left + b.width / 2 - w / 2, MARGIN), vw - w - MARGIN)
    setPos({ top, left, above })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    place()
    const onScroll = () => {
      const b = btnRef.current?.getBoundingClientRect()
      if (b && (b.bottom < 0 || b.top > window.innerHeight)) close()
      else place()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place, close])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        btnRef.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btnRef.current?.contains(t) && !popRef.current?.contains(t)) close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, close])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const enter = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return
    window.clearTimeout(closeTimer.current)
    setHover(true)
  }
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return
    closeTimer.current = window.setTimeout(() => setHover(false), 140)
  }
  const blur = (e: React.FocusEvent) => {
    const next = e.relatedTarget as Node | null
    if (next && (btnRef.current?.contains(next) || popRef.current?.contains(next))) return
    setFocus(false)
  }

  const info = open ? explain(k, ctx) : null

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`info-btn${open ? ' is-open' : ''}`}
        aria-label={`What is this? ${explainTitle(k, ctx)}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-describedby={open ? id : undefined}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onFocus={() => setFocus(true)}
        onBlur={blur}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (pinned) close()
          else setPinned(true)
        }}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
          <path d="M8 7.2v4.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {info &&
        createPortal(
          <div
            ref={popRef}
            id={id}
            role="tooltip"
            className={`info-pop${pos?.above ? ' info-pop--above' : ''}`}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, visibility: pos ? 'visible' : 'hidden' }}
            onPointerEnter={enter}
            onPointerLeave={leave}
            onBlur={blur}
          >
            <div className="info-pop__head">
              <span className="info-pop__title">{info.title}</span>
              {info.nl && info.nl !== info.title && <span className="info-pop__nl">{info.nl}</span>}
            </div>
            <p className="info-pop__what">{info.what}</p>
            {info.why && (
              <p className="info-pop__why">
                <strong>Why it matters.</strong> {info.why}
              </p>
            )}
            {info.calc && info.calc.length > 0 && (
              <div className="info-pop__calc">
                <div className="info-pop__calc-label">How we calculated it</div>
                {info.calc.map((line, idx) => (
                  <div key={idx} className="info-pop__line">
                    {line}
                  </div>
                ))}
              </div>
            )}
            {info.source && (
              <a className="info-pop__source" href={info.source.url} target="_blank" rel="noreferrer">
                Source: {info.source.label} ↗
              </a>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

function explainTitle(k: InfoKey, ctx: ReturnType<typeof useInfoCtx>) {
  try {
    return explain(k, ctx).title
  } catch {
    return ''
  }
}
