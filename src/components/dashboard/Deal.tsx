import type { DealResult, Rating } from '../../lib/deal'
import { DEAL_GROUPS } from '../../lib/deal'
import type { InfoKey } from '../../lib/explanations'
import { Card } from '../ui/controls'
import { InfoTip } from '../ui/InfoTip'

const RATING_LABEL: Record<Rating, string> = { green: 'Good', yellow: 'Check', red: 'Risk', unknown: 'Not rated' }

export function TrafficLight({ rating, size = 'md' }: { rating: Exclude<Rating, 'unknown'>; size?: 'sm' | 'md' }) {
  return (
    <span className={`traffic traffic--${size}`} role="img" aria-label={`Rating: ${rating}`}>
      {(['red', 'yellow', 'green'] as const).map((c) => (
        <span key={c} className={`traffic__lamp traffic__lamp--${c}${c === rating ? ' is-on' : ''}`} />
      ))}
    </span>
  )
}

export function DealCard({ deal }: { deal: DealResult }) {
  return (
    <Card
      id="deal"
      eyebrow="Result"
      title="Deal check"
      info="deal.overall"
      subtitle="How good is this deal? Each factor is rated green, yellow or red from your inputs."
      className="deal-card"
    >
      <div className={`deal-verdict deal-verdict--${deal.rating}`} role="status">
        <TrafficLight rating={deal.rating} />
        <div>
          <div className="deal-verdict__score">
            {deal.score}
            <span>/100</span>
          </div>
          <div className="deal-verdict__text">{deal.verdict}</div>
          <div className="deal-verdict__counts">
            <span className="dot dot--green" /> {deal.counts.green} good
            <span className="dot dot--yellow" /> {deal.counts.yellow} to check
            <span className="dot dot--red" /> {deal.counts.red} risk
            {deal.counts.unknown > 0 && (
              <>
                <span className="dot dot--unknown" /> {deal.counts.unknown} not rated
              </>
            )}
          </div>
        </div>
      </div>

      <div className="deal-groups">
        {DEAL_GROUPS.map((g) => {
          const items = deal.criteria.filter((c) => c.group === g.key)
          if (items.length === 0) return null
          return (
            <section key={g.key} className="deal-group" aria-label={g.label}>
              <h3 className="deal-group__title">{g.label}</h3>
              <ul className="deal-list">
                {items.map((c) => (
                  <li key={c.key} className={`deal-item deal-item--${c.rating}`}>
                    <span className={`dot dot--${c.rating}`} aria-hidden="true" />
                    <div className="deal-item__body">
                      <div className="deal-item__head">
                        <span className="term">
                          {c.label}
                          <InfoTip k={`deal.${c.key}` as InfoKey} />
                        </span>
                        <span className="deal-item__value">{c.value}</span>
                      </div>
                      <div className="deal-item__detail">
                        <span className={`deal-item__tag deal-item__tag--${c.rating}`}>{RATING_LABEL[c.rating]}</span> {c.detail}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      <p className="note">
        An indication from the data you enter, not a valuation. Always read the VvE documents (minutes, MJOP, accounts) and
        get a building inspection before you bid.
      </p>
    </Card>
  )
}
