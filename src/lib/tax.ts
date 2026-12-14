import type { IncomeBracket, TaxConfig } from './types'

export function marginalRate(income: number, brackets: IncomeBracket[]): number {
  for (const b of brackets) {
    if (b.upTo === null || income <= b.upTo) return b.rate
  }
  return brackets[brackets.length - 1]?.rate ?? 0
}

/**
 * Eigenwoningforfait: the notional income added to box 1 for an owner-occupied home.
 * Uses the main rate up to the threshold and the villa tax above it.
 */
export function eigenwoningforfait(woz: number, cfg: TaxConfig['forfait']): number {
  if (woz <= 0) return 0
  if (woz <= cfg.upperThreshold) return woz * cfg.rate
  return cfg.baseAboveThreshold + (woz - cfg.upperThreshold) * cfg.rateAboveThreshold
}

export interface YearTaxParams {
  year: number
  interest: number
  deductibleCosts: number
  woz: number
  ownerOccupied: boolean
  /** Rate at which deductions lower tax (already capped). */
  deductionRate: number
  /** Marginal rate used when the forfait exceeds the deduction (bijtelling). */
  incomeRate: number
  cfg: TaxConfig
}

export interface YearTaxResult {
  forfait: number
  deductibleInterest: number
  /** Interest + costs − forfait. Negative means net addition to income. */
  netDeduction: number
  /** Positive is a refund, negative is extra tax. */
  benefit: number
}

/**
 * Estimated yearly effect of the own-home regime in box 1:
 * - Interest is deductible only for the first `maxDeductionYears` (30) years.
 * - Net deduction = interest + deductible costs − eigenwoningforfait.
 * - Positive net deduction lowers tax at `deductionRate` (capped at 37,56% in 2026).
 * - If the forfait is higher, only (1 − Hillen rate) of the surplus is taxed.
 */
export function yearlyTaxEffect(p: YearTaxParams): YearTaxResult {
  if (!p.ownerOccupied) {
    return { forfait: 0, deductibleInterest: 0, netDeduction: 0, benefit: 0 }
  }
  const forfait = eigenwoningforfait(p.woz, p.cfg.forfait)
  const deductibleInterest = p.year <= p.cfg.incomeTax.maxDeductionYears ? p.interest : 0
  const netDeduction = deductibleInterest + p.deductibleCosts - forfait
  const benefit =
    netDeduction >= 0
      ? netDeduction * p.deductionRate
      : netDeduction * (1 - p.cfg.forfait.hillenRate) * p.incomeRate
  return { forfait, deductibleInterest, netDeduction, benefit }
}

export function effectiveDeductionRate(
  income: number,
  cfg: TaxConfig,
  custom?: { enabled: boolean; ratePct: number },
): { marginal: number; deduction: number } {
  const marginal = marginalRate(income, cfg.incomeTax.brackets)
  const base = custom?.enabled ? custom.ratePct / 100 : marginal
  return { marginal, deduction: Math.max(0, Math.min(base, cfg.incomeTax.maxDeductionRate)) }
}
