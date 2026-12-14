import type { CalculationResult, Inputs } from './types'

/** Running cost items only an owner pays. A renter pays the rest (utilities, internet, contents insurance, waste and resident levies) too. */
export const OWNER_ONLY_KEYS = ['vve', 'ozb', 'sewer', 'building', 'maintenance'] as const

export interface RoiYear {
  year: number
  calendarYear: number
  /** Net mortgage payment plus owner-only running costs and ground lease. */
  ownerOutflow: number
  rent: number
  /** Positive when owning costs more than renting that year. */
  extraCostOfOwning: number
  /** Value minus selling costs minus remaining mortgage. */
  netSaleProceeds: number
  ownerPortfolio: number
  renterPortfolio: number
  ownerNetWorth: number
  renterNetWorth: number
  /** Owner net worth minus renter net worth. */
  advantage: number
}

export interface RoiResult {
  /** Owner-only running costs in year 1, per year, excluding ground lease. */
  ownerOnlyRunningYear1: number
  waterOwnerLevyYear1: number
  /** Year 0: just after buying. */
  start: { ownerNetWorth: number; renterNetWorth: number; advantage: number; sellingCost: number }
  years: RoiYear[]
  /** First year from which owning stays ahead of renting until the end of the term. */
  breakEvenYear: number | null
  /** Interpolated break-even in years, for example 6.4. */
  breakEvenExact: number | null
  /** First year in which selling returns at least the upfront cash. */
  cashBackYear: number | null
  /** Year-1 monthly costs you never get back. One-time purchase costs and value growth are shown separately. */
  unrecoverable: {
    owner: number
    interestAfterTax: number
    ownerOnlyCosts: number
    opportunityCost: number
    appreciation: number
    renter: number
  }
}

export function calculateRoi(inputs: Inputs, r: CalculationResult): RoiResult {
  const roi = inputs.roi
  const ret = roi.investReturnPct / 100
  const rentGrowth = roi.rentIncreasePct / 100
  const inflation = roi.costInflationPct / 100
  const sell = roi.sellingCostPct / 100
  const midYear = Math.sqrt(1 + ret)

  const item = (key: string) => r.runningItems.find((x) => x.key === key)?.annual ?? 0
  const waterOwnerLevyYear1 = (inputs.property.wozValue * inputs.running.waterSystemOwnerRatePct) / 100
  const ownerOnlyRunningYear1 = OWNER_ONLY_KEYS.reduce((s, k) => s + item(k), 0) + waterOwnerLevyYear1

  const startOwner = r.price * (1 - sell) - r.mortgage
  const start = {
    ownerNetWorth: startOwner,
    renterNetWorth: r.totalCashRequired,
    advantage: startOwner - r.totalCashRequired,
    sellingCost: r.price * sell,
  }

  let ownerPortfolio = 0
  let renterPortfolio = r.totalCashRequired
  const years: RoiYear[] = r.years.map((y) => {
    const ownerOutflow =
      y.payment - y.taxBenefit + ownerOnlyRunningYear1 * (1 + inflation) ** (y.year - 1) + y.groundLease
    const rent = roi.rentPerMonth * 12 * (1 + rentGrowth) ** (y.year - 1)
    const extra = ownerOutflow - rent
    // Whoever spends less that year invests the difference, so both households spend the same.
    renterPortfolio = renterPortfolio * (1 + ret) + Math.max(extra, 0) * midYear
    ownerPortfolio = ownerPortfolio * (1 + ret) + Math.max(-extra, 0) * midYear
    const netSaleProceeds = y.propertyValue * (1 - sell) - y.endBalance
    const ownerNetWorth = netSaleProceeds + ownerPortfolio
    return {
      year: y.year,
      calendarYear: y.calendarYear,
      ownerOutflow,
      rent,
      extraCostOfOwning: extra,
      netSaleProceeds,
      ownerPortfolio,
      renterPortfolio,
      ownerNetWorth,
      renterNetWorth: renterPortfolio,
      advantage: ownerNetWorth - renterPortfolio,
    }
  })

  let breakEvenYear: number | null = null
  for (let k = years.length - 1; k >= 0; k--) {
    if (years[k].advantage < 0) break
    breakEvenYear = years[k].year
  }
  let breakEvenExact: number | null = null
  if (breakEvenYear !== null) {
    const prev = breakEvenYear === 1 ? start.advantage : years[breakEvenYear - 2].advantage
    const cur = years[breakEvenYear - 1].advantage
    breakEvenExact = prev >= 0 ? breakEvenYear - 1 : breakEvenYear - 1 + -prev / (cur - prev)
  }

  const cashBackYear = years.find((y) => y.netSaleProceeds >= r.totalCashRequired)?.year ?? null

  const y1 = r.years[0]
  const interestAfterTax = y1 ? (y1.interest - y1.taxBenefit) / 12 : 0
  const ownerOnlyCosts = (ownerOnlyRunningYear1 + (y1?.groundLease ?? 0)) / 12
  const opportunityCost = (r.downPayment * ret) / 12
  const appreciation = y1 ? (y1.propertyValue - r.price) / 12 : 0

  return {
    ownerOnlyRunningYear1,
    waterOwnerLevyYear1,
    start,
    years,
    breakEvenYear,
    breakEvenExact,
    cashBackYear,
    unrecoverable: {
      owner: interestAfterTax + ownerOnlyCosts + opportunityCost,
      interestAfterTax,
      ownerOnlyCosts,
      opportunityCost,
      appreciation,
      renter: roi.rentPerMonth,
    },
  }
}
