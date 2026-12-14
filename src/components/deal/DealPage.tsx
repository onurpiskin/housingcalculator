import { useMemo } from 'react'
import type { Calculator } from '../../hooks/useCalculator'
import { ENERGY_LABEL_OPTIONS, FOUNDATION_OPTIONS, MJOP_OPTIONS } from '../../lib/config'
import { evaluateDeal } from '../../lib/deal'
import { formatEuro } from '../../lib/format'
import { calculateRoi } from '../../lib/roi'
import type { Inputs } from '../../lib/types'
import { DealCard } from '../dashboard/Deal'
import { NumberField } from '../ui/NumberField'
import { InputSection, SelectField, Toggle } from '../ui/controls'
import { ROUTE_HREF } from '../../hooks/useRoute'

type NumKey<S extends keyof Inputs> = {
  [K in keyof Inputs[S]]: Inputs[S][K] extends number ? K : never
}[keyof Inputs[S]]

const GROUND_LEASE_OPTIONS = [
  { value: 'freehold', label: 'Freehold (eigen grond)' },
  { value: 'perpetual-bought-off', label: 'Perpetually bought off' },
  { value: 'bought-off-until', label: 'Bought off until a year' },
  { value: 'annual-canon', label: 'Annual canon' },
] as const

export function DealPage({ calc }: { calc: Calculator }) {
  const { inputs, errors, update, safeInputs } = calc
  const r = calc.deferredResult
  const deal = useMemo(() => evaluateDeal(safeInputs, r, calculateRoi(safeInputs, r)), [safeInputs, r])
  const { property, groundLease, deal: d } = inputs

  const bind = <S extends keyof Inputs>(section: S, key: NumKey<S>) => ({
    value: inputs[section][key] as number,
    error: errors[`${section}.${String(key)}`],
    onChange: (v: number) => update(section, { [key]: v } as unknown as Partial<Inputs[S]>),
  })

  return (
    <>
      <section className="page-head">
        <div className="page-head__inner">
          <div className="eyebrow eyebrow--light">Investment indicator</div>
          <h1>Is this apartment a good deal?</h1>
          <p>
            Twelve factors rated green, yellow or red: price, building, VvE and your finances. Inputs here are shared
            with the <a href={ROUTE_HREF.calculator}>Calculator</a>, so a change on one tab shows on the other.
          </p>
        </div>
      </section>

      <div className="layout layout--page">
        <aside className="layout__inputs" aria-label="Deal check inputs">
          <div className="panel-title">
            <h2>Inputs for the check</h2>
            <span className="muted">Saved automatically</span>
          </div>
          <div className="inputs-panel">
            <InputSection title="Property basics" subtitle="Shared with the Calculator" defaultOpen>
              <NumberField label="Purchase price" info="property.price" labelNl="Koopsom" unit="euro" {...bind('property', 'price')} slider={{ min: 150_000, max: 2_000_000, step: 5_000 }} />
              <div className="grid-2">
                <NumberField label="Living area" info="property.size" unit="m2" {...bind('property', 'sizeM2')} hint={property.sizeM2 > 0 ? `${formatEuro(property.price / property.sizeM2, 0)} per m²` : undefined} />
                <NumberField label="Year built" info="property.yearBuilt" labelNl="Bouwjaar" unit="year" {...bind('property', 'yearBuilt')} />
                <SelectField label="Energy label" info="property.energyLabel" value={property.energyLabel} options={ENERGY_LABEL_OPTIONS} onChange={(v) => update('property', { energyLabel: v })} />
                <NumberField label="WOZ value" info="property.woz" labelNl="WOZ-waarde" unit="euro" {...bind('property', 'wozValue')} />
              </div>
              <NumberField label="VvE contribution per month" info="rc.vve" labelNl="Servicekosten" unit="euro" {...bind('running', 'vvePerMonth')} />
              <SelectField label="Ground lease status" info="gl.status" labelNl="Erfpacht" value={groundLease.status} options={[...GROUND_LEASE_OPTIONS]} onChange={(v) => update('groundLease', { status: v })} />
              {groundLease.status === 'bought-off-until' && (
                <NumberField label="Bought off until (last year)" info="gl.until" unit="year" {...bind('groundLease', 'boughtOffUntilYear')} />
              )}
              {(groundLease.status === 'annual-canon' || groundLease.status === 'bought-off-until') && (
                <NumberField label={groundLease.status === 'annual-canon' ? 'Canon per year' : 'Expected canon per year after buy-off'} info="gl.canon" labelNl="Canon" unit="euro" perYear {...bind('groundLease', 'canonPerYear')} />
              )}
            </InputSection>

            <InputSection title="Building and VvE" subtitle="Foundation, MJOP and reserve fund" defaultOpen>
              <div className="grid-2">
                <NumberField label="Area price per m²" info="deal.areaPrice" unit="euro" {...bind('deal', 'areaPricePerM2')} hint="Average of recent sales nearby." />
                <SelectField label="Foundation" labelNl="Fundering" info="deal.foundation" value={d.foundation} options={FOUNDATION_OPTIONS} onChange={(v) => update('deal', { foundation: v })} />
                <NumberField label="VvE reserve fund" labelNl="Reservefonds" info="deal.reserve" unit="euro" {...bind('deal', 'vveReserve')} hint="Total, from the VvE accounts." />
                <NumberField label="Homes in the VvE" info="deal.reserve" {...bind('deal', 'vveUnits')} hint="Number of apartments." />
              </div>
              <SelectField label="Maintenance plan" labelNl="MJOP" info="deal.mjop" value={d.mjop} options={MJOP_OPTIONS} onChange={(v) => update('deal', { mjop: v })} />
              <Toggle label="VvE is active" info="deal.vveActive" checked={d.vveActive} onChange={(v) => update('deal', { vveActive: v })} />
              <Toggle label="Extra VvE contribution expected" info="deal.specialLevy" checked={d.specialLevyExpected} onChange={(v) => update('deal', { specialLevyExpected: v })} />
            </InputSection>

            <InputSection title="Your finances" subtitle="Affordability and break-even, shared with the Calculator" defaultOpen>
              <div className="grid-2">
                <NumberField label="Own contribution" info="mortgage.downPayment" labelNl="Eigen inbreng" unit="euro" {...bind('mortgage', 'downPayment')} />
                <NumberField label="Taxable income" info="buyer.income" labelNl="Box 1-inkomen" unit="euro" {...bind('buyer', 'taxableIncome')} />
                <NumberField label="Comparable rent" info="roi.rent" labelNl="Huur" unit="euro" {...bind('roi', 'rentPerMonth')} hint="Per month." />
                <NumberField label="Value growth" info="property.appreciation" unit="percent" decimals={1} {...bind('property', 'appreciationPct')} hint="Per year." />
              </div>
            </InputSection>
          </div>
        </aside>

        <div className="layout__dashboard">
          <DealCard deal={deal} />
        </div>
      </div>
    </>
  )
}
