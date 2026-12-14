import type { CalculationResult, EnergyLabel, Inputs } from './types'
import type { RoiResult } from './roi'
import { formatEuro, formatNumber, formatPercent } from './format'

export type Rating = 'green' | 'yellow' | 'red' | 'unknown'

export type DealGroup = 'price' | 'building' | 'vve' | 'finance'

export const DEAL_GROUPS: { key: DealGroup; label: string }[] = [
  { key: 'price', label: 'Price' },
  { key: 'building', label: 'Building' },
  { key: 'vve', label: 'VvE' },
  { key: 'finance', label: 'Your finances' },
]

export type DealCriterionKey =
  | 'pricePerM2'
  | 'woz'
  | 'energy'
  | 'foundation'
  | 'groundLease'
  | 'vveActive'
  | 'mjop'
  | 'reserve'
  | 'vveContribution'
  | 'specialLevy'
  | 'affordability'
  | 'breakEven'

export interface DealCriterion {
  key: DealCriterionKey
  group: DealGroup
  label: string
  labelNl?: string
  rating: Rating
  /** Short headline value, for example "€ 7.237/m²". */
  value: string
  /** One sentence explaining the rating. */
  detail: string
  /** How the value was calculated, with the user's numbers. */
  calc: string[]
  /** The thresholds behind green, yellow and red. */
  thresholds: string[]
  weight: number
}

export interface DealResult {
  criteria: DealCriterion[]
  /** 0 to 100, weighted over the criteria with a known rating. */
  score: number
  rating: Exclude<Rating, 'unknown'>
  verdict: string
  counts: Record<Rating, number>
}

export const RATING_POINTS: Record<Exclude<Rating, 'unknown'>, number> = { green: 100, yellow: 50, red: 0 }

/** Overall green needs this score and no red factor. Overall red below the lower bound. */
export const SCORE_GREEN = 70
export const SCORE_RED = 45

const e0 = (v: number) => formatEuro(v, 0)
const pct = (fraction: number, d = 0) => formatPercent(fraction, d)

const GREEN_LABELS: EnergyLabel[] = ['A++++', 'A+++', 'A++', 'A+', 'A']
const YELLOW_LABELS: EnergyLabel[] = ['B', 'C']

export function evaluateDeal(inputs: Inputs, r: CalculationResult, roi: RoiResult): DealResult {
  const { property: p, running, groundLease: gl, deal: d, buyer } = inputs
  const currentYear = inputs.mortgage.startYear
  const criteria: DealCriterion[] = []

  // Price per m² against the neighbourhood.
  const perM2 = p.sizeM2 > 0 ? p.price / p.sizeM2 : 0
  if (d.areaPricePerM2 > 0 && perM2 > 0) {
    const diff = perM2 / d.areaPricePerM2 - 1
    criteria.push({
      key: 'pricePerM2', group: 'price', label: 'Price per m²', labelNl: 'Vierkantemeterprijs', weight: 3,
      rating: diff <= 0 ? 'green' : diff <= 0.1 ? 'yellow' : 'red',
      value: `${e0(perM2)}/m²`,
      detail: diff <= 0
        ? `${pct(-diff)} below the area average of ${e0(d.areaPricePerM2)}/m².`
        : `${pct(diff)} above the area average of ${e0(d.areaPricePerM2)}/m².`,
      calc: [`${e0(p.price)} ÷ ${formatNumber(p.sizeM2)} m² = ${e0(perM2)}/m²`, `Versus area average ${e0(d.areaPricePerM2)}/m²: ${diff >= 0 ? '+' : '−'}${pct(Math.abs(diff), 1)}`],
      thresholds: ['Green: at or below the area average', 'Yellow: up to 10% above', 'Red: more than 10% above'],
    })
  } else {
    criteria.push({
      key: 'pricePerM2', group: 'price', label: 'Price per m²', labelNl: 'Vierkantemeterprijs', weight: 3, rating: 'unknown',
      value: perM2 > 0 ? `${e0(perM2)}/m²` : 'Unknown',
      detail: 'Enter the average price per m² in the area to compare.',
      calc: perM2 > 0 ? [`${e0(p.price)} ÷ ${formatNumber(p.sizeM2)} m² = ${e0(perM2)}/m²`] : [],
      thresholds: ['Green: at or below the area average', 'Yellow: up to 10% above', 'Red: more than 10% above'],
    })
  }

  // Price against the WOZ value.
  if (p.wozValue > 0) {
    const ratio = p.price / p.wozValue
    criteria.push({
      key: 'woz', group: 'price', label: 'Price versus WOZ', labelNl: 'WOZ-waarde', weight: 1,
      rating: ratio <= 1.1 ? 'green' : ratio <= 1.25 ? 'yellow' : 'red',
      value: `${pct(ratio)} of WOZ`,
      detail: ratio <= 1.1
        ? 'Close to the municipal valuation.'
        : `${pct(ratio - 1)} above the WOZ value. The WOZ lags the market by about a year, so some premium is normal.`,
      calc: [`${e0(p.price)} ÷ ${e0(p.wozValue)} = ${pct(ratio, 1)}`],
      thresholds: ['Green: up to 110% of WOZ', 'Yellow: 110% to 125%', 'Red: above 125%'],
    })
  } else {
    criteria.push({
      key: 'woz', group: 'price', label: 'Price versus WOZ', labelNl: 'WOZ-waarde', weight: 1, rating: 'unknown',
      value: 'Unknown', detail: 'Enter the WOZ value to compare.', calc: [],
      thresholds: ['Green: up to 110% of WOZ', 'Yellow: 110% to 125%', 'Red: above 125%'],
    })
  }

  // Energy label.
  const label = p.energyLabel
  criteria.push({
    key: 'energy', group: 'building', label: 'Energy label', labelNl: 'Energielabel', weight: 2,
    rating: GREEN_LABELS.includes(label) ? 'green' : YELLOW_LABELS.includes(label) ? 'yellow' : 'red',
    value: `Label ${label}`,
    detail: GREEN_LABELS.includes(label)
      ? 'Efficient. Lower energy bills and better resale value.'
      : YELLOW_LABELS.includes(label)
        ? 'Average. Insulation upgrades could lower the energy bill.'
        : 'Inefficient. Expect higher energy bills and budget for insulation.',
    calc: [`Energy label ${label}`],
    thresholds: ['Green: A or better', 'Yellow: B or C', 'Red: D to G'],
  })

  // Foundation.
  const oldBuilding = p.yearBuilt < 1970
  const foundationMap: Record<Inputs['deal']['foundation'], { rating: Rating; value: string; detail: string }> = {
    concrete: { rating: 'green', value: 'Concrete', detail: 'Low foundation risk.' },
    'wood-restored': { rating: 'green', value: 'Wood, restored', detail: 'Restored foundations usually last for decades.' },
    'wood-good': { rating: 'yellow', value: 'Wood, inspected', detail: 'Fine today, but wooden piles may need restoration later. Ask for the report and its date.' },
    'wood-unknown': { rating: 'red', value: 'Wood, unknown', detail: 'Restoration can cost tens of thousands per apartment. Ask for a foundation survey (funderingsonderzoek) before you bid.' },
    problems: { rating: 'red', value: 'Problems known', detail: 'Restoration is likely. Ask the VvE how it is funded and what your share is.' },
    unknown: oldBuilding
      ? { rating: 'red', value: 'Unknown', detail: `Built in ${p.yearBuilt}, so wooden piles are likely. Ask the VvE or check the municipal foundation map.` }
      : { rating: 'yellow', value: 'Unknown', detail: `Built in ${p.yearBuilt}, so concrete piles are likely. Confirm with the VvE.` },
  }
  const f = foundationMap[d.foundation]
  criteria.push({
    key: 'foundation', group: 'building', label: 'Foundation', labelNl: 'Fundering', weight: 3, ...f,
    calc: [`Status: ${f.value}`, `Year built: ${p.yearBuilt}${oldBuilding ? ' (before 1970, wooden piles common in Amsterdam)' : ''}`],
    thresholds: ['Green: concrete or restored', 'Yellow: wooden piles in good condition, or unknown after 1970', 'Red: wooden piles of unknown condition, known problems, or unknown before 1970'],
  })

  // Ground lease.
  {
    let rating: Rating = 'green'
    let value = 'Freehold'
    let detail = 'No ground lease costs.'
    const calc: string[] = []
    if (gl.status === 'perpetual-bought-off') {
      value = 'Bought off forever'
      detail = 'No future canon. Check the general terms (algemene bepalingen) in the deed.'
    } else if (gl.status === 'bought-off-until') {
      const left = gl.boughtOffUntilYear - currentYear
      rating = left >= 30 ? 'green' : left >= 10 ? 'yellow' : 'red'
      value = `Paid until ${gl.boughtOffUntilYear}`
      detail = left >= 30 ? 'Long buy-off period.' : `Only ${Math.max(left, 0)} years left. After that a new canon applies, which lowers resale value.`
      calc.push(`${gl.boughtOffUntilYear} − ${currentYear} = ${Math.max(left, 0)} years left`)
    } else if (gl.status === 'annual-canon') {
      const share = p.price > 0 ? gl.canonPerYear / p.price : 0
      rating = share < 0.003 ? 'yellow' : 'red'
      value = `${e0(gl.canonPerYear)}/year`
      detail = 'A yearly canon is a permanent cost that lowers what buyers will pay later.'
      calc.push(`${e0(gl.canonPerYear)} ÷ ${e0(p.price)} = ${pct(share, 2)} of the price per year`)
    }
    criteria.push({
      key: 'groundLease', group: 'building', label: 'Ground lease', labelNl: 'Erfpacht', weight: 2, rating, value, detail, calc,
      thresholds: ['Green: freehold, bought off forever, or paid for 30+ years', 'Yellow: paid for 10 to 30 years, or a canon under 0,3% of the price per year', 'Red: less than 10 years paid, or a higher canon'],
    })
  }

  // VvE.
  criteria.push({
    key: 'vveActive', group: 'vve', label: 'Active VvE', labelNl: 'Actieve VvE', weight: 2,
    rating: d.vveActive ? 'green' : 'red',
    value: d.vveActive ? 'Active' : 'Not active',
    detail: d.vveActive ? 'Meets, keeps accounts and plans maintenance.' : 'A sleeping VvE (slapende VvE) often means overdue maintenance and no reserve.',
    calc: [`VvE active: ${d.vveActive ? 'yes' : 'no'}`],
    thresholds: ['Green: active', 'Red: not active'],
  })

  const mjopMap: Record<Inputs['deal']['mjop'], { rating: Rating; value: string; detail: string }> = {
    current: { rating: 'green', value: 'Up to date', detail: 'Planned maintenance is known and budgeted.' },
    outdated: { rating: 'yellow', value: 'Outdated', detail: 'Costs may have risen since. Ask when it will be updated.' },
    none: { rating: 'red', value: 'None', detail: 'Since 2022 a VvE must save based on an MJOP or 0,5% of the rebuild value. Without one, large bills can surprise you.' },
    unknown: { rating: 'yellow', value: 'Unknown', detail: 'Ask the seller for the MJOP and the latest VvE minutes.' },
  }
  criteria.push({
    key: 'mjop', group: 'vve', label: 'Maintenance plan', labelNl: 'MJOP', weight: 2, ...mjopMap[d.mjop],
    calc: [`MJOP status: ${mjopMap[d.mjop].value}`],
    thresholds: ['Green: less than 5 years old', 'Yellow: older or unknown', 'Red: no MJOP'],
  })

  if (d.vveUnits > 0) {
    const perUnit = d.vveReserve / d.vveUnits
    criteria.push({
      key: 'reserve', group: 'vve', label: 'Reserve fund', labelNl: 'Reservefonds', weight: 2,
      rating: perUnit >= 7_500 ? 'green' : perUnit >= 2_500 ? 'yellow' : 'red',
      value: `${e0(perUnit)} per home`,
      detail: perUnit >= 7_500 ? 'A healthy buffer for planned works.' : perUnit >= 2_500 ? 'Modest. Check that it covers the next MJOP items.' : 'Low. Large works will probably need an extra contribution.',
      calc: [`${e0(d.vveReserve)} ÷ ${formatNumber(d.vveUnits)} homes = ${e0(perUnit)} per home`],
      thresholds: ['Green: €7.500 or more per home', 'Yellow: €2.500 to €7.500', 'Red: under €2.500'],
    })
  } else {
    criteria.push({
      key: 'reserve', group: 'vve', label: 'Reserve fund', labelNl: 'Reservefonds', weight: 2, rating: 'unknown',
      value: 'Unknown', detail: 'Enter the reserve fund and the number of homes.', calc: [],
      thresholds: ['Green: €7.500 or more per home', 'Yellow: €2.500 to €7.500', 'Red: under €2.500'],
    })
  }

  if (p.sizeM2 > 0) {
    const perM2Vve = running.vvePerMonth / p.sizeM2
    criteria.push({
      key: 'vveContribution', group: 'vve', label: 'VvE contribution', labelNl: 'Servicekosten', weight: 1,
      rating: perM2Vve < 1.25 ? 'yellow' : perM2Vve <= 4 ? 'green' : perM2Vve <= 6 ? 'yellow' : 'red',
      value: `${formatEuro(perM2Vve, 2)}/m² per month`,
      detail: perM2Vve < 1.25
        ? 'Low. The VvE may be saving too little for future maintenance.'
        : perM2Vve <= 4
          ? 'In the usual range.'
          : 'High. Check what it covers (heating, lift, concierge) and whether works are being paid off.',
      calc: [`${e0(running.vvePerMonth)} ÷ ${formatNumber(p.sizeM2)} m² = ${formatEuro(perM2Vve, 2)}/m²`],
      thresholds: ['Green: €1,25 to €4 per m²', 'Yellow: under €1,25 or €4 to €6', 'Red: above €6'],
    })
  }

  criteria.push({
    key: 'specialLevy', group: 'vve', label: 'Extra contribution', labelNl: 'Extra bijdrage', weight: 2,
    rating: d.specialLevyExpected ? 'red' : 'green',
    value: d.specialLevyExpected ? 'Expected' : 'None known',
    detail: d.specialLevyExpected ? 'Negotiate the price down or ask the seller to pay it.' : 'Check the latest VvE minutes to confirm.',
    calc: [`Extra contribution expected: ${d.specialLevyExpected ? 'yes' : 'no'}`],
    thresholds: ['Green: none expected', 'Red: expected'],
  })

  // Finances.
  const monthlyIncome = buyer.taxableIncome / 12
  const maxLoan = Math.min(r.affordability.maxByIncome, r.affordability.maxByValue)
  if (monthlyIncome > 0) {
    const ratio = r.totalMonthly / monthlyIncome
    const overMax = r.mortgage > maxLoan
    criteria.push({
      key: 'affordability', group: 'finance', label: 'Affordability', labelNl: 'Woonlastenquote', weight: 2,
      rating: overMax || ratio > 0.4 ? 'red' : ratio > 0.3 ? 'yellow' : 'green',
      value: `${pct(ratio)} of gross income`,
      detail: overMax
        ? `The mortgage is above the indicative maximum of ${e0(maxLoan)}.`
        : ratio <= 0.3
          ? 'Comfortable housing costs.'
          : ratio <= 0.4
            ? 'Manageable, with less room for savings.'
            : 'Housing takes a large share of your income.',
      calc: [
        `${e0(r.totalMonthly)} total monthly ÷ ${e0(monthlyIncome)} gross monthly income = ${pct(ratio, 1)}`,
        `Mortgage ${e0(r.mortgage)} versus indicative maximum ${e0(maxLoan)}`,
      ],
      thresholds: ['Green: up to 30% of gross income', 'Yellow: 30% to 40%', 'Red: above 40%, or a mortgage above the indicative maximum'],
    })
  } else {
    criteria.push({
      key: 'affordability', group: 'finance', label: 'Affordability', labelNl: 'Woonlastenquote', weight: 2, rating: 'unknown',
      value: 'Unknown', detail: 'Enter your income to check affordability.', calc: [],
      thresholds: ['Green: up to 30% of gross income', 'Yellow: 30% to 40%', 'Red: above 40%, or a mortgage above the indicative maximum'],
    })
  }

  const be = roi.breakEvenExact
  criteria.push({
    key: 'breakEven', group: 'finance', label: 'Break-even versus renting', labelNl: 'Omslagpunt', weight: 2,
    rating: be === null ? 'red' : be <= 5 ? 'green' : be <= 10 ? 'yellow' : 'red',
    value: be === null ? 'Not reached' : `${formatNumber(Math.max(be, 0.1), 1)} years`,
    detail: be === null
      ? 'With your rent and growth assumptions, renting stays cheaper.'
      : be <= 5
        ? 'Buying pays off quickly compared with renting.'
        : be <= 10
          ? 'Pays off if you stay a while.'
          : 'Only pays off if you stay a long time.',
    calc: be === null ? [`Not reached within ${roi.years.length} years`] : [`From the buy versus rent calculation: about ${formatNumber(Math.max(be, 0.1), 1)} years`],
    thresholds: ['Green: within 5 years', 'Yellow: 5 to 10 years', 'Red: over 10 years or never'],
  })

  const known = criteria.filter((c) => c.rating !== 'unknown')
  const totalWeight = known.reduce((s, c) => s + c.weight, 0)
  const score = totalWeight > 0
    ? Math.round(known.reduce((s, c) => s + c.weight * RATING_POINTS[c.rating as Exclude<Rating, 'unknown'>], 0) / totalWeight)
    : 0
  const counts: Record<Rating, number> = { green: 0, yellow: 0, red: 0, unknown: 0 }
  for (const c of criteria) counts[c.rating]++
  const rating: DealResult['rating'] = score >= SCORE_GREEN && counts.red === 0 ? 'green' : score < SCORE_RED ? 'red' : 'yellow'
  const verdict =
    rating === 'green'
      ? 'Looks like a good deal'
      : rating === 'yellow'
        ? counts.red > 0
          ? `Fair deal, but check the red ${counts.red === 1 ? 'point' : 'points'}`
          : `Fair deal, check the yellow ${counts.yellow === 1 ? 'point' : 'points'}`
        : 'Risky deal'

  return { criteria, score, rating, verdict, counts }
}
