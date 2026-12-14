import type { CalculationResult, Inputs } from './types'

/** Costs excluded from the renter's side because renters pay the other running costs too. */
export const OWNER_ONLY_KEYS = ['vve', 'ozb', 'sewer', 'building', 'maintenance'] as const

export const WORK_OPTIONS = [
  { value: 'repair', label: 'Major repair' },
  { value: 'improvement', label: 'Improvement' },
  { value: 'foundation', label: 'Foundation' },
] as const

export function projectMajorWorks(inputs: Inputs) {
  return inputs.forecast.items.map((item) => ({
    ...item,
    calendarYear: inputs.mortgage.startYear + item.year - 1,
    projectedCost: item.ownerShare * (1 + inputs.roi.costInflationPct / 100) ** (item.year - 1),
  }))
}

export function calculateForecast(inputs: Inputs, r: CalculationResult) {
  const horizon = inputs.forecast.horizonYears || inputs.mortgage.durationYears
  const works = projectMajorWorks(inputs)
  const withinHorizon = works.filter((item) => item.year <= horizon)
  const beyondHorizon = works.filter((item) => item.year > horizon)
  const waterOwnerLevyYear1 = inputs.property.wozValue * inputs.running.waterSystemOwnerRatePct / 100
  const ownerOnlyRunningYear1 = OWNER_ONLY_KEYS.reduce(
    (sum, key) => sum + (r.runningItems.find((item) => item.key === key)?.annual ?? 0), 0,
  ) + waterOwnerLevyYear1
  const allRunningYear1 = r.runningItems
    .filter((item) => item.category !== 'groundLease')
    .reduce((sum, item) => sum + item.annual, 0)
  const sharedRunningYear1 = allRunningYear1 - ownerOnlyRunningYear1
  let cumulativeBaseline = r.totalCashRequired
  let cumulativeWorks = 0
  const years = r.ownershipYears.slice(0, horizon).map((year) => {
    const ownerRunning = ownerOnlyRunningYear1 * (1 + inputs.roi.costInflationPct / 100) ** (year.year - 1)
    const majorWorks = withinHorizon.filter((item) => item.year === year.year).reduce((sum, item) => sum + item.projectedCost, 0)
    const baselineOwnerOutflow = year.netPayment + ownerRunning + year.groundLease
    const baselineSpend = baselineOwnerOutflow + sharedRunningYear1
    cumulativeBaseline += baselineSpend
    cumulativeWorks += majorWorks
    return {
      ...year,
      runningCosts: ownerRunning + sharedRunningYear1 + year.groundLease,
      baselineOwnerOutflow,
      ownerOutflow: baselineOwnerOutflow + majorWorks,
      baselineSpend,
      majorWorks,
      totalSpend: baselineSpend + majorWorks,
      cumulativeBaseline,
      cumulativeSpend: cumulativeBaseline + cumulativeWorks,
    }
  })
  return {
    horizon,
    works,
    beyondHorizon,
    ownerOnlyRunningYear1,
    waterOwnerLevyYear1,
    years,
    baselineSpend: cumulativeBaseline,
    majorWorks: cumulativeWorks,
    totalSpend: cumulativeBaseline + cumulativeWorks,
    beyondHorizonTotal: beyondHorizon.reduce((sum, item) => sum + item.projectedCost, 0),
  }
}
