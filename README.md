# Huisrekenaar

An apartment purchase calculator for the Netherlands, with Amsterdam-specific costs. Enter a price and see:

1. The cash you need upfront (own contribution plus purchase costs).
2. The mortgage you need, with an indicative maximum based on value and income.
3. Your own contribution toward the price.
4. Gross and net monthly mortgage payments.
5. The estimated mortgage interest deduction (hypotheekrenteaftrek).
6. The total monthly cost of owning the home.
7. What you spend over the full mortgage term.

## Features

- Real-time calculation with inputs and sliders for price, own contribution and interest rate.
- Annuity and linear mortgages, a fixed-rate period and an expected rate after it.
- One-time costs: transfer tax (2%, 0% starter exemption, 8% other homes), notary, Kadaster, advice, valuation, inspection, buyer's agent, NHG and bank guarantee.
- Running costs: VvE, OZB, waste and sewer levies, AGV water board, insurance, maintenance, utilities and internet. Annual amounts show a monthly equivalent.
- Ground lease (erfpacht): freehold, perpetually bought off, bought off until a year, or annual canon. The canon is included in projections and the tax estimate.
- Tax estimate: interest minus eigenwoningforfait, capped deduction rate, the 30-year limit and the Hillen phase-out.
- Dashboard with donut, balance and equity, and interest versus principal charts.
- Buy versus rent break-even: compares net worth when buying with renting a similar home and investing the upfront cash. Shows the break-even year, when selling returns your upfront cash, year-1 unrecoverable costs, a net worth chart and sensitivity to value growth. Rent, rent increase, return on savings, cost inflation and selling costs are adjustable.
- Editable major-works forecast: add repairs, improvements or foundation work in ownership years 1–50. Enter only your incremental owner share in today's euros after VvE funding, contributions and budgets already counted. No automatic amounts or inferred foundation costs. Use MJOP, VvE or specialist estimates, not the whole-building bill.
- Independent ownership/buy-versus-rent horizon up to 50 years, defaulting to the mortgage term for existing scenarios. Year-by-year cash flow shows baseline and spend including works, with excluded later works listed explicitly. Mortgage cards and amortization keep their original term.
- Works are inflated with the existing Cost inflation assumption by `(1 + rate)^(year - 1)` and paid once in their selected year. Do not enter already-inflated future-euro amounts. They affect spend and buy-versus-rent (and its existing Deal check criterion), not equity, appreciation, borrowing, tax deductions or routine monthly maintenance. ROI retains its mid-year investment convention.
- After payoff, the forecast has zero mortgage payment and interest deduction. Canon follows the existing lease settings. Existing forfait/Hillen and deductible canon assumptions continue with current rules held constant. Owner-only running costs inflate; shared living costs stay at today's prices and canon is uninflated. The mortgage-term overview keeps routine costs at today's prices and adds projected works within that term. PDF export includes forecast inputs, totals and yearly cash flow. These are scenarios, not appraisals, guaranteed bills or predictions of future tax law.
- Scenario comparison by price, interest rate or own contribution.
- Yearly and monthly amortization schedule.
- The buying-versus-renting comparison shows how interest, principal, estimated tax and owner-only costs enter the cash flow. The monthly repayment schedule shows the actual gross payment under the entered terms, the interest/principal split, an estimated net payment and the first payment after the fixed period.
- PDF export, named saved calculations, automatic persistence and reset (all in localStorage).
- Tax assumptions are editable under "Rules and assumptions".
- Buying together: split upfront cash, month-one costs before the estimated tax effect, and projected year-one equity between two buyers. The three splits can differ and do not change household totals or calculate individual tax or loan liability.
- Two pages in the top bar: Calculator and Deal check (`#/calculator`, `#/deal`). Both share the same inputs and saved state.
- Deal check: a red, yellow or green investment indicator with a 0 to 100 score. It rates price per m² against the area, price versus WOZ, energy label, foundation, ground lease, the VvE (active, MJOP, reserve fund, contribution per m², expected extra levies), affordability and the break-even versus renting.
- (i) info tips on terms, inputs and results. Each one explains the term (with the Dutch name), why it matters and how the figure was calculated, using your live numbers.

## Rules used (2026)

| Rule | Value | Source |
|---|---|---|
| Transfer tax, owner-occupied | 2% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/overdrachtsbelasting-betalen) |
| Starter exemption | 0% for ages 18 to 34, first use, price up to € 555.000 | [BWBR0053362](https://wetten.overheid.nl/BWBR0053362/) |
| Transfer tax, other homes | 8% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/overdrachtsbelasting-betalen) |
| Box 1 brackets | 35,75% to € 38.883, 37,56% to € 78.426, then 49,50% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/hypotheekrenteaftrek) |
| Maximum deduction rate | 37,56% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/hypotheekrenteaftrek) |
| Eigenwoningforfait | 0,35% up to WOZ € 1.350.000, then € 4.725 + 2,35% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/eigenwoningforfait) |
| Wet Hillen | 71,867% | [Belastingdienst](https://www.belastingdienst.nl/wps/wcm/connect/nl/koopwoning/content/eigenwoningforfait) |
| NHG limit and fee | € 470.000, 0,4% | [NHG](https://www.nhg.nl/nhg-actueel/nhg-grens-in-2026-vastgesteld-op-470000/) |
| Amsterdam OZB (owners) | 0,0527% of WOZ | [amsterdam.nl](https://www.amsterdam.nl/belastingen/) |
| AGV water board | € 186,85 resident levy, € 278,37 purification (3 units), 0,0177% of WOZ | [Waternet](https://www.waternet.nl/service-en-contact/belastingen/) |

Local tax defaults outside Amsterdam are rough averages. Treat every figure as an estimate. Tax benefits are not guaranteed refunds.

## Development

```bash
npm install
npm run dev      # start the dev server
npm test         # run the calculation tests
npm run build    # type-check and build to dist/
npm run lint
```

## Deployment

`.github/workflows/deploy-pages.yml` builds, tests and deploys to GitHub Pages on every push to `main`. GitHub Free serves Pages only from public repositories, so the workflow skips while the repo is private. To publish:

1. Make the repository public (Settings → General → Change visibility).
2. Under Settings → Pages, set Source to "GitHub Actions".
3. Run the workflow (Actions → Deploy to GitHub Pages → Run workflow) or push to `main`.

The site is then at `https://<owner>.github.io/housingcalculator/`. For other hosts, `npm run build` and serve `dist/`. Set `BASE_PATH` when serving from a subpath.

## Structure

```
src/
  lib/            Pure calculation logic, no React
    config.ts     2026 rules, city presets and demo defaults
    mortgage.ts   Annuity and linear schedules
    tax.ts        Eigenwoningforfait and deduction
    costs.ts      Transfer tax, NHG, one-time and running costs
    calculate.ts  Combines everything into one result
    deal.ts       Deal check ratings and score
    roi.ts        Buy versus rent break-even model
    forecast.ts   Major works and ownership cash flow through 50 years
    validate.ts   Field limits, validation and sanitizing
    storage.ts    localStorage persistence
    pdf.ts        PDF export (jsPDF)
    explanations.ts  Info tip texts and live calculation lines
  hooks/          useCalculator state hook, useRoute for the page tabs
  components/     UI: inputs, dashboard cards, the Deal check page and shared controls
```
