import type { Calculator } from '../../hooks/useCalculator'
import { formatEuro } from '../../lib/format'
import { NumberField } from '../ui/NumberField'
import { Card } from '../ui/controls'

/** Edits tax rules. Rates are stored as fractions and shown as percentages. */
export function AssumptionsPanel({ calc }: { calc: Calculator }) {
  const { config: c, updateConfig, resetConfig } = calc
  const pct = (value: number, set: (v: number) => void) => ({
    value: value * 100,
    unit: 'percent' as const,
    onChange: (v: number) => Number.isFinite(v) && v >= 0 && v <= 100 && set(v / 100),
  })
  const euro = (value: number, set: (v: number) => void) => ({
    value,
    unit: 'euro' as const,
    onChange: (v: number) => Number.isFinite(v) && v >= 0 && set(v),
  })

  return (
    <Card
      id="assumptions"
      eyebrow="Rules and assumptions"
      title={`Dutch rules ${c.year}`}
      subtitle="Adjust the tax assumptions when the rules change."
      actions={
        <button type="button" className="btn btn--ghost btn--sm" onClick={resetConfig}>
          Restore {c.year} values
        </button>
      }
    >
      <div className="assumptions">
        <fieldset>
          <legend>Transfer tax</legend>
          <NumberField label="Owner-occupied rate" info="cfg.transferOwner" decimals={2} {...pct(c.transferTax.ownerOccupiedRate, (v) => updateConfig((x) => { x.transferTax.ownerOccupiedRate = v }))} />
          <NumberField label="Other homes rate" info="cfg.transferOther" decimals={2} {...pct(c.transferTax.otherRate, (v) => updateConfig((x) => { x.transferTax.otherRate = v }))} />
          <NumberField label="Starter exemption price limit" info="cfg.starterLimit" {...euro(c.transferTax.starterExemptionPriceLimit, (v) => updateConfig((x) => { x.transferTax.starterExemptionPriceLimit = v }))} />
          <NumberField label="Starter: younger than (age)" info="cfg.starterAge" value={c.transferTax.starterMaxAgeExclusive} onChange={(v) => Number.isInteger(v) && v > 18 && updateConfig((x) => { x.transferTax.starterMaxAgeExclusive = v })} />
        </fieldset>
        <fieldset>
          <legend>Income tax and deduction</legend>
          {c.incomeTax.brackets.map((b, i) => (
            <div className="grid-2" key={i}>
              <NumberField
                label={`Bracket ${i + 1} up to`} info="cfg.brackets"
                unit="euro"
                value={b.upTo ?? Number.NaN}
                disabled={b.upTo === null}
                hint={b.upTo === null ? 'No upper limit' : undefined}
                onChange={(v) => Number.isFinite(v) && v > 0 && updateConfig((x) => { x.incomeTax.brackets[i].upTo = v })}
              />
              <NumberField label={`Bracket ${i + 1} rate`} info="cfg.brackets" decimals={2} {...pct(b.rate, (v) => updateConfig((x) => { x.incomeTax.brackets[i].rate = v }))} />
            </div>
          ))}
          <NumberField label="Maximum deduction rate" info="cfg.maxDeduction" decimals={2} {...pct(c.incomeTax.maxDeductionRate, (v) => updateConfig((x) => { x.incomeTax.maxDeductionRate = v }))} />
          <NumberField label="Deduction period (years)" info="cfg.deductionYears" value={c.incomeTax.maxDeductionYears} onChange={(v) => Number.isInteger(v) && v > 0 && updateConfig((x) => { x.incomeTax.maxDeductionYears = v })} />
        </fieldset>
        <fieldset>
          <legend>Eigenwoningforfait</legend>
          <NumberField label="Forfait rate" info="cfg.forfaitRate" decimals={2} {...pct(c.forfait.rate, (v) => updateConfig((x) => { x.forfait.rate = v }))} />
          <NumberField label="Villa tax threshold (WOZ)" info="cfg.villaThreshold" {...euro(c.forfait.upperThreshold, (v) => updateConfig((x) => { x.forfait.upperThreshold = v }))} />
          <NumberField label="Rate above threshold" info="cfg.villaRate" decimals={2} {...pct(c.forfait.rateAboveThreshold, (v) => updateConfig((x) => { x.forfait.rateAboveThreshold = v }))} hint={`Plus a fixed ${formatEuro(c.forfait.baseAboveThreshold, 0)}.`} />
          <NumberField label="Hillen deduction" info="cfg.hillen" decimals={3} {...pct(c.forfait.hillenRate, (v) => updateConfig((x) => { x.forfait.hillenRate = v }))} hint="Applies only when the forfait exceeds your interest." />
        </fieldset>
      </div>
      <p className="note">
        Sources:{' '}
        <a href="https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/overdrachtsbelasting-betalen" target="_blank" rel="noreferrer">overdrachtsbelasting</a>,{' '}
        <a href="https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/hypotheekrenteaftrek" target="_blank" rel="noreferrer">hypotheekrenteaftrek</a>,{' '}
        <a href="https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/eigenwoningforfait" target="_blank" rel="noreferrer">eigenwoningforfait</a>,{' '}
        <a href="https://www.amsterdam.nl/belastingen/" target="_blank" rel="noreferrer">Amsterdam taxes</a>,{' '}
        <a href="https://www.waternet.nl/service-en-contact/belastingen/" target="_blank" rel="noreferrer">AGV water board</a>.
      </p>
    </Card>
  )
}
