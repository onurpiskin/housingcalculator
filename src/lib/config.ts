import type { Inputs, TaxConfig } from './types'

/**
 * Dutch rules for 2026. Sources:
 * - Transfer tax and starter exemption: https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/overdrachtsbelasting-betalen
 * - Box 1 rates and mortgage interest deduction: https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/hypotheekrenteaftrek
 * - Eigenwoningforfait: https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/eigenwoningforfait
 * - NHG limit and fee: https://www.nhg.nl/nhg-actueel/nhg-grens-in-2026-vastgesteld-op-470000/
 */
export const TAX_CONFIG_2026: TaxConfig = {
  year: 2026,
  transferTax: {
    ownerOccupiedRate: 0.02,
    otherRate: 0.08,
    starterExemptionPriceLimit: 555_000,
    starterMinAge: 18,
    starterMaxAgeExclusive: 35,
  },
  nhg: {
    priceLimit: 470_000,
    feeRate: 0.004,
  },
  incomeTax: {
    brackets: [
      { upTo: 38_883, rate: 0.3575 },
      { upTo: 78_426, rate: 0.3756 },
      { upTo: null, rate: 0.495 },
    ],
    maxDeductionRate: 0.3756,
    maxDeductionYears: 30,
  },
  forfait: {
    rate: 0.0035,
    upperThreshold: 1_350_000,
    baseAboveThreshold: 4_725,
    rateAboveThreshold: 0.0235,
    hillenRate: 0.71867,
  },
  lending: {
    maxLtv: 1,
    testRate: 0.05,
    minFixedYearsForActualRate: 10,
    housingCostRatio: 0.27,
  },
}

export const CITY_OPTIONS = [
  { value: 'amsterdam', label: 'Amsterdam' },
  { value: 'rotterdam', label: 'Rotterdam' },
  { value: 'utrecht', label: 'Utrecht' },
  { value: 'den-haag', label: 'Den Haag' },
  { value: 'haarlem', label: 'Haarlem' },
  { value: 'other', label: 'Other Dutch city' },
] as const

export const PROPERTY_TYPE_OPTIONS = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'ground-floor', label: 'Ground-floor apartment' },
  { value: 'upper-floor', label: 'Upper-floor apartment' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'maisonette', label: 'Maisonette' },
  { value: 'house', label: 'House' },
] as const

export const ENERGY_LABEL_OPTIONS = [
  'A++++',
  'A+++',
  'A++',
  'A+',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
].map((v) => ({ value: v, label: v }))

/**
 * Local tax defaults per city. Amsterdam 2026 figures come from the municipality
 * and Waternet / AGV tariff sheets. Other cities use rough national averages and
 * should be checked against the local tax bill.
 */
export const MJOP_OPTIONS = [
  { value: 'current', label: 'Up to date (under 5 years)' },
  { value: 'outdated', label: 'Over 5 years old' },
  { value: 'none', label: 'No MJOP' },
  { value: 'unknown', label: 'Unknown' },
] as const

export const FOUNDATION_OPTIONS = [
  { value: 'concrete', label: 'Concrete piles or slab' },
  { value: 'wood-restored', label: 'Wooden piles, restored' },
  { value: 'wood-good', label: 'Wooden piles, inspected and good' },
  { value: 'wood-unknown', label: 'Wooden piles, condition unknown' },
  { value: 'problems', label: 'Known problems or restoration planned' },
  { value: 'unknown', label: 'Unknown' },
] as const

export const CITY_PRESETS: Record<
  string,
  Pick<
    Inputs['running'],
    | 'ozbRatePct'
    | 'wasteLevyPerYear'
    | 'sewerLevyPerYear'
    | 'waterPurificationPerYear'
    | 'waterSystemResidentPerYear'
    | 'waterSystemOwnerRatePct'
  >
> = {
  amsterdam: {
    ozbRatePct: 0.0527,
    wasteLevyPerYear: 469,
    sewerLevyPerYear: 192,
    waterPurificationPerYear: 278.37,
    waterSystemResidentPerYear: 186.85,
    waterSystemOwnerRatePct: 0.0177,
  },
  rotterdam: {
    ozbRatePct: 0.0911,
    wasteLevyPerYear: 450,
    sewerLevyPerYear: 240,
    waterPurificationPerYear: 300,
    waterSystemResidentPerYear: 120,
    waterSystemOwnerRatePct: 0.04,
  },
  utrecht: {
    ozbRatePct: 0.0844,
    wasteLevyPerYear: 380,
    sewerLevyPerYear: 270,
    waterPurificationPerYear: 270,
    waterSystemResidentPerYear: 110,
    waterSystemOwnerRatePct: 0.03,
  },
  'den-haag': {
    ozbRatePct: 0.0478,
    wasteLevyPerYear: 400,
    sewerLevyPerYear: 210,
    waterPurificationPerYear: 300,
    waterSystemResidentPerYear: 120,
    waterSystemOwnerRatePct: 0.04,
  },
  haarlem: {
    ozbRatePct: 0.0855,
    wasteLevyPerYear: 420,
    sewerLevyPerYear: 230,
    waterPurificationPerYear: 280,
    waterSystemResidentPerYear: 120,
    waterSystemOwnerRatePct: 0.03,
  },
  other: {
    ozbRatePct: 0.11,
    wasteLevyPerYear: 300,
    sewerLevyPerYear: 255,
    waterPurificationPerYear: 280,
    waterSystemResidentPerYear: 145,
    waterSystemOwnerRatePct: 0.05,
  },
}

export function createDefaultInputs(currentYear = new Date().getFullYear()): Inputs {
  return {
    property: {
      price: 650_000,
      city: 'amsterdam',
      sizeM2: 75,
      propertyType: 'apartment',
      yearBuilt: 1998,
      energyLabel: 'B',
      wozValue: 610_000,
      appreciationPct: 2,
    },
    buyer: {
      ownerOccupied: true,
      firstHome: true,
      age: 32,
      taxableIncome: 125_000,
      useCustomDeductionRate: false,
      customDeductionRatePct: 37.56,
    },
    mortgage: {
      downPayment: 65_000,
      interestRatePct: 3.9,
      rateAfterFixedPct: 3.9,
      durationYears: 30,
      type: 'annuity',
      fixedPeriodYears: 10,
      useNhg: false,
      startYear: currentYear,
    },
    oneTime: {
      notaryTransferDeed: 850,
      notaryMortgageDeed: 650,
      kadasterFees: 320,
      mortgageAdvice: 3_000,
      arrangementFee: 0,
      valuation: 850,
      buildingInspection: 450,
      buyerAgentMode: 'fixed',
      buyerAgentFixed: 4_500,
      buyerAgentPct: 1,
      bankGuarantee: 650,
      other: 500,
    },
    running: {
      vvePerMonth: 220,
      ...CITY_PRESETS.amsterdam,
      buildingInsurancePerYear: 0,
      contentsInsurancePerYear: 180,
      maintenancePerYear: 1_200,
      energyPerMonth: 140,
      waterPerMonth: 25,
      internetPerMonth: 50,
      otherPerMonth: 0,
    },
    groundLease: {
      status: 'perpetual-bought-off',
      canonPerYear: 0,
      boughtOffUntilYear: currentYear + 20,
      canonDeductible: true,
    },
    roi: {
      rentPerMonth: 2_400,
      rentIncreasePct: 3,
      investReturnPct: 4,
      costInflationPct: 2,
      sellingCostPct: 1.5,
    },
    forecast: { horizonYears: 0, items: [] },
    coBuying: { enabled: false, upfrontSharePct: 50, monthlySharePct: 50, equitySharePct: 50 },
    deal: {
      areaPricePerM2: 7_800,
      vveActive: true,
      mjop: 'current',
      vveReserve: 120_000,
      vveUnits: 24,
      specialLevyExpected: false,
      foundation: 'concrete',
    },
  }
}

export function cloneConfig(config: TaxConfig): TaxConfig {
  return structuredClone(config)
}
