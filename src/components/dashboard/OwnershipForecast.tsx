import type { Calculator } from '../../hooks/useCalculator'
import type { MajorWork } from '../../lib/types'
import { calculateForecast, WORK_OPTIONS } from '../../lib/forecast'
import { formatEuro, formatNumber } from '../../lib/format'
import { Card, SelectField, Term } from '../ui/controls'
import { NumberField } from '../ui/NumberField'

export function OwnershipForecast({ calc }: { calc: Calculator }) {
  const { inputs, safeInputs, result, errors, update } = calc
  const forecast = calculateForecast(safeInputs, result)
  const items = inputs.forecast.items
  const edit = (index: number, patch: Partial<MajorWork>) =>
    update('forecast', { items: items.map((item, n) => n === index ? { ...item, ...patch } : item) })

  return (
    <Card
      id="ownership-forecast"
      eyebrow="Long-term planning"
      title="Ownership forecast and major works"
      info="forecast.works"
      subtitle="Scenario estimates, not guaranteed bills or an appraisal. No works are estimated automatically."
    >
      <SelectField
        label="Ownership and buy-versus-rent horizon"
        info="forecast.horizon"
        value={String(inputs.forecast.horizonYears)}
        onChange={(value) => update('forecast', { horizonYears: Number(value) })}
        options={[
          { value: '0', label: `Follow mortgage term (${safeInputs.mortgage.durationYears} years)` },
          ...Array.from({ length: 50 }, (_, n) => ({ value: String(n + 1), label: `${n + 1} years` })),
        ]}
        hint="Choose 20–50 years to plan beyond the mortgage. Mortgage cards and amortization keep their original term."
      />
      <p className="note">
        Use VvE/MJOP or specialist estimates. Enter only your incremental share in today&apos;s euros,
        after VvE funding, owner contributions or any budget already counted here. For foundation work,
        enter your allocation, not the whole-building bill. Do not enter a future-euro quote without first converting it to today&apos;s euros.
      </p>
      {items.length === 0 && <p className="note">No major works entered. This does not mean no work will be needed.</p>}
      {items.map((item, index) => (
        <fieldset className="major-work" key={item.id}>
          <legend>Work {index + 1}</legend>
          <div className="grid-2">
            <SelectField label="Work type" value={item.kind} options={WORK_OPTIONS} onChange={(kind) => edit(index, { kind })} />
            <div className="field">
              <label className="field__label" htmlFor={`work-name-${item.id}`}>Name / note (optional)</label>
              <div className="field__control">
                <input id={`work-name-${item.id}`} className="field__input" value={item.name} maxLength={200} onChange={(event) => edit(index, { name: event.target.value })} />
              </div>
            </div>
            <NumberField
              label="Ownership year" info="forecast.timing" value={item.year} unit="years"
              onChange={(year) => edit(index, { year })}
              error={errors[`forecast.items.${index}.year`]}
              hint={`1–50. Projected calendar year: ${forecast.works[index]?.calendarYear}.`}
            />
            <NumberField
              label="Incremental owner share today" info="forecast.works" value={item.ownerShare} unit="euro"
              onChange={(ownerShare) => edit(index, { ownerShare })}
              error={errors[`forecast.items.${index}.ownerShare`]}
              hint={`Projected payment: ${formatEuro(forecast.works[index]?.projectedCost ?? 0, 0)} in year ${forecast.works[index]?.year}.`}
            />
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => update('forecast', { items: items.filter((_, n) => n !== index) })}>
            Remove work {index + 1}
          </button>
        </fieldset>
      ))}
      <button type="button" className="btn btn--ghost btn--sm" onClick={() => update('forecast', {
        items: [...items, { id: crypto.randomUUID(), kind: 'repair', name: '', year: 1, ownerShare: 0 }],
      })}>
        Add major work
      </button>
      <p className="note">
        Today&apos;s shares grow by {formatNumber(safeInputs.roi.costInflationPct, 1)}% per year
        using Cost inflation below: amount × (1 + inflation)^(ownership year − 1). Year 1 is uninflated.
        Each cost is paid once in its chosen year. Works do not add equity, appreciation, tax deductions,
        or a monthly mortgage or maintenance charge.
      </p>
      {forecast.beyondHorizon.length > 0 && (
        <div className="alert alert--warn" role="status">
          <strong>Outside the selected {forecast.horizon}-year horizon: {formatEuro(forecast.beyondHorizonTotal, 0)}</strong>
          <ul>
            {forecast.beyondHorizon.map((item, index) => (
              <li key={index}>
                {item.name || WORK_OPTIONS.find((option) => option.value === item.kind)?.label}: year {item.year} ({item.calendarYear}), {formatEuro(item.projectedCost, 0)}
              </li>
            ))}
          </ul>
          Extend the horizon to include these payments in spend and buy-versus-rent.
        </div>
      )}
      <div className="stat-row stat-row--3">
        <div className="stat">
          <div className="stat__label"><Term info="forecast.spend">Baseline spend, {forecast.horizon} years</Term></div>
          <div className="stat__value">{formatEuro(forecast.baselineSpend, 0)}</div>
          <div className="stat__sub">Includes upfront cash, excludes major works</div>
        </div>
        <div className="stat">
          <div className="stat__label">Major works within horizon</div>
          <div className="stat__value">{formatEuro(forecast.majorWorks, 0)}</div>
          <div className="stat__sub">Inflated incremental owner shares</div>
        </div>
        <div className="stat stat--accent">
          <div className="stat__label"><Term info="forecast.spend">Spend including major works</Term></div>
          <div className="stat__value">{formatEuro(forecast.totalSpend, 0)}</div>
          <div className="stat__sub">Not reduced by the home&apos;s resale value</div>
        </div>
      </div>
      <p className="note">
        Owner-only running costs rise with Cost inflation, as in buy-versus-rent. Shared living costs stay at today&apos;s prices;
        canon follows your ground-lease settings without inflation. After year {safeInputs.mortgage.durationYears},
        mortgage payments and mortgage interest deductions are zero. The existing forfait/Hillen and deductible canon
        assumptions still apply, with current rules held constant, not predicted future tax law.
        A negative tax benefit means additional tax.
      </p>
      <div className="table-scroll table-scroll--tall">
        <table className="table table--compact">
          <caption>Year-by-year ownership cash flow, including upfront cash in cumulative spend</caption>
          <thead>
            <tr>
              <th>Ownership year (calendar)</th>
              <th className="num">Mortgage</th>
              <th className="num">Tax benefit</th>
              <th className="num">Running + canon</th>
              <th className="num">Baseline annual</th>
              <th className="num">Major works</th>
              <th className="num">Annual incl. works</th>
              <th className="num">Cumulative baseline</th>
              <th className="num">Cumulative incl. works</th>
            </tr>
          </thead>
          <tbody>
            {forecast.years.map((year) => (
              <tr key={year.year} className={year.majorWorks > 0 ? 'row-strong' : undefined}>
                <td>{year.year} ({year.calendarYear})</td>
                {[year.payment, year.taxBenefit, year.runningCosts, year.baselineSpend, year.majorWorks, year.totalSpend, year.cumulativeBaseline, year.cumulativeSpend].map((value, index) => (
                  <td className="num" key={index}>{formatEuro(value, 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
