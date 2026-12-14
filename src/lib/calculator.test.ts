import { describe, expect, it } from 'vitest'
import { annuityPayment, buildSchedule, principalForPayment } from './mortgage'
import { eigenwoningforfait, effectiveDeductionRate, yearlyTaxEffect } from './tax'
import { calculateTransferTax } from './costs'
import { calculate } from './calculate'
import { calculateRoi } from './roi'
import { evaluateDeal } from './deal'
import { TAX_CONFIG_2026, createDefaultInputs } from './config'
import { formatEuro, parseNumber } from './format'
import { sanitizeInputs, validateInputs } from './validate'
import { mergeWithDefaults } from './storage'
import type { Inputs } from './types'

const cfg = TAX_CONFIG_2026
const withInputs = (patch: (i: Inputs) => void) => {
  const i = createDefaultInputs(2026)
  patch(i)
  return i
}

describe('mortgage schedule', () => {
  it('matches the standard annuity payment', () => {
    expect(annuityPayment(300_000, 0.04 / 12, 360)).toBeCloseTo(1432.25, 2)
    expect(annuityPayment(120_000, 0, 360)).toBeCloseTo(333.33, 2)
  })

  it('fully repays annuity and linear loans', () => {
    for (const type of ['annuity', 'linear'] as const) {
      const rows = buildSchedule({ principal: 300_000, annualRate: 0.04, rateAfterFixed: 0.04, fixedPeriodYears: 10, durationYears: 30, type })
      expect(rows).toHaveLength(360)
      expect(rows.at(-1)!.balance).toBe(0)
      expect(rows.reduce((s, r) => s + r.principal, 0)).toBeCloseTo(300_000, 4)
    }
  })

  it('pays constant principal on a linear loan', () => {
    const rows = buildSchedule({ principal: 300_000, annualRate: 0.04, rateAfterFixed: 0.04, fixedPeriodYears: 10, durationYears: 30, type: 'linear' })
    expect(rows[0].payment).toBeCloseTo(1833.33, 2)
    expect(rows[1].principal).toBeCloseTo(833.33, 2)
    expect(rows[1].payment).toBeLessThan(rows[0].payment)
  })

  it('recalculates the annuity when the fixed period ends', () => {
    const rows = buildSchedule({ principal: 300_000, annualRate: 0.04, rateAfterFixed: 0.06, fixedPeriodYears: 10, durationYears: 30, type: 'annuity' })
    expect(rows[119].payment).toBeCloseTo(1432.25, 2)
    const expected = annuityPayment(rows[119].balance, 0.06 / 12, 240)
    expect(rows[120].payment).toBeCloseTo(expected, 6)
    expect(rows[120].payment).toBeGreaterThan(rows[119].payment)
  })

  it('inverts the annuity formula', () => {
    expect(principalForPayment(1432.25, 0.04, 360)).toBeCloseTo(300_000, -1)
  })
})

describe('transfer tax', () => {
  it('applies the starter exemption within all conditions', () => {
    const r = calculateTransferTax(withInputs((i) => { i.property.price = 500_000; i.buyer.age = 30 }), cfg)
    expect(r.regime).toBe('starter')
    expect(r.amount).toBe(0)
  })

  it('uses 2% when the price is above the starter limit', () => {
    const r = calculateTransferTax(withInputs((i) => { i.property.price = 600_000 }), cfg)
    expect(r.regime).toBe('owner-occupied')
    expect(r.amount).toBeCloseTo(12_000)
  })

  it('uses 2% from age 35 and when the exemption was used before', () => {
    expect(calculateTransferTax(withInputs((i) => { i.property.price = 400_000; i.buyer.age = 35 }), cfg).rate).toBe(0.02)
    expect(calculateTransferTax(withInputs((i) => { i.property.price = 400_000; i.buyer.firstHome = false }), cfg).rate).toBe(0.02)
  })

  it('uses the general rate for non-owner-occupied homes', () => {
    const r = calculateTransferTax(withInputs((i) => { i.property.price = 400_000; i.buyer.ownerOccupied = false }), cfg)
    expect(r.amount).toBeCloseTo(32_000)
  })
})

describe('own-home tax', () => {
  it('computes the eigenwoningforfait including the villa tax', () => {
    expect(eigenwoningforfait(450_000, cfg.forfait)).toBeCloseTo(1575)
    expect(eigenwoningforfait(1_700_000, cfg.forfait)).toBeCloseTo(12_950)
  })

  it('caps the deduction rate at the legal maximum', () => {
    expect(effectiveDeductionRate(120_000, cfg).deduction).toBe(0.3756)
    expect(effectiveDeductionRate(120_000, cfg).marginal).toBe(0.495)
    expect(effectiveDeductionRate(30_000, cfg).deduction).toBe(0.3575)
    expect(effectiveDeductionRate(30_000, cfg, { enabled: true, ratePct: 49.5 }).deduction).toBe(0.3756)
  })

  it('deducts interest minus forfait at the deduction rate', () => {
    const r = yearlyTaxEffect({ year: 1, interest: 15_200, deductibleCosts: 0, woz: 450_000, ownerOccupied: true, deductionRate: 0.3756, incomeRate: 0.495, cfg })
    expect(r.benefit).toBeCloseTo((15_200 - 1575) * 0.3756, 6)
  })

  it('applies the Hillen phase-out when the forfait exceeds interest', () => {
    const r = yearlyTaxEffect({ year: 1, interest: 400, deductibleCosts: 0, woz: 500_000, ownerOccupied: true, deductionRate: 0.3756, incomeRate: 0.3756, cfg })
    expect(r.benefit).toBeCloseTo(-(1750 - 400) * (1 - 0.71867) * 0.3756, 6)
  })

  it('stops deducting interest after 30 years and ignores non-owner-occupied homes', () => {
    const late = yearlyTaxEffect({ year: 31, interest: 5_000, deductibleCosts: 0, woz: 0, ownerOccupied: true, deductionRate: 0.3756, incomeRate: 0.3756, cfg })
    expect(late.benefit).toBe(0)
    const box3 = yearlyTaxEffect({ year: 1, interest: 5_000, deductibleCosts: 0, woz: 400_000, ownerOccupied: false, deductionRate: 0.3756, incomeRate: 0.3756, cfg })
    expect(box3.benefit).toBe(0)
  })
})

describe('calculate', () => {
  it('separates own contribution from purchase costs', () => {
    const inputs = createDefaultInputs(2026)
    const r = calculate(inputs, cfg)
    expect(r.mortgage).toBe(585_000)
    expect(r.transferTax.amount).toBeCloseTo(13_000)
    expect(r.totalCashRequired).toBeCloseTo(r.downPayment + r.oneTimeTotal)
    expect(r.firstMonth.net).toBeCloseTo(r.firstMonth.gross - r.tax.annualBenefitYear1 / 12)
    expect(r.totalMonthly).toBeCloseTo(r.firstMonth.net + r.runningMonthlyTotal)
    expect(r.totals.principal).toBeCloseTo(585_000, 4)
  })

  it('includes ground lease canon after the buy-off ends', () => {
    const inputs = withInputs((i) => {
      i.groundLease.status = 'bought-off-until'
      i.groundLease.boughtOffUntilYear = 2030
      i.groundLease.canonPerYear = 6_000
    })
    const r = calculate(inputs, cfg)
    expect(r.years.find((y) => y.calendarYear === 2030)!.groundLease).toBe(0)
    expect(r.years.find((y) => y.calendarYear === 2031)!.groundLease).toBe(6_000)
    expect(r.warnings.some((w) => w.includes('2030'))).toBe(true)
  })

  it('only charges NHG when eligible', () => {
    const eligible = calculate(withInputs((i) => { i.property.price = 450_000; i.mortgage.downPayment = 50_000; i.mortgage.useNhg = true }), cfg)
    expect(eligible.nhg.cost).toBeCloseTo(1_600)
    const tooExpensive = calculate(withInputs((i) => { i.mortgage.useNhg = true }), cfg)
    expect(tooExpensive.nhg.cost).toBe(0)
    expect(tooExpensive.warnings.some((w) => w.includes('NHG'))).toBe(true)
  })
})

describe('validation and formatting', () => {
  it('flags invalid inputs and sanitizes them for calculation', () => {
    const defaults = createDefaultInputs(2026)
    const bad = withInputs((i) => {
      i.mortgage.downPayment = 900_000
      i.mortgage.interestRatePct = Number.NaN
      i.mortgage.fixedPeriodYears = 35
    })
    const errors = validateInputs(bad)
    expect(errors['mortgage.downPayment']).toBeDefined()
    expect(errors['mortgage.interestRatePct']).toBeDefined()
    expect(errors['mortgage.fixedPeriodYears']).toBeDefined()
    const safe = sanitizeInputs(bad, defaults)
    expect(safe.mortgage.downPayment).toBe(safe.property.price)
    expect(safe.mortgage.interestRatePct).toBe(defaults.mortgage.interestRatePct)
    expect(safe.mortgage.fixedPeriodYears).toBe(30)
  })

  it('formats and parses Dutch numbers', () => {
    expect(formatEuro(450_000).replace(/\s/g, ' ')).toBe('€ 450.000,00')
    expect(parseNumber('450.000,50')).toBe(450_000.5)
    expect(parseNumber('€ 1.250.000')).toBe(1_250_000)
    expect(parseNumber('3,9')).toBe(3.9)
    expect(parseNumber('3.9')).toBe(3.9)
    expect(parseNumber('abc')).toBeNull()
  })

  it('fills missing fields from defaults when loading old saves', () => {
    const defaults = createDefaultInputs(2026)
    const merged = mergeWithDefaults(defaults, { property: { price: 500_000 } })
    expect(merged.property.price).toBe(500_000)
    expect(merged.mortgage.durationYears).toBe(30)
  })
})

describe('explanations', () => {
  const ctxFor = (patch: (i: Inputs) => void = () => {}) => {
    const i = withInputs(patch)
    return { i, r: calculate(i, cfg), c: cfg }
  }

  it('returns text for every key, including edge cases', async () => {
    const { INFO_KEYS, explain } = await import('./explanations')
    const contexts = [
      ctxFor(),
      ctxFor((i) => { i.mortgage.type = 'linear'; i.buyer.ownerOccupied = false }),
      ctxFor((i) => { i.mortgage.downPayment = i.property.price; i.groundLease.status = 'bought-off-until' }),
    ]
    for (const ctx of contexts) {
      for (const key of INFO_KEYS) {
        const e = explain(key, ctx)
        expect(e.title, key).toBeTruthy()
        expect(e.what, key).toBeTruthy()
        for (const line of e.calc ?? []) expect(line, key).not.toMatch(/NaN|undefined|Infinity/)
      }
    }
  })

  it('shows calculation lines that match the results', async () => {
    const { explain } = await import('./explanations')
    const ctx = ctxFor()
    const { r } = ctx
    const has = (key: Parameters<typeof explain>[0], value: number) =>
      expect(explain(key, ctx).calc!.join('\n')).toContain(formatEuro(value))
    has('ot.transferTax', r.transferTax.amount)
    has('kpi.cash', r.totalCashRequired)
    has('kpi.totalMonthly', r.totalMonthly)
    has('m.interest', r.firstMonth.interest)
    has('mortgage.type', r.firstMonth.gross)
    has('tax.forfait', r.tax.forfaitYear1)
    has('tax.annual', r.tax.annualBenefitYear1)
    has('rc.ozb', r.runningItems.find((x) => x.key === 'ozb')!.annual)
    has('rc.waterBoard', r.runningItems.find((x) => x.key === 'waterBoard')!.annual)
  })

  it('explains the Hillen case when the forfait exceeds interest', async () => {
    const { explain } = await import('./explanations')
    const ctx = ctxFor((i) => { i.mortgage.downPayment = 600_000 })
    expect(ctx.r.tax.annualBenefitYear1).toBeLessThan(0)
    expect(explain('tax.annual', ctx).calc!.join(' ')).toContain('Hillen')
  })
})

describe('buy versus rent break-even', () => {
  const roiFor = (patch: (i: Inputs) => void = () => {}) => {
    const i = withInputs(patch)
    const r = calculate(i, cfg)
    return { i, r, x: calculateRoi(i, r) }
  }

  it('starts behind by the purchase and selling costs', () => {
    const { i, r, x } = roiFor()
    expect(x.start.advantage).toBeCloseTo(-(r.oneTimeTotal + (r.price * i.roi.sellingCostPct) / 100), 6)
  })

  it('finds the first year from which buying stays ahead', () => {
    const { x } = roiFor()
    const be = x.breakEvenYear!
    expect(be).toBeGreaterThan(0)
    expect(x.years[be - 1].advantage).toBeGreaterThanOrEqual(0)
    if (be > 1) expect(x.years[be - 2].advantage).toBeLessThan(0)
    expect(x.years.slice(be - 1).every((y) => y.advantage >= 0)).toBe(true)
    expect(x.breakEvenExact!).toBeGreaterThan(be - 1)
    expect(x.breakEvenExact!).toBeLessThanOrEqual(be)
  })

  it('breaks even later with lower rent and never when renting is free', () => {
    const base = roiFor().x.breakEvenYear!
    const lowRent = roiFor((i) => { i.roi.rentPerMonth = 1_500 }).x.breakEvenYear
    expect(lowRent === null || lowRent >= base).toBe(true)
    expect(roiFor((i) => { i.roi.rentPerMonth = 0; i.property.appreciationPct = 0 }).x.breakEvenYear).toBeNull()
  })

  it('counts only owner costs as unrecoverable', () => {
    const { r, x } = roiFor()
    const y1 = r.years[0]
    expect(x.unrecoverable.interestAfterTax).toBeCloseTo((y1.interest - y1.taxBenefit) / 12, 6)
    expect(x.unrecoverable.owner).toBeCloseTo(x.unrecoverable.interestAfterTax + x.unrecoverable.ownerOnlyCosts + x.unrecoverable.opportunityCost, 6)
  })
})

describe('deal check', () => {
  const dealFor = (patch: (i: Inputs) => void = () => {}) => {
    const i = withInputs(patch)
    const r = calculate(i, cfg)
    return evaluateDeal(i, r, calculateRoi(i, r))
  }
  const ratingOf = (d: ReturnType<typeof dealFor>, key: string) => d.criteria.find((c) => c.key === key)!.rating

  it('rates price per m² against the area average', () => {
    const at = (areaPricePerM2: number) => ratingOf(dealFor((i) => { i.property.price = 750_000; i.property.sizeM2 = 100; i.deal.areaPricePerM2 = areaPricePerM2 }), 'pricePerM2')
    expect(at(7_500)).toBe('green')
    expect(at(7_000)).toBe('yellow')
    expect(at(6_500)).toBe('red')
    expect(at(0)).toBe('unknown')
  })

  it('rates the foundation using the year built when unknown', () => {
    expect(ratingOf(dealFor((i) => { i.deal.foundation = 'unknown'; i.property.yearBuilt = 1905 }), 'foundation')).toBe('red')
    expect(ratingOf(dealFor((i) => { i.deal.foundation = 'unknown'; i.property.yearBuilt = 1998 }), 'foundation')).toBe('yellow')
    expect(ratingOf(dealFor((i) => { i.deal.foundation = 'wood-restored' }), 'foundation')).toBe('green')
  })

  it('rates the VvE reserve per home and skips it without units', () => {
    expect(ratingOf(dealFor((i) => { i.deal.vveReserve = 200_000; i.deal.vveUnits = 20 }), 'reserve')).toBe('green')
    expect(ratingOf(dealFor((i) => { i.deal.vveReserve = 60_000; i.deal.vveUnits = 20 }), 'reserve')).toBe('yellow')
    expect(ratingOf(dealFor((i) => { i.deal.vveReserve = 20_000; i.deal.vveUnits = 20 }), 'reserve')).toBe('red')
    expect(ratingOf(dealFor((i) => { i.deal.vveUnits = 0 }), 'reserve')).toBe('unknown')
  })

  it('computes a weighted score and never shows green overall with a red factor', () => {
    const good = dealFor()
    const known = good.criteria.filter((c) => c.rating !== 'unknown')
    const points = { green: 100, yellow: 50, red: 0 } as const
    const expected = known.reduce((s, c) => s + c.weight * points[c.rating as keyof typeof points], 0) / known.reduce((s, c) => s + c.weight, 0)
    expect(good.score).toBe(Math.round(expected))

    const withRed = dealFor((i) => { i.deal.specialLevyExpected = true })
    expect(withRed.counts.red).toBeGreaterThan(0)
    expect(withRed.rating).not.toBe('green')

    const bad = dealFor((i) => {
      i.deal.foundation = 'problems'
      i.deal.vveActive = false
      i.deal.mjop = 'none'
      i.deal.vveReserve = 0
      i.deal.specialLevyExpected = true
      i.property.energyLabel = 'F'
      i.deal.areaPricePerM2 = 5_000
    })
    expect(bad.rating).toBe('red')
  })
})

describe('page routes', () => {
  it('maps hashes to pages, falling back to the calculator', async () => {
    const { parseRoute } = await import('../hooks/useRoute')
    expect(parseRoute('#/deal')).toBe('deal')
    expect(parseRoute('#deal')).toBe('deal')
    expect(parseRoute('#/calculator')).toBe('calculator')
    expect(parseRoute('')).toBe('calculator')
    expect(parseRoute('#roi')).toBe('calculator')
  })
})
