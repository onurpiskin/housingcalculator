import type { Inputs, TaxConfig } from './types'
import { createDefaultInputs, cloneConfig, TAX_CONFIG_2026 } from './config'
import { restoreMajorWorks } from './validate'

const CURRENT_KEY = 'housingcalculator:current:v1'
const SCENARIOS_KEY = 'housingcalculator:scenarios:v1'

export interface PersistedState {
  inputs: Inputs
  config: TaxConfig
}

export interface SavedScenario extends PersistedState {
  id: string
  name: string
  savedAt: string
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Fills missing or mistyped fields from `base`, so older saves keep working. */
export function mergeWithDefaults<T>(base: T, stored: unknown): T {
  if (!isObject(base) || !isObject(stored)) {
    if (Array.isArray(base)) return (Array.isArray(stored) ? stored : base) as T
    return (typeof stored === typeof base ? stored : base) as T
  }
  const out: Record<string, unknown> = { ...base }
  for (const key of Object.keys(base)) {
    out[key] = mergeWithDefaults((base as Record<string, unknown>)[key], stored[key])
  }
  return out as T
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the calculator keeps working without persistence.
  }
}

export function loadCurrent(defaults: PersistedState): PersistedState {
  const stored = read(CURRENT_KEY)
  return stored ? restoreState(defaults, stored) : defaults
}

function restoreState(defaults: PersistedState, stored: unknown): PersistedState {
  const state = mergeWithDefaults(defaults, stored)
  state.inputs.forecast.items = restoreMajorWorks(state.inputs.forecast.items)
  return state
}

export function saveCurrent(state: PersistedState) {
  write(CURRENT_KEY, state)
}

export function clearCurrent() {
  try {
    localStorage.removeItem(CURRENT_KEY)
  } catch {
    // ignore
  }
}

export function listScenarios(): SavedScenario[] {
  const stored = read(SCENARIOS_KEY)
  const defaults = { inputs: createDefaultInputs(), config: cloneConfig(TAX_CONFIG_2026) }
  return Array.isArray(stored) ? stored.filter(isObject).map((scenario) => ({
    ...restoreState(defaults, scenario),
    id: typeof scenario.id === 'string' ? scenario.id : '',
    name: typeof scenario.name === 'string' ? scenario.name : 'Untitled calculation',
    savedAt: typeof scenario.savedAt === 'string' ? scenario.savedAt : '',
  })) : []
}

export function saveScenario(name: string, state: PersistedState): SavedScenario[] {
  const scenario: SavedScenario = {
    ...structuredClone(state),
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim() || 'Untitled calculation',
    savedAt: new Date().toISOString(),
  }
  const next = [scenario, ...listScenarios()].slice(0, 20)
  write(SCENARIOS_KEY, next)
  return next
}

export function deleteScenario(id: string): SavedScenario[] {
  const next = listScenarios().filter((s) => s.id !== id)
  write(SCENARIOS_KEY, next)
  return next
}
