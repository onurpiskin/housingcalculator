import type { MonthRow, MortgageType } from './types'

export interface ScheduleParams {
  principal: number
  /** Annual rate as a fraction during the fixed period. */
  annualRate: number
  /** Annual rate as a fraction after the fixed period. */
  rateAfterFixed: number
  fixedPeriodYears: number
  durationYears: number
  type: MortgageType
}

/** Standard annuity formula: P · r / (1 − (1 + r)^−n). */
export function annuityPayment(principal: number, monthlyRate: number, months: number): number {
  if (months <= 0) return principal
  if (monthlyRate === 0) return principal / months
  return (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -months)
}

/**
 * Builds a month-by-month schedule. For annuity loans, the payment is recalculated
 * on the remaining balance and term when the fixed-rate period ends.
 */
export function buildSchedule(p: ScheduleParams): MonthRow[] {
  const months = Math.round(p.durationYears * 12)
  const fixedMonths = Math.round(p.fixedPeriodYears * 12)
  const rows: MonthRow[] = []
  if (months <= 0 || p.principal <= 0) return rows

  let balance = p.principal
  let payment = annuityPayment(balance, p.annualRate / 12, months)
  const linearPrincipal = p.principal / months

  for (let m = 1; m <= months; m++) {
    const rate = m <= fixedMonths ? p.annualRate : p.rateAfterFixed
    if (p.type === 'annuity' && m === fixedMonths + 1) {
      payment = annuityPayment(balance, rate / 12, months - m + 1)
    }
    const interest = (balance * rate) / 12
    let principal = p.type === 'annuity' ? payment - interest : linearPrincipal
    if (m === months) principal = balance
    principal = Math.min(Math.max(principal, 0), balance)
    balance -= principal
    rows.push({
      month: m,
      year: Math.ceil(m / 12),
      rate,
      payment: interest + principal,
      interest,
      principal,
      balance: Math.abs(balance) < 1e-6 ? 0 : balance,
    })
  }
  return rows
}

export interface YearTotals {
  year: number
  payment: number
  interest: number
  principal: number
  endBalance: number
}

export function aggregateByYear(rows: MonthRow[]): YearTotals[] {
  const years: YearTotals[] = []
  for (const row of rows) {
    let y = years[row.year - 1]
    if (!y) {
      y = { year: row.year, payment: 0, interest: 0, principal: 0, endBalance: 0 }
      years[row.year - 1] = y
    }
    y.payment += row.payment
    y.interest += row.interest
    y.principal += row.principal
    y.endBalance = row.balance
  }
  return years
}

/** Present value of a monthly annuity: the loan a given payment can carry. */
export function principalForPayment(monthlyPayment: number, annualRate: number, months: number) {
  if (monthlyPayment <= 0 || months <= 0) return 0
  const r = annualRate / 12
  if (r === 0) return monthlyPayment * months
  return (monthlyPayment * (1 - (1 + r) ** -months)) / r
}
