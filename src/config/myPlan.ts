import { useCallback, useEffect, useState } from 'react'

export type PlanItemKind = 'artist' | 'arena' | 'competition' | 'schedule'

export interface MyPlanItem {
  id: string
  kind: PlanItemKind
  title: string
  subtitle: string
  time?: string
  venue?: string
  sectionId: string
}

const STORAGE_KEY = 'moksha_x_my_plan_v1'
const PLAN_EVENT = 'moksha:my-plan-updated'

function readStoredPlan(): MyPlanItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeStoredPlan(items: MyPlanItem[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    window.dispatchEvent(new CustomEvent(PLAN_EVENT))
  } catch {
    // Ignore quota/storage errors
  }
}

export function useMyPlan() {
  const [items, setItems] = useState<MyPlanItem[]>(() => readStoredPlan())

  useEffect(() => {
    const sync = () => setItems(readStoredPlan())
    window.addEventListener(PLAN_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(PLAN_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const isSaved = useCallback(
    (id: string) => items.some((item) => item.id === id),
    [items]
  )

  const toggleItem = useCallback((item: MyPlanItem) => {
    const current = readStoredPlan()
    const exists = current.some((entry) => entry.id === item.id)
    const next = exists
      ? current.filter((entry) => entry.id !== item.id)
      : [item, ...current]
    writeStoredPlan(next)
    setItems(next)
    return !exists
  }, [])

  const removeItem = useCallback((id: string) => {
    const current = readStoredPlan()
    const next = current.filter((entry) => entry.id !== id)
    writeStoredPlan(next)
    setItems(next)
  }, [])

  const clearAll = useCallback(() => {
    writeStoredPlan([])
    setItems([])
  }, [])

  return {
    items,
    count: items.length,
    isSaved,
    toggleItem,
    removeItem,
    clearAll,
  }
}
