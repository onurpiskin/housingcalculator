import { useId, useState, type ReactNode } from 'react'
import { formatNumber, parseNumber } from '../../lib/format'
import type { InfoKey } from '../../lib/explanations'
import { InfoTip } from './InfoTip'

type Unit = 'euro' | 'percent' | 'number' | 'year' | 'm2' | 'years'

interface Props {
  label: string
  labelNl?: string
  value: number
  onChange: (value: number) => void
  unit?: Unit
  decimals?: number
  hint?: ReactNode
  error?: string
  slider?: { min: number; max: number; step: number }
  /** Shows a monthly equivalent below the field for yearly amounts. */
  perYear?: boolean
  disabled?: boolean
  info?: InfoKey
}

const display = (value: number, unit: Unit, decimals: number) => {
  if (!Number.isFinite(value)) return ''
  if (unit === 'year') return String(Math.round(value))
  return formatNumber(value, decimals)
}

export function NumberField({
  label,
  labelNl,
  value,
  onChange,
  unit = 'number',
  decimals = 0,
  hint,
  error,
  slider,
  perYear,
  disabled,
  info,
}: Props) {
  const id = useId()
  // While editing, show exactly what the user typed. Otherwise show the formatted value.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? display(value, unit, decimals)

  const prefix = unit === 'euro' ? '€' : undefined
  const suffix =
    unit === 'percent' ? '%' : unit === 'm2' ? 'm²' : unit === 'years' ? 'years' : undefined

  const sliderValue = slider && Number.isFinite(value) ? Math.min(Math.max(value, slider.min), slider.max) : 0
  const pct = slider ? ((sliderValue - slider.min) / (slider.max - slider.min)) * 100 : 0

  return (
    <div className={`field${error ? ' field--error' : ''}${disabled ? ' field--disabled' : ''}`}>
      <div className="field__label">
        <span className="field__name">
          <label htmlFor={id}>{label}</label>
          {info && <InfoTip k={info} />}
        </span>
        {labelNl && <span className="field__nl">{labelNl}</span>}
      </div>
      <div className="field__control">
        {prefix && <span className="field__affix">{prefix}</span>}
        <input
          id={id}
          className="field__input"
          inputMode="decimal"
          value={text}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-help` : undefined}
          onFocus={() =>
            setDraft(Number.isFinite(value) ? (unit === 'year' ? String(value) : String(value).replace('.', ',')) : '')
          }
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value)
            const n = parseNumber(e.target.value)
            onChange(n === null ? Number.NaN : n)
          }}
        />
        {suffix && <span className="field__affix field__affix--suffix">{suffix}</span>}
      </div>
      {slider && (
        <input
          type="range"
          className="slider"
          aria-label={`${label} slider`}
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={sliderValue}
          disabled={disabled}
          style={{ ['--fill' as string]: `${pct}%` }}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      )}
      {(error || hint || perYear) && (
        <div id={`${id}-help`} className={error ? 'field__error' : 'field__hint'}>
          {error ??
            (perYear && Number.isFinite(value) ? (
              <>
                ≈ € {formatNumber(value / 12, 2)} per month{hint ? <> · {hint}</> : null}
              </>
            ) : (
              hint
            ))}
        </div>
      )}
    </div>
  )
}
