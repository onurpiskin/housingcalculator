import { createContext, useContext } from 'react'
import type { InfoCtx } from '../../lib/explanations'

export const InfoContext = createContext<InfoCtx | null>(null)

export function useInfoCtx(): InfoCtx {
  const ctx = useContext(InfoContext)
  if (!ctx) throw new Error('InfoTip must be used inside InfoContext.Provider')
  return ctx
}
