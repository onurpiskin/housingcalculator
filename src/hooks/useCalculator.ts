import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { calculate } from '../lib/calculate'
import { CITY_PRESETS, TAX_CONFIG_2026, cloneConfig, createDefaultInputs } from '../lib/config'
import { sanitizeInputs, validateInputs } from '../lib/validate'
import {
  clearCurrent,
  deleteScenario,
  listScenarios,
  loadCurrent,
  saveCurrent,
  saveScenario,
  type PersistedState,
  type SavedScenario,
} from '../lib/storage'
import type { City, Inputs, TaxConfig } from '../lib/types'

const makeDefaults = (): PersistedState => ({
  inputs: createDefaultInputs(),
  config: cloneConfig(TAX_CONFIG_2026),
})

export function useCalculator() {
  const defaults = useMemo(() => makeDefaults(), [])
  const [state, setState] = useState<PersistedState>(() => loadCurrent(defaults))
  const [scenarios, setScenarios] = useState<SavedScenario[]>(() => listScenarios())

  useEffect(() => {
    const t = window.setTimeout(() => saveCurrent(state), 250)
    return () => window.clearTimeout(t)
  }, [state])

  const errors = useMemo(() => validateInputs(state.inputs), [state.inputs])
  const safeInputs = useMemo(() => sanitizeInputs(state.inputs, defaults.inputs), [state.inputs, defaults])
  const result = useMemo(() => calculate(safeInputs, state.config), [safeInputs, state.config])
  // Charts and tables can lag a frame behind while a slider is dragged.
  const deferredResult = useDeferredValue(result)

  const update = useCallback(<S extends keyof Inputs>(section: S, patch: Partial<Inputs[S]>) => {
    setState((prev) => ({
      ...prev,
      inputs: { ...prev.inputs, [section]: { ...prev.inputs[section], ...patch } },
    }))
  }, [])

  const setMortgageAmount = useCallback((amount: number) => {
    setState((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        mortgage: {
          ...prev.inputs.mortgage,
          downPayment: Number.isFinite(amount) ? prev.inputs.property.price - amount : Number.NaN,
        },
      },
    }))
  }, [])

  const setCity = useCallback((city: City) => {
    setState((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        property: { ...prev.inputs.property, city },
        running: { ...prev.inputs.running, ...CITY_PRESETS[city] },
      },
    }))
  }, [])

  const updateConfig = useCallback((mutate: (c: TaxConfig) => void) => {
    setState((prev) => {
      const config = structuredClone(prev.config)
      mutate(config)
      return { ...prev, config }
    })
  }, [])

  const resetConfig = useCallback(() => {
    setState((prev) => ({ ...prev, config: cloneConfig(TAX_CONFIG_2026) }))
  }, [])

  const reset = useCallback(() => {
    clearCurrent()
    setState(makeDefaults())
  }, [])

  const save = useCallback((name: string) => setScenarios(saveScenario(name, state)), [state])
  const load = useCallback((s: SavedScenario) => setState({ inputs: s.inputs, config: s.config }), [])
  const remove = useCallback((id: string) => setScenarios(deleteScenario(id)), [])

  return {
    inputs: state.inputs,
    config: state.config,
    safeInputs,
    errors,
    result,
    deferredResult,
    scenarios,
    update,
    setMortgageAmount,
    setCity,
    updateConfig,
    resetConfig,
    reset,
    save,
    load,
    remove,
  }
}

export type Calculator = ReturnType<typeof useCalculator>
