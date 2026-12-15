import { useMemo } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Calculator } from '../../hooks/useCalculator'
import type { Inputs } from '../../lib/types'
import { calculate } from '../../lib/calculate'
import { calculateRoi } from '../../lib/roi'
import { calculateForecast } from '../../lib/forecast'
import { formatEuro, formatEuroCompact, formatNumber, formatTaxAdjustment } from '../../lib/format'
import { Card, Pill, Term } from '../ui/controls'
import { NumberField } from '../ui/NumberField'
import { COLORS } from './colors'

const GROWTH_SCENARIOS = [-1, 0, 1, 2, 3, 4]
const euroTooltip = (v: unknown) => formatEuro(Number(v), 0)

type RoiKey = keyof Inputs['roi']

export function RoiCard({ calc }: { calc: Calculator }) {
  const { inputs, errors, update, safeInputs, config } = calc
  const r = calc.result
  const roi = useMemo(() => calculateRoi(safeInputs, r), [safeInputs, r])
  const forecast = calculateForecast(safeInputs, r)

  const sensitivity = useMemo(() => {
    const current = safeInputs.property.appreciationPct
    const values = [...new Set([...GROWTH_SCENARIOS, current])].sort((a, b) => a - b)
    return values.map((g) => {
      const variant = structuredClone(safeInputs)
      variant.property.appreciationPct = g
      const res = calculateRoi(variant, calculate(variant, config))
      return { growth: g, current: g === current, breakEven: res.breakEvenExact, year: res.breakEvenYear, advantage10: res.years[Math.min(9, res.years.length - 1)]?.advantage ?? 0 }
    })
  }, [safeInputs, config])

  const bind = (key: RoiKey) => ({
    value: inputs.roi[key],
    error: errors[`roi.${key}`],
    onChange: (v: number) => update('roi', { [key]: v }),
  })

  const data = [
    { year: 0, Buying: Math.round(roi.start.ownerNetWorth), Renting: Math.round(roi.start.renterNetWorth) },
    ...roi.years.map((y) => ({ year: y.year, Buying: Math.round(y.ownerNetWorth), Renting: Math.round(y.renterNetWorth) })),
  ]
  const be = roi.breakEvenYear
  const beRow = be ? roi.years[be - 1] : undefined
  const y10 = roi.years[Math.min(9, roi.years.length - 1)]
  const last = roi.years.at(-1)
  const u = roi.unrecoverable
  const cash = roi.monthlyCashFlow
  const monthlyGap = cash.owner - cash.renter
  const years = (v: number) => `${formatNumber(v, 1)} ${v === 1 ? 'year' : 'years'}`

  return (
    <Card
      id="roi"
      eyebrow="Return on buying"
      title="When does buying pay off?"
      info="roi.breakEven"
      subtitle="Compares buying with renting a similar home and investing the cash you would otherwise put in."
    >
      <div className="roi-inputs">
        <p className="note">
          Selected horizon: {roi.years.length} years. Includes {formatEuro(forecast.majorWorks, 0)} in major works.
          {' '}<a href="#ownership-forecast">Edit works and extend the horizon up to 50 years</a>.
          {forecast.beyondHorizon.length > 0 && ` Outside this horizon: ${formatEuro(forecast.beyondHorizonTotal, 0)} in ${forecast.beyondHorizon.length} works. These are not included in this break-even.`}
        </p>
        <NumberField label="Comparable rent" info="roi.rent" labelNl="Huur" unit="euro" {...bind('rentPerMonth')} slider={{ min: 500, max: 6_000, step: 50 }} hint="Per month, for a similar home nearby." />
        <div className="grid-2">
          <NumberField label="Rent increase" info="roi.rentIncrease" unit="percent" decimals={1} {...bind('rentIncreasePct')} hint="Per year." />
          <NumberField label="Return on savings" info="roi.investReturn" unit="percent" decimals={1} {...bind('investReturnPct')} hint="Per year, after tax." />
          <NumberField label="Cost inflation" info="roi.costInflation" unit="percent" decimals={1} {...bind('costInflationPct')} hint="VvE, local taxes, maintenance." />
          <NumberField label="Selling costs" info="roi.sellingCost" labelNl="Verkoopkosten" unit="percent" decimals={1} {...bind('sellingCostPct')} hint="Of the sale price." />
        </div>
      </div>

      <div className={`roi-verdict${be ? ' roi-verdict--good' : ' roi-verdict--bad'}`} role="status">
        <div className="roi-verdict__label">Break-even</div>
        <div className="roi-verdict__value">
          {be && roi.breakEvenExact !== null ? `After about ${years(Math.max(roi.breakEvenExact, 0.1))}` : `Not within ${roi.years.length} years`}
        </div>
        <div className="roi-verdict__sub">
          {beRow
            ? `From ${beRow.calendarYear}, buying stays ahead through the selected ${roi.years.length}-year horizon. If you might move sooner, renting is likely cheaper.`
            : 'Buying does not stay ahead through the selected horizon. Check the rent, planned works, value growth and return on savings.'}
        </div>
        {roi.breakEvenExact !== null && (
          <div className="roi-verdict__sub">
            About {Math.max(1, Math.round(roi.breakEvenExact * 12))} months, estimated between annual projection points.
          </div>
        )}
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="roi.monthlyCashFlow">How mortgage interest enters break-even</Term></h3>
        <p className="note">
          The full bank payment is counted in buying cash flow. Interest is a financing cost. Principal is also paid in cash,
          but it lowers the loan balance and increases equity. The interest rate after the fixed period is included too.
          {' '}<a href="#mortgage-schedule">See monthly mortgage repayments</a>.
        </p>
        <div className="table-scroll">
          <table className="table table--compact">
            <thead>
              <tr><th scope="col">Regular cash flow</th><th scope="col" className="num">Year-1 monthly average</th></tr>
            </thead>
            <tbody>
              <tr><td>Mortgage interest</td><td className="num">{formatEuro(cash.grossInterest)}</td></tr>
              <tr><td>Principal repaid (builds equity)</td><td className="num">{formatEuro(cash.principal)}</td></tr>
              <tr><td>Estimated tax adjustment</td><td className="num">{formatTaxAdjustment(cash.taxBenefit)}</td></tr>
              <tr><td>Owner-only running costs and ground lease</td><td className="num">{formatEuro(cash.runningCosts)}</td></tr>
              <tr className="row-strong"><td>Total if buying</td><td className="num">{formatEuro(cash.owner)}</td></tr>
              <tr><td>Comparable rent</td><td className="num">{formatEuro(cash.renter)}</td></tr>
              <tr className="row-strong"><td>Buying minus renting</td><td className="num">{formatEuro(monthlyGap)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">
          Excludes upfront cash, one-off major works and costs you pay either way. Upfront cash and major works
          still count in break-even. A negative tax adjustment reduces the estimated cost; it does not lower your bank debit.
        </p>
      </div>

      <div className="stat-row stat-row--3">
        <div className="stat">
          <div className="stat__label"><Term info="roi.cashBack">Upfront cash back on sale</Term></div>
          <div className="stat__value">{roi.cashBackYear ? `Year ${roi.cashBackYear}` : 'Not reached'}</div>
          <div className="stat__sub">{formatEuro(r.totalCashRequired, 0)} put in</div>
        </div>
        {y10 && (
          <div className={`stat${y10.advantage >= 0 ? ' stat--positive' : ''}`}>
            <div className="stat__label"><Term info="roi.advantage">Advantage after {y10.year} years</Term></div>
            <div className="stat__value">{formatEuro(y10.advantage, 0)}</div>
            <div className="stat__sub">Buying minus renting</div>
          </div>
        )}
        {last && (
          <div className="stat stat--accent">
            <div className="stat__label"><Term info="roi.advantageEnd">Advantage after {last.year} years</Term></div>
            <div className="stat__value">{formatEuro(last.advantage, 0)}</div>
            <div className="stat__sub">{last.year >= safeInputs.mortgage.durationYears ? 'Mortgage fully repaid' : 'Before mortgage payoff'}</div>
          </div>
        )}
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="roi.unrecoverable">Unrecoverable costs, year-1 monthly equivalent</Term></h3>
        <div className="roi-compare">
          {[
            { label: 'Buying', value: u.owner, color: COLORS.green },
            { label: 'Renting', value: u.renter, color: COLORS.navy2 },
          ].map((row) => (
            <div className="roi-compare__row" key={row.label}>
              <span className="roi-compare__label">{row.label}</span>
              <span className="roi-compare__track">
                <span className="roi-compare__bar" style={{ width: `${(row.value / Math.max(u.owner, u.renter, 1)) * 100}%`, background: row.color }} />
              </span>
              <span className="roi-compare__value">{formatEuro(row.value, 0)}</span>
            </div>
          ))}
        </div>
        <p className="note">
          Buying: interest after tax {formatEuro(u.interestAfterTax, 0)}, owner-only costs {formatEuro(u.ownerOnlyCosts, 0)} and lost return on your
          own contribution {formatEuro(u.opportunityCost, 0)}, plus year-1 works {formatEuro(u.majorWorks, 0)} (annual cost ÷ 12,
          not a regular monthly bill). Repayments build equity; works do not.
        </p>
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="roi.chart">Net worth: buying versus renting</Term></h3>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#E6E9F0" vertical={false} />
            <XAxis dataKey="year" tickLine={false} axisLine={false} fontSize={12} minTickGap={24} tickFormatter={(v) => (v === 0 ? 'Buy' : `Yr ${v}`)} />
            <YAxis tickFormatter={formatEuroCompact} tickLine={false} axisLine={false} fontSize={12} width={64} />
            <Tooltip formatter={euroTooltip} labelFormatter={(v) => (v === 0 ? 'At purchase' : `After year ${v}`)} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            {beRow && <ReferenceLine x={beRow.year} stroke={COLORS.amber} strokeDasharray="4 4" label={{ value: 'Break-even', position: 'insideTopLeft', fontSize: 11, fill: COLORS.amber }} />}
            <Line type="monotone" dataKey="Buying" stroke={COLORS.green} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="Renting" stroke={COLORS.navy2} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="roi.sensitivity">What if the value grows faster or slower?</Term></h3>
        <div className="table-scroll">
          <table className="table table--compact">
            <thead>
              <tr>
                <th>Growth per year</th>
                <th className="num">Break-even</th>
                <th className="num">Gain after {Math.min(10, roi.years.length)} yrs</th>
              </tr>
            </thead>
            <tbody>
              {sensitivity.map((s) => (
                <tr key={s.growth} className={s.current ? 'row-strong' : undefined}>
                  <td>
                    {formatNumber(s.growth, 1)}%{s.current && <> <Pill tone="navy">your input</Pill></>}
                  </td>
                  <td className="num">{s.breakEven !== null ? years(Math.max(s.breakEven, 0.1)) : 'Not reached'}</td>
                  <td className={`num${s.advantage10 < 0 ? ' is-negative' : ''}`}>{formatEuro(s.advantage10, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          Estimates only. Utilities, internet and contents insurance are left out because you pay them when renting too. Selling costs are
          deducted every year so the numbers show what you would walk away with. Major works are included only in their chosen
          year, using the existing mid-year investment convention for annual spending differences.
        </p>
      </div>
    </Card>
  )
}
