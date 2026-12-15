import type { Calculator } from '../../hooks/useCalculator'
import { coBuyingRows, CO_BUYING_NOTE } from '../../lib/coBuying'
import { formatEuro, formatPercent } from '../../lib/format'
import { Card, Toggle } from '../ui/controls'
import { NumberField } from '../ui/NumberField'

const shares = [
  { key: 'upfrontSharePct', label: "Buyer A's upfront cash share" },
  { key: 'monthlySharePct', label: "Buyer A's monthly cost share" },
  { key: 'equitySharePct', label: "Buyer A's equity share" },
] as const

export function CoBuyingCard({ calc }: { calc: Calculator }) {
  const { inputs, safeInputs, errors, result, update } = calc
  const coBuying = safeInputs.coBuying
  return (
    <Card title="Buying together" subtitle="See what each buyer pays and how you plan to split equity.">
      <Toggle label="Split between two buyers" checked={coBuying.enabled} onChange={(enabled) => update('coBuying', { enabled })} />
      {coBuying.enabled && (
        <>
          <div className="grid-2">
            {shares.map(({ key, label }) => (
              <NumberField
                key={key}
                label={label}
                unit="percent"
                decimals={2}
                value={inputs.coBuying[key]}
                error={errors[`coBuying.${key}`]}
                onChange={(value) => update('coBuying', { [key]: value })}
                hint={`Buyer B: ${formatPercent((100 - coBuying[key]) / 100, 2)}`}
              />
            ))}
          </div>
          <div className="table-scroll">
            <table className="table table--compact">
              <thead><tr><th scope="col">Budget split</th><th scope="col" className="num">Buyer A</th><th scope="col" className="num">Buyer B</th></tr></thead>
              <tbody>
                {coBuyingRows(coBuying, result).map(({ label, buyerA, buyerB }) => (
                  <tr key={label}><th scope="row">{label}</th><td className="num">{formatEuro(buyerA)}</td><td className="num">{formatEuro(buyerB)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">{CO_BUYING_NOTE}</p>
        </>
      )}
    </Card>
  )
}
