import { useSyncExternalStore } from 'react'

export type Route = 'calculator' | 'deal'

export const ROUTE_HREF: Record<Route, string> = { calculator: '#/calculator', deal: '#/deal' }

export function parseRoute(hash: string): Route {
  return hash === '#deal' || hash.startsWith('#/deal') ? 'deal' : 'calculator'
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** Current page from the URL hash. Unknown hashes and in-page anchors fall back to the calculator. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => parseRoute(window.location.hash), () => 'calculator')
}
