import { useId, useState, type ReactNode } from 'react'
import type { InfoKey } from '../../lib/explanations'
import { InfoTip } from './InfoTip'

export function SelectField<T extends string>({
  label,
  labelNl,
  value,
  options,
  onChange,
  hint,
  info,
}: {
  label: string
  labelNl?: string
  value: T
  options: readonly { value: T | string; label: string }[]
  onChange: (value: T) => void
  hint?: ReactNode
  info?: InfoKey
}) {
  const id = useId()
  return (
    <div className="field">
      <div className="field__label">
        <span className="field__name">
          <label htmlFor={id}>{label}</label>
          {info && <InfoTip k={info} />}
        </span>
        {labelNl && <span className="field__nl">{labelNl}</span>}
      </div>
      <div className="field__control field__control--select">
        <select id={id} className="field__input" value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {hint && <div className="field__hint">{hint}</div>}
    </div>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  size = 'md',
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={`segmented segmented--${size}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
  info,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: ReactNode
  info?: InfoKey
}) {
  const id = useId()
  return (
    <div className={`toggle-row${info ? ' toggle-row--info' : ''}`}>
      <label htmlFor={id} className="toggle">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="toggle__track" aria-hidden="true">
          <span className="toggle__thumb" />
        </span>
        <span className="toggle__label">{label}</span>
      </label>
      {info && <InfoTip k={info} />}
      {hint && <div className="field__hint toggle__hint">{hint}</div>}
    </div>
  )
}

export function Card({
  title,
  eyebrow,
  subtitle,
  actions,
  children,
  className = '',
  id,
  info,
}: {
  info?: InfoKey
  title: string
  eyebrow?: string
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section className={`card ${className}`} id={id}>
      <header className="card__header">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2 className="card__title">
            {title}
            {info && <InfoTip k={info} />}
          </h2>
          {subtitle && <p className="card__subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="card__actions">{actions}</div>}
      </header>
      {children}
    </section>
  )
}

export function InputSection({
  title,
  subtitle,
  defaultOpen = false,
  children,
  badge,
}: {
  title: string
  subtitle?: string
  defaultOpen?: boolean
  children: ReactNode
  badge?: string
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className={`input-section${open ? ' is-open' : ''}`}>
      <button type="button" className="input-section__head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <div>
          <div className="input-section__title">
            {title}
            {badge && <span className="badge">{badge}</span>}
          </div>
          {subtitle && <div className="input-section__subtitle">{subtitle}</div>}
        </div>
        <svg className="chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && <div className="input-section__body">{children}</div>}
    </section>
  )
}

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
  info,
}: {
  info?: InfoKey
  label: string
  value: string
  sub?: ReactNode
  tone?: 'default' | 'positive' | 'accent'
}) {
  return (
    <div className={`stat stat--${tone}`}>
      <div className="stat__label">
        {label}
        {info && <InfoTip k={info} />}
      </div>
      <div className="stat__value">{value}</div>
      {sub && <div className="stat__sub">{sub}</div>}
    </div>
  )
}

export function Pill({ tone, children }: { tone: 'green' | 'amber' | 'red' | 'navy'; children: ReactNode }) {
  return <span className={`pill pill--${tone}`}>{children}</span>
}

/** Text with an (i) tip, for table cells and headings. */
export function Term({ children, info }: { children: ReactNode; info?: InfoKey }) {
  return (
    <span className="term">
      {children}
      {info && <InfoTip k={info} />}
    </span>
  )
}
