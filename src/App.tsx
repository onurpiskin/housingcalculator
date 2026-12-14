import { useMemo } from 'react'
import { useCalculator } from './hooks/useCalculator'
import { InfoContext } from './components/ui/infoContext'
import { Toolbar } from './components/Toolbar'
import { Hero } from './components/dashboard/Hero'
import { MonthlyCard, TaxCard, UpfrontCard } from './components/dashboard/Cards'
import { AmortizationCard, CompareCard, LongTermCard } from './components/dashboard/LongTerm'
import { RoiCard } from './components/dashboard/Roi'
import { DealCard } from './components/dashboard/Deal'
import { calculateRoi } from './lib/roi'
import { evaluateDeal } from './lib/deal'
import { InputsPanel } from './components/inputs/InputsPanel'
import { AssumptionsPanel } from './components/inputs/AssumptionsPanel'

export default function App() {
  const calc = useCalculator()
  const r = calc.deferredResult
  const errorCount = Object.keys(calc.errors).length
  const deal = useMemo(() => evaluateDeal(calc.safeInputs, r, calculateRoi(calc.safeInputs, r)), [calc.safeInputs, r])
  const infoCtx = useMemo(() => ({ i: calc.safeInputs, r: calc.result, c: calc.config }), [calc.safeInputs, calc.result, calc.config])

  return (
    <InfoContext.Provider value={infoCtx}>
    <div className="app">
      <header className="topbar">
        <div className="topbar__inner">
          <a className="brand" href="#top" aria-label="Huisrekenaar home">
            <span className="brand__mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
            </span>
            <span>Huisrekenaar</span>
            <span className="brand__tag">Amsterdam</span>
          </a>
          <Toolbar calc={calc} />
        </div>
      </header>

      <main id="top">
        <Hero calc={calc} deal={deal} />

        <section className="deal-wrap" aria-label="Deal check">
          <DealCard calc={calc} deal={deal} />
        </section>

        <div className="layout">
          <aside className="layout__inputs" aria-label="Calculator inputs">
            <div className="panel-title">
              <h2>Your inputs</h2>
              <span className="muted">Saved automatically</span>
            </div>
            {errorCount > 0 && (
              <div className="alert alert--error" role="alert">
                {errorCount === 1 ? 'One field needs attention.' : `${errorCount} fields need attention.`} The results use the
                default or nearest valid value until you fix it.
              </div>
            )}
            <InputsPanel calc={calc} />
          </aside>

          <div className="layout__dashboard">
            {r.warnings.length > 0 && (
              <div className="alert alert--warn" role="status">
                <strong>Check before you bid</strong>
                <ul>
                  {r.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            <UpfrontCard result={r} />
            <MonthlyCard result={r} />
            <TaxCard result={r} maxRate={calc.config.incomeTax.maxDeductionRate} />
            <LongTermCard result={r} durationYears={calc.safeInputs.mortgage.durationYears} />
            <RoiCard calc={calc} />
            <CompareCard inputs={calc.safeInputs} config={calc.config} />
            <AmortizationCard result={r} />
            <AssumptionsPanel calc={calc} />
          </div>
        </div>
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <p>
            Estimates for orientation only, not financial or tax advice. Tax benefits depend on your full tax return and
            are not guaranteed refunds. Lenders decide the final mortgage amount using Nibud income tables. Confirm
            costs with your mortgage adviser, notary, VvE and the Belastingdienst.
          </p>
          <p className="muted">Rules for {calc.config.year}. Amounts in euros, Dutch number format.</p>
        </div>
      </footer>
    </div>
    </InfoContext.Provider>
  )
}
