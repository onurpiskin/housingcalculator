import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { CalculationResult, Inputs, TaxConfig } from '../../lib/types'
import { calculate } from '../../lib/calculate'
import { formatEuro, formatEuroCompact, formatNumber, formatPercent } from '../../lib/format'
import { Card, Segmented, Term } from '../ui/controls'
import { NumberField } from '../ui/NumberField'
import { COLORS } from './colors'
import type { InfoKey } from '../../lib/explanations'

const euroTooltip = (v: unknown) => formatEuro(Number(v), 0)

export function LongTermCard({ result: r, durationYears }: { result: CalculationResult; durationYears: number }) {
  const data = r.years.map((y) => ({
    year: y.calendarYear,
    Balance: Math.round(y.endBalance),
    Equity: Math.round(y.equity),
    Interest: Math.round(y.interest),
    Principal: Math.round(y.principal),
    'Tax benefit': Math.round(y.taxBenefit),
  }))
  const last = r.years.at(-1)

  return (
    <Card eyebrow="Long-term overview" title={`Over the full ${durationYears}-year term`} subtitle="Property value uses your growth assumption. Routine running costs are at today's prices; major works use Cost inflation. See the separate ownership forecast for up to 50 years.">
      <div className="stat-row">
        <div className="stat">
          <div className="stat__label"><Term info="lt.interest">Total interest</Term></div>
          <div className="stat__value">{formatEuro(r.totals.interest, 0)}</div>
        </div>
        <div className="stat">
          <div className="stat__label"><Term info="lt.principal">Total principal repaid</Term></div>
          <div className="stat__value">{formatEuro(r.totals.principal, 0)}</div>
        </div>
        <div className="stat stat--positive">
          <div className="stat__label"><Term info="tax.total">Est. tax benefit</Term></div>
          <div className="stat__value">{formatEuro(r.totals.taxBenefit, 0)}</div>
        </div>
        <div className="stat stat--accent">
          <div className="stat__label"><Term info="kpi.totalSpend">Total spend</Term></div>
          <div className="stat__value">{formatEuro(r.totals.totalSpend, 0)}</div>
          <div className="stat__sub">Cash + net payments + running costs + major works</div>
          <div className="stat__sub">Baseline {formatEuro(r.totals.baselineSpend, 0)} + works {formatEuro(r.totals.majorWorks, 0)}</div>
        </div>
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="lt.balanceEquity">Remaining balance and equity</Term></h3>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="gEquity" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS.green} stopOpacity={0.35} />
                <stop offset="100%" stopColor={COLORS.green} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="gBalance" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS.navy} stopOpacity={0.25} />
                <stop offset="100%" stopColor={COLORS.navy} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E6E9F0" vertical={false} />
            <XAxis dataKey="year" tickLine={false} axisLine={false} fontSize={12} minTickGap={24} />
            <YAxis tickFormatter={formatEuroCompact} tickLine={false} axisLine={false} fontSize={12} width={64} />
            <Tooltip formatter={euroTooltip} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Area type="monotone" dataKey="Equity" stroke={COLORS.green} strokeWidth={2} fill="url(#gEquity)" isAnimationActive={false} />
            <Area type="monotone" dataKey="Balance" stroke={COLORS.navy} strokeWidth={2} fill="url(#gBalance)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
        {last && (
          <p className="note">
            After {durationYears} years the estimated value is {formatEuro(last.propertyValue, 0)}, fully owned. Equity
            after 10 years: {formatEuro(r.years[Math.min(9, r.years.length - 1)].equity, 0)}.
          </p>
        )}
      </div>

      <div className="chart-block">
        <h3 className="chart-title"><Term info="lt.split">Where your payments go each year</Term></h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#E6E9F0" vertical={false} />
            <XAxis dataKey="year" tickLine={false} axisLine={false} fontSize={12} minTickGap={24} />
            <YAxis tickFormatter={formatEuroCompact} tickLine={false} axisLine={false} fontSize={12} width={64} />
            <Tooltip formatter={euroTooltip} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Interest" stackId="p" fill={COLORS.navy2} isAnimationActive={false} />
            <Bar dataKey="Principal" stackId="p" fill={COLORS.green} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

type Dimension = 'price' | 'rate' | 'down'

function autoVariants(dim: Dimension, inputs: Inputs): number[] {
  const p = inputs.property.price
  const round = (v: number, step: number) => Math.round(v / step) * step
  let values: number[]
  if (dim === 'price') values = [p - 50_000, p, p + 50_000, p + 100_000]
  else if (dim === 'rate') {
    const r = inputs.mortgage.interestRatePct
    values = [r - 0.5, r, r + 0.5, r + 1].map((v) => Math.round(v * 100) / 100)
  } else values = [inputs.mortgage.downPayment, round(p * 0.1, 1000), round(p * 0.2, 1000), round(p * 0.3, 1000)]
  return [...new Set(values.filter((v) => v >= 0))].sort((a, b) => a - b)
}

function applyVariant(dim: Dimension, inputs: Inputs, value: number): Inputs {
  const next = structuredClone(inputs)
  if (dim === 'price') {
    next.property.price = value
    next.mortgage.downPayment = Math.min(next.mortgage.downPayment, value)
  } else if (dim === 'rate') {
    next.mortgage.interestRatePct = value
    next.mortgage.rateAfterFixedPct = value
  } else next.mortgage.downPayment = Math.min(value, next.property.price)
  return next
}

const isValidVariant = (dim: Dimension, v: number) =>
  Number.isFinite(v) && (dim === 'rate' ? v >= 0 && v <= 15 : dim === 'price' ? v >= 50_000 && v <= 10_000_000 : v >= 0)

export function CompareCard({ inputs, config }: { inputs: Inputs; config: TaxConfig }) {
  const [dim, setDim] = useState<Dimension>('price')
  const [custom, setCustom] = useState<Partial<Record<Dimension, number[]>>>({})
  const values = custom[dim] ?? autoVariants(dim, inputs)
  const current = dim === 'price' ? inputs.property.price : dim === 'rate' ? inputs.mortgage.interestRatePct : inputs.mortgage.downPayment

  const results = useMemo(
    () => values.map((v) => (isValidVariant(dim, v) ? calculate(applyVariant(dim, inputs, v), config) : null)),
    [values, dim, inputs, config],
  )
  const base = calculate(inputs, config)

  const metrics: { label: string; info: InfoKey; get: (r: CalculationResult) => number; lowerIsBetter: boolean }[] = [
    { label: 'Mortgage', info: 'mortgage.amount', get: (r) => r.mortgage, lowerIsBetter: true },
    { label: 'Cash needed upfront', info: 'kpi.cash', get: (r) => r.totalCashRequired, lowerIsBetter: true },
    { label: 'Gross mortgage / month', info: 'm.gross', get: (r) => r.firstMonth.gross, lowerIsBetter: true },
    { label: 'Net mortgage / month', info: 'm.net', get: (r) => r.firstMonth.net, lowerIsBetter: true },
    { label: 'Total monthly cost', info: 'kpi.totalMonthly', get: (r) => r.totalMonthly, lowerIsBetter: true },
    { label: 'Total interest', info: 'lt.interest', get: (r) => r.totals.interest, lowerIsBetter: true },
    { label: 'Total spend over term', info: 'kpi.totalSpend', get: (r) => r.totals.totalSpend, lowerIsBetter: true },
  ]

  const setValue = (idx: number, v: number) => {
    const next = [...values]
    next[idx] = v
    setCustom({ ...custom, [dim]: next })
  }

  return (
    <Card
      eyebrow="Compare scenarios"
      info="cmp.howto"
      title="What if the numbers change?"
      subtitle="Edit any column. Other inputs stay the same. Differences are against your current calculation."
      actions={
        <Segmented
          size="sm"
          label="Compare by"
          value={dim}
          onChange={setDim}
          options={[
            { value: 'price', label: 'Price' },
            { value: 'rate', label: 'Interest rate' },
            { value: 'down', label: 'Own contribution' },
          ]}
        />
      }
    >
      <div className="table-scroll">
        <table className="table table--compare">
          <thead>
            <tr>
              <th />
              {values.map((v, i) => (
                <th key={i} className={v === current ? 'is-current' : ''}>
                  <NumberField
                    label={v === current ? 'Current' : `Scenario ${i + 1}`}
                    unit={dim === 'rate' ? 'percent' : 'euro'}
                    decimals={dim === 'rate' ? 2 : 0}
                    value={v}
                    error={isValidVariant(dim, v) ? undefined : 'Invalid'}
                    onChange={(n) => setValue(i, n)}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map((m) => (
              <tr key={m.label}>
                <td><Term info={m.info}>{m.label}</Term></td>
                {results.map((res, i) => {
                  if (!res) return <td key={i} className="num muted">–</td>
                  const val = m.get(res)
                  const diff = val - m.get(base)
                  const tone = Math.abs(diff) < 0.5 ? '' : (diff < 0) === m.lowerIsBetter ? 'pos' : 'neg'
                  return (
                    <td key={i} className={`num${values[i] === current ? ' is-current' : ''}`}>
                      <div>{formatEuro(val, 0)}</div>
                      {tone && (
                        <div className={`delta delta--${tone}`}>
                          {diff > 0 ? '+' : '−'}
                          {formatEuro(Math.abs(diff), 0)}
                        </div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {custom[dim] && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCustom({ ...custom, [dim]: undefined })}>
          Reset scenarios
        </button>
      )}
    </Card>
  )
}

export function AmortizationCard({ result: r, fixedPeriodYears }: { result: CalculationResult; fixedPeriodYears: number }) {
  const [view, setView] = useState<'year' | 'month'>('month')
  const afterFixed = fixedPeriodYears > 0 ? r.schedule[fixedPeriodYears * 12] : undefined
  return (
    <Card
      id="mortgage-schedule"
      eyebrow="Amortization schedule"
      title="Mortgage repayments"
      subtitle="See how much goes to the bank, how much pays down the loan, and the estimated cost after tax."
      actions={
        <Segmented
          size="sm"
          label="Schedule view"
          value={view}
          onChange={setView}
          options={[
            { value: 'year', label: 'Yearly' },
            { value: 'month', label: 'Monthly' },
          ]}
        />
      }
    >
      {r.schedule.length > 0 ? (
        <div className="stat-row stat-row--3">
          <div className="stat">
            <div className="stat__label">First bank payment</div>
            <div className="stat__value">{formatEuro(r.firstMonth.gross)}</div>
            <div className="stat__sub">{formatEuro(r.firstMonth.principal)} principal + {formatEuro(r.firstMonth.interest)} interest</div>
          </div>
          <div className="stat">
            <div className="stat__label">Estimated net in month 1</div>
            <div className="stat__value">{formatEuro(r.firstMonth.net)}</div>
            <div className="stat__sub">After the estimated tax effect, not the bank debit</div>
          </div>
          {afterFixed && (
            <div className="stat">
              <div className="stat__label">First payment after fixed rate</div>
              <div className="stat__value">{formatEuro(afterFixed.payment)}</div>
              <div className="stat__sub">Month {afterFixed.month} at your assumed {formatPercent(afterFixed.rate)} rate</div>
            </div>
          )}
        </div>
      ) : <p className="note">No mortgage payments in this scenario.</p>}
      {view === 'month' && r.schedule.length > 0 && (
        <p className="note">The tax column spreads each year&apos;s estimated tax effect over 12 months. A negative benefit means additional tax.</p>
      )}
      {(view === 'year' || r.schedule.length > 0) && <div className="table-scroll table-scroll--tall">
        {view === 'year' ? (
          <table className="table table--schedule">
            <thead>
              <tr>
                <th>Year</th>
                <th className="num"><Term info="sch.payment">Payment</Term></th>
                <th className="num"><Term info="sch.interest">Interest</Term></th>
                <th className="num"><Term info="sch.principal">Principal</Term></th>
                <th className="num"><Term info="sch.taxBenefit">Tax benefit</Term></th>
                <th className="num"><Term info="sch.netPayment">Net payment</Term></th>
                <th className="num"><Term info="sch.balance">Balance</Term></th>
                <th className="num"><Term info="sch.equity">Equity</Term></th>
              </tr>
            </thead>
            <tbody>
              {r.years.map((y) => (
                <tr key={y.year}>
                  <td>{y.calendarYear}</td>
                  <td className="num">{formatEuro(y.payment, 0)}</td>
                  <td className="num">{formatEuro(y.interest, 0)}</td>
                  <td className="num">{formatEuro(y.principal, 0)}</td>
                  <td className="num">{formatEuro(y.taxBenefit, 0)}</td>
                  <td className="num">{formatEuro(y.netPayment, 0)}</td>
                  <td className="num">{formatEuro(y.endBalance, 0)}</td>
                  <td className="num">{formatEuro(y.equity, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="table table--schedule">
            <thead>
              <tr>
                <th>Month</th>
                <th className="num"><Term info="sch.rate">Rate</Term></th>
                <th className="num"><Term info="sch.payment">Payment</Term></th>
                <th className="num"><Term info="sch.interest">Interest</Term></th>
                <th className="num"><Term info="sch.principal">Principal</Term></th>
                <th className="num"><Term info="sch.taxBenefit">Est. tax benefit</Term></th>
                <th className="num"><Term info="sch.netPayment">Est. net payment</Term></th>
                <th className="num"><Term info="sch.balance">Balance</Term></th>
              </tr>
            </thead>
            <tbody>
              {r.schedule.map((m) => {
                const benefit = r.years[m.year - 1].taxBenefit / 12
                return (
                  <tr key={m.month} className={m.month === afterFixed?.month ? 'row-strong' : undefined}>
                    <td>
                      {formatNumber(m.month)} <span className="muted">· yr {m.year}</span>
                    </td>
                    <td className="num">{formatPercent(m.rate)}</td>
                    <td className="num">{formatEuro(m.payment)}</td>
                    <td className="num">{formatEuro(m.interest)}</td>
                    <td className="num">{formatEuro(m.principal)}</td>
                    <td className="num">{formatEuro(benefit)}</td>
                    <td className="num">{formatEuro(m.payment - benefit)}</td>
                    <td className="num">{formatEuro(m.balance)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>}
    </Card>
  )
}
