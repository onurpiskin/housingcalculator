import type { Inputs, MajorWork } from './types'

export interface FieldLimit {
  min: number
  max: number
  integer?: boolean
}

type NumericKeys<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T]
type Limits = { [S in keyof Inputs]?: Partial<Record<NumericKeys<Inputs[S]>, FieldLimit>> }

export const LIMITS: Limits = {
  property: {
    price: { min: 50_000, max: 10_000_000 },
    sizeM2: { min: 10, max: 1_000 },
    yearBuilt: { min: 1600, max: 2035, integer: true },
    wozValue: { min: 0, max: 10_000_000 },
    appreciationPct: { min: -10, max: 15 },
  },
  buyer: {
    age: { min: 18, max: 100, integer: true },
    taxableIncome: { min: 0, max: 5_000_000 },
    customDeductionRatePct: { min: 0, max: 60 },
  },
  mortgage: {
    downPayment: { min: 0, max: 10_000_000 },
    interestRatePct: { min: 0, max: 15 },
    rateAfterFixedPct: { min: 0, max: 15 },
    durationYears: { min: 1, max: 40, integer: true },
    fixedPeriodYears: { min: 0, max: 40, integer: true },
    startYear: { min: 2000, max: 2100, integer: true },
  },
  oneTime: {
    notaryTransferDeed: { min: 0, max: 50_000 },
    notaryMortgageDeed: { min: 0, max: 50_000 },
    kadasterFees: { min: 0, max: 10_000 },
    mortgageAdvice: { min: 0, max: 50_000 },
    arrangementFee: { min: 0, max: 50_000 },
    valuation: { min: 0, max: 20_000 },
    buildingInspection: { min: 0, max: 20_000 },
    buyerAgentFixed: { min: 0, max: 100_000 },
    buyerAgentPct: { min: 0, max: 5 },
    bankGuarantee: { min: 0, max: 50_000 },
    other: { min: 0, max: 100_000 },
  },
  running: {
    vvePerMonth: { min: 0, max: 5_000 },
    ozbRatePct: { min: 0, max: 1 },
    wasteLevyPerYear: { min: 0, max: 5_000 },
    sewerLevyPerYear: { min: 0, max: 5_000 },
    waterPurificationPerYear: { min: 0, max: 5_000 },
    waterSystemResidentPerYear: { min: 0, max: 5_000 },
    waterSystemOwnerRatePct: { min: 0, max: 1 },
    buildingInsurancePerYear: { min: 0, max: 10_000 },
    contentsInsurancePerYear: { min: 0, max: 10_000 },
    maintenancePerYear: { min: 0, max: 100_000 },
    energyPerMonth: { min: 0, max: 5_000 },
    waterPerMonth: { min: 0, max: 1_000 },
    internetPerMonth: { min: 0, max: 1_000 },
    otherPerMonth: { min: 0, max: 10_000 },
  },
  groundLease: {
    canonPerYear: { min: 0, max: 100_000 },
    boughtOffUntilYear: { min: 1900, max: 2200, integer: true },
  },
  roi: {
    rentPerMonth: { min: 0, max: 50_000 },
    rentIncreasePct: { min: -5, max: 15 },
    investReturnPct: { min: -5, max: 15 },
    costInflationPct: { min: -5, max: 15 },
    sellingCostPct: { min: 0, max: 10 },
  },
  forecast: {
    horizonYears: { min: 0, max: 50, integer: true },
  },
  coBuying: {
    upfrontSharePct: { min: 0, max: 100 },
    monthlySharePct: { min: 0, max: 100 },
    equitySharePct: { min: 0, max: 100 },
  },
  deal: {
    areaPricePerM2: { min: 0, max: 50_000 },
    vveReserve: { min: 0, max: 50_000_000 },
    vveUnits: { min: 0, max: 2_000, integer: true },
  },
}

export function getLimit<S extends keyof Inputs>(section: S, key: string): FieldLimit | undefined {
  const s = LIMITS[section] as Record<string, FieldLimit> | undefined
  return s?.[key]
}

export type ValidationErrors = Record<string, string>

export function fieldError(value: number, limit?: FieldLimit): string | undefined {
  if (!Number.isFinite(value)) return 'Enter a number'
  if (!limit) return undefined
  if (value < limit.min) return `Minimum is ${limit.min.toLocaleString('nl-NL')}`
  if (value > limit.max) return `Maximum is ${limit.max.toLocaleString('nl-NL')}`
  if (limit.integer && !Number.isInteger(value)) return 'Use a whole number'
  return undefined
}

/** Returns errors keyed by "section.field". */
export function validateInputs(inputs: Inputs): ValidationErrors {
  const errors: ValidationErrors = {}
  for (const section of Object.keys(LIMITS) as (keyof Inputs)[]) {
    const limits = LIMITS[section] as Record<string, FieldLimit>
    const values = inputs[section] as unknown as Record<string, number>
    for (const [key, limit] of Object.entries(limits)) {
      const err = fieldError(values[key], limit)
      if (err) errors[`${section}.${key}`] = err
    }
  }
  if (inputs.mortgage.downPayment > inputs.property.price) {
    errors['mortgage.downPayment'] = 'Own contribution cannot exceed the purchase price'
  }
  if (inputs.mortgage.fixedPeriodYears > inputs.mortgage.durationYears) {
    errors['mortgage.fixedPeriodYears'] = 'Fixed period cannot exceed the mortgage term'
  }
  inputs.forecast.items.forEach((item, index) => {
    for (const key of ['year', 'ownerShare'] as const) {
      const error = fieldError(item[key], WORK_LIMITS[key])
      if (error) errors[`forecast.items.${index}.${key}`] = error
    }
  })
  return errors
}

export const WORK_LIMITS = {
  year: { min: 1, max: 50, integer: true },
  ownerShare: { min: 0, max: 10_000_000 },
}

/** Array entries need their own shape checks when restoring saved scenarios. */
export function restoreMajorWorks(stored: unknown): MajorWork[] {
  if (!Array.isArray(stored)) return []
  return stored.map((value: unknown, index) => {
    const item = typeof value === 'object' && value !== null ? value : {}
    return {
      id: 'id' in item && typeof item.id === 'string' ? item.id : `restored-${index}`,
      kind: 'kind' in item && (item.kind === 'improvement' || item.kind === 'foundation') ? item.kind : 'repair',
      name: 'name' in item && typeof item.name === 'string' ? item.name : '',
      year: 'year' in item && typeof item.year === 'number' ? item.year : Number.NaN,
      ownerShare: 'ownerShare' in item && typeof item.ownerShare === 'number' ? item.ownerShare : Number.NaN,
    }
  })
}

const clamp = (v: number, l: FieldLimit, fallback: number) => {
  if (!Number.isFinite(v)) return fallback
  const c = Math.min(Math.max(v, l.min), l.max)
  return l.integer ? Math.round(c) : c
}

/**
 * Produces a calculation-safe copy: every number is finite and within limits,
 * and cross-field constraints hold. Invalid fields fall back to the defaults.
 */
export function sanitizeInputs(inputs: Inputs, defaults: Inputs): Inputs {
  const out = structuredClone(inputs)
  for (const section of Object.keys(LIMITS) as (keyof Inputs)[]) {
    const limits = LIMITS[section] as Record<string, FieldLimit>
    const values = out[section] as unknown as Record<string, number>
    const defs = defaults[section] as unknown as Record<string, number>
    for (const [key, limit] of Object.entries(limits)) {
      values[key] = clamp(values[key], limit, defs[key])
    }
  }
  out.mortgage.downPayment = Math.min(out.mortgage.downPayment, out.property.price)
  out.mortgage.fixedPeriodYears = Math.min(out.mortgage.fixedPeriodYears, out.mortgage.durationYears)
  out.forecast.items = restoreMajorWorks(out.forecast.items).map((item) => ({
    ...item,
    year: clamp(item.year, WORK_LIMITS.year, 1),
    ownerShare: clamp(item.ownerShare, WORK_LIMITS.ownerShare, 0),
  }))
  return out
}
