import type { CalculationResult, Inputs, RunningCategory, TaxConfig } from './types'
import { eigenwoningforfait } from './tax'
import { formatEuro, formatNumber, formatPercent, formatTaxAdjustment } from './format'
import { calculateRoi } from './roi'
import { calculateForecast } from './forecast'
import { evaluateDeal, SCORE_GREEN, SCORE_RED, type DealCriterionKey } from './deal'

export interface InfoCtx {
  i: Inputs
  r: CalculationResult
  c: TaxConfig
}

export interface Explanation {
  title: string
  nl?: string
  what: string
  why?: string
  /** Live calculation lines using the user's current numbers. */
  calc?: string[]
  source?: { label: string; url: string }
}

const eu = (v: number) => formatEuro(v)
const e0 = (v: number) => formatEuro(v, 0)
const pc = (fraction: number, d = 2) => formatPercent(fraction, d)
const dealFor = ({ i, r }: InfoCtx) => evaluateDeal(i, r, calculateRoi(i, r))
const RATING_WORD = { green: 'Green', yellow: 'Yellow', red: 'Red', unknown: 'Not rated' } as const

const dealEntry = (key: DealCriterionKey, what: string, why: string, source?: { label: string; url: string }) => (ctx: InfoCtx): Explanation => {
  const c = dealFor(ctx).criteria.find((x) => x.key === key)
  return {
    title: c?.label ?? key,
    nl: c?.labelNl,
    what,
    why,
    calc: c ? [...c.calc, `Rating: ${RATING_WORD[c.rating]}. ${c.detail}`, ...c.thresholds] : undefined,
    source,
  }
}

const yesNo = (b: boolean) => (b ? 'yes' : 'no')

const SRC = {
  transferTax: { label: 'Belastingdienst: overdrachtsbelasting', url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/overdrachtsbelasting-betalen' },
  deduction: { label: 'Belastingdienst: hypotheekrenteaftrek', url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/hypotheekrenteaftrek' },
  forfait: { label: 'Belastingdienst: eigenwoningforfait', url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/eigenwoningforfait' },
  costs: { label: 'Belastingdienst: aftrekbare kosten bij aankoop', url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/welke-kosten-voor-uw-eigen-woning-mag-u-aftrekken' },
  nhg: { label: 'NHG: grens 2026', url: 'https://www.nhg.nl/nhg-actueel/nhg-grens-in-2026-vastgesteld-op-470000/' },
  amsterdamTax: { label: 'Gemeente Amsterdam: belastingen', url: 'https://www.amsterdam.nl/belastingen/' },
  waternet: { label: 'Waternet: belastingen AGV', url: 'https://www.waternet.nl/service-en-contact/belastingen/' },
  erfpacht: { label: 'Gemeente Amsterdam: erfpacht', url: 'https://www.amsterdam.nl/wonen-bouwen-verbouwen/erfpacht/' },
  woz: { label: 'WOZ-waardeloket', url: 'https://www.wozwaardeloket.nl/' },
  afm: { label: 'AFM: toetsrente', url: 'https://www.afm.nl/nl-nl/sector/themas/belangrijke-europese-wet--en-regelgeving/hypotheken/toetsrente' },
  vve: { label: 'Rijksoverheid: VvE reservefonds', url: 'https://www.rijksoverheid.nl/onderwerpen/huis-kopen/vraag-en-antwoord/wat-is-een-vereniging-van-eigenaars-vve' },
}

function categoryLines(r: CalculationResult, category: RunningCategory): string[] {
  const items = r.runningItems.filter((x) => x.category === category)
  const total = items.reduce((s, x) => s + x.monthly, 0)
  return [...items.map((x) => `${x.label}: ${eu(x.monthly)} per month`), `Total: ${eu(total)} per month (${eu(total * 12)} per year)`]
}

function item(r: CalculationResult, key: string) {
  return r.runningItems.find((x) => x.key === key) ?? { monthly: 0, annual: 0 }
}

function oneTime(r: CalculationResult, key: string) {
  return r.oneTimeItems.find((x) => x.key === key)?.amount ?? 0
}

const monthly = (r: CalculationResult, key: string) => {
  const it = item(r, key)
  return [`${eu(it.annual)} per year ÷ 12 = ${eu(it.monthly)} per month`]
}

const mortgageOnly = (r: CalculationResult, amount: number) =>
  r.mortgage > 0 ? [`Included: ${eu(amount)}`] : ['No mortgage, so this cost is set to € 0,00']

function annuityLines({ i, r }: InfoCtx): string[] {
  const n = i.mortgage.durationYears * 12
  const mr = i.mortgage.interestRatePct / 100 / 12
  if (i.mortgage.type === 'linear') {
    return [
      `Principal: ${eu(r.mortgage)} ÷ ${n} months = ${eu(r.mortgage / n)}`,
      `Interest month 1: ${eu(r.mortgage)} × ${pc(i.mortgage.interestRatePct / 100)} ÷ 12 = ${eu(r.firstMonth.interest)}`,
      `Payment month 1: ${eu(r.firstMonth.gross)}, falling every month`,
    ]
  }
  return [
    `Monthly rate r = ${pc(i.mortgage.interestRatePct / 100)} ÷ 12 = ${pc(mr, 4)}`,
    `Payment = P × r ÷ (1 − (1 + r)^−n)`,
    `= ${eu(r.mortgage)} × ${pc(mr, 4)} ÷ (1 − (1 + ${pc(mr, 4)})^−${n}) = ${eu(r.firstMonth.gross)}`,
  ]
}

function forfaitLines({ i, c }: InfoCtx): string[] {
  const woz = i.property.wozValue
  const f = eigenwoningforfait(woz, c.forfait)
  if (woz <= c.forfait.upperThreshold) {
    return [`WOZ ${e0(woz)} × ${pc(c.forfait.rate)} = ${eu(f)} per year`]
  }
  return [
    `WOZ ${e0(woz)} is above ${e0(c.forfait.upperThreshold)}`,
    `${eu(c.forfait.baseAboveThreshold)} + (${e0(woz)} − ${e0(c.forfait.upperThreshold)}) × ${pc(c.forfait.rateAboveThreshold)} = ${eu(f)}`,
  ]
}

function benefitLines({ i, r, c }: InfoCtx): string[] {
  const t = r.tax
  if (!t.eligible) return ['Not eligible, so the estimated benefit is € 0,00']
  const net = t.deductibleInterestYear1 + t.deductibleCostsYear1 - t.forfaitYear1
  if (net >= 0) {
    return [
      `Net deduction ${eu(net)} × deduction rate ${pc(t.deductionRate)} = ${eu(t.annualBenefitYear1)} per year`,
      `${eu(t.annualBenefitYear1)} ÷ 12 = ${eu(t.monthlyBenefitYear1)} per month`,
    ]
  }
  return [
    `Forfait exceeds interest by ${eu(-net)}`,
    `Taxed part after Hillen: ${eu(-net)} × (1 − ${pc(c.forfait.hillenRate, 3)}) = ${eu(-net * (1 - c.forfait.hillenRate))}`,
    `Extra tax: × ${pc(t.marginalRate)} = ${eu(-t.annualBenefitYear1)} per year`,
    i.buyer.useCustomDeductionRate ? 'Custom deduction rate in use.' : '',
  ].filter(Boolean)
}

const ENTRIES = {
  // ---- Headline figures
  'kpi.cash': ({ r }) => ({
    title: 'Cash needed upfront',
    nl: 'Eigen geld nodig',
    what: 'The savings you need on transfer day: your own contribution toward the price plus all one-time purchase costs.',
    why: 'Lenders finance at most 100% of the property value. Purchase costs (kosten koper) always come from your own savings.',
    calc: [`Own contribution ${eu(r.downPayment)} + purchase costs ${eu(r.oneTimeTotal)} = ${eu(r.totalCashRequired)}`],
  }),
  'kpi.mortgage': ({ i, r, c }) => ({
    title: 'Mortgage and indicative maximum',
    nl: 'Hypotheek en maximale hypotheek',
    what: 'The loan you need, and a rough check of what a lender may allow based on the home value and your income.',
    why: 'Lenders use Nibud income tables, so the real maximum can differ. Treat this as a first check, not an offer.',
    calc: [
      `Mortgage: ${e0(r.price)} − ${e0(r.downPayment)} = ${e0(r.mortgage)} (${pc(r.ltv, 1)} loan-to-value)`,
      `Value limit: ${e0(r.price)} × ${pc(c.lending.maxLtv, 0)} = ${e0(r.affordability.maxByValue)}`,
      `Income limit: ${e0(i.buyer.taxableIncome)} × ${pc(c.lending.housingCostRatio, 1)} ÷ 12 = ${eu((i.buyer.taxableIncome * c.lending.housingCostRatio) / 12)} per month`,
      `That payment carries ${e0(r.affordability.maxByIncome)} at ${pc(r.affordability.testRate)} over 30 years${r.affordability.usesTestRate ? ' (test rate, fixed period under 10 years)' : ''}`,
    ],
  }),
  'kpi.netMonthly': ({ r }) => ({
    title: 'Net mortgage per month',
    nl: 'Netto maandlast hypotheek',
    what: 'Your gross mortgage payment minus the estimated monthly income tax saving from the mortgage interest deduction.',
    why: 'This is closer to what the mortgage really costs you. The bank still collects the gross amount; the tax saving comes back through your tax return or a monthly preliminary refund (voorlopige aanslag).',
    calc: [`Gross ${eu(r.firstMonth.gross)} − tax benefit ${eu(r.firstMonth.taxBenefit)} = ${eu(r.firstMonth.net)}`],
  }),
  'kpi.totalMonthly': ({ r }) => ({
    title: 'Total monthly cost of ownership',
    nl: 'Totale woonlasten',
    what: 'Net mortgage payment plus all running costs: VvE, local taxes, insurance, maintenance, utilities and ground lease.',
    why: 'Compare this with your current rent or budget. This is the regular year-1 monthly baseline. Major works are separate one-off cash flows, not included here.',
    calc: [`Net mortgage ${eu(r.firstMonth.net)} + running costs ${eu(r.runningMonthlyTotal)} = ${eu(r.totalMonthly)}`],
  }),
  'hero.monthlyBeforeTax': ({ r }) => ({
    title: 'Regular month-one costs before the mortgage tax effect',
    what: 'The full mortgage payment to the lender plus the month-one equivalent of all entered running costs. No estimated mortgage tax benefit is deducted.',
    why: 'The bank collects the gross mortgage payment. Running costs are recurring estimates; one-off major works are shown separately in the ownership forecast.',
    calc: [
      `Mortgage interest ${eu(r.firstMonth.interest)} + principal ${eu(r.firstMonth.principal)} = lender payment ${eu(r.firstMonth.gross)}`,
      `Lender payment ${eu(r.firstMonth.gross)} + running costs ${eu(r.runningMonthlyTotal)} = ${eu(r.firstMonth.gross + r.runningMonthlyTotal)} per month before the estimated mortgage tax effect`,
      `Estimated tax adjustment ${formatTaxAdjustment(r.firstMonth.taxBenefit)}; after-tax equivalent ${eu(r.totalMonthly)}. This does not change the bank debit.`,
    ],
  }),
  'kpi.totalSpend': ({ i, r }) => ({
    title: 'Total spend over the term',
    what: `Everything you pay over ${i.mortgage.durationYears} years: upfront cash, all mortgage payments after the estimated tax benefit, running costs and entered major works within the mortgage term.`,
    why: 'Routine running costs are at today’s prices without inflation. Major works use Cost inflation. Works beyond the mortgage term appear in the separate ownership forecast. No home value is subtracted.',
    calc: [
      `Upfront cash ${e0(r.totalCashRequired)}`,
      `+ gross payments ${e0(r.totals.grossPayments)} (interest ${e0(r.totals.interest)} + principal ${e0(r.totals.principal)})`,
      `− tax benefit ${e0(r.totals.taxBenefit)}`,
      `+ running costs ${e0(r.totals.runningCosts)}`,
      `+ major works within the mortgage term ${e0(r.totals.majorWorks)}`,
      `= ${e0(r.totals.totalSpend)}`,
    ],
  }),

  // ---- Property
  'property.price': ({ i, r }) => ({
    title: 'Purchase price',
    nl: 'Koopsom',
    what: 'The agreed price in the purchase agreement, excluding purchase costs (kosten koper).',
    why: 'It drives your mortgage, transfer tax, starter exemption and NHG eligibility.',
    calc: [
      i.property.sizeM2 > 0 ? `${e0(r.price)} ÷ ${formatNumber(i.property.sizeM2)} m² = ${e0(r.price / i.property.sizeM2)} per m²` : '',
      i.property.wozValue > 0 ? `Price is ${pc(r.price / i.property.wozValue, 0)} of the WOZ value` : '',
    ].filter(Boolean),
  }),
  'property.city': ({ i }) => ({
    title: 'Location',
    nl: 'Gemeente',
    what: 'The municipality decides OZB, waste and sewer levies. The water board depends on the region.',
    why: 'Changing it loads typical local tax rates into the running costs. You can still edit them.',
    calc: [`OZB rate loaded: ${pc(i.running.ozbRatePct / 100, 4)} of WOZ`],
    source: i.property.city === 'amsterdam' ? SRC.amsterdamTax : undefined,
  }),
  'property.size': ({ i, r }) => ({
    title: 'Living area',
    nl: 'Gebruiksoppervlakte wonen',
    what: 'Usable floor area measured under the NEN 2580 standard, as listed in the brochure or the BAG register.',
    why: 'The price per m² is the easiest way to compare apartments. Check the BAG figure, since brochures sometimes round up.',
    calc: i.property.sizeM2 > 0 ? [`${e0(r.price)} ÷ ${formatNumber(i.property.sizeM2)} m² = ${e0(r.price / i.property.sizeM2)} per m²`] : undefined,
  }),
  'property.type': () => ({
    title: 'Property type',
    what: 'The kind of home. Apartments are part of a VvE (owners’ association) that maintains the building.',
    why: 'For apartments, building insurance and exterior maintenance usually run through the VvE contribution.',
  }),
  'property.yearBuilt': ({ i }) => ({
    title: 'Year built',
    nl: 'Bouwjaar',
    what: 'The construction year of the building.',
    why:
      i.property.yearBuilt < 1940
        ? 'Pre-war Amsterdam buildings often stand on wooden piles. Ask the VvE about the foundation, and budget more for maintenance.'
        : 'Older buildings need more maintenance. Check the VvE maintenance plan (MJOP) and reserve fund.',
    calc: [`Age in ${i.mortgage.startYear}: ${i.mortgage.startYear - i.property.yearBuilt} years`],
  }),
  'property.energyLabel': ({ i, c }) => ({
    title: 'Energy label',
    nl: 'Energielabel',
    what: 'Rates the energy efficiency of the home, from G (worst) to A++++ (best).',
    why: `Better labels lower energy bills, and lenders allow some extra borrowing for efficient homes and energy-saving work. With energy measures the NHG limit rises from ${e0(c.nhg.priceLimit)} to about ${e0(c.nhg.priceLimit * 1.06)}.`,
    calc: [`Label: ${i.property.energyLabel}`],
  }),
  'property.woz': ({ i, r }) => ({
    title: 'WOZ value',
    nl: 'WOZ-waarde',
    what: 'The value the municipality sets each year for tax purposes, based on the market value on 1 January of the previous year.',
    why: 'It sets the OZB, the water board owner levy and the eigenwoningforfait. You can look it up for free.',
    calc: [
      `OZB: ${eu(item(r, 'ozb').annual)} per year`,
      `Eigenwoningforfait: ${eu(r.tax.forfaitYear1)} per year`,
      `Water board owner levy: ${eu((i.property.wozValue * i.running.waterSystemOwnerRatePct) / 100)} per year`,
    ],
    source: SRC.woz,
  }),
  'property.appreciation': ({ i, r }) => {
    const y10 = r.years[Math.min(9, r.years.length - 1)]
    const last = r.years.at(-1)
    return {
      title: 'Expected value growth',
      nl: 'Waardestijging',
      what: 'Your assumption for the average yearly change in market value.',
      why: 'Drives the equity projection and the buy versus rent break-even. It does not change any cost. House prices can also fall.',
      calc: [
        y10 ? `After ${y10.year} years: ${e0(r.price)} × (1 + ${pc(i.property.appreciationPct / 100, 1)})^${y10.year} = ${e0(y10.propertyValue)}` : '',
        last ? `After ${last.year} years: ${e0(last.propertyValue)}` : '',
      ].filter(Boolean),
    }
  },

  // ---- Mortgage
  'mortgage.amount': ({ r, c }) => ({
    title: 'Mortgage amount',
    nl: 'Hypotheekbedrag',
    what: 'The loan from the bank. It equals the purchase price minus your own contribution.',
    why: `Lenders finance at most ${pc(c.lending.maxLtv, 0)} of the market value. Purchase costs can’t be financed.`,
    calc: [`${eu(r.price)} − ${eu(r.downPayment)} = ${eu(r.mortgage)}`, `Loan-to-value: ${pc(r.ltv, 1)}`],
  }),
  'mortgage.downPayment': ({ r }) => ({
    title: 'Own contribution',
    nl: 'Eigen inbreng',
    what: 'Savings you put toward the purchase price. It comes on top of the purchase costs.',
    why: 'A bigger contribution lowers the loan, the monthly payment and total interest. Some lenders offer lower rates at lower loan-to-value.',
    calc: [
      `${eu(r.downPayment)} = ${pc(r.downPaymentPct, 1)} of the price`,
      `Total savings needed: ${eu(r.downPayment)} + costs ${eu(r.oneTimeTotal)} = ${eu(r.totalCashRequired)}`,
    ],
  }),
  'mortgage.rate': ({ i, r }) => ({
    title: 'Interest rate',
    nl: 'Hypotheekrente',
    what: 'The yearly interest rate during the fixed-rate period. Rates depend on the lender, the fixed period, NHG and loan-to-value.',
    why: 'Small changes add up. Use the comparison table to see the effect of ±0,5%.',
    calc: [
      `Interest month 1: ${eu(r.mortgage)} × ${pc(i.mortgage.interestRatePct / 100)} ÷ 12 = ${eu(r.firstMonth.interest)}`,
      `Total interest over the term: ${e0(r.totals.interest)}`,
    ],
  }),
  'mortgage.rateAfter': ({ i, r }) => {
    const fixedMonths = i.mortgage.fixedPeriodYears * 12
    const after = r.schedule[fixedMonths]
    return {
      title: 'Rate after the fixed period',
      nl: 'Rente na rentevaste periode',
      what: 'Your assumption for the rate when the fixed period ends. The lender sets a new rate at that point.',
      why: 'For an annuity mortgage the payment is recalculated on the remaining balance and term at the new rate.',
      calc: after
        ? [
            `From month ${fixedMonths + 1}: rate ${pc(after.rate)}`,
            `Payment changes from ${eu(r.schedule[fixedMonths - 1]?.payment ?? 0)} to ${eu(after.payment)}`,
          ]
        : ['The fixed period covers the whole term.'],
    }
  },
  'mortgage.type': (ctx) => ({
    title: ctx.i.mortgage.type === 'annuity' ? 'Annuity mortgage' : 'Linear mortgage',
    nl: ctx.i.mortgage.type === 'annuity' ? 'Annuïteitenhypotheek' : 'Lineaire hypotheek',
    what:
      ctx.i.mortgage.type === 'annuity'
        ? 'Equal gross payments every month. Early payments are mostly interest; the principal part grows over time.'
        : 'You repay the same principal every month, plus interest on the remaining balance. Payments start high and fall.',
    why: 'Both types qualify for the mortgage interest deduction if fully repaid within 30 years. Linear costs more at first but less interest in total.',
    calc: annuityLines(ctx),
  }),
  'mortgage.fixedPeriod': ({ i, c }) => ({
    title: 'Fixed interest period',
    nl: 'Rentevaste periode',
    what: 'How long the interest rate is locked. After it ends you get a new rate for the remaining term.',
    why: `Longer periods give certainty but usually cost a slightly higher rate. With a fixed period under ${c.lending.minFixedYearsForActualRate} years, lenders test affordability at a minimum rate of ${pc(c.lending.testRate)}.`,
    calc: [`Fixed for ${i.mortgage.fixedPeriodYears} of ${i.mortgage.durationYears} years`],
    source: SRC.afm,
  }),
  'mortgage.duration': ({ i, c }) => ({
    title: 'Term',
    nl: 'Looptijd',
    what: 'The number of years until the mortgage is fully repaid. Usually 30 years.',
    why: `Interest is deductible for at most ${c.incomeTax.maxDeductionYears} years.`,
    calc: [`${i.mortgage.durationYears} years × 12 = ${i.mortgage.durationYears * 12} monthly payments`],
  }),
  'mortgage.startYear': ({ i }) => ({
    title: 'Start year',
    what: 'The calendar year of the first payment. Used to label the schedule and to check when a ground lease buy-off ends.',
    calc: [`Last payment year: ${i.mortgage.startYear + i.mortgage.durationYears - 1}`],
  }),
  'mortgage.nhg': ({ r, c }) => ({
    title: 'Nationale Hypotheek Garantie',
    nl: 'NHG',
    what: 'A guarantee that covers remaining debt if you must sell at a loss after divorce, job loss or illness. You pay a one-time fee.',
    why: 'Lenders give a lower rate with NHG, which usually earns back the fee. The fee is deductible in the year of purchase.',
    calc: [
      `Limit: price ${e0(r.price)} ≤ ${e0(c.nhg.priceLimit)}: ${yesNo(r.nhg.eligible)}`,
      r.nhg.applied ? `Fee: ${eu(r.mortgage)} × ${pc(c.nhg.feeRate, 1)} = ${eu(r.nhg.cost)}` : 'Fee: not included',
    ],
    source: SRC.nhg,
  }),

  // ---- Buyer
  'buyer.ownerOccupied': ({ i }) => ({
    title: 'Main residence',
    nl: 'Hoofdverblijf / eigen woning',
    what: 'You will live in the home yourself, not rent it out or use it as a second home.',
    why: 'Required for the 2% transfer tax rate, the starter exemption and the mortgage interest deduction. Otherwise the home falls in box 3.',
    calc: [`Set to: ${yesNo(i.buyer.ownerOccupied)}`],
  }),
  'buyer.firstHome': ({ i }) => ({
    title: 'Starter exemption not used before',
    nl: 'Startersvrijstelling',
    what: 'You can use the 0% starter exemption only once in your life.',
    why: 'If you used it before, the 2% rate applies.',
    calc: [`Set to: ${yesNo(i.buyer.firstHome)}`],
    source: SRC.transferTax,
  }),
  'buyer.age': ({ i, c }) => ({
    title: 'Age at transfer',
    what: 'Your age on the day of transfer at the notary.',
    why: `The starter exemption applies from ${c.transferTax.starterMinAge} until you turn ${c.transferTax.starterMaxAgeExclusive}. Buying together? Each buyer is assessed separately.`,
    calc: [`${i.buyer.age} within ${c.transferTax.starterMinAge}–${c.transferTax.starterMaxAgeExclusive - 1}: ${yesNo(i.buyer.age >= c.transferTax.starterMinAge && i.buyer.age < c.transferTax.starterMaxAgeExclusive)}`],
  }),
  'buyer.income': ({ i, r, c }) => ({
    title: 'Taxable income',
    nl: 'Belastbaar inkomen box 1',
    what: 'Your gross yearly income from work and home in box 1, for the person who claims the deduction.',
    why: 'It sets your marginal tax rate and the income-based mortgage check.',
    calc: [
      ...c.incomeTax.brackets.map((b, idx) => `Bracket ${idx + 1}: ${b.upTo === null ? 'above' : `up to ${e0(b.upTo)}`} at ${pc(b.rate)}`),
      `Your income ${e0(i.buyer.taxableIncome)} → marginal rate ${pc(r.tax.marginalRate)}`,
    ],
    source: SRC.deduction,
  }),
  'buyer.customRate': ({ r, c }) => ({
    title: 'Custom deduction rate',
    what: 'Override the rate used for the deduction, for example when partners split the deduction or you know your effective rate.',
    why: `The legal cap of ${pc(c.incomeTax.maxDeductionRate)} still applies.`,
    calc: [`Rate used: ${pc(r.tax.deductionRate)}`],
  }),

  // ---- One-time costs
  'ot.transferTax': ({ i, r, c }) => {
    const t = c.transferTax
    return {
      title: 'Transfer tax',
      nl: 'Overdrachtsbelasting',
      what: 'Tax on acquiring property, paid through the notary at transfer.',
      why: `0% with the starter exemption (age ${t.starterMinAge}–${t.starterMaxAgeExclusive - 1}, first use, price up to ${e0(t.starterExemptionPriceLimit)}), ${pc(t.ownerOccupiedRate, 0)} for your own home, ${pc(t.otherRate, 0)} otherwise. Not tax-deductible.`,
      calc: [
        `Main residence: ${yesNo(i.buyer.ownerOccupied)}`,
        `Starter conditions: first use ${yesNo(i.buyer.firstHome)}, age ${yesNo(i.buyer.age >= t.starterMinAge && i.buyer.age < t.starterMaxAgeExclusive)}, price ≤ ${e0(t.starterExemptionPriceLimit)} ${yesNo(r.price <= t.starterExemptionPriceLimit)}`,
        `${eu(r.price)} × ${pc(r.transferTax.rate)} = ${eu(r.transferTax.amount)}`,
      ],
      source: SRC.transferTax,
    }
  },
  'ot.notaryTransfer': ({ r }) => ({
    title: 'Notary: transfer deed',
    nl: 'Leveringsakte',
    what: 'The notary drafts and passes the deed that transfers ownership, and checks the Kadaster register.',
    why: 'Mandatory for every purchase. Prices vary by notary, so request a few quotes. Not tax-deductible.',
    calc: [`Included: ${eu(oneTime(r, 'notaryTransfer'))}`],
  }),
  'ot.notaryMortgage': ({ r }) => ({
    title: 'Notary: mortgage deed',
    nl: 'Hypotheekakte',
    what: 'The deed that registers the bank’s right of mortgage on the home.',
    why: 'Only needed with a mortgage. This cost is tax-deductible in the year of purchase.',
    calc: mortgageOnly(r, oneTime(r, 'notaryMortgage')),
    source: SRC.costs,
  }),
  'ot.kadaster': ({ r }) => ({
    title: 'Land registry fees',
    nl: 'Kadasterkosten',
    what: 'Fees to register the transfer and mortgage deeds in the public land register. The notary passes them on.',
    why: 'Mandatory. The part for the mortgage deed is tax-deductible.',
    calc: [`Included: ${eu(oneTime(r, 'kadaster'))}`],
  }),
  'ot.advice': ({ r }) => ({
    title: 'Mortgage advice',
    nl: 'Hypotheekadvies en bemiddeling',
    what: 'An adviser compares lenders, checks what you can borrow and arranges the application. Typically € 2.000 to € 3.500.',
    why: 'Tax-deductible in the year of purchase.',
    calc: mortgageOnly(r, oneTime(r, 'advice')),
    source: SRC.costs,
  }),
  'ot.arrangement': ({ r }) => ({
    title: 'Mortgage arrangement fee',
    nl: 'Afsluitkosten',
    what: 'A separate fee some lenders or advisers charge to arrange the loan. Often already part of the advice fee.',
    why: 'Tax-deductible as a financing cost.',
    calc: mortgageOnly(r, oneTime(r, 'arrangement')),
  }),
  'ot.valuation': ({ r }) => ({
    title: 'Valuation',
    nl: 'Taxatie',
    what: 'A certified valuer reports the market value. Lenders require it to set the maximum loan.',
    why: 'Tax-deductible. Usually € 600 to € 1.000.',
    calc: mortgageOnly(r, oneTime(r, 'valuation')),
    source: SRC.costs,
  }),
  'ot.inspection': ({ r }) => ({
    title: 'Building inspection',
    nl: 'Bouwkundige keuring',
    what: 'An inspector checks the condition of the home and estimates repair costs.',
    why: 'Not mandatory, but useful for older buildings. Make the purchase subject to the inspection if possible. Not tax-deductible.',
    calc: [`Included: ${eu(oneTime(r, 'inspection'))}`],
  }),
  'ot.agent': ({ i, r }) => ({
    title: "Buyer's agent",
    nl: 'Aankoopmakelaar',
    what: 'An agent who searches, views, assesses and negotiates for you. Common in Amsterdam’s competitive market.',
    why: 'A fixed fee or a percentage of the price, incl. 21% VAT. Not tax-deductible.',
    calc:
      i.oneTime.buyerAgentMode === 'percent'
        ? [`${eu(r.price)} × ${pc(i.oneTime.buyerAgentPct / 100)} = ${eu(oneTime(r, 'agent'))}`]
        : [`Fixed fee: ${eu(oneTime(r, 'agent'))}`],
  }),
  'ot.nhg': ({ r, c }) => ({
    title: 'NHG guarantee fee',
    nl: 'Borgtochtprovisie',
    what: 'One-time fee for the Nationale Hypotheek Garantie.',
    why: 'Only when you choose NHG and the price is within the limit. Tax-deductible.',
    calc: r.nhg.applied ? [`${eu(r.mortgage)} × ${pc(c.nhg.feeRate, 1)} = ${eu(r.nhg.cost)}`] : ['Not applied: € 0,00'],
    source: SRC.nhg,
  }),
  'ot.bankGuarantee': ({ r }) => ({
    title: 'Bank guarantee',
    nl: 'Bankgarantie',
    what: 'A few days after signing you must provide a 10% deposit. A bank guarantee covers it so you don’t need the cash.',
    why: 'Usually about 1% of the guaranteed amount. You can also deposit cash with the notary instead. Tax-deductible.',
    calc: [`10% deposit: ${eu(r.price * 0.1)}`, `Guarantee cost included: ${eu(oneTime(r, 'bankGuarantee'))}`],
  }),
  'ot.other': ({ r }) => ({
    title: 'Other admin costs',
    nl: 'Overige kosten',
    what: 'A buffer for small costs: extracts, translation, moving, VvE admin fees on transfer.',
    calc: [`Included: ${eu(oneTime(r, 'other'))}`],
  }),
  'ot.total': ({ r }) => {
    const deductible = ['notaryMortgage', 'advice', 'arrangement', 'valuation', 'nhg', 'bankGuarantee'].reduce((s, k) => s + oneTime(r, k), 0)
    return {
      title: 'Total purchase costs',
      nl: 'Kosten koper',
      what: 'All one-time costs on top of the purchase price.',
      why: 'Financing costs (advice, valuation, mortgage deed, NHG, bank guarantee) are deductible in the year of purchase. That one-off refund is not included in this calculator.',
      calc: [
        `Sum: ${eu(r.oneTimeTotal)} = ${pc(r.oneTimeTotal / (r.price || 1), 1)} of the price`,
        `Of which deductible financing costs: about ${eu(deductible)}`,
      ],
      source: SRC.costs,
    }
  },

  // ---- Running costs
  'rc.vve': ({ r }) => ({
    title: 'VvE contribution',
    nl: 'VvE-bijdrage / servicekosten',
    what: 'Monthly payment to the owners’ association for building insurance, shared energy, cleaning and the maintenance reserve.',
    why: 'VvEs must save for maintenance. A low contribution with no multi-year plan (MJOP) can mean large one-off levies later.',
    calc: [`${eu(item(r, 'vve').monthly)} × 12 = ${eu(item(r, 'vve').annual)} per year`],
    source: SRC.vve,
  }),
  'rc.ozb': ({ i, r }) => ({
    title: 'Property tax',
    nl: 'Onroerendezaakbelasting (OZB)',
    what: 'Municipal tax for owners, a percentage of the WOZ value.',
    why: 'Amsterdam has one of the lowest rates in the country.',
    calc: [`WOZ ${e0(i.property.wozValue)} × ${pc(i.running.ozbRatePct / 100, 4)} = ${eu(item(r, 'ozb').annual)} per year`, ...monthly(r, 'ozb')],
    source: SRC.amsterdamTax,
  }),
  'rc.waste': ({ r }) => ({
    title: 'Waste levy',
    nl: 'Afvalstoffenheffing',
    what: 'Municipal levy for waste collection, charged to the occupant.',
    why: 'Amsterdam charges a lower rate for single-person households.',
    calc: monthly(r, 'waste'),
    source: SRC.amsterdamTax,
  }),
  'rc.sewer': ({ r }) => ({
    title: 'Sewer levy',
    nl: 'Rioolheffing',
    what: 'Municipal levy for the sewer system.',
    calc: monthly(r, 'sewer'),
    source: SRC.amsterdamTax,
  }),
  'rc.waterBoard': ({ i, r }) => ({
    title: 'Water board taxes',
    nl: 'Waterschapsbelasting',
    what: 'Taxes from the regional water authority for flood protection and water purification. In Amsterdam this is AGV, collected by Waternet.',
    calc: [
      `Purification: ${eu(i.running.waterPurificationPerYear)}`,
      `Resident levy: ${eu(i.running.waterSystemResidentPerYear)}`,
      `Owner levy: WOZ ${e0(i.property.wozValue)} × ${pc(i.running.waterSystemOwnerRatePct / 100, 4)} = ${eu((i.property.wozValue * i.running.waterSystemOwnerRatePct) / 100)}`,
      `Total ${eu(item(r, 'waterBoard').annual)} per year = ${eu(item(r, 'waterBoard').monthly)} per month`,
    ],
    source: SRC.waternet,
  }),
  'rc.waterPurification': ({ i }) => ({
    title: 'Purification levy',
    nl: 'Zuiveringsheffing',
    what: 'Charged per pollution unit (vervuilingseenheid): 1 unit for a single-person household, 3 units for two or more people.',
    calc: [`${eu(i.running.waterPurificationPerYear)} per year ÷ 12 = ${eu(i.running.waterPurificationPerYear / 12)} per month`],
    source: SRC.waternet,
  }),
  'rc.waterResident': ({ i }) => ({
    title: 'Resident levy',
    nl: 'Watersysteemheffing ingezetenen',
    what: 'A fixed amount per household for water management.',
    calc: [`${eu(i.running.waterSystemResidentPerYear)} per year ÷ 12 = ${eu(i.running.waterSystemResidentPerYear / 12)} per month`],
    source: SRC.waternet,
  }),
  'rc.waterOwner': ({ i }) => ({
    title: 'Owner levy',
    nl: 'Watersysteemheffing gebouwd',
    what: 'A percentage of the WOZ value, paid by owners.',
    calc: [`WOZ ${e0(i.property.wozValue)} × ${pc(i.running.waterSystemOwnerRatePct / 100, 4)} = ${eu((i.property.wozValue * i.running.waterSystemOwnerRatePct) / 100)} per year`],
    source: SRC.waternet,
  }),
  'rc.building': ({ r }) => ({
    title: 'Home insurance',
    nl: 'Opstalverzekering',
    what: 'Insures the building itself against fire, storm and water damage.',
    why: 'For apartments the VvE usually insures the whole building, paid through the VvE contribution. Your lender requires it.',
    calc: monthly(r, 'building'),
  }),
  'rc.contents': ({ r }) => ({
    title: 'Contents insurance',
    nl: 'Inboedelverzekering',
    what: 'Insures your belongings and interior fixtures. Typically € 120 to € 250 per year.',
    calc: monthly(r, 'contents'),
  }),
  'rc.maintenance': ({ r }) => ({
    title: 'Maintenance reserve',
    nl: 'Onderhoud',
    what: 'Money set aside for your own interior: kitchen, bathroom, floors, painting, boiler.',
    why: 'Building maintenance is covered by the VvE. A common rule of thumb is € 1.000 to € 2.000 per year for an apartment interior.',
    calc: monthly(r, 'maintenance'),
  }),
  'rc.energy': ({ r }) => ({
    title: 'Energy',
    nl: 'Energie',
    what: 'Electricity and gas or district heating. Depends on the energy label, size and household.',
    calc: [`${eu(item(r, 'energy').monthly)} × 12 = ${eu(item(r, 'energy').annual)} per year`],
  }),
  'rc.water': ({ r }) => ({
    title: 'Drinking water',
    nl: 'Drinkwater',
    what: 'Water usage and the fixed connection fee from Waternet.',
    calc: [`${eu(item(r, 'water').monthly)} × 12 = ${eu(item(r, 'water').annual)} per year`],
  }),
  'rc.internet': ({ r }) => ({
    title: 'Internet and TV',
    what: 'Your internet, TV and phone subscription.',
    calc: [`${eu(item(r, 'internet').monthly)} × 12 = ${eu(item(r, 'internet').annual)} per year`],
  }),
  'rc.other': ({ r }) => ({
    title: 'Other recurring costs',
    what: 'Anything else: a parking permit, a storage unit, or extra VvE levies.',
    calc: [`${eu(item(r, 'other').monthly)} × 12 = ${eu(item(r, 'other').annual)} per year`],
  }),
  'rc.groundLease': ({ i, r }) => {
    const g = i.groundLease
    const now = item(r, 'groundLease')
    const status =
      g.status === 'freehold'
        ? 'Freehold: no canon.'
        : g.status === 'perpetual-bought-off'
          ? 'Perpetually bought off: no canon, ever.'
          : g.status === 'bought-off-until'
            ? `Bought off until ${g.boughtOffUntilYear}. From ${g.boughtOffUntilYear + 1}: ${eu(g.canonPerYear)} per year.`
            : `Annual canon: ${eu(g.canonPerYear)} per year.`
    return {
      title: 'Ground lease canon',
      nl: 'Erfpachtcanon',
      what: 'Yearly rent for the land under the building when it is on leasehold. Most of Amsterdam is leasehold land owned by the city.',
      why: g.canonDeductible ? 'The canon for your own home is tax-deductible and is included in the tax estimate.' : 'Not treated as deductible in this estimate.',
      calc: [status, `This year: ${eu(now.annual)} per year = ${eu(now.monthly)} per month`],
      source: SRC.erfpacht,
    }
  },

  // ---- Monthly categories
  'cat.municipal': ({ r }) => ({ title: 'Municipal taxes', nl: 'Gemeentelijke belastingen', what: 'OZB, waste levy and sewer levy.', calc: categoryLines(r, 'municipal') }),
  'cat.insurance': ({ r }) => ({ title: 'Insurance', what: 'Home and contents insurance.', calc: categoryLines(r, 'insurance') }),
  'cat.utilities': ({ r }) => ({ title: 'Utilities', what: 'Energy and drinking water.', calc: categoryLines(r, 'utilities') }),
  'cat.other': ({ r }) => ({ title: 'Internet and other', what: 'Internet, TV and other recurring costs.', calc: categoryLines(r, 'other') }),

  // ---- Mortgage month 1
  'm.interest': ({ i, r }) => ({
    title: 'Interest',
    nl: 'Rente',
    what: 'The cost of borrowing: the rate applied to the outstanding balance each month.',
    why: 'Interest is the deductible part of your payment.',
    calc: [`${eu(r.mortgage)} × ${pc(i.mortgage.interestRatePct / 100)} ÷ 12 = ${eu(r.firstMonth.interest)}`],
  }),
  'm.principal': ({ i, r }) => ({
    title: 'Principal repayment',
    nl: 'Aflossing',
    what: 'The part of the payment that lowers your debt and builds equity.',
    calc:
      i.mortgage.type === 'annuity'
        ? [`Gross ${eu(r.firstMonth.gross)} − interest ${eu(r.firstMonth.interest)} = ${eu(r.firstMonth.principal)}`]
        : [`${eu(r.mortgage)} ÷ ${i.mortgage.durationYears * 12} months = ${eu(r.firstMonth.principal)}`],
  }),
  'm.gross': (ctx) => ({
    title: 'Gross mortgage payment',
    nl: 'Bruto maandlast',
    what: 'The amount the bank collects each month: interest plus principal.',
    calc: [`Interest ${eu(ctx.r.firstMonth.interest)} + principal ${eu(ctx.r.firstMonth.principal)} = ${eu(ctx.r.firstMonth.gross)}`, ...annuityLines(ctx)],
  }),
  'm.taxBenefit': (ctx) => ({
    title: 'Estimated tax benefit',
    nl: 'Hypotheekrenteaftrek',
    what: 'The estimated income tax saving from deducting mortgage interest, spread over 12 months.',
    why: 'An estimate, not a guaranteed refund. It depends on your full tax position.',
    calc: benefitLines(ctx),
    source: SRC.deduction,
  }),
  'm.net': ({ r }) => ({
    title: 'Net mortgage payment',
    nl: 'Netto maandlast',
    what: 'Gross payment minus the estimated tax benefit.',
    calc: [`${eu(r.firstMonth.gross)} − ${eu(r.firstMonth.taxBenefit)} = ${eu(r.firstMonth.net)}`],
  }),

  // ---- Tax card
  'tax.eligibility': ({ r }) => ({
    title: 'Eligibility',
    what: 'Interest is deductible for your main residence, on a loan used to buy or improve it, repaid at least on an annuity or linear basis within 30 years.',
    calc: r.tax.eligible ? ['Eligible based on your inputs.'] : r.tax.reasons,
    source: SRC.deduction,
  }),
  'tax.deductibleInterest': ({ r }) => ({
    title: 'Deductible interest, year 1',
    nl: 'Betaalde hypotheekrente',
    what: 'All mortgage interest paid in the first year.',
    calc: [
      `Month 1: ${eu(r.schedule[0]?.interest ?? 0)}, month 12: ${eu(r.schedule[11]?.interest ?? 0)}`,
      `Sum of 12 months: ${eu(r.tax.deductibleInterestYear1)}`,
    ],
  }),
  'tax.canon': ({ r }) => ({
    title: 'Deductible ground lease canon',
    nl: 'Erfpachtcanon',
    what: 'Canon for the land under your own home counts as a deductible own-home cost.',
    calc: [`${eu(r.tax.deductibleCostsYear1)} in year 1`],
  }),
  'tax.forfait': (ctx) => ({
    title: 'Eigenwoningforfait',
    nl: 'Eigenwoningforfait',
    what: 'A notional income for owning your home, added to your box 1 income. It reduces the effect of the deduction.',
    calc: forfaitLines(ctx),
    source: SRC.forfait,
  }),
  'tax.netDeduction': ({ r }) => {
    const t = r.tax
    return {
      title: 'Net deduction',
      nl: 'Saldo eigen woning',
      what: 'Deductible interest and costs minus the eigenwoningforfait. This amount lowers your taxable income.',
      calc: [`${eu(t.deductibleInterestYear1)} + ${eu(t.deductibleCostsYear1)} − ${eu(t.forfaitYear1)} = ${eu(t.deductibleInterestYear1 + t.deductibleCostsYear1 - t.forfaitYear1)}`],
    }
  },
  'tax.marginalRate': ({ i, r }) => ({
    title: 'Marginal tax rate',
    nl: 'Marginaal tarief',
    what: 'The box 1 tax rate on the last euro of your income.',
    calc: [`Income ${e0(i.buyer.taxableIncome)} → ${pc(r.tax.marginalRate)}`],
    source: SRC.deduction,
  }),
  'tax.deductionRate': ({ r, c }) => ({
    title: 'Deduction rate used',
    nl: 'Aftrektarief',
    what: 'The rate at which the net deduction lowers your tax.',
    why: `Capped at ${pc(c.incomeTax.maxDeductionRate)} in ${c.year}. Above that bracket you still pay the top rate on the forfait (tariefsaanpassing).`,
    calc: [`min(marginal ${pc(r.tax.marginalRate)}, cap ${pc(c.incomeTax.maxDeductionRate)}) = ${pc(r.tax.deductionRate)}`],
    source: SRC.deduction,
  }),
  'tax.annual': (ctx) => ({
    title: 'Estimated tax benefit, year 1',
    what: 'The estimated income tax you save in the first year.',
    why: 'Middle incomes can save slightly more because a lower taxable income also raises the general tax credit. This estimate leaves that out.',
    calc: benefitLines(ctx),
    source: SRC.deduction,
  }),
  'tax.monthly': ({ r }) => ({
    title: 'Estimated tax benefit per month',
    what: 'The year 1 benefit spread over 12 months. You can ask the Belastingdienst for a monthly refund (voorlopige aanslag).',
    calc: [`${eu(r.tax.annualBenefitYear1)} ÷ 12 = ${eu(r.tax.monthlyBenefitYear1)}`],
  }),
  'tax.total': ({ r, c }) => ({
    title: 'Estimated benefit over the whole term',
    what: `The sum of the yearly estimates. It falls each year as the interest falls, and stops after ${c.incomeTax.maxDeductionYears} years.`,
    calc: [
      `Year 1: ${e0(r.years[0]?.taxBenefit ?? 0)}, year ${r.years.length}: ${e0(r.years.at(-1)?.taxBenefit ?? 0)}`,
      `Total: ${e0(r.totals.taxBenefit)}`,
    ],
  }),

  // ---- Long term
  'lt.interest': ({ r }) => ({
    title: 'Total interest',
    what: 'All interest paid over the full term, before the tax benefit.',
    calc: [`Sum of ${r.schedule.length} monthly interest amounts = ${e0(r.totals.interest)}`, `After the estimated tax benefit: ${e0(r.totals.interest - r.totals.taxBenefit)}`],
  }),
  'lt.principal': ({ r }) => ({
    title: 'Total principal repaid',
    what: 'The full loan amount, repaid by the end of the term.',
    calc: [`${e0(r.totals.principal)} = mortgage ${e0(r.mortgage)}`],
  }),
  'lt.balanceEquity': ({ r }) => {
    const y = r.years[Math.min(9, r.years.length - 1)]
    return {
      title: 'Remaining balance and equity',
      nl: 'Restschuld en overwaarde',
      what: 'The balance is what you still owe. Equity is the estimated home value minus that balance.',
      why: 'Equity grows through repayments and value growth. It is only realised when you sell.',
      calc: y
        ? [`Year ${y.year} (${y.calendarYear}): value ${e0(y.propertyValue)} − balance ${e0(y.endBalance)} = equity ${e0(y.equity)}`]
        : undefined,
    }
  },
  'lt.split': ({ r }) => {
    const first = r.years[0]
    const last = r.years.at(-1)
    return {
      title: 'Interest versus principal',
      what: 'How each year’s payments split between interest and repayment.',
      why: 'With an annuity, interest dominates early on. With a linear mortgage, payments fall over time.',
      calc: [
        first ? `Year 1: interest ${e0(first.interest)}, principal ${e0(first.principal)}` : '',
        last ? `Year ${last.year}: interest ${e0(last.interest)}, principal ${e0(last.principal)}` : '',
      ].filter(Boolean),
    }
  },

  // ---- Compare and schedule
  'cmp.howto': () => ({
    title: 'Scenario comparison',
    what: 'Each column recalculates everything with one value changed. All other inputs stay the same.',
    why: 'Green differences are cheaper than your current calculation, red ones are more expensive.',
  }),
  'sch.rate': () => ({ title: 'Rate', what: 'The interest rate in that month. It changes when the fixed period ends.' }),
  'sch.payment': ({ r }) => ({ title: 'Payment', what: 'Gross payment: interest plus principal.', calc: [`Year 1: ${e0(r.years[0]?.payment ?? 0)}`] }),
  'sch.interest': ({ r }) => ({ title: 'Interest', what: 'Interest paid in that period.', calc: [`Year 1: ${e0(r.years[0]?.interest ?? 0)}`] }),
  'sch.principal': ({ r }) => ({ title: 'Principal', what: 'Repayment in that period.', calc: [`Year 1: ${e0(r.years[0]?.principal ?? 0)}`] }),
  'sch.taxBenefit': ({ r }) => ({ title: 'Tax benefit', what: 'Estimated yearly tax saving: (interest + deductible canon − forfait) × deduction rate.', calc: [`Year 1: ${e0(r.years[0]?.taxBenefit ?? 0)}`] }),
  'sch.netPayment': ({ r }) => ({ title: 'Net payment', what: 'Payment minus the estimated tax benefit.', calc: [`Year 1: ${e0(r.years[0]?.netPayment ?? 0)}`] }),
  'sch.balance': ({ r }) => ({ title: 'Balance', what: 'Debt remaining at the end of the period.', calc: [`End of year 1: ${e0(r.years[0]?.endBalance ?? 0)}`] }),
  'sch.equity': ({ r }) => ({ title: 'Equity', what: 'Estimated value minus remaining balance, using your growth assumption.', calc: [`End of year 1: ${e0(r.years[0]?.equity ?? 0)}`] }),

  // ---- Ground lease inputs
  'gl.status': ({ i }) => ({
    title: 'Ground lease status',
    nl: 'Erfpacht',
    what: 'Freehold means you own the land. Leasehold means the city owns it and you pay canon, unless it was bought off for a period or forever.',
    why: 'An end date on a buy-off means a new canon later, which raises costs and can lower the value. Check the lease deed.',
    calc: [`Current status: ${{ freehold: 'freehold (eigen grond)', 'perpetual-bought-off': 'perpetually bought off', 'bought-off-until': `bought off until ${i.groundLease.boughtOffUntilYear}`, 'annual-canon': 'annual canon' }[i.groundLease.status]}`],
    source: SRC.erfpacht,
  }),
  'gl.until': ({ i }) => ({
    title: 'Bought off until',
    nl: 'Afgekocht tot',
    what: 'The last year covered by the buy-off. After that a new canon or buy-off applies.',
    calc: [`Canon starts in ${i.groundLease.boughtOffUntilYear + 1}`],
    source: SRC.erfpacht,
  }),
  'gl.canon': ({ i }) => ({
    title: 'Canon per year',
    nl: 'Canon',
    what: 'The yearly ground rent, indexed with inflation. Find it in the lease deed or the city’s erfpacht calculator.',
    why: 'The capitalised canon can count toward the starter exemption price limit. Ask your notary; the calculator does not add it.',
    calc: [`${eu(i.groundLease.canonPerYear)} ÷ 12 = ${eu(i.groundLease.canonPerYear / 12)} per month`],
    source: SRC.erfpacht,
  }),
  'gl.deductible': () => ({
    title: 'Canon is deductible',
    what: 'Canon for your own home is a deductible own-home cost, like mortgage interest. A one-time buy-off amount is not deductible.',
    source: SRC.costs,
  }),

  // ---- Assumptions
  'cfg.transferOwner': ({ c }) => ({ title: 'Owner-occupied rate', what: 'Transfer tax rate when you live in the home yourself.', calc: [`${c.year}: ${pc(c.transferTax.ownerOccupiedRate)}`], source: SRC.transferTax }),
  'cfg.transferOther': ({ c }) => ({ title: 'Other homes rate', what: 'Transfer tax rate for investors, second homes and buying for someone else.', calc: [`${c.year}: ${pc(c.transferTax.otherRate)}`], source: SRC.transferTax }),
  'cfg.starterLimit': ({ c }) => ({ title: 'Starter exemption price limit', nl: 'Woningwaardegrens', what: 'Above this value the starter exemption doesn’t apply.', calc: [`${c.year}: ${e0(c.transferTax.starterExemptionPriceLimit)}`], source: SRC.transferTax }),
  'cfg.starterAge': ({ c }) => ({ title: 'Starter age limit', what: 'Buyers must be younger than this age on the transfer date.', calc: [`Ages ${c.transferTax.starterMinAge}–${c.transferTax.starterMaxAgeExclusive - 1}`], source: SRC.transferTax }),
  'cfg.brackets': ({ c }) => ({
    title: 'Box 1 income tax brackets',
    what: 'Combined income tax and national insurance rates for people below state pension age.',
    calc: c.incomeTax.brackets.map((b, idx) => `Bracket ${idx + 1}: ${b.upTo === null ? 'rest' : `up to ${e0(b.upTo)}`} at ${pc(b.rate)}`),
    source: SRC.deduction,
  }),
  'cfg.maxDeduction': ({ c }) => ({ title: 'Maximum deduction rate', what: 'Own-home deductions lower tax at most at this rate.', calc: [`${c.year}: ${pc(c.incomeTax.maxDeductionRate)}`], source: SRC.deduction }),
  'cfg.deductionYears': ({ c }) => ({ title: 'Deduction period', what: 'Maximum number of years mortgage interest is deductible.', calc: [`${c.incomeTax.maxDeductionYears} years`], source: SRC.deduction }),
  'cfg.forfaitRate': ({ c }) => ({ title: 'Forfait rate', what: 'Percentage of WOZ added to income as eigenwoningforfait.', calc: [`${pc(c.forfait.rate)} up to ${e0(c.forfait.upperThreshold)}`], source: SRC.forfait }),
  'cfg.villaThreshold': ({ c }) => ({ title: 'Villa tax threshold', nl: 'Villabelasting', what: 'Above this WOZ value a higher forfait rate applies.', calc: [`${e0(c.forfait.upperThreshold)}`], source: SRC.forfait }),
  'cfg.villaRate': ({ c }) => ({ title: 'Rate above threshold', what: 'Forfait rate on the WOZ value above the threshold, plus a fixed base.', calc: [`${eu(c.forfait.baseAboveThreshold)} + ${pc(c.forfait.rateAboveThreshold)} of the excess`], source: SRC.forfait }),
  'cfg.hillen': ({ c }) => ({ title: 'Hillen deduction', nl: 'Wet Hillen', what: 'When the forfait is higher than your interest, this share of the difference is still deducted. It is being phased out.', calc: [`${c.year}: ${pc(c.forfait.hillenRate, 3)}`], source: SRC.forfait }),
  'cfg.nhgLimit': ({ c }) => ({ title: 'NHG limit', what: 'Maximum price for a mortgage with NHG.', calc: [`${c.year}: ${e0(c.nhg.priceLimit)}`], source: SRC.nhg }),
  'cfg.nhgFee': ({ c }) => ({ title: 'NHG fee', what: 'One-time fee as a share of the mortgage.', calc: [`${c.year}: ${pc(c.nhg.feeRate, 1)}`], source: SRC.nhg }),
  'cfg.maxLtv': ({ c }) => ({ title: 'Maximum loan-to-value', what: 'The share of the market value a lender may finance.', calc: [`${pc(c.lending.maxLtv, 0)}`] }),
  'cfg.testRate': ({ c }) => ({ title: 'Test rate', nl: 'Toetsrente', what: 'Minimum rate lenders use to test affordability when the fixed period is under 10 years.', calc: [`${pc(c.lending.testRate)}`], source: SRC.afm }),
  'cfg.housingRatio': ({ c }) => ({ title: 'Housing cost ratio', nl: 'Financieringslastpercentage', what: 'Share of gross income that may go to gross mortgage costs. Real lenders use Nibud tables that vary by income and rate.', calc: [`${pc(c.lending.housingCostRatio, 1)} (simplified)`] }),

  'deal.overall': (ctx) => {
    const d = dealFor(ctx)
    return {
      title: 'Deal check',
      what: 'A traffic-light summary of price, building, VvE and your finances. Each factor is green, yellow or red.',
      why: 'It flags what to check or negotiate before you bid. It does not replace a building inspection, the VvE documents or advice from a buyer\'s agent.',
      calc: [
        `Points: green 100, yellow 50, red 0, weighted per factor (price per m² and foundation count triple, minor factors single)`,
        `Weighted average of ${d.criteria.length - d.counts.unknown} rated factors = ${d.score}/100`,
        `Green: ${d.counts.green}, yellow: ${d.counts.yellow}, red: ${d.counts.red}${d.counts.unknown ? `, not rated: ${d.counts.unknown}` : ''}`,
        `Overall green needs ${SCORE_GREEN}+ and no red factor. Below ${SCORE_RED} is red.`,
      ],
    }
  },
  'deal.areaPrice': ({ i }) => ({
    title: 'Area price per m²',
    nl: 'Gemiddelde m²-prijs in de buurt',
    what: 'The average sold price per m² for similar homes in the same neighbourhood.',
    why: 'This is the benchmark for the price per m² check. Prices differ a lot between Amsterdam neighbourhoods, so use local sales, not the city average.',
    calc: [`Current benchmark: ${e0(i.deal.areaPricePerM2)}/m²`, 'Sources: recent sales on Funda (Verkocht filter), your buyer\'s agent or NVM figures for the postcode'],
  }),
  'deal.pricePerM2': dealEntry('pricePerM2', 'Asking price divided by the living area (gebruiksoppervlakte wonen).', 'The quickest way to compare a home with recent sales nearby.'),
  'deal.woz': dealEntry('woz', 'The asking price compared with the municipal WOZ valuation.', 'A large premium over the WOZ can mean the price is stretched. The WOZ trails the market, so a moderate premium is normal.', SRC.woz),
  'deal.energy': dealEntry('energy', 'The official energy label of the apartment.', 'It drives your energy bill, and some lenders give a lower rate or extra budget for efficient homes.', { label: 'EP-online: energielabel opzoeken', url: 'https://www.ep-online.nl/' }),
  'deal.foundation': dealEntry('foundation', 'What the building stands on. Many pre-1970 Amsterdam buildings use wooden piles that can rot when groundwater drops.', 'Foundation restoration is one of the largest costs an owner can face, often tens of thousands of euros per apartment.', { label: 'Duurzaam Wonen Amsterdam: funderingsherstel', url: 'https://duurzaamwonen.amsterdam/vve/gebouw-verbeteringen/woningkwaliteit/fundering/funderingsherstel' }),
  'deal.groundLease': dealEntry('groundLease', 'Whether you own the land or pay the municipality for using it.', 'A canon or a short buy-off period is a cost now or later, and lowers what the next buyer will pay.', SRC.erfpacht),
  'deal.vveActive': dealEntry('vveActive', 'The homeowners\' association: does it meet, keep accounts and maintain the building?', 'An inactive VvE usually means overdue maintenance and no savings, which you inherit.', SRC.vve),
  'deal.mjop': dealEntry('mjop', 'The long-term maintenance plan (meerjarenonderhoudsplan): which works are due and what they cost.', 'It shows whether the reserve and monthly contribution are enough. Ask for it with the VvE minutes.', SRC.vve),
  'deal.reserve': dealEntry('reserve', 'The VvE savings for future maintenance, divided by the number of homes.', 'A healthy reserve means large works like roof or facade repairs are paid without an extra bill.', SRC.vve),
  'deal.vveContribution': dealEntry('vveContribution', 'Your monthly VvE contribution per m² of living area.', 'Very low can mean too little saving. Very high can mean expensive services or works being paid off.'),
  'deal.specialLevy': dealEntry('specialLevy', 'An extra one-time payment the VvE has decided or plans, for example for large works.', 'Decided levies are often for the buyer\'s account unless agreed otherwise. Check the minutes and negotiate.'),
  'deal.affordability': dealEntry('affordability', 'Your total monthly housing cost as a share of gross monthly income, and the mortgage versus the indicative maximum.', 'High housing costs leave less room for savings and setbacks.'),
  'deal.breakEven': dealEntry('breakEven', 'How long until buying beats renting a similar home, from the buy versus rent section.', 'A short break-even makes the purchase less dependent on how long you stay.'),

  'roi.breakEven': ({ i, r }) => {
    const x = calculateRoi(i, r)
    const at = x.breakEvenYear
    return {
      title: 'Break-even year',
      nl: 'Omslagpunt kopen versus huren',
      what: 'The first year from which buying leaves you wealthier than renting a comparable home and investing your savings, and stays that way through the selected ownership horizon.',
      why: 'Buying has high entry and exit costs. If you might move before this point, renting is likely cheaper. After it, owning pays off.',
      calc: [
        `Day 1, if you sold right away: ${e0(r.price)} − ${pc(i.roi.sellingCostPct / 100, 1)} selling costs − ${e0(r.mortgage)} mortgage = ${e0(x.start.ownerNetWorth)}`,
        `Renter keeps the cash instead: ${e0(r.totalCashRequired)}. Starting gap: ${e0(x.start.advantage)}`,
        'Each year: owner pays mortgage interest and principal less the estimated tax benefit, plus owner-only costs and major works. Principal reduces the remaining loan at sale. Whoever spends less invests the difference.',
        at === null
          ? `Owning does not stay ahead within ${x.years.length} years with these assumptions.`
          : `Owning is ahead from year ${at} (${x.years[at - 1].calendarYear}), about ${formatNumber(x.breakEvenExact ?? at, 1)} years after buying.`,
      ],
    }
  },
  'roi.advantage': ({ i, r }) => {
    const x = calculateRoi(i, r)
    const y = x.years[Math.min(9, x.years.length - 1)]
    return {
      title: 'Net advantage of buying',
      nl: 'Vermogensverschil',
      what: 'Your net worth as an owner minus your net worth as a renter at the same moment.',
      why: 'A positive number means buying made you wealthier than renting, after selling costs.',
      calc: y
        ? [
            `Owner after year ${y.year}: sale ${e0(y.netSaleProceeds)} + savings ${e0(y.ownerPortfolio)} = ${e0(y.ownerNetWorth)}`,
            `Renter after year ${y.year}: invested savings ${e0(y.renterNetWorth)}`,
            `Advantage: ${e0(y.advantage)}`,
          ]
        : undefined,
    }
  },
  'roi.monthlyCashFlow': ({ i, r }) => {
    const m = calculateRoi(i, r).monthlyCashFlow
    return {
      title: 'Regular buying versus renting cash flow',
      what: 'These are monthly averages from the first year of the annual break-even model. They exclude one-off payments and living costs paid by both households.',
      why: 'Interest is a financing cost. Principal is a bank payment but it also lowers the remaining loan, so it increases net sale proceeds. The model uses the mortgage schedule, including the assumed rate after the fixed period.',
      calc: [
        `Interest ${eu(m.grossInterest)} + principal ${eu(m.principal)} − estimated tax benefit ${eu(m.taxBenefit)} + owner-only costs ${eu(m.runningCosts)} = ${eu(m.owner)}.`,
        `Buying ${eu(m.owner)} − rent ${eu(m.renter)} = ${eu(m.owner - m.renter)} per month on average in year 1.`,
      ],
    }
  },
  'roi.advantageEnd': ({ i, r }) => {
    const x = calculateRoi(i, r)
    const y = x.years.at(-1)
    return {
      title: 'Advantage at the selected horizon',
      what: `Owner net worth minus renter net worth after ${x.years.length} years, including major works paid within that horizon. Mortgage payments stop after year ${i.mortgage.durationYears}.`,
      why: 'Over long periods small differences in value growth and investment return compound. Treat this as a scenario, not a forecast.',
      calc: y
        ? [`Owner: ${e0(y.ownerNetWorth)} (home ${e0(y.netSaleProceeds)} after selling costs, savings ${e0(y.ownerPortfolio)})`, `Renter: ${e0(y.renterNetWorth)}`, `Advantage: ${e0(y.advantage)}`]
        : undefined,
    }
  },
  'roi.cashBack': ({ i, r }) => {
    const x = calculateRoi(i, r)
    const y = x.cashBackYear
    return {
      title: 'Upfront cash recovered',
      nl: 'Eigen geld terug bij verkoop',
      what: 'The first year in which selling the home, after selling costs and repaying the mortgage, returns at least the cash you put in at the start.',
      why: 'Purchase costs are lost on day one. Repayments and value growth earn them back. This ignores ongoing costs, major works and rent. Use buy-versus-rent for the full comparison.',
      calc: [
        `Cash put in: ${e0(r.downPayment)} own contribution + ${e0(r.oneTimeTotal)} costs = ${e0(r.totalCashRequired)}`,
        y === null
          ? `Not reached within ${x.years.length} years.`
          : `Year ${y}: ${e0(x.years[y - 1].netSaleProceeds)} after selling, which is at least ${e0(r.totalCashRequired)}`,
      ],
    }
  },
  'roi.unrecoverable': ({ i, r }) => {
    const u = calculateRoi(i, r).unrecoverable
    return {
      title: 'Unrecoverable costs, year 1',
      nl: 'Verloren woonlasten',
      what: 'Money you spend on housing and never get back. For an owner: interest after tax, owner-only costs, year-1 major works and lost return on your own contribution.',
      why: 'Principal repayment becomes equity; major works do not. This monthly equivalent divides year-1 works by 12 for comparison only. It does not change your regular monthly bills.',
      calc: [
        `Interest after tax benefit: ${eu(u.interestAfterTax)}`,
        `Owner-only costs (VvE, OZB, sewer, owner water levy, insurance, maintenance, canon): ${eu(u.ownerOnlyCosts)}`,
        `Lost return: ${e0(r.downPayment)} × ${pc(i.roi.investReturnPct / 100, 1)} ÷ 12 = ${eu(u.opportunityCost)}`,
        `Year-1 major works divided by 12: ${eu(u.majorWorks)}`,
        `Owner total: ${eu(u.owner)} per month vs rent ${eu(u.renter)}`,
        `Not included: one-time purchase costs (${e0(r.oneTimeTotal)}). Expected value growth offsets about ${eu(u.appreciation)} per month.`,
      ],
    }
  },
  'roi.chart': () => ({
    title: 'Net worth: buying versus renting',
    what: 'Owner line: home value after selling costs, minus the remaining mortgage, plus any savings. Renter line: the upfront cash invested, plus the yearly difference whenever renting is cheaper.',
    why: 'Where the lines cross is the break-even point. The gap at the start is the purchase and selling costs.',
  }),
  'roi.sensitivity': () => ({
    title: 'Sensitivity to value growth',
    what: 'The break-even year recalculated for different yearly value growth rates, with all other inputs unchanged.',
    why: 'Value growth is the most uncertain input and moves the result the most. Amsterdam prices fell in 2023 and rose sharply in other years.',
  }),
  'roi.rent': ({ i }) => ({
    title: 'Comparable rent',
    nl: 'Huur vergelijkbare woning',
    what: 'What you would pay per month to rent a similar home in the same area instead of buying.',
    why: 'This is the main alternative cost. Check listings on Funda or Pararius for the same size and neighbourhood. Utilities, internet and contents insurance are left out on both sides because you pay them either way.',
    calc: [`${eu(i.roi.rentPerMonth)} × 12 = ${eu(i.roi.rentPerMonth * 12)} in year 1`],
  }),
  'roi.rentIncrease': ({ i }) => ({
    title: 'Yearly rent increase',
    nl: 'Huurverhoging',
    what: 'How much the rent rises each year.',
    why: 'Free-sector rent increases are capped by law, roughly at inflation plus 1%. Higher rent increases make buying break even sooner.',
    calc: [`Year 10 rent: ${eu(i.roi.rentPerMonth)} × (1 + ${pc(i.roi.rentIncreasePct / 100, 1)})^9 = ${eu(i.roi.rentPerMonth * (1 + i.roi.rentIncreasePct / 100) ** 9)} per month`],
  }),
  'roi.investReturn': ({ i, r }) => ({
    title: 'Return on savings',
    nl: 'Rendement op spaargeld',
    what: 'The yearly return, after box 3 tax, the renter earns by investing the cash that would otherwise go into the purchase.',
    why: 'This is the opportunity cost of buying. A higher return makes renting more attractive. Savings accounts pay around 2%, a long-term stock portfolio more but with risk.',
    calc: [`Renter invests ${e0(r.totalCashRequired)} at the start, earning about ${e0(r.totalCashRequired * i.roi.investReturnPct / 100)} in year 1`],
  }),
  'roi.costInflation': ({ i, r }) => {
    const x = calculateRoi(i, r)
    return {
      title: 'Cost inflation',
      what: 'Yearly increase applied to owner-only running costs and major-work owner shares entered in today’s euros. Not applied to mortgage payments or canon. Shared living costs stay at today’s prices.',
      why: 'VvE contributions and local taxes usually rise with inflation. The mortgage payment does not.',
      calc: [`Year 1: ${e0(x.ownerOnlyRunningYear1)} per year, growing ${pc(i.roi.costInflationPct / 100, 1)} per year`],
    }
  },
  'roi.sellingCost': ({ i, r }) => ({
    title: 'Selling costs',
    nl: 'Verkoopkosten',
    what: 'Costs when you sell: selling agent (verkoopmakelaar), energy label, notary for cancelling the mortgage and possibly a penalty for early repayment.',
    why: 'Counted in the owner net worth every year, so the break-even reflects what you would actually walk away with.',
    calc: [`Today: ${e0(r.price)} × ${pc(i.roi.sellingCostPct / 100, 1)} = ${e0(r.price * i.roi.sellingCostPct / 100)}`],
  }),
  'forecast.works': ({ i, r }) => {
    const forecast = calculateForecast(i, r)
    return {
      title: 'Incremental major-work owner share',
      what: 'Your own additional payment for a repair, improvement or foundation work, after VvE funding and every contribution or budget already included elsewhere. Use your allocation, not the whole-building cost.',
      why: 'Use an MJOP, VvE decision or specialist estimate. No amount or foundation risk is inferred. Costs are scenarios, not appraisals or guaranteed bills, and do not increase equity or appreciation.',
      calc: [
        `${forecast.works.length} works entered. Within ${forecast.horizon} years: ${e0(forecast.majorWorks)} projected.`,
        `Beyond the selected horizon: ${e0(forecast.beyondHorizonTotal)}.`,
        'No works are added to the loan, upfront cash or routine monthly maintenance.',
      ],
      source: SRC.vve,
    }
  },
  'forecast.timing': ({ i, r }) => {
    const forecast = calculateForecast(i, r)
    return {
      title: 'Payment year and inflation basis',
      what: 'Ownership years run from 1 to 50. Enter owner shares in today’s euros, not already-inflated future euros. Costs count once in their selected year.',
      why: 'Year 1 uses today’s amount. Year N uses N minus 1 annual increases, reusing Cost inflation from buy-versus-rent.',
      calc: [
        `Inflation: ${pc(i.roi.costInflationPct / 100, 1)} per year. Ownership year 1 = ${i.mortgage.startYear}.`,
        ...forecast.works.map((item) =>
          `Year ${item.year} (${item.calendarYear}): ${eu(item.ownerShare)} × (1 + ${pc(i.roi.costInflationPct / 100, 1)})^${item.year - 1} = ${eu(item.projectedCost)}`,
        ),
      ],
    }
  },
  'forecast.horizon': ({ i, r }) => {
    const forecast = calculateForecast(i, r)
    return {
      title: 'Ownership forecast horizon',
      what: 'Choose up to 50 years for both ownership cash flow and buy-versus-rent, independently of the mortgage schedule. By default it follows the mortgage term.',
      why: 'A late major-work payment can change when buying stays ahead. Extend the horizon to include it; excluded works are listed explicitly.',
      calc: [
        `Selected horizon: ${forecast.horizon} years. Mortgage payoff: year ${i.mortgage.durationYears}.`,
        `Outside this horizon: ${forecast.beyondHorizon.length} works, ${e0(forecast.beyondHorizonTotal)} projected.`,
      ],
    }
  },
  'forecast.spend': ({ i, r }) => {
    const forecast = calculateForecast(i, r)
    return {
      title: 'Cumulative ownership spend',
      what: 'Upfront cash plus yearly net mortgage payments, all running costs and major works due within the selected horizon. Not net of resale value and not discounted.',
      why: 'Owner-only running costs and works use Cost inflation; shared costs stay at today’s prices. Canon follows your lease settings. After payoff there is no mortgage payment or interest deduction. Existing forfait/Hillen and deductible canon rules remain constant, not a prediction of future tax law.',
      calc: [
        `Horizon: ${forecast.horizon} years; owner-only running costs in year 1: ${eu(forecast.ownerOnlyRunningYear1)}.`,
        `Baseline ${eu(forecast.baselineSpend)} + works ${eu(forecast.majorWorks)} = ${eu(forecast.totalSpend)}.`,
        `Upfront cash included once: ${eu(r.totalCashRequired)}. Cost inflation: ${pc(i.roi.costInflationPct / 100, 1)}.`,
      ],
    }
  },
} satisfies Record<string, (ctx: InfoCtx) => Explanation>

export type InfoKey = keyof typeof ENTRIES

export const INFO_KEYS = Object.keys(ENTRIES) as InfoKey[]

export function explain(key: InfoKey, ctx: InfoCtx): Explanation {
  return ENTRIES[key](ctx)
}

/** Maps result item keys to explanation keys. */
export const ONE_TIME_INFO: Record<string, InfoKey> = {
  transferTax: 'ot.transferTax',
  notaryTransfer: 'ot.notaryTransfer',
  notaryMortgage: 'ot.notaryMortgage',
  kadaster: 'ot.kadaster',
  advice: 'ot.advice',
  arrangement: 'ot.arrangement',
  valuation: 'ot.valuation',
  inspection: 'ot.inspection',
  agent: 'ot.agent',
  nhg: 'ot.nhg',
  bankGuarantee: 'ot.bankGuarantee',
  other: 'ot.other',
}

export const RUNNING_INFO: Record<string, InfoKey> = {
  vve: 'rc.vve',
  ozb: 'rc.ozb',
  waste: 'rc.waste',
  sewer: 'rc.sewer',
  waterBoard: 'rc.waterBoard',
  building: 'rc.building',
  contents: 'rc.contents',
  maintenance: 'rc.maintenance',
  energy: 'rc.energy',
  water: 'rc.water',
  internet: 'rc.internet',
  other: 'rc.other',
  groundLease: 'rc.groundLease',
}

export const CATEGORY_INFO: Record<string, InfoKey> = {
  mortgage: 'm.net',
  vve: 'rc.vve',
  municipal: 'cat.municipal',
  waterBoard: 'rc.waterBoard',
  insurance: 'cat.insurance',
  maintenance: 'rc.maintenance',
  utilities: 'cat.utilities',
  groundLease: 'rc.groundLease',
  other: 'cat.other',
}
