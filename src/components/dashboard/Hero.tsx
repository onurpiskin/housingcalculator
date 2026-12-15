import type { Calculator } from '../../hooks/useCalculator'
import { formatEuro, formatPercent, formatTaxAdjustment } from '../../lib/format'
import { InfoTip } from '../ui/InfoTip'

export function Hero({ calc }: { calc: Calculator }) {
  const { result: r } = calc
  const monthlyBeforeTax = r.firstMonth.gross + r.runningMonthlyTotal

  return (
    <section className="hero">
      <div className="hero__inner">
        <div className="hero__intro">
          <div className="eyebrow eyebrow--light">Amsterdam apartment calculator · rules {calc.config.year}</div>
          <h1>What will this apartment really cost you?</h1>
          <p>
            See the cash needed upfront and a clear month-one cost breakdown. Change your assumptions in the calculator below.
          </p>
        </div>

        <section className="hero__summary" aria-label="Estimated month-one housing costs">
          <div className="hero__summary-label">
            Regular monthly outflow before estimated tax effect
            <InfoTip k="hero.monthlyBeforeTax" />
          </div>
          <div className="hero__summary-total">{formatEuro(monthlyBeforeTax)}</div>
          <div className="hero__summary-caption">Month-one mortgage payment plus monthly equivalents of running costs</div>

          <dl className="hero__breakdown">
            <div>
              <dt>Mortgage paid to lender</dt>
              <dd>{formatEuro(r.firstMonth.gross)}</dd>
            </div>
            <div className="hero__breakdown-detail">
              <dt>Interest {formatEuro(r.firstMonth.interest)} + principal {formatEuro(r.firstMonth.principal)}</dt>
              <dd>{formatPercent(r.ltv, 0)} LTV</dd>
            </div>
            <div>
              <dt>Running costs</dt>
              <dd>{formatEuro(r.runningMonthlyTotal)}</dd>
            </div>
            <div className="hero__breakdown-total">
              <dt>Regular costs before tax effect</dt>
              <dd>{formatEuro(monthlyBeforeTax)}</dd>
            </div>
            <div>
              <dt>Estimated monthly tax adjustment</dt>
              <dd>{formatTaxAdjustment(r.firstMonth.taxBenefit)}</dd>
            </div>
            <div className="hero__breakdown-net">
              <dt>After estimated mortgage tax effect</dt>
              <dd>{formatEuro(r.totalMonthly)}</dd>
            </div>
          </dl>

          <p className="hero__summary-note">
            The lender still collects the full mortgage payment. A negative tax adjustment is an estimated benefit, not a guaranteed refund.
            One-off major works are not monthly costs. <a href="#monthly-costs">See the full monthly breakdown</a>.
          </p>

          <div className="hero__upfront">
            <span>Cash needed upfront</span>
            <strong>{formatEuro(r.totalCashRequired, 0)}</strong>
            <span>{formatEuro(r.downPayment, 0)} own contribution + {formatEuro(r.oneTimeTotal, 0)} purchase costs</span>
          </div>
        </section>
      </div>
    </section>
  )
}
