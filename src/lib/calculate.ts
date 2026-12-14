import type { CalculationResult, Inputs, TaxConfig, YearRow } from './types'
import { aggregateByYear, buildSchedule, principalForPayment } from './mortgage'
import { effectiveDeductionRate, yearlyTaxEffect } from './tax'
import {
  calculateTransferTax,
  groundLeaseForYear,
  nhgStatus,
  oneTimeCostItems,
  runningCostItems,
  sumItems,
} from './costs'
import { formatEuro } from './format'
import { projectMajorWorks } from './forecast'

/**
 * Full calculation. Expects sanitized inputs (see `sanitizeInputs`).
 * Pure function: no side effects, safe to call for scenario comparisons.
 */
export function calculate(inputs: Inputs, cfg: TaxConfig): CalculationResult {
  const { property, buyer, mortgage: m, groundLease } = inputs
  const price = property.price
  const downPayment = Math.min(Math.max(m.downPayment, 0), price)
  const mortgage = price - downPayment
  const warnings: string[] = []

  const transferTax = calculateTransferTax(inputs, cfg)
  const nhg = nhgStatus(inputs, mortgage, cfg)
  const oneTimeItems = oneTimeCostItems(inputs, transferTax, nhg.cost, mortgage)
  const oneTimeTotal = sumItems(oneTimeItems)

  const schedule = buildSchedule({
    principal: mortgage,
    annualRate: m.interestRatePct / 100,
    rateAfterFixed: m.rateAfterFixedPct / 100,
    fixedPeriodYears: m.fixedPeriodYears,
    durationYears: m.durationYears,
    type: m.type,
  })
  const yearTotals = aggregateByYear(schedule)

  const rates = effectiveDeductionRate(buyer.taxableIncome, cfg, {
    enabled: buyer.useCustomDeductionRate,
    ratePct: buyer.customDeductionRatePct,
  })
  const growth = property.appreciationPct / 100

  const ownershipYears: YearRow[] = []
  for (let y = 1; y <= 50; y++) {
    const t = yearTotals[y - 1] ?? { payment: 0, interest: 0, principal: 0, endBalance: 0 }
    const calendarYear = m.startYear + y - 1
    const canon = groundLeaseForYear(inputs, calendarYear)
    const deductibleCosts = groundLease.canonDeductible ? canon : 0
    const woz = property.wozValue * (1 + growth) ** (y - 1)
    const tax = yearlyTaxEffect({
      year: y,
      interest: t.interest,
      deductibleCosts,
      woz,
      ownerOccupied: buyer.ownerOccupied,
      deductionRate: rates.deduction,
      incomeRate: rates.marginal,
      cfg,
    })
    const propertyValue = price * (1 + growth) ** y
    ownershipYears.push({
      year: y,
      calendarYear,
      payment: t.payment,
      interest: t.interest,
      principal: t.principal,
      endBalance: t.endBalance,
      forfait: tax.forfait,
      deductibleCosts,
      taxBenefit: tax.benefit,
      netPayment: t.payment - tax.benefit,
      propertyValue,
      equity: propertyValue - t.endBalance,
      groundLease: canon,
    })
  }
  const years = ownershipYears.slice(0, m.durationYears)

  const first = schedule[0]
  const y1 = years[0]
  const monthlyBenefit = y1 ? y1.taxBenefit / 12 : 0
  const firstMonth = {
    gross: first?.payment ?? 0,
    interest: first?.interest ?? 0,
    principal: first?.principal ?? 0,
    taxBenefit: monthlyBenefit,
    net: (first?.payment ?? 0) - monthlyBenefit,
  }

  const runningItems = runningCostItems(inputs, m.startYear)
  const runningMonthlyTotal = runningItems.reduce((s, i) => s + i.monthly, 0)
  const runningExLease = runningItems
    .filter((i) => i.category !== 'groundLease')
    .reduce((s, i) => s + i.annual, 0)

  const totalInterest = years.reduce((s, y) => s + y.interest, 0)
  const totalPrincipal = years.reduce((s, y) => s + y.principal, 0)
  const grossPayments = totalInterest + totalPrincipal
  const totalBenefit = years.reduce((s, y) => s + y.taxBenefit, 0)
  const runningOverTerm = years.reduce((s, y) => s + runningExLease + y.groundLease, 0)
  const totalCashRequired = downPayment + oneTimeTotal
  const baselineSpend = totalCashRequired + grossPayments - totalBenefit + runningOverTerm
  const majorWorks = projectMajorWorks(inputs)
    .filter((item) => item.year <= m.durationYears)
    .reduce((sum, item) => sum + item.projectedCost, 0)

  // Tax eligibility
  const reasons: string[] = []
  if (!buyer.ownerOccupied) reasons.push('The home is not your main residence, so it falls in box 3 and interest is not deductible.')
  if (mortgage <= 0) reasons.push('There is no mortgage, so there is no interest to deduct.')
  if (m.durationYears > cfg.incomeTax.maxDeductionYears) {
    reasons.push(`Interest is deductible for at most ${cfg.incomeTax.maxDeductionYears} years. Later years are not deductible.`)
  }
  const eligible = buyer.ownerOccupied && mortgage > 0

  // Lending capacity (indicative)
  const maxByValue = price * cfg.lending.maxLtv
  const usesTestRate = m.fixedPeriodYears < cfg.lending.minFixedYearsForActualRate
  const testRate = usesTestRate
    ? Math.max(m.interestRatePct / 100, cfg.lending.testRate)
    : m.interestRatePct / 100
  const maxByIncome = principalForPayment(
    (buyer.taxableIncome * cfg.lending.housingCostRatio) / 12,
    testRate,
    360,
  )

  if (mortgage > maxByValue + 0.5) {
    warnings.push(`The mortgage is above the ${Math.round(cfg.lending.maxLtv * 100)}% loan-to-value limit (${formatEuro(maxByValue, 0)}). Increase your own contribution.`)
  }
  if (mortgage > maxByIncome) {
    warnings.push(`Based on income, the indicative maximum is about ${formatEuro(maxByIncome, 0)}. A lender may not finance the full ${formatEuro(mortgage, 0)}.`)
  }
  if (m.useNhg && !nhg.eligible) {
    warnings.push(`NHG is not available above ${formatEuro(cfg.nhg.priceLimit, 0)}. The NHG fee is not included.`)
  }
  if (groundLease.status === 'bought-off-until' && groundLease.boughtOffUntilYear < m.startYear + m.durationYears - 1) {
    warnings.push(`The ground lease buy-off ends in ${groundLease.boughtOffUntilYear}. From then on the projection includes a canon of ${formatEuro(groundLease.canonPerYear, 0)} per year.`)
  }
  if (groundLease.status === 'annual-canon' && groundLease.canonPerYear === 0) {
    warnings.push('Ground lease is set to annual canon, but the canon is € 0. Enter the amount from the lease deed.')
  }
  if (property.wozValue === 0 && buyer.ownerOccupied) {
    warnings.push('The WOZ value is € 0. The eigenwoningforfait and local taxes will be understated.')
  }

  return {
    price,
    mortgage,
    downPayment,
    downPaymentPct: price > 0 ? downPayment / price : 0,
    ltv: price > 0 ? mortgage / price : 0,
    transferTax,
    nhg,
    oneTimeItems,
    oneTimeTotal,
    totalCashRequired,
    schedule,
    years,
    ownershipYears,
    firstMonth,
    runningItems,
    runningMonthlyTotal,
    totalMonthly: firstMonth.net + runningMonthlyTotal,
    tax: {
      eligible,
      reasons,
      marginalRate: rates.marginal,
      deductionRate: rates.deduction,
      forfaitYear1: y1?.forfait ?? 0,
      deductibleInterestYear1: y1 && buyer.ownerOccupied ? y1.interest : 0,
      deductibleCostsYear1: y1 && buyer.ownerOccupied ? y1.deductibleCosts : 0,
      annualBenefitYear1: y1?.taxBenefit ?? 0,
      monthlyBenefitYear1: monthlyBenefit,
      totalBenefit,
    },
    affordability: { maxByValue, maxByIncome, testRate, usesTestRate },
    totals: {
      interest: totalInterest,
      principal: totalPrincipal,
      grossPayments,
      taxBenefit: totalBenefit,
      netPayments: grossPayments - totalBenefit,
      runningCosts: runningOverTerm,
      baselineSpend,
      majorWorks,
      totalSpend: baselineSpend + majorWorks,
    },
    warnings,
  }
}
