import type { Calculator } from '../../hooks/useCalculator'
import { formatEuro, formatPercent } from '../../lib/format'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/controls'
import { CITY_OPTIONS } from '../../lib/config'
import { InfoTip } from '../ui/InfoTip'
import type { DealResult } from '../../lib/deal'
import { TrafficLight } from './Deal'

export function Hero({ calc, deal }: { calc: Calculator; deal: DealResult }) {
  const { inputs, result: r, errors, update, setCity } = calc
  const price = inputs.property.price

  const kpis = [
    {
      label: 'Cash needed upfront',
      info: 'kpi.cash' as const,
      value: formatEuro(r.totalCashRequired, 0),
      sub: `${formatEuro(r.downPayment, 0)} own contribution + ${formatEuro(r.oneTimeTotal, 0)} costs`,
    },
    {
      label: 'Mortgage',
      info: 'kpi.mortgage' as const,
      value: formatEuro(r.mortgage, 0),
      sub: `${formatPercent(r.ltv, 0)} loan-to-value · indicative max ${formatEuro(Math.min(r.affordability.maxByIncome, r.affordability.maxByValue), 0)}`,
    },
    {
      label: 'Net mortgage per month',
      info: 'kpi.netMonthly' as const,
      value: formatEuro(r.firstMonth.net, 0),
      sub: `${formatEuro(r.firstMonth.gross, 0)} gross − ${formatEuro(r.firstMonth.taxBenefit, 0)} est. tax benefit`,
    },
    {
      label: 'Total monthly cost',
      info: 'kpi.totalMonthly' as const,
      value: formatEuro(r.totalMonthly, 0),
      sub: `Including ${formatEuro(r.runningMonthlyTotal, 0)} running costs`,
      accent: true,
    },
  ]

  return (
    <section className="hero">
      <div className="hero__inner">
        <div className="hero__intro">
          <div className="eyebrow eyebrow--light">Amsterdam apartment calculator · rules {calc.config.year}</div>
          <h1>What will this apartment really cost you?</h1>
          <p>
            Enter a price and see the cash you need, your gross and net mortgage payment, the estimated tax benefit and
            the full monthly cost of owning the home.
          </p>
          <a className={`deal-badge deal-badge--${deal.rating}`} href="#deal">
            <TrafficLight rating={deal.rating} size="sm" />
            <span>
              Deal check <strong>{deal.score}/100</strong> · {deal.verdict}
            </span>
          </a>
          <div className="hero__controls">
            <NumberField
              label="Purchase price" info="property.price"
              unit="euro"
              value={price}
              error={errors['property.price']}
              onChange={(v) => update('property', { price: v })}
              slider={{ min: 150_000, max: 2_000_000, step: 5_000 }}
            />
            <NumberField
              label="Own contribution" info="mortgage.downPayment"
              unit="euro"
              value={inputs.mortgage.downPayment}
              error={errors['mortgage.downPayment']}
              onChange={(v) => update('mortgage', { downPayment: v })}
              slider={{ min: 0, max: Math.max(Math.min(price, 2_000_000), 1), step: 1_000 }}
            />
            <NumberField
              label="Interest rate" info="mortgage.rate"
              unit="percent"
              decimals={2}
              value={inputs.mortgage.interestRatePct}
              error={errors['mortgage.interestRatePct']}
              onChange={(v) => update('mortgage', { interestRatePct: v })}
              slider={{ min: 1, max: 7, step: 0.05 }}
            />
            <SelectField label="Location" info="property.city" value={inputs.property.city} options={CITY_OPTIONS} onChange={setCity} />
          </div>
        </div>
        <div className="hero__kpis" aria-live="polite">
          {kpis.map((k) => (
            <div key={k.label} className={`kpi${k.accent ? ' kpi--accent' : ''}`}>
              <div className="kpi__label">
                {k.label}
                <InfoTip k={k.info} />
              </div>
              <div className="kpi__value">{k.value}</div>
              <div className="kpi__sub">{k.sub}</div>
            </div>
          ))}
          <div className="kpi kpi--wide">
            <div className="kpi__label">
              Total spend over {inputs.mortgage.durationYears} years
              <InfoTip k="kpi.totalSpend" />
            </div>
            <div className="kpi__value">{formatEuro(r.totals.totalSpend, 0)}</div>
            <div className="kpi__sub">
              Upfront cash, net mortgage payments ({formatEuro(r.totals.interest, 0)} interest) and running costs at
              today&apos;s prices
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
