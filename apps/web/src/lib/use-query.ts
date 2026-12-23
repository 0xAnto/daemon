import { useCallback, useEffect, useSyncExternalStore } from 'react'

interface State<T> {
  data?: T
  error?: Error
  loading: boolean
}

interface Entry {
  state: State<unknown>
  fetcher?: () => Promise<unknown>
  listeners: Set<() => void>
  /** Number of the latest request. An older response is ignored. */
  request: number
}

const entries = new Map<string, Entry>()

function getEntry(key: string): Entry {
  let entry = entries.get(key)
  if (!entry) entries.set(key, (entry = { state: { loading: true }, listeners: new Set(), request: 0 }))
  return entry
}

function setState(entry: Entry, state: State<unknown>) {
  entry.state = state
  entry.listeners.forEach((notify) => notify())
}

async function load(entry: Entry) {
  const request = ++entry.request
  setState(entry, { data: entry.state.data, loading: true })
  try {
    const data = await entry.fetcher!()
    if (request === entry.request) setState(entry, { data, loading: false })
  } catch (err) {
    if (request === entry.request) setState(entry, { ...entry.state, error: err as Error, loading: false })
  }
}

/** Gets fresh data for each query on the screen, or for one key. Other cached data is removed. */
export function refresh(only?: string) {
  for (const [key, entry] of entries) {
    if (only && key !== only) continue
    if (entry.listeners.size > 0) void load(entry)
    else entries.delete(key)
  }
}

export function getData<T>(key: string): T | undefined {
  return entries.get(key)?.state.data as T | undefined
}

/** Replaces the cached data. The response of an active request is ignored. */
export function setData(key: string, data: unknown) {
  const entry = getEntry(key)
  entry.request++
  setState(entry, { data, loading: false })
}

/** Shows cached data first, then loads fresh data on each mount. Keeps the old data during a reload. */
export function useQuery<T>(key: string, fetcher: () => Promise<T>) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = getEntry(key)
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    [key],
  )
  const state = useSyncExternalStore(subscribe, () => getEntry(key).state) as State<T>

  useEffect(() => {
    const entry = getEntry(key)
    const inFlight = entry.request > 0 && entry.state.loading
    entry.fetcher = fetcher
    if (!inFlight) void load(entry)
    // The key identifies the fetcher.
  }, [key])

  return { ...state, reload: () => void load(getEntry(key)) }
}
