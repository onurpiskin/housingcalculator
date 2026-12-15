export type City = 'amsterdam' | 'rotterdam' | 'utrecht' | 'den-haag' | 'haarlem' | 'other'

export type PropertyType =
  | 'apartment'
  | 'ground-floor'
  | 'upper-floor'
  | 'penthouse'
  | 'maisonette'
  | 'house'

export type EnergyLabel =
  | 'A++++'
  | 'A+++'
  | 'A++'
  | 'A+'
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'

export type MortgageType = 'annuity' | 'linear'

export type GroundLeaseStatus =
  | 'freehold'
  | 'perpetual-bought-off'
  | 'bought-off-until'
  | 'annual-canon'

export type AgentFeeMode = 'fixed' | 'percent'

export interface PropertyInputs {
  price: number
  city: City
  sizeM2: number
  propertyType: PropertyType
  yearBuilt: number
  energyLabel: EnergyLabel
  wozValue: number
  /** Expected yearly change in market value, in percent. Used for the equity projection. */
  appreciationPct: number
}

export interface BuyerInputs {
  /** The buyer will live in the home as main residence (hoofdverblijf). */
  ownerOccupied: boolean
  /** The buyer has never used the starter exemption before. */
  firstHome: boolean
  age: number
  /** Gross taxable box 1 income of the buyer who claims the deduction. */
  taxableIncome: number
  useCustomDeductionRate: boolean
  /** Custom deduction rate in percent. Still capped at the legal maximum. */
  customDeductionRatePct: number
}

export interface MortgageInputs {
  downPayment: number
  /** Interest rate in percent during the fixed period. */
  interestRatePct: number
  /** Expected rate in percent after the fixed period ends. */
  rateAfterFixedPct: number
  durationYears: number
  type: MortgageType
  fixedPeriodYears: number
  useNhg: boolean
  startYear: number
}

export interface OneTimeInputs {
  notaryTransferDeed: number
  notaryMortgageDeed: number
  kadasterFees: number
  mortgageAdvice: number
  arrangementFee: number
  valuation: number
  buildingInspection: number
  buyerAgentMode: AgentFeeMode
  buyerAgentFixed: number
  /** Buyer's agent fee in percent of the purchase price, incl. VAT. */
  buyerAgentPct: number
  bankGuarantee: number
  other: number
}

export interface RunningInputs {
  vvePerMonth: number
  /** OZB owner rate in percent of WOZ value per year. */
  ozbRatePct: number
  wasteLevyPerYear: number
  sewerLevyPerYear: number
  waterPurificationPerYear: number
  waterSystemResidentPerYear: number
  /** Water board owner levy in percent of WOZ value per year. */
  waterSystemOwnerRatePct: number
  buildingInsurancePerYear: number
  contentsInsurancePerYear: number
  maintenancePerYear: number
  energyPerMonth: number
  waterPerMonth: number
  internetPerMonth: number
  otherPerMonth: number
}

export interface GroundLeaseInputs {
  status: GroundLeaseStatus
  /** Current or expected yearly canon (erfpachtcanon). */
  canonPerYear: number
  /** Last calendar year that is covered by the buy-off. */
  boughtOffUntilYear: number
  /** Treat canon as deductible own-home cost (aftrekbare kosten eigen woning). */
  canonDeductible: boolean
}

/** Assumptions for the buy-versus-rent break-even (ROI) estimate. */
export interface RoiInputs {
  /** Monthly rent for a comparable home you would otherwise rent. */
  rentPerMonth: number
  /** Expected yearly rent increase, in percent. */
  rentIncreasePct: number
  /** Expected yearly return on invested savings after tax, in percent. */
  investReturnPct: number
  /** Yearly increase of owner-only running costs, in percent. */
  costInflationPct: number
  /** Costs when selling (agent, notary, other), in percent of the sale price. */
  sellingCostPct: number
}

export interface MajorWork {
  id: string
  kind: 'repair' | 'improvement' | 'foundation'
  name: string
  year: number
  /** Incremental owner share in today's euros, after funding already counted elsewhere. */
  ownerShare: number
}

export interface ForecastInputs {
  /** 0 follows the mortgage term, preserving the original ROI horizon. */
  horizonYears: number
  items: MajorWork[]
}

export type MjopStatus = 'current' | 'outdated' | 'none' | 'unknown'

export type FoundationStatus = 'concrete' | 'wood-restored' | 'wood-good' | 'wood-unknown' | 'problems' | 'unknown'

/** Property quality details for the deal check (traffic-light indicator). */
export interface DealInputs {
  /** Average sold price per m² for similar homes in the neighbourhood. */
  areaPricePerM2: number
  /** The VvE is active: registered, meets yearly and keeps accounts. */
  vveActive: boolean
  /** Status of the long-term maintenance plan (meerjarenonderhoudsplan). */
  mjop: MjopStatus
  /** Total VvE reserve fund (reservefonds), in euros. */
  vveReserve: number
  /** Number of apartments in the VvE. */
  vveUnits: number
  /** An extra one-time VvE contribution or large uncovered works are expected. */
  specialLevyExpected: boolean
  foundation: FoundationStatus
}

export interface CoBuyingInputs {
  enabled: boolean
  upfrontSharePct: number
  monthlySharePct: number
  equitySharePct: number
}

export interface Inputs {
  property: PropertyInputs
  buyer: BuyerInputs
  mortgage: MortgageInputs
  oneTime: OneTimeInputs
  running: RunningInputs
  groundLease: GroundLeaseInputs
  roi: RoiInputs
  deal: DealInputs
  forecast: ForecastInputs
  coBuying: CoBuyingInputs
}

export interface IncomeBracket {
  /** Upper bound of the bracket. `null` means no upper bound. */
  upTo: number | null
  rate: number
}

/**
 * Legal and lending assumptions. All rates are fractions (0.02 = 2%).
 * Tax assumptions are editable in the UI.
 */
export interface TaxConfig {
  year: number
  transferTax: {
    ownerOccupiedRate: number
    otherRate: number
    starterExemptionPriceLimit: number
    starterMinAge: number
    /** Buyer must be younger than this age. */
    starterMaxAgeExclusive: number
  }
  nhg: {
    priceLimit: number
    feeRate: number
  }
  incomeTax: {
    brackets: IncomeBracket[]
    maxDeductionRate: number
    maxDeductionYears: number
  }
  forfait: {
    rate: number
    upperThreshold: number
    baseAboveThreshold: number
    rateAboveThreshold: number
    /** Share of the surplus forfait that is deducted (Wet Hillen phase-out). */
    hillenRate: number
  }
  lending: {
    maxLtv: number
    /** Test rate used when the fixed period is shorter than `minFixedYearsForActualRate`. */
    testRate: number
    minFixedYearsForActualRate: number
    /** Share of gross income that may go to gross mortgage costs (indicative). */
    housingCostRatio: number
  }
}

export interface CostItem {
  key: string
  label: string
  labelNl?: string
  amount: number
  note?: string
}

export type RunningCategory =
  | 'vve'
  | 'municipal'
  | 'waterBoard'
  | 'insurance'
  | 'maintenance'
  | 'utilities'
  | 'groundLease'
  | 'other'

export interface RunningItem {
  key: string
  label: string
  labelNl?: string
  category: RunningCategory
  monthly: number
  annual: number
  note?: string
}

export interface MonthRow {
  month: number
  year: number
  rate: number
  payment: number
  interest: number
  principal: number
  balance: number
}

export interface YearRow {
  year: number
  calendarYear: number
  payment: number
  interest: number
  principal: number
  endBalance: number
  forfait: number
  deductibleCosts: number
  taxBenefit: number
  netPayment: number
  propertyValue: number
  equity: number
  groundLease: number
}

export interface TransferTaxResult {
  regime: 'starter' | 'owner-occupied' | 'other'
  rate: number
  amount: number
  explanation: string
}

export interface TaxSummary {
  eligible: boolean
  reasons: string[]
  marginalRate: number
  deductionRate: number
  forfaitYear1: number
  deductibleInterestYear1: number
  deductibleCostsYear1: number
  annualBenefitYear1: number
  monthlyBenefitYear1: number
  totalBenefit: number
}

export interface CalculationResult {
  price: number
  mortgage: number
  downPayment: number
  downPaymentPct: number
  ltv: number
  transferTax: TransferTaxResult
  nhg: { eligible: boolean; applied: boolean; cost: number }
  oneTimeItems: CostItem[]
  oneTimeTotal: number
  totalCashRequired: number
  schedule: MonthRow[]
  years: YearRow[]
  /** Ownership cash-flow basis through year 50, including after mortgage payoff. */
  ownershipYears: YearRow[]
  firstMonth: {
    gross: number
    interest: number
    principal: number
    taxBenefit: number
    net: number
  }
  runningItems: RunningItem[]
  runningMonthlyTotal: number
  totalMonthly: number
  tax: TaxSummary
  affordability: {
    maxByValue: number
    maxByIncome: number
    testRate: number
    usesTestRate: boolean
  }
  totals: {
    interest: number
    principal: number
    grossPayments: number
    taxBenefit: number
    netPayments: number
    runningCosts: number
    baselineSpend: number
    majorWorks: number
    /** Baseline spend plus projected major works within the mortgage term. */
    totalSpend: number
  }
  warnings: string[]
}
