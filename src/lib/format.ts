const LOCALE = 'nl-NL'

const euro2 = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const euro0 = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const normalize = (value: number) => (Number.isFinite(value) ? value : 0)
// Avoid "-€ 0,00" for tiny negative rounding residues.
const clean = (value: number, decimals: number) => {
  const v = normalize(value)
  return Math.abs(v) < 0.5 * 10 ** -decimals ? 0 : v
}

/** Formats a number as euros using Dutch conventions, e.g. "€ 450.000,00". */
export function formatEuro(value: number, decimals: 0 | 2 = 2): string {
  return (decimals === 0 ? euro0 : euro2).format(clean(value, decimals))
}

/** Shows the cash-flow sign for a tax effect: a benefit reduces costs, extra tax increases them. */
export function formatTaxAdjustment(taxBenefit: number): string {
  const value = Number.isFinite(taxBenefit) ? taxBenefit : 0
  if (value === 0) return formatEuro(0)
  const amount = formatEuro(Math.abs(value))
  return value > 0 ? `− ${amount}` : `+ ${amount}`
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(clean(value, decimals))
}

/** Formats a fraction (0.0375) as a Dutch percentage ("3,75%"). */
export function formatPercent(fraction: number, decimals = 2): string {
  return `${formatNumber(normalize(fraction) * 100, decimals)}%`
}

/** Compact euro notation for chart axes, e.g. "€ 450k". */
export function formatEuroCompact(value: number): string {
  const v = normalize(value)
  const abs = Math.abs(v)
  if (abs >= 1_000_000) return `€ ${formatNumber(v / 1_000_000, 1)}M`
  if (abs >= 1_000) return `€ ${formatNumber(v / 1_000, 0)}k`
  return `€ ${formatNumber(v, 0)}`
}

/**
 * Parses user input that may use Dutch ("450.000,50") or plain ("450000.5") notation.
 * Returns null when the text is not a valid number.
 */
export function parseNumber(text: string): number | null {
  let s = text.replace(/[€%\s\u00a0]/g, '').replace(/m²|m2/gi, '')
  if (s === '' || s === '-') return null
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else {
    const parts = s.split('.')
    // "450.000" or "1.250.000" are thousands separators; "4.5" is a decimal.
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0] !== '0')) {
      s = parts.join('')
    }
  }
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
