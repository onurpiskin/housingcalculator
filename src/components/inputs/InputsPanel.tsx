import type { Calculator } from '../../hooks/useCalculator'
import {
  CITY_OPTIONS,
  ENERGY_LABEL_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
} from '../../lib/config'
import { formatEuro, formatPercent } from '../../lib/format'
import type { Inputs } from '../../lib/types'
import { NumberField } from '../ui/NumberField'
import { InputSection, Segmented, SelectField, Toggle } from '../ui/controls'
import { InfoTip } from '../ui/InfoTip'

type NumKey<S extends keyof Inputs> = {
  [K in keyof Inputs[S]]: Inputs[S][K] extends number ? K : never
}[keyof Inputs[S]]

export function InputsPanel({ calc }: { calc: Calculator }) {
  const { inputs, errors, update, result, setCity, setMortgageAmount } = calc
  const { property, buyer, mortgage, oneTime, running, groundLease } = inputs

  /** Wires a numeric input to its section, value and validation error. */
  const bind = <S extends keyof Inputs>(section: S, key: NumKey<S>) => ({
    value: inputs[section][key] as number,
    error: errors[`${section}.${String(key)}`],
    onChange: (v: number) => update(section, { [key]: v } as unknown as Partial<Inputs[S]>),
  })

  const isAmsterdam = property.city === 'amsterdam'

  return (
    <div className="inputs-panel">
      <InputSection title="Property" subtitle="Price, location and the basics" defaultOpen>
        <NumberField label="Purchase price" info="property.price" labelNl="Koopsom" unit="euro" {...bind('property', 'price')} slider={{ min: 150_000, max: 2_000_000, step: 5_000 }} />
        <div className="grid-2">
          <SelectField label="Location" info="property.city" value={property.city} options={CITY_OPTIONS} onChange={setCity} hint="Sets local tax defaults." />
          <SelectField label="Property type" info="property.type" value={property.propertyType} options={PROPERTY_TYPE_OPTIONS} onChange={(v) => update('property', { propertyType: v })} />
          <NumberField label="Living area" info="property.size" unit="m2" {...bind('property', 'sizeM2')} hint={Number.isFinite(property.sizeM2) && property.sizeM2 > 0 ? `${formatEuro(property.price / property.sizeM2, 0)} per m²` : undefined} />
          <NumberField label="Year built" info="property.yearBuilt" labelNl="Bouwjaar" unit="year" {...bind('property', 'yearBuilt')} />
          <SelectField label="Energy label" info="property.energyLabel" value={property.energyLabel} options={ENERGY_LABEL_OPTIONS} onChange={(v) => update('property', { energyLabel: v })} hint={['E', 'F', 'G'].includes(property.energyLabel) ? 'Budget for insulation work.' : undefined} />
          <NumberField label="WOZ value" info="property.woz" labelNl="WOZ-waarde" unit="euro" {...bind('property', 'wozValue')} hint="Drives OZB, water board tax and the eigenwoningforfait." />
        </div>
        <NumberField label="Expected value growth" info="property.appreciation" unit="percent" decimals={1} {...bind('property', 'appreciationPct')} slider={{ min: -3, max: 6, step: 0.5 }} hint="Per year. Used for the equity projection and the buy versus rent break-even." />
      </InputSection>

      <InputSection title="Mortgage" subtitle="Loan, own contribution and rate" defaultOpen>
        <NumberField
          label="Mortgage amount" info="mortgage.amount"
          labelNl="Hypotheekbedrag"
          unit="euro"
          value={result.mortgage}
          onChange={setMortgageAmount}
          slider={{ min: 0, max: Math.max(property.price, 1), step: 1_000 }}
          hint={`${formatPercent(result.ltv, 1)} of the purchase price. Purchase costs can't be financed.`}
        />
        <NumberField
          label="Own contribution" info="mortgage.downPayment"
          labelNl="Eigen inbreng"
          unit="euro"
          {...bind('mortgage', 'downPayment')}
          slider={{ min: 0, max: Math.max(property.price, 1), step: 1_000 }}
          hint={`${formatPercent(result.downPaymentPct, 1)} of the price, toward the purchase price only.`}
        />
        <div className="grid-2">
          <NumberField label="Interest rate" info="mortgage.rate" labelNl="Hypotheekrente" unit="percent" decimals={2} {...bind('mortgage', 'interestRatePct')} slider={{ min: 1, max: 7, step: 0.05 }} />
          <NumberField label="Rate after fixed period" info="mortgage.rateAfter" unit="percent" decimals={2} {...bind('mortgage', 'rateAfterFixedPct')} hint="Your assumption for the reset." />
        </div>
        <div className="field">
          <div className="field__label"><span className="field__name">Mortgage type<InfoTip k="mortgage.type" /></span></div>
          <Segmented
            label="Mortgage type"
            value={mortgage.type}
            onChange={(v) => update('mortgage', { type: v })}
            options={[
              { value: 'annuity', label: 'Annuity' },
              { value: 'linear', label: 'Linear' },
            ]}
          />
          <div className="field__hint">
            {mortgage.type === 'annuity'
              ? 'Annuïteitenhypotheek: equal gross payments, more interest early on.'
              : 'Lineaire hypotheek: equal principal, payments fall every month.'}
          </div>
        </div>
        <div className="field">
          <div className="field__label"><span className="field__name">Fixed interest period<InfoTip k="mortgage.fixedPeriod" /></span><span className="field__nl">Rentevaste periode</span></div>
          <Segmented
            label="Fixed interest period"
            value={mortgage.fixedPeriodYears}
            onChange={(v) => update('mortgage', { fixedPeriodYears: v })}
            options={[1, 5, 10, 15, 20, 30].map((y) => ({ value: y, label: `${y}y` }))}
          />
          {errors['mortgage.fixedPeriodYears'] && <div className="field__error">{errors['mortgage.fixedPeriodYears']}</div>}
        </div>
        <div className="grid-2">
          <NumberField label="Term" info="mortgage.duration" labelNl="Looptijd" unit="years" {...bind('mortgage', 'durationYears')} slider={{ min: 5, max: 30, step: 1 }} />
          <NumberField label="Start year" info="mortgage.startYear" unit="year" {...bind('mortgage', 'startYear')} />
        </div>
        <Toggle
          label="Nationale Hypotheek Garantie (NHG)" info="mortgage.nhg"
          checked={mortgage.useNhg}
          onChange={(v) => update('mortgage', { useNhg: v })}
          hint={result.nhg.eligible ? `Eligible. Fee ${formatEuro(result.mortgage * calc.config.nhg.feeRate, 0)} (${formatPercent(calc.config.nhg.feeRate, 1)}).` : `Not available above ${formatEuro(calc.config.nhg.priceLimit, 0)}.`}
        />
      </InputSection>

      <InputSection title="Buyer and tax" subtitle="Transfer tax and mortgage interest deduction">
        <Toggle label="Main residence (owner-occupied)" info="buyer.ownerOccupied" checked={buyer.ownerOccupied} onChange={(v) => update('buyer', { ownerOccupied: v })} hint="Required for the 2% rate, the starter exemption and hypotheekrenteaftrek." />
        <Toggle label="Never used the starter exemption" info="buyer.firstHome" checked={buyer.firstHome} onChange={(v) => update('buyer', { firstHome: v })} />
        <div className="grid-2">
          <NumberField label="Age at transfer" info="buyer.age" unit="number" {...bind('buyer', 'age')} hint={`Starter exemption: ${calc.config.transferTax.starterMinAge}–${calc.config.transferTax.starterMaxAgeExclusive - 1}.`} />
          <NumberField label="Taxable income" info="buyer.income" labelNl="Box 1-inkomen" unit="euro" {...bind('buyer', 'taxableIncome')} hint={`Marginal rate ${formatPercent(result.tax.marginalRate)}.`} />
        </div>
        <Toggle label="Use a custom deduction rate" info="buyer.customRate" checked={buyer.useCustomDeductionRate} onChange={(v) => update('buyer', { useCustomDeductionRate: v })} />
        {buyer.useCustomDeductionRate && (
          <NumberField label="Custom deduction rate" info="buyer.customRate" unit="percent" decimals={2} {...bind('buyer', 'customDeductionRatePct')} hint={`Capped at ${formatPercent(calc.config.incomeTax.maxDeductionRate)}.`} />
        )}
      </InputSection>

      <InputSection title="One-time purchase costs" subtitle="Kosten koper">
        <div className="grid-2">
          <NumberField label="Notary: transfer deed" info="ot.notaryTransfer" labelNl="Leveringsakte" unit="euro" {...bind('oneTime', 'notaryTransferDeed')} />
          <NumberField label="Notary: mortgage deed" info="ot.notaryMortgage" labelNl="Hypotheekakte" unit="euro" {...bind('oneTime', 'notaryMortgageDeed')} />
          <NumberField label="Land registry fees" info="ot.kadaster" labelNl="Kadaster" unit="euro" {...bind('oneTime', 'kadasterFees')} />
          <NumberField label="Mortgage advice" info="ot.advice" labelNl="Hypotheekadvies" unit="euro" {...bind('oneTime', 'mortgageAdvice')} />
          <NumberField label="Arrangement fee" info="ot.arrangement" labelNl="Afsluitkosten" unit="euro" {...bind('oneTime', 'arrangementFee')} hint="Often included in the advice fee." />
          <NumberField label="Valuation" info="ot.valuation" labelNl="Taxatie" unit="euro" {...bind('oneTime', 'valuation')} />
          <NumberField label="Building inspection" info="ot.inspection" labelNl="Bouwkundige keuring" unit="euro" {...bind('oneTime', 'buildingInspection')} />
          <NumberField label="Bank guarantee" info="ot.bankGuarantee" labelNl="Bankgarantie" unit="euro" {...bind('oneTime', 'bankGuarantee')} />
        </div>
        <div className="field">
          <div className="field__label"><span className="field__name">Buyer&apos;s agent<InfoTip k="ot.agent" /></span><span className="field__nl">Aankoopmakelaar</span></div>
          <Segmented
            size="sm"
            label="Buyer's agent fee type"
            value={oneTime.buyerAgentMode}
            onChange={(v) => update('oneTime', { buyerAgentMode: v })}
            options={[
              { value: 'fixed', label: 'Fixed fee' },
              { value: 'percent', label: '% of price' },
            ]}
          />
        </div>
        {oneTime.buyerAgentMode === 'fixed' ? (
          <NumberField label="Agent fee (incl. VAT)" info="ot.agent" unit="euro" {...bind('oneTime', 'buyerAgentFixed')} />
        ) : (
          <NumberField label="Agent fee (incl. VAT)" info="ot.agent" unit="percent" decimals={2} {...bind('oneTime', 'buyerAgentPct')} hint={formatEuro((property.price * oneTime.buyerAgentPct) / 100, 0)} />
        )}
        <NumberField label="Other admin costs" info="ot.other" labelNl="Overige kosten" unit="euro" {...bind('oneTime', 'other')} />
        <p className="note">Transfer tax and the NHG fee are calculated automatically from the buyer and mortgage settings.</p>
      </InputSection>

      <InputSection title="Running costs" subtitle="VvE, local taxes, insurance and utilities">
        <NumberField label="VvE contribution per month" info="rc.vve" labelNl="Servicekosten" unit="euro" {...bind('running', 'vvePerMonth')} slider={{ min: 0, max: 600, step: 5 }} hint="Check that the VvE has a multi-year maintenance plan (MJOP) and a healthy reserve." />
        <h4 className="subhead">{isAmsterdam ? 'Gemeente Amsterdam' : 'Municipal taxes'}</h4>
        <div className="grid-2">
          <NumberField label="OZB rate (% of WOZ)" info="rc.ozb" unit="percent" decimals={4} {...bind('running', 'ozbRatePct')} hint={formatEuro((property.wozValue * running.ozbRatePct) / 100, 0) + ' per year'} />
          <NumberField label="Waste levy per year" info="rc.waste" labelNl="Afvalstoffenheffing" unit="euro" perYear {...bind('running', 'wasteLevyPerYear')} />
          <NumberField label="Sewer levy per year" info="rc.sewer" labelNl="Rioolheffing" unit="euro" perYear {...bind('running', 'sewerLevyPerYear')} />
        </div>
        <h4 className="subhead">{isAmsterdam ? 'Water board (AGV, via Waternet)' : 'Water board'}</h4>
        <div className="grid-2">
          <NumberField label="Purification levy per year" info="rc.waterPurification" labelNl="Zuiveringsheffing" unit="euro" perYear {...bind('running', 'waterPurificationPerYear')} />
          <NumberField label="Resident levy per year" info="rc.waterResident" labelNl="Ingezetenenheffing" unit="euro" perYear {...bind('running', 'waterSystemResidentPerYear')} />
          <NumberField label="Owner levy (% of WOZ)" info="rc.waterOwner" labelNl="Gebouwdheffing" unit="percent" decimals={4} {...bind('running', 'waterSystemOwnerRatePct')} />
        </div>
        <h4 className="subhead">Insurance and upkeep</h4>
        <div className="grid-2">
          <NumberField label="Home insurance per year" info="rc.building" labelNl="Opstalverzekering" unit="euro" perYear {...bind('running', 'buildingInsurancePerYear')} hint="Usually in the VvE for apartments." />
          <NumberField label="Contents insurance per year" info="rc.contents" labelNl="Inboedelverzekering" unit="euro" perYear {...bind('running', 'contentsInsurancePerYear')} />
          <NumberField label="Maintenance reserve per year" info="rc.maintenance" labelNl="Onderhoud" unit="euro" perYear {...bind('running', 'maintenancePerYear')} hint={property.yearBuilt < 1940 ? 'Pre-war: budget more for wooden piles, floors and windows.' : 'Interior only. The VvE covers the building.'} />
        </div>
        <h4 className="subhead">Utilities and other</h4>
        <div className="grid-2">
          <NumberField label="Energy per month" info="rc.energy" unit="euro" {...bind('running', 'energyPerMonth')} />
          <NumberField label="Water per month" info="rc.water" unit="euro" {...bind('running', 'waterPerMonth')} />
          <NumberField label="Internet and TV per month" info="rc.internet" unit="euro" {...bind('running', 'internetPerMonth')} />
          <NumberField label="Other per month" info="rc.other" unit="euro" {...bind('running', 'otherPerMonth')} hint="Parking permit, extra VvE levies." />
        </div>
        {property.city !== 'amsterdam' && <p className="note">Local tax defaults outside Amsterdam are rough averages. Use the figures from your municipality and water board.</p>}
      </InputSection>

      <InputSection title="Ground lease" subtitle="Erfpacht, common in Amsterdam" badge={isAmsterdam ? 'Amsterdam' : undefined}>
        <SelectField
          label="Ground lease status" info="gl.status"
          labelNl="Erfpacht"
          value={groundLease.status}
          onChange={(v) => update('groundLease', { status: v })}
          options={[
            { value: 'freehold', label: 'Freehold (eigen grond)' },
            { value: 'perpetual-bought-off', label: 'Perpetually bought off (eeuwigdurend afgekocht)' },
            { value: 'bought-off-until', label: 'Bought off until a year (afgekocht tot)' },
            { value: 'annual-canon', label: 'Annual canon (jaarlijkse canon)' },
          ]}
        />
        {groundLease.status === 'bought-off-until' && (
          <NumberField label="Bought off until (last year)" info="gl.until" unit="year" {...bind('groundLease', 'boughtOffUntilYear')} hint="Check the end date in the lease deed. After it, a new canon applies." />
        )}
        {(groundLease.status === 'annual-canon' || groundLease.status === 'bought-off-until') && (
          <>
            <NumberField
              label={groundLease.status === 'annual-canon' ? 'Canon per year' : 'Expected canon per year after buy-off'}
              info="gl.canon"
              labelNl="Canon"
              unit="euro"
              perYear
              {...bind('groundLease', 'canonPerYear')}
              hint="From the lease deed or the municipality's erfpacht calculator."
            />
            <Toggle label="Canon is deductible" info="gl.deductible" checked={groundLease.canonDeductible} onChange={(v) => update('groundLease', { canonDeductible: v })} hint="Canon for your own home counts as a deductible own-home cost." />
          </>
        )}
        <p className="note">
          Lenders value homes with a canon lower, and the capitalised canon can count toward the starter exemption price limit. See{' '}
          <a href="https://www.amsterdam.nl/wonen-bouwen-verbouwen/erfpacht/" target="_blank" rel="noreferrer">amsterdam.nl/erfpacht</a>.
        </p>
      </InputSection>
    </div>
  )
}
