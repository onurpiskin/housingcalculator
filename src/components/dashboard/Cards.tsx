import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { useState } from 'react'
import type { CalculationResult, RunningCategory } from '../../lib/types'
import { formatEuro, formatPercent, formatTaxAdjustment } from '../../lib/format'
import { Card, Pill, Segmented, Term } from '../ui/controls'
import { InfoTip } from '../ui/InfoTip'
import { CATEGORY_INFO, ONE_TIME_INFO, RUNNING_INFO } from '../../lib/explanations'
import { COLORS } from './colors'


export function UpfrontCard({ result: r }: { result: CalculationResult }) {
  const own = r.downPayment
  const costs = r.oneTimeTotal
  const total = own + costs || 1
  const regimeTone = r.transferTax.regime === 'starter' ? 'green' : r.transferTax.regime === 'other' ? 'amber' : 'navy'

  return (
    <Card eyebrow="Initial investment" title="Cash you need to buy" subtitle="Own contribution toward the price is shown separately from purchase costs, which can't be financed.">
      <div className="stat-row">
        <div className="stat">
          <div className="stat__label"><Term info="property.price">Purchase price</Term></div>
          <div className="stat__value">{formatEuro(r.price)}</div>
        </div>
        <div className="stat">
          <div className="stat__label"><Term info="mortgage.amount">Mortgage</Term></div>
          <div className="stat__value">{formatEuro(r.mortgage)}</div>
        </div>
        <div className="stat">
          <div className="stat__label"><Term info="mortgage.downPayment">Own contribution</Term></div>
          <div className="stat__value">{formatEuro(own)}</div>
          <div className="stat__sub">{formatPercent(r.downPaymentPct, 1)} of price</div>
        </div>
        <div className="stat stat--accent">
          <div className="stat__label"><Term info="kpi.cash">Total cash required</Term></div>
          <div className="stat__value">{formatEuro(r.totalCashRequired)}</div>
        </div>
      </div>

      <div className="stack-bar" role="img" aria-label={`Own contribution ${formatEuro(own, 0)}, purchase costs ${formatEuro(costs, 0)}`}>
        <div className="stack-bar__seg" style={{ width: `${(own / total) * 100}%`, background: COLORS.navy }} />
        <div className="stack-bar__seg" style={{ width: `${(costs / total) * 100}%`, background: COLORS.green }} />
      </div>
      <div className="legend">
        <span><i style={{ background: COLORS.navy }} /> Own contribution {formatEuro(own, 0)}</span>
        <span><i style={{ background: COLORS.green }} /> Purchase costs {formatEuro(costs, 0)} ({formatPercent(costs / (r.price || 1), 1)} of price)</span>
      </div>

      <div className="callout">
        <Pill tone={regimeTone}>Transfer tax {formatPercent(r.transferTax.rate, 1)}</Pill>
        <InfoTip k="ot.transferTax" />
        <span>{r.transferTax.explanation}</span>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th>One-time cost</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {r.oneTimeItems.map((i) => (
            <tr key={i.key} className={i.amount === 0 ? 'is-zero' : ''}>
              <td>
                <Term info={ONE_TIME_INFO[i.key]}>{i.label}</Term>
                {i.labelNl && <span className="nl">{i.labelNl}</span>}
              </td>
              <td className="num">{formatEuro(i.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td><Term info="ot.total">Total purchase costs</Term></td>
            <td className="num">{formatEuro(r.oneTimeTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  )
}

const CATEGORY_META: Record<RunningCategory | 'mortgage', { label: string; color: string }> = {
  mortgage: { label: 'Net mortgage', color: COLORS.navy },
  vve: { label: 'VvE', color: COLORS.green },
  municipal: { label: 'Municipal taxes', color: COLORS.sky },
  waterBoard: { label: 'Water board', color: COLORS.teal },
  insurance: { label: 'Insurance', color: COLORS.violet },
  maintenance: { label: 'Maintenance', color: COLORS.amber },
  utilities: { label: 'Utilities', color: COLORS.green2 },
  groundLease: { label: 'Ground lease', color: COLORS.rose },
  other: { label: 'Internet and other', color: COLORS.slate },
}

export function MonthlyCard({ result: r }: { result: CalculationResult }) {
  const [period, setPeriod] = useState<'month' | 'year'>('month')
  const f = period === 'month' ? 1 : 12
  const y1 = r.years[0]
  const mortgage = period === 'month' ? r.firstMonth.net : y1.netPayment
  const total = mortgage + r.runningMonthlyTotal * f

  const byCategory = new Map<string, number>()
  byCategory.set('mortgage', mortgage)
  for (const i of r.runningItems) byCategory.set(i.category, (byCategory.get(i.category) ?? 0) + i.monthly * f)
  const data = [...byCategory.entries()]
    .filter(([, v]) => v > 0.005)
    .map(([k, v]) => ({ key: k, name: CATEGORY_META[k as keyof typeof CATEGORY_META].label, value: v, color: CATEGORY_META[k as keyof typeof CATEGORY_META].color }))

  return (
    <Card
      id="monthly-costs"
      eyebrow="Monthly costs"
      title="What owning it costs"
      subtitle="Compare month 1 with the full first year. Yearly bills are spread over 12 months in the monthly view."
      actions={
        <Segmented
          size="sm"
          label="Show amounts per"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: 'Monthly' },
            { value: 'year', label: 'Annual' },
          ]}
        />
      }
    >
      <div className="monthly">
        <div className="donut">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="94%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
                {data.map((d) => (
                  <Cell key={d.key} fill={d.color} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => formatEuro(Number(v))} />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut__center">
            <div className="donut__label">After estimated mortgage tax effect per {period}</div>
            <div className="donut__value">{formatEuro(total, 0)}</div>
          </div>
        </div>
        <ul className="legend legend--list">
          {data.map((d) => (
            <li key={d.key}>
              <i style={{ background: d.color }} />
              <span><Term info={CATEGORY_INFO[d.key]}>{d.name}</Term></span>
              <span className="num">{formatEuro(d.value, 0)}</span>
              <span className="muted num">{formatPercent(d.value / (total || 1), 0)}</span>
            </li>
          ))}
        </ul>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th>Mortgage</th>
            <th className="num">Month 1</th>
            <th className="num">Year 1</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><Term info="m.interest">Interest</Term></td><td className="num">{formatEuro(r.firstMonth.interest)}</td><td className="num">{formatEuro(y1.interest)}</td></tr>
          <tr><td><Term info="m.principal">Principal repayment</Term></td><td className="num">{formatEuro(r.firstMonth.principal)}</td><td className="num">{formatEuro(y1.principal)}</td></tr>
          <tr className="row-strong"><td><Term info="m.gross">Gross mortgage payment</Term></td><td className="num">{formatEuro(r.firstMonth.gross)}</td><td className="num">{formatEuro(y1.payment)}</td></tr>
          <tr><td><Term info="m.taxBenefit">Estimated tax adjustment</Term></td><td className="num">{formatTaxAdjustment(r.firstMonth.taxBenefit)}</td><td className="num">{formatTaxAdjustment(y1.taxBenefit)}</td></tr>
          <tr className="row-strong"><td><Term info="m.net">Net mortgage payment</Term></td><td className="num">{formatEuro(r.firstMonth.net)}</td><td className="num">{formatEuro(y1.netPayment)}</td></tr>
        </tbody>
        <thead>
          <tr>
            <th>Running costs</th>
            <th className="num">Per month</th>
            <th className="num">Per year</th>
          </tr>
        </thead>
        <tbody>
          {r.runningItems.map((i) => (
            <tr key={i.key} className={i.monthly === 0 ? 'is-zero' : ''}>
              <td>
                <Term info={RUNNING_INFO[i.key]}>{i.label}</Term>
                {i.labelNl && <span className="nl">{i.labelNl}</span>}
              </td>
              <td className="num">{formatEuro(i.monthly)}</td>
              <td className="num">{formatEuro(i.annual)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td><Term info="kpi.totalMonthly">Total cost of ownership</Term></td>
            <td className="num">{formatEuro(r.totalMonthly)}</td>
            <td className="num">{formatEuro(y1.netPayment + r.runningMonthlyTotal * 12)}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  )
}

export function TaxCard({ result: r, maxRate }: { result: CalculationResult; maxRate: number }) {
  const t = r.tax
  const net = t.deductibleInterestYear1 + t.deductibleCostsYear1 - t.forfaitYear1
  return (
    <Card
      eyebrow="Hypotheekrenteaftrek"
      title="Mortgage tax benefit"
      subtitle="An estimate of how much income tax you save in year 1. It is not a guaranteed refund."
      actions={
        <span className="term">
          {t.eligible ? <Pill tone="green">Eligible</Pill> : <Pill tone="amber">Not eligible</Pill>}
          <InfoTip k="tax.eligibility" />
        </span>
      }
    >
      <div className="stat-row">
        <div className="stat stat--positive">
          <div className="stat__label"><Term info="tax.annual">Est. tax benefit per year</Term></div>
          <div className="stat__value">{formatEuro(t.annualBenefitYear1)}</div>
        </div>
        <div className="stat stat--positive">
          <div className="stat__label"><Term info="tax.monthly">Est. tax benefit per month</Term></div>
          <div className="stat__value">{formatEuro(t.monthlyBenefitYear1)}</div>
        </div>
        <div className="stat">
          <div className="stat__label"><Term info="m.gross">Gross payment per month</Term></div>
          <div className="stat__value">{formatEuro(r.firstMonth.gross)}</div>
        </div>
        <div className="stat stat--accent">
          <div className="stat__label"><Term info="m.net">Net payment per month</Term></div>
          <div className="stat__value">{formatEuro(r.firstMonth.net)}</div>
        </div>
      </div>

      <table className="table table--compact">
        <tbody>
          <tr><td><Term info="tax.deductibleInterest">Deductible interest, year 1</Term></td><td className="num">{formatEuro(t.deductibleInterestYear1)}</td></tr>
          {t.deductibleCostsYear1 > 0 && <tr><td><Term info="tax.canon">Deductible ground lease canon</Term></td><td className="num">{formatEuro(t.deductibleCostsYear1)}</td></tr>}
          <tr><td><Term info="tax.forfait">Eigenwoningforfait (added to income)</Term></td><td className="num">− {formatEuro(t.forfaitYear1)}</td></tr>
          <tr className="row-strong"><td><Term info="tax.netDeduction">Net deduction</Term></td><td className="num">{formatEuro(net)}</td></tr>
          <tr><td><Term info="tax.marginalRate">Your marginal rate</Term></td><td className="num">{formatPercent(t.marginalRate)}</td></tr>
          <tr><td><Term info="tax.deductionRate">Deduction rate used (max {formatPercent(maxRate)})</Term></td><td className="num">{formatPercent(t.deductionRate)}</td></tr>
          <tr className="row-positive"><td><Term info="tax.annual">Estimated benefit, year 1</Term></td><td className="num">{formatEuro(t.annualBenefitYear1)}</td></tr>
          <tr><td><Term info="tax.total">Estimated benefit, whole term</Term></td><td className="num">{formatEuro(t.totalBenefit)}</td></tr>
        </tbody>
      </table>

      <div className="rules">
        <h4>How it works</h4>
        <ul>
          <li>Only for your main residence, with a loan repaid at least on an annuity or linear basis.</li>
          <li>Interest is deductible for up to 30 years. The benefit falls as you repay the loan.</li>
          <li>The deduction rate is capped at {formatPercent(maxRate)}. Higher earners still pay the top rate on the forfait.</li>
          <li>Partners can split the deduction. This estimate uses a single taxable income and ignores tax credit effects.</li>
        </ul>
        {t.reasons.map((reason) => (
          <p key={reason} className="note note--warn">{reason}</p>
        ))}
      </div>
    </Card>
  )
}
