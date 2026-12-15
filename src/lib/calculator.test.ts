import { afterEach, describe, expect, it, vi } from 'vitest'
import { annuityPayment, buildSchedule, principalForPayment } from './mortgage'
import { eigenwoningforfait, effectiveDeductionRate, yearlyTaxEffect } from './tax'
import { calculateTransferTax } from './costs'
import { calculate } from './calculate'
import { calculateRoi } from './roi'
import { calculateForecast, projectMajorWorks } from './forecast'
import { coBuyingRows } from './coBuying'
import { evaluateDeal } from './deal'
import { TAX_CONFIG_2026, createDefaultInputs } from './config'
import { formatEuro, formatNumber, formatTaxAdjustment, parseNumber } from './format'
import { sanitizeInputs, validateInputs } from './validate'
import { listScenarios, loadCurrent, mergeWithDefaults, saveCurrent, saveScenario } from './storage'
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
    const grossMonthlyHousingCost = r.firstMonth.gross + r.runningMonthlyTotal
    expect(grossMonthlyHousingCost - r.firstMonth.taxBenefit).toBeCloseTo(r.totalMonthly)
    expect(grossMonthlyHousingCost).toBeGreaterThan(r.totalMonthly)
    expect(r.totals.principal).toBeCloseTo(585_000, 4)
  })

  it('shows additional own-home tax as a positive monthly adjustment, not as a benefit', () => {
    const inputs = withInputs((i) => {
      i.mortgage.downPayment = i.property.price
      i.property.wozValue = 650_000
    })
    const r = calculate(inputs, cfg)
    expect(r.firstMonth.taxBenefit).toBeLessThan(0)
    const grossMonthlyHousingCost = r.firstMonth.gross + r.runningMonthlyTotal
    expect(r.totalMonthly).toBeCloseTo(grossMonthlyHousingCost - r.firstMonth.taxBenefit)
    expect(r.totalMonthly).toBeGreaterThan(grossMonthlyHousingCost)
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
    expect(formatTaxAdjustment(641.46).replace(/\s/g, ' ')).toBe('− € 641,46')
    expect(formatTaxAdjustment(-20).replace(/\s/g, ' ')).toBe('+ € 20,00')
    expect(formatTaxAdjustment(0)).toBe(formatEuro(0))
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

describe('buying together', () => {
  it('splits upfront cash, gross monthly costs and equity independently without changing household totals', () => {
    const defaults = createDefaultInputs(2026)
    const inputs = withInputs((i) => {
      i.coBuying = { enabled: true, upfrontSharePct: 60, monthlySharePct: 50, equitySharePct: 40 }
    })
    const result = calculate(inputs, cfg)
    expect(result).toEqual(calculate(defaults, cfg))
    const [upfront, monthly, equity] = coBuyingRows(inputs.coBuying, result)
    expect(upfront.buyerA).toBe(53_862)
    expect(upfront.buyerB).toBe(35_908)
    expect(monthly.buyerA).toBe(1_719.45)
    expect(monthly.buyerB).toBe(1_719.45)
    expect(equity.buyerA).toBeCloseTo(result.years[0].equity * 0.4, 2)
    expect(equity.buyerA + equity.buyerB).toBeCloseTo(result.years[0].equity, 2)
  })

  it('validates shares and allocates an odd cent and negative equity without dropping money', () => {
    const defaults = createDefaultInputs(2026)
    const inputs = withInputs((i) => {
      i.coBuying = { enabled: true, upfrontSharePct: 120, monthlySharePct: Number.NaN, equitySharePct: 50 }
    })
    expect(validateInputs(inputs)).toMatchObject({
      'coBuying.upfrontSharePct': 'Maximum is 100',
      'coBuying.monthlySharePct': 'Enter a number',
    })
    const safe = sanitizeInputs(inputs, defaults)
    const result = calculate(safe, cfg)
    result.totalCashRequired = 100.01
    result.years[0].equity = -100.01
    const [upfront, , equity] = coBuyingRows(safe.coBuying, result)
    expect([upfront.buyerA, upfront.buyerB]).toEqual([100.01, 0])
    expect([equity.buyerA, equity.buyerB]).toEqual([-50.01, -50])
  })

  it('exports the buyer amounts and shares only when split mode is enabled', async () => {
    const { buildPdf } = await import('./pdf')
    const inputs = createDefaultInputs(2026)
    const result = calculate(inputs, cfg)
    expect(buildPdf(inputs, result, cfg).output()).not.toContain('Buying together')
    inputs.coBuying = { ...inputs.coBuying, enabled: true, upfrontSharePct: 60 }
    const pdf = buildPdf(inputs, result, cfg).output()
    expect(pdf).toContain('Buying together')
    expect(pdf).toContain('53.862,00')
    expect(pdf).toContain('35.908,00')
    expect(pdf).toContain('60,00')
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
      ctxFor((i) => {
        i.forecast.horizonYears = 50
        i.forecast.items = [{ id: 'info', kind: 'foundation', name: '', year: 40, ownerShare: 10_000 }]
      }),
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

  it('reconciles the monthly interest, principal and tax breakdown with ROI cash flow', () => {
    const { r, x } = roiFor((i) => {
      i.mortgage.type = 'linear'
      i.forecast.items = [{ id: 'one', kind: 'repair', name: '', year: 1, ownerShare: 1_200 }]
    })
    const m = x.monthlyCashFlow
    expect(m.grossInterest).toBeCloseTo(r.years[0].interest / 12, 6)
    expect(m.grossInterest).toBeLessThan(r.firstMonth.interest)
    expect(m.principal).toBeCloseTo(r.years[0].principal / 12, 6)
    expect(m.taxBenefit).toBeCloseTo(r.tax.monthlyBenefitYear1, 6)
    expect(m.owner).toBeCloseTo(m.grossInterest + m.principal - m.taxBenefit + m.runningCosts, 6)
    expect(x.years[0].ownerOutflow).toBeCloseTo(m.owner * 12 + 1_200, 6)
  })

  it('includes a higher rate after the fixed period in break-even cash flow, without counting interest twice', () => {
    const base = roiFor()
    const raised = roiFor((i) => { i.mortgage.rateAfterFixedPct = 7 })
    const yearOfReset = raised.i.mortgage.fixedPeriodYears
    expect(raised.x.years[yearOfReset - 1]).toEqual(base.x.years[yearOfReset - 1])
    const before = base.r.years[yearOfReset]
    const after = raised.r.years[yearOfReset]
    expect(after.interest).toBeGreaterThan(before.interest)
    expect(raised.x.years[yearOfReset].ownerOutflow - base.x.years[yearOfReset].ownerOutflow)
      .toBeCloseTo(after.payment - before.payment - (after.taxBenefit - before.taxBenefit), 6)
    expect(raised.x.years[yearOfReset].advantage).toBeLessThan(base.x.years[yearOfReset].advantage)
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

  describe('major works and ownership forecast', () => {
    it('keeps empty forecasts at the original mortgage horizon and spend', () => {
      const inputs = createDefaultInputs(2026)
      const r = calculate(inputs, cfg)
      const forecast = calculateForecast(inputs, r)
      expect(forecast.horizon).toBe(inputs.mortgage.durationYears)
      expect(calculateRoi(inputs, r).years).toHaveLength(r.years.length)
      expect(forecast.majorWorks).toBe(0)
      expect(forecast.totalSpend).toBe(forecast.baselineSpend)
      expect(r.totals.totalSpend).toBeCloseTo(r.totalCashRequired + r.totals.netPayments + r.totals.runningCosts, 6)
      expect(r.schedule).toHaveLength(360)
      expect(r.years).toHaveLength(30)
    })

    it('counts only incremental owner shares once, with year 1 uninflated and year N inflated N-1 times', () => {
      const inputs = withInputs((i) => {
        i.roi.costInflationPct = 5
        i.forecast.items = [
          { id: 'a', kind: 'foundation', name: 'Synthetic owner allocation', year: 1, ownerShare: 4_000 },
          { id: 'b', kind: 'repair', name: '', year: 3, ownerShare: 2_000 },
          { id: 'c', kind: 'improvement', name: '', year: 3, ownerShare: 1_000 },
        ]
      })
      const r = calculate(inputs, cfg)
      const forecast = calculateForecast(inputs, r)
      expect(projectMajorWorks(inputs).map((item) => item.projectedCost)).toEqual([4_000, 2_205, 1_102.5])
      expect(forecast.years[0].majorWorks).toBe(4_000)
      expect(forecast.years[1].majorWorks).toBe(0)
      expect(forecast.years[2].majorWorks).toBeCloseTo(3_307.5, 6)
      expect(forecast.years[3].majorWorks).toBe(0)
      expect(forecast.majorWorks).toBeCloseTo(7_307.5, 6)
      expect(forecast.totalSpend - forecast.baselineSpend).toBeCloseTo(7_307.5, 6)
      expect(r.totals.totalSpend - r.totals.baselineSpend).toBeCloseTo(7_307.5, 6)
      const roi = calculateRoi(inputs, r)
      const empty = structuredClone(inputs)
      empty.forecast.items = []
      const baseRoi = calculateRoi(empty, calculate(empty, cfg))
      expect(roi.years[0].ownerOutflow - baseRoi.years[0].ownerOutflow).toBeCloseTo(4_000, 6)
      expect(roi.unrecoverable.majorWorks).toBeCloseTo(4_000 / 12, 6)
    })

    it('supports zero and negative cost inflation without adding any second inflation pass', () => {
      const inputs = withInputs((i) => {
        i.roi.costInflationPct = 0
        i.forecast.items = [{ id: 'a', kind: 'repair', name: '', year: 50, ownerShare: 1_000 }]
        i.forecast.horizonYears = 50
      })
      expect(calculateForecast(inputs, calculate(inputs, cfg)).years[49].majorWorks).toBe(1_000)
      inputs.roi.costInflationPct = -5
      expect(calculateForecast(inputs, calculate(inputs, cfg)).years[49].majorWorks).toBeCloseTo(1_000 * 0.95 ** 49, 6)
    })

    it('integrates a year-40 event after a short mortgage and reports excluded costs before extending', () => {
      const inputs = withInputs((i) => {
        i.mortgage.durationYears = 10
        i.mortgage.fixedPeriodYears = 10
        i.forecast.items = [{ id: 'late', kind: 'foundation', name: '', year: 40, ownerShare: 10_000 }]
        i.groundLease.status = 'bought-off-until'
        i.groundLease.boughtOffUntilYear = 2063
        i.groundLease.canonPerYear = 1_200
      })
      const r = calculate(inputs, cfg)
      const short = calculateForecast(inputs, r)
      const cost = 10_000 * 1.02 ** 39
      expect(short.horizon).toBe(10)
      expect(short.majorWorks).toBe(0)
      expect(short.beyondHorizon).toHaveLength(1)
      expect(short.beyondHorizonTotal).toBeCloseTo(cost, 6)
      expect(r.totals.majorWorks).toBe(0)
      inputs.forecast.horizonYears = 50
      const long = calculateForecast(inputs, r)
      const roi = calculateRoi(inputs, r)
      expect(r.years).toHaveLength(10)
      expect(r.schedule).toHaveLength(120)
      expect(long.years).toHaveLength(50)
      expect(long.years[39].majorWorks).toBeCloseTo(cost, 6)
      expect(long.years[39].cumulativeSpend - long.years[39].cumulativeBaseline).toBeCloseTo(cost, 6)
      expect(long.years[49].cumulativeSpend - long.years[49].cumulativeBaseline).toBeCloseTo(cost, 6)
      expect(long.beyondHorizon).toHaveLength(0)
      expect(long.years[37].groundLease).toBe(0)
      expect(long.years[38].groundLease).toBe(1_200)
      expect(long.years.slice(10).every((year) => year.payment === 0 && year.interest === 0 && year.principal === 0 && year.endBalance === 0)).toBe(true)
      const year40 = long.years[39]
      const rates = effectiveDeductionRate(inputs.buyer.taxableIncome, cfg)
      const expectedTax = yearlyTaxEffect({
        year: 40, interest: 0, deductibleCosts: 1_200,
        woz: inputs.property.wozValue * 1.02 ** 39, ownerOccupied: true,
        deductionRate: rates.deduction, incomeRate: rates.marginal, cfg,
      })
      expect(year40.taxBenefit).toBeCloseTo(expectedTax.benefit, 6)
      const noWorks = structuredClone(inputs)
      noWorks.forecast.items = []
      const baseRoi = calculateRoi(noWorks, calculate(noWorks, cfg))
      expect(roi.years[38].advantage).toBeCloseTo(baseRoi.years[38].advantage, 6)
      expect(roi.years[39].ownerOutflow - baseRoi.years[39].ownerOutflow).toBeCloseTo(cost, 6)
      expect(baseRoi.years[39].advantage - roi.years[39].advantage).toBeCloseTo(cost * Math.sqrt(1.04), 6)
      expect(roi.years[49].advantage).toBeLessThan(baseRoi.years[49].advantage)
    })

    it('changes spend, ROI and its existing Deal check result without changing financing, baseline or equity', () => {
      const inputs = createDefaultInputs(2026)
      const base = calculate(inputs, cfg)
      const baseRoi = calculateRoi(inputs, base)
      inputs.forecast.items = [{ id: 'large', kind: 'improvement', name: '', year: 20, ownerShare: 1_000_000 }]
      const r = calculate(inputs, cfg)
      const roi = calculateRoi(inputs, r)
      for (const key of ['totalCashRequired', 'oneTimeTotal', 'mortgage', 'downPayment', 'runningMonthlyTotal', 'totalMonthly'] as const) {
        expect(r[key]).toBe(base[key])
      }
      expect(r.firstMonth).toEqual(base.firstMonth)
      expect(r.schedule).toEqual(base.schedule)
      expect(r.years).toEqual(base.years)
      expect(r.totals.baselineSpend).toBe(base.totals.baselineSpend)
      expect(r.totals.totalSpend).toBeGreaterThan(base.totals.totalSpend)
      expect(roi.breakEvenYear).toBeNull()
      expect(baseRoi.breakEvenYear).not.toBeNull()
      const dealBase = evaluateDeal(createDefaultInputs(2026), base, baseRoi)
      const deal = evaluateDeal(inputs, r, roi)
      expect(deal.criteria.filter((criterion) => criterion.key !== 'breakEven')).toEqual(dealBase.criteria.filter((criterion) => criterion.key !== 'breakEven'))
      expect(deal.criteria.find((criterion) => criterion.key === 'breakEven')?.rating).toBe('red')
    })

    it('validates work years and owner amounts, and sanitizes them without changing raw invalid input', () => {
      const inputs = withInputs((i) => {
        i.forecast.horizonYears = 51
        i.forecast.items = [
          { id: 'a', kind: 'repair', name: '', year: 0, ownerShare: -1 },
          { id: 'b', kind: 'foundation', name: '', year: 51, ownerShare: Number.NaN },
          { id: 'c', kind: 'improvement', name: '', year: 2.5, ownerShare: 10_000_001 },
        ]
      })
      const errors = validateInputs(inputs)
      expect(Object.keys(errors).filter((key) => key.startsWith('forecast.'))).toHaveLength(7)
      const safe = sanitizeInputs(inputs, createDefaultInputs(2026))
      expect(safe.forecast.horizonYears).toBe(50)
      expect(safe.forecast.items.map((item) => [item.year, item.ownerShare])).toEqual([[1, 0], [50, 0], [3, 10_000_000]])
      expect(Number.isNaN(inputs.forecast.items[1].ownerShare)).toBe(true)
      const valid = withInputs((i) => {
        i.forecast.items = [{ id: 'a', kind: 'repair', name: '', year: 50, ownerShare: 0 }]
      })
      expect(validateInputs(valid)).toEqual({})
    })

    it('exports material forecast amounts, timing, excluded works and 50-year cash flows to the PDF', async () => {
      const { buildPdf } = await import('./pdf')
      const inputs = withInputs((i) => {
        i.forecast.items = [{ id: 'pdf', kind: 'foundation', name: 'Synthetic foundation', year: 40, ownerShare: 10_000 }]
      })
      const r = calculate(inputs, cfg)
      const shortPdf = buildPdf(inputs, r, cfg).output()
      const short = calculateForecast(inputs, r)
      expect(shortPdf).toContain('Synthetic foundation')
      expect(shortPdf).toContain('No, extend horizon')
      expect(shortPdf).toContain('year - 1')
      expect(shortPdf).toContain('after VvE funding')
      expect(shortPdf).toContain(formatNumber(short.beyondHorizonTotal, 2))
      expect(shortPdf).toContain(formatNumber(short.totalSpend, 2))
      inputs.forecast.horizonYears = 50
      const longPdf = buildPdf(inputs, r, cfg).output()
      const long = calculateForecast(inputs, r)
      expect(longPdf).toContain('50 years')
      expect(longPdf).toContain('Cumul. incl. works')
      expect(longPdf).toContain('2075')
      expect(longPdf).toContain('Zero mortgage payment')
      expect(longPdf).toContain(formatNumber(long.totalSpend, 2))
      expect(longPdf).toContain(formatNumber(long.majorWorks, 2))
    })
  })

  describe('scenario persistence compatibility', () => {
    afterEach(() => vi.unstubAllGlobals())

    function storage() {
      const entries = new Map<string, string>()
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => entries.set(key, value),
        removeItem: (key: string) => entries.delete(key),
      })
      return entries
    }

    it('loads older current and named scenarios with no works and their existing ROI horizon', () => {
      const entries = storage()
      const defaults = { inputs: createDefaultInputs(2026), config: cfg }
      const old = structuredClone(defaults)
      old.inputs.mortgage.durationYears = 20
      Reflect.deleteProperty(old.inputs, 'forecast')
      Reflect.deleteProperty(old.inputs, 'coBuying')
      entries.set('housingcalculator:current:v1', JSON.stringify(old))
      entries.set('housingcalculator:scenarios:v1', JSON.stringify([{ ...old, id: 'old', name: 'Synthetic old scenario', savedAt: '2026-01-01' }]))
      for (const loaded of [loadCurrent(defaults), ...listScenarios()]) {
        expect(loaded.inputs.forecast).toEqual({ horizonYears: 0, items: [] })
        expect(loaded.inputs.coBuying).toEqual({ enabled: false, upfrontSharePct: 50, monthlySharePct: 50, equitySharePct: 50 })
        const inputs = sanitizeInputs(loaded.inputs, defaults.inputs)
        const r = calculate(inputs, loaded.config)
        expect(calculateRoi(inputs, r).years).toHaveLength(20)
        expect(calculateForecast(inputs, r).majorWorks).toBe(0)
      }
    })

    it('round-trips forecast and buyer splits through current and named saves', () => {
      storage()
      const defaults = { inputs: createDefaultInputs(2026), config: cfg }
      const state = structuredClone(defaults)
      state.inputs.forecast = {
        horizonYears: 50,
        items: [
          { id: 'one', kind: 'foundation', name: 'Synthetic foundation', year: 40, ownerShare: 10_000 },
          { id: 'two', kind: 'repair', name: '', year: 2, ownerShare: 500 },
        ],
      }
      state.inputs.coBuying = { enabled: true, upfrontSharePct: 60, monthlySharePct: 50, equitySharePct: 40 }
      saveCurrent(state)
      saveScenario('Synthetic forecast', state)
      expect(loadCurrent(defaults).inputs.forecast).toEqual(state.inputs.forecast)
      expect(listScenarios()[0].inputs.forecast).toEqual(state.inputs.forecast)
      expect(loadCurrent(defaults).inputs.coBuying).toEqual(state.inputs.coBuying)
      expect(listScenarios()[0].inputs.coBuying).toEqual(state.inputs.coBuying)
    })

    it('keeps mistyped saved work amounts visibly invalid rather than crashing', () => {
      const entries = storage()
      const defaults = { inputs: createDefaultInputs(2026), config: cfg }
      entries.set('housingcalculator:current:v1', JSON.stringify({
        ...defaults, inputs: { ...defaults.inputs, forecast: { horizonYears: 50, items: [null, { year: '40', ownerShare: '10000' }] } },
      }))
      const loaded = loadCurrent(defaults)
      expect(Object.keys(validateInputs(loaded.inputs))).toHaveLength(4)
      const safe = sanitizeInputs(loaded.inputs, defaults.inputs)
      expect(Number.isFinite(calculateForecast(safe, calculate(safe, cfg)).totalSpend)).toBe(true)
    })
  })
})
