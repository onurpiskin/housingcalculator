import type { CalculationResult, CoBuyingInputs } from './types'

export const CO_BUYING_NOTE = 'Budget split only. Upfront cash includes purchase costs estimated using one buyer profile. Monthly costs exclude the estimated tax effect and one-off major works. Equity is before selling costs. These splits do not calculate individual taxes, determine ownership or limit liability to the lender.'

export function coBuyingRows(inputs: CoBuyingInputs, result: CalculationResult) {
  const rows = [
    { label: 'Cash needed upfront', total: result.totalCashRequired, sharePct: inputs.upfrontSharePct },
    { label: 'Month 1 costs before tax', total: result.firstMonth.gross + result.runningMonthlyTotal, sharePct: inputs.monthlySharePct },
    { label: 'Estimated equity at end of year 1', total: result.years[0].equity, sharePct: inputs.equitySharePct },
  ]
  return rows.map(({ label, total, sharePct }) => {
    const cents = Math.round(Math.abs(total) * 100)
    const buyerACents = Math.round(cents * sharePct / 100)
    const sign = total < 0 ? -1 : 1
    return { label, sharePct, buyerA: sign * buyerACents / 100, buyerB: sign * (cents - buyerACents) / 100 }
  })
}
