import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { CalculationResult, Inputs, TaxConfig } from './types'
import { formatEuro, formatNumber, formatPercent, formatTaxAdjustment } from './format'
import { CITY_OPTIONS, PROPERTY_TYPE_OPTIONS } from './config'
import { calculateRoi } from './roi'
import { evaluateDeal } from './deal'
import { calculateForecast, WORK_OPTIONS } from './forecast'
import { coBuyingRows, CO_BUYING_NOTE } from './coBuying'

// The built-in PDF fonts use WinAnsi encoding, so swap characters it lacks.
const pdfText = (s: string) =>
  s
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/²/g, '2')

const eur = (v: number, d: 0 | 2 = 2) => pdfText(formatEuro(v, d))

const NAVY: [number, number, number] = [11, 22, 48]
const GREEN: [number, number, number] = [16, 163, 127]

export function buildPdf(inputs: Inputs, result: CalculationResult, config: TaxConfig): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const roi = calculateRoi(inputs, result)
  const forecast = calculateForecast(inputs, result)
  const deal = evaluateDeal(inputs, result, roi)
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 40
  const y1 = result.years[0]

  doc.setFillColor(...NAVY)
  doc.rect(0, 0, pageWidth, 96, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('Apartment purchase overview', margin, 44)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  const city = CITY_OPTIONS.find((c) => c.value === inputs.property.city)?.label ?? ''
  const type = PROPERTY_TYPE_OPTIONS.find((t) => t.value === inputs.property.propertyType)?.label ?? ''
  doc.text(
    pdfText(
      `${type}, ${city}  |  ${eur(inputs.property.price, 0)}  |  ${formatNumber(inputs.property.sizeM2)} m2  |  Label ${inputs.property.energyLabel}  |  Rules ${config.year}`,
    ),
    margin,
    66,
  )
  doc.text(`Generated ${new Date().toLocaleDateString('nl-NL')}`, margin, 82)

  const headStyles = { fillColor: NAVY, textColor: 255, fontStyle: 'bold' as const }
  const boldLastRow = (data: { section: string; row: { index: number }; table: { body: unknown[] }; cell: { styles: { fontStyle: string } } }) => {
    if (data.section === 'body' && data.row.index === data.table.body.length - 1) data.cell.styles.fontStyle = 'bold'
  }
  const common = {
    margin: { left: margin, right: margin },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 5 },
    headStyles,
    columnStyles: { 1: { halign: 'right' as const } },
    theme: 'striped' as const,
  }

  autoTable(doc, {
    ...common,
    startY: 116,
    head: [['Key figures', 'Amount']],
    body: [
      ['Purchase price', eur(result.price)],
      ['Mortgage', eur(result.mortgage)],
      [`Own contribution (${formatPercent(result.downPaymentPct, 1)})`, eur(result.downPayment)],
      ['One-time purchase costs', eur(result.oneTimeTotal)],
      ['Total cash required', eur(result.totalCashRequired)],
      ['Gross monthly mortgage payment (month 1)', eur(result.firstMonth.gross)],
      ['Estimated monthly tax benefit (year 1)', eur(result.firstMonth.taxBenefit)],
      ['Net monthly mortgage payment', eur(result.firstMonth.net)],
      ['Monthly running costs', eur(result.runningMonthlyTotal)],
      ['Total monthly cost of ownership', eur(result.totalMonthly)],
      [
        `Break-even vs renting at ${eur(inputs.roi.rentPerMonth, 0)} per month`,
        roi.breakEvenExact !== null ? `about ${formatNumber(Math.max(roi.breakEvenExact, 0.1), 1)} years` : `not within ${roi.years.length} years`,
      ],
      ['Deal check', pdfText(`${deal.score}/100 (${deal.rating}): ${deal.verdict}`)],
    ],
    didParseCell: (data) => {
      if (data.section === 'body' && [4, 9, 10].includes(data.row.index)) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = GREEN
      }
    },
  })

  const y = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18

  if (inputs.coBuying.enabled) {
    autoTable(doc, {
      ...common,
      startY: y(),
      head: [['Buying together', 'Buyer A', 'Buyer B']],
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
      body: [
        ...coBuyingRows(inputs.coBuying, result).map(({ label, sharePct, buyerA, buyerB }) => [
          label,
          `${eur(buyerA)} (${formatPercent(sharePct / 100, 2)})`,
          `${eur(buyerB)} (${formatPercent((100 - sharePct) / 100, 2)})`,
        ]),
        [{ content: CO_BUYING_NOTE, colSpan: 3 }],
      ],
    })
  }

  const RATING_RGB = { green: [34, 197, 139], yellow: [214, 158, 30], red: [220, 60, 60], unknown: [140, 148, 168] } as const
  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Deal check', 'Value', 'Rating']],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'center' } },
    body: deal.criteria.map((c) => [pdfText(`${c.label}: ${c.detail}`), pdfText(c.value), c.rating === 'unknown' ? 'not rated' : c.rating]),
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const c = deal.criteria[data.row.index]
        data.cell.styles.textColor = [...RATING_RGB[c.rating]]
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['One-time purchase costs', 'Amount']],
    body: [
      ...result.oneTimeItems.map((i) => [pdfText(`${i.label}${i.labelNl ? ` (${i.labelNl})` : ''}`), eur(i.amount)]),
      ['Total', eur(result.oneTimeTotal)],
    ],
    didParseCell: boldLastRow,
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Housing payments', 'Month 1', 'Year 1']],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    body: [
      ['Mortgage interest', eur(result.firstMonth.interest), eur(y1.interest)],
      ['Principal repaid', eur(result.firstMonth.principal), eur(y1.principal)],
      ['Gross bank payment', eur(result.firstMonth.gross), eur(y1.payment)],
      ['Estimated tax adjustment', pdfText(formatTaxAdjustment(result.firstMonth.taxBenefit)), pdfText(formatTaxAdjustment(y1.taxBenefit))],
      ['Net mortgage payment', eur(result.firstMonth.net), eur(y1.netPayment)],
      ...result.runningItems.map((i) => [pdfText(i.label), eur(i.monthly), eur(i.annual)]),
      ['Total', eur(result.totalMonthly), eur(y1.netPayment + result.runningMonthlyTotal * 12)],
    ],
    didParseCell: boldLastRow,
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Mortgage and tax (estimates)', 'Value']],
    body: [
      ['Mortgage type', inputs.mortgage.type === 'annuity' ? 'Annuity (annuiteitenhypotheek)' : 'Linear (lineaire hypotheek)'],
      ['Interest rate / fixed period', pdfText(`${formatNumber(inputs.mortgage.interestRatePct, 2)}% for ${inputs.mortgage.fixedPeriodYears} years`)],
      ['Term', `${inputs.mortgage.durationYears} years`],
      ['Transfer tax', pdfText(result.transferTax.explanation)],
      ['Deduction rate used', formatPercent(result.tax.deductionRate)],
      ['Eigenwoningforfait (year 1)', eur(result.tax.forfaitYear1)],
      ['Estimated tax benefit (year 1)', eur(result.tax.annualBenefitYear1)],
      ['Total interest over term', eur(result.totals.interest)],
      ['Total estimated tax benefit over term', eur(result.totals.taxBenefit)],
      ['Baseline spend over mortgage term (routine costs at today\'s prices)', eur(result.totals.baselineSpend)],
      ['Major works within mortgage term (inflated owner shares)', eur(result.totals.majorWorks)],
      ['Total spend over mortgage term including works', eur(result.totals.totalSpend)],
    ],
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Ownership forecast (scenario, not guaranteed bills)', 'Value']],
    body: [
      ['Ownership and buy-versus-rent horizon', `${forecast.horizon} years`],
      ['Mortgage payoff (mortgage schedule unchanged)', `Year ${inputs.mortgage.durationYears}`],
      ['Baseline spend within horizon (includes upfront cash)', eur(forecast.baselineSpend)],
      ['Major works within horizon', eur(forecast.majorWorks)],
      ['Spend including major works', eur(forecast.totalSpend)],
      ['Works outside selected horizon (excluded from totals and ROI)', eur(forecast.beyondHorizonTotal)],
      ['Cost inflation (owner-only running costs and works)', `${formatNumber(inputs.roi.costInflationPct, 1)}% per year`],
      ['Works basis', 'Incremental owner share in today\'s euros, after VvE funding, owner contributions and budgets already counted. Foundation: your allocation, not the building bill. Use MJOP / VvE / specialist estimates.'],
      ['Timing', 'Each work once in its chosen year; amount x (1 + inflation)^(year - 1). Year 1 uninflated. Convert future-euro quotes to today\'s euros before entry.'],
      ['Other assumptions', 'Works do not add equity, appreciation, tax deductions, loan or regular monthly maintenance. Shared living costs stay at today\'s prices. Canon follows lease settings, uninflated.'],
      ['After mortgage payoff', 'Zero mortgage payment and interest deduction. Existing forfait/Hillen and deductible canon assumptions continue with current rules held constant, not future tax law.'],
      ['Rent / yearly increase / savings return / selling costs', pdfText(`${eur(inputs.roi.rentPerMonth, 0)}/month; ${formatNumber(inputs.roi.rentIncreasePct, 1)}%; ${formatNumber(inputs.roi.investReturnPct, 1)}%; ${formatNumber(inputs.roi.sellingCostPct, 1)}%`)],
      ['Buy-versus-rent timing', 'Annual spending differences invested using the existing mid-year convention, including major works. Only works within the selected horizon affect break-even.'],
      ['Mortgage in buy-versus-rent', 'Includes interest and principal less the estimated tax benefit. Interest is a financing cost; principal reduces the remaining loan at sale. The scheduled rate after the fixed period is included.'],
      [`Buying advantage after ${forecast.horizon} years`, eur(roi.years.at(-1)?.advantage ?? 0)],
    ],
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Major works (incremental owner shares)', 'Year (calendar)', 'Today', 'Projected', 'In horizon?']],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    body: forecast.works.length ? forecast.works.map((item) => [
      pdfText(`${WORK_OPTIONS.find((option) => option.value === item.kind)?.label}${item.name ? `: ${item.name}` : ''}`),
      `${item.year} (${item.calendarYear})`,
      eur(item.ownerShare, 0),
      eur(item.projectedCost, 0),
      item.year <= forecast.horizon ? 'Yes' : 'No, extend horizon',
    ]) : [['No works entered. This does not mean none will be needed.', '', '', '', '']],
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Ownership year (calendar)', 'Mortgage', 'Tax benefit', 'Running + canon', 'Works', 'Cumul. baseline', 'Cumul. incl. works']],
    columnStyles: Object.fromEntries([1, 2, 3, 4, 5, 6].map((index) => [index, { halign: 'right' }])),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3 },
    body: forecast.years.map((year) => [
      `${year.year} (${year.calendarYear})`,
      ...[year.payment, year.taxBenefit, year.runningCosts, year.majorWorks, year.cumulativeBaseline, year.cumulativeSpend].map((value) => eur(value, 0)),
    ]),
  })

  autoTable(doc, {
    ...common,
    startY: y(),
    head: [['Year', 'Payment', 'Interest', 'Principal', 'Tax benefit', 'Balance', 'Equity']],
    columnStyles: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [i, { halign: 'right' }])),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3 },
    body: result.years.map((r) => [
      String(r.calendarYear),
      eur(r.payment, 0),
      eur(r.interest, 0),
      eur(r.principal, 0),
      eur(r.taxBenefit, 0),
      eur(r.endBalance, 0),
      eur(r.equity, 0),
    ]),
  })

  doc.setFontSize(8)
  doc.setTextColor(100, 110, 130)
  const disclaimer =
    'Estimates only. Tax benefits depend on your full tax position and are not guaranteed refunds. Rates and limits follow the assumptions set in the calculator. Check figures with a mortgage adviser, notary and the Belastingdienst.'
  const lines = doc.splitTextToSize(disclaimer, pageWidth - margin * 2)
  let finalY = y()
  if (finalY + 40 > doc.internal.pageSize.getHeight()) {
    doc.addPage()
    finalY = margin
  }
  doc.text(lines, margin, finalY)
  return doc
}

export function downloadPdf(inputs: Inputs, result: CalculationResult, config: TaxConfig) {
  const doc = buildPdf(inputs, result, config)
  doc.save(`apartment-overview-${inputs.property.price}.pdf`)
}
