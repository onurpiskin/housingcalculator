import type {
  CostItem,
  Inputs,
  RunningItem,
  TaxConfig,
  TransferTaxResult,
} from './types'
import { formatEuro, formatPercent } from './format'

/**
 * Transfer tax (overdrachtsbelasting) for a residential property:
 * - Starter exemption (0%): owner-occupied, first use, age within limits, price at or below the limit.
 * - Owner-occupied rate (2%): buyer will live in the home as main residence.
 * - Other rate (8% in 2026): investors, second homes, buying for children.
 */
export function calculateTransferTax(inputs: Inputs, cfg: TaxConfig): TransferTaxResult {
  const { price } = inputs.property
  const { ownerOccupied, firstHome, age } = inputs.buyer
  const t = cfg.transferTax

  if (!ownerOccupied) {
    return {
      regime: 'other',
      rate: t.otherRate,
      amount: price * t.otherRate,
      explanation: `Not your main residence, so the general rate of ${formatPercent(t.otherRate, 1)} applies.`,
    }
  }

  const ageOk = age >= t.starterMinAge && age < t.starterMaxAgeExclusive
  const priceOk = price <= t.starterExemptionPriceLimit
  if (firstHome && ageOk && priceOk) {
    return {
      regime: 'starter',
      rate: 0,
      amount: 0,
      explanation: `Starter exemption: age ${t.starterMinAge}–${t.starterMaxAgeExclusive - 1}, first use and price up to ${formatEuro(t.starterExemptionPriceLimit, 0)}.`,
    }
  }

  const reasons: string[] = []
  if (!firstHome) reasons.push('starter exemption already used')
  if (!ageOk) reasons.push(`age outside ${t.starterMinAge}–${t.starterMaxAgeExclusive - 1}`)
  if (!priceOk) reasons.push(`price above ${formatEuro(t.starterExemptionPriceLimit, 0)}`)
  return {
    regime: 'owner-occupied',
    rate: t.ownerOccupiedRate,
    amount: price * t.ownerOccupiedRate,
    explanation: `Owner-occupied rate of ${formatPercent(t.ownerOccupiedRate, 1)} (no starter exemption: ${reasons.join(', ')}).`,
  }
}

export function nhgStatus(inputs: Inputs, mortgage: number, cfg: TaxConfig) {
  const eligible = inputs.property.price <= cfg.nhg.priceLimit && mortgage <= cfg.nhg.priceLimit
  const applied = inputs.mortgage.useNhg && eligible && mortgage > 0
  return { eligible, applied, cost: applied ? mortgage * cfg.nhg.feeRate : 0 }
}

export function buyerAgentFee(inputs: Inputs): number {
  const o = inputs.oneTime
  return o.buyerAgentMode === 'percent' ? (inputs.property.price * o.buyerAgentPct) / 100 : o.buyerAgentFixed
}

export function oneTimeCostItems(
  inputs: Inputs,
  transferTax: TransferTaxResult,
  nhgCost: number,
  mortgage: number,
): CostItem[] {
  const o = inputs.oneTime
  const hasMortgage = mortgage > 0
  const items: CostItem[] = [
    {
      key: 'transferTax',
      label: 'Transfer tax',
      labelNl: 'Overdrachtsbelasting',
      amount: transferTax.amount,
      note: transferTax.explanation,
    },
    {
      key: 'notaryTransfer',
      label: 'Notary: transfer deed',
      labelNl: 'Leveringsakte',
      amount: o.notaryTransferDeed,
    },
    {
      key: 'notaryMortgage',
      label: 'Notary: mortgage deed',
      labelNl: 'Hypotheekakte',
      amount: hasMortgage ? o.notaryMortgageDeed : 0,
    },
    {
      key: 'kadaster',
      label: 'Land registry fees',
      labelNl: 'Kadaster',
      amount: o.kadasterFees,
      note: 'Registration of the transfer and mortgage deeds.',
    },
    {
      key: 'advice',
      label: 'Mortgage advice',
      labelNl: 'Hypotheekadvies',
      amount: hasMortgage ? o.mortgageAdvice : 0,
    },
    {
      key: 'arrangement',
      label: 'Mortgage arrangement fee',
      labelNl: 'Afsluitkosten',
      amount: hasMortgage ? o.arrangementFee : 0,
    },
    { key: 'valuation', label: 'Valuation', labelNl: 'Taxatie', amount: hasMortgage ? o.valuation : 0 },
    {
      key: 'inspection',
      label: 'Building inspection',
      labelNl: 'Bouwkundige keuring',
      amount: o.buildingInspection,
    },
    {
      key: 'agent',
      label: "Buyer's agent",
      labelNl: 'Aankoopmakelaar',
      amount: buyerAgentFee(inputs),
    },
    { key: 'nhg', label: 'NHG guarantee fee', labelNl: 'Borgtochtprovisie', amount: nhgCost },
    {
      key: 'bankGuarantee',
      label: 'Bank guarantee',
      labelNl: 'Bankgarantie',
      amount: o.bankGuarantee,
      note: 'Covers the 10% deposit until transfer.',
    },
    { key: 'other', label: 'Other admin costs', labelNl: 'Overige kosten', amount: o.other },
  ]
  return items
}

/** Canon due in a given calendar year, based on the ground lease status. */
export function groundLeaseForYear(inputs: Inputs, calendarYear: number): number {
  const g = inputs.groundLease
  switch (g.status) {
    case 'annual-canon':
      return g.canonPerYear
    case 'bought-off-until':
      return calendarYear > g.boughtOffUntilYear ? g.canonPerYear : 0
    default:
      return 0
  }
}

export function runningCostItems(inputs: Inputs, calendarYear: number): RunningItem[] {
  const r = inputs.running
  const woz = inputs.property.wozValue
  const annual = (
    key: string,
    label: string,
    labelNl: string,
    category: RunningItem['category'],
    amount: number,
    note?: string,
  ): RunningItem => ({ key, label, labelNl, category, annual: amount, monthly: amount / 12, note })
  const monthly = (
    key: string,
    label: string,
    labelNl: string,
    category: RunningItem['category'],
    amount: number,
    note?: string,
  ): RunningItem => ({ key, label, labelNl, category, monthly: amount, annual: amount * 12, note })

  const ozb = (woz * r.ozbRatePct) / 100
  const waterOwner = (woz * r.waterSystemOwnerRatePct) / 100

  return [
    monthly('vve', 'VvE contribution', 'VvE-bijdrage', 'vve', r.vvePerMonth),
    annual('ozb', 'Property tax (OZB)', 'Onroerendezaakbelasting', 'municipal', ozb, `${formatPercent(r.ozbRatePct / 100, 4)} of WOZ`),
    annual('waste', 'Waste levy', 'Afvalstoffenheffing', 'municipal', r.wasteLevyPerYear),
    annual('sewer', 'Sewer levy', 'Rioolheffing', 'municipal', r.sewerLevyPerYear),
    annual(
      'waterBoard',
      'Water board taxes',
      'Waterschapsbelasting',
      'waterBoard',
      r.waterPurificationPerYear + r.waterSystemResidentPerYear + waterOwner,
      'Purification, resident and owner levies.',
    ),
    annual('building', 'Home insurance', 'Opstalverzekering', 'insurance', r.buildingInsurancePerYear, 'For apartments this is usually arranged by the VvE.'),
    annual('contents', 'Contents insurance', 'Inboedelverzekering', 'insurance', r.contentsInsurancePerYear),
    annual('maintenance', 'Maintenance reserve', 'Onderhoud', 'maintenance', r.maintenancePerYear, 'Interior only. Building maintenance runs through the VvE.'),
    monthly('energy', 'Energy (electricity, gas)', 'Energie', 'utilities', r.energyPerMonth),
    monthly('water', 'Drinking water', 'Water', 'utilities', r.waterPerMonth),
    monthly('internet', 'Internet and TV', 'Internet', 'other', r.internetPerMonth),
    monthly('other', 'Other recurring costs', 'Overig', 'other', r.otherPerMonth),
    annual('groundLease', 'Ground lease canon', 'Erfpachtcanon', 'groundLease', groundLeaseForYear(inputs, calendarYear)),
  ]
}

export function sumItems(items: { amount: number }[]): number {
  return items.reduce((s, i) => s + i.amount, 0)
}
