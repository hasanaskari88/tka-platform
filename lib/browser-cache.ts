/**
 * Small browser cache for non-sensitive, repeatable UI data.
 *
 * Do not store authentication tokens, active CBT sessions, answers, grades,
 * or other private student data here. Callers must scope user-specific keys
 * by user ID and use the in-memory cache for private data.
 */

export type BrowserCacheEntry<T> = {
  value: T
  expiresAt: number
  updatedAt: number
  isFresh: boolean
}

type StoredEntry<T = unknown> = {
  key: string
  value: T
  expiresAt: number
  updatedAt: number
}

const DATABASE_NAME = 'tka-platform-browser-cache'
const DATABASE_VERSION = 1
const STORE_NAME = 'entries'

const memoryCache = new Map<string, StoredEntry>()
const inFlightRequests = new Map<string, Promise<unknown>>()

let databasePromise: Promise<IDBDatabase | null> | null = null

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null)
  }

  if (databasePromise) return databasePromise

  const openingPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

      request.onupgradeneeded = () => {
        const database = request.result
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'key' })
        }
      }

      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })

  const resolvedPromise = openingPromise.then((database) => {
    if (!database) databasePromise = null
    return database
  })

  databasePromise = resolvedPromise
  return resolvedPromise
}

export async function readBrowserCache<T>(
  key: string
): Promise<BrowserCacheEntry<T> | null> {
  if (!key || typeof window === 'undefined') return null

  let entry: StoredEntry<T> | undefined

  try {
    const database = await openDatabase()
    if (database) {
      entry = await new Promise<StoredEntry<T> | undefined>((resolve) => {
        try {
          const transaction = database.transaction(STORE_NAME, 'readonly')
          const request = transaction.objectStore(STORE_NAME).get(key)
          request.onsuccess = () => resolve(request.result as StoredEntry<T> | undefined)
          request.onerror = () => resolve(undefined)
          transaction.onabort = () => resolve(undefined)
        } catch {
          resolve(undefined)
        }
      })
    }
  } catch {
    // IndexedDB is an enhancement; memory fallback remains available.
  }

  if (!entry) entry = memoryCache.get(key) as StoredEntry<T> | undefined
  if (!entry) return null

  return {
    value: entry.value,
    expiresAt: entry.expiresAt,
    updatedAt: entry.updatedAt,
    isFresh: entry.expiresAt > Date.now(),
  }
}

export async function writeBrowserCache<T>(
  key: string,
  value: T,
  ttlMs: number
): Promise<void> {
  if (!key || typeof window === 'undefined' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    return
  }

  const now = Date.now()
  const entry: StoredEntry<T> = {
    key,
    value,
    updatedAt: now,
    expiresAt: now + ttlMs,
  }

  // Keep a same-tab fallback even when IndexedDB is unavailable or full.
  memoryCache.set(key, entry)

  try {
    const database = await openDatabase()
    if (!database) return

    await new Promise<void>((resolve) => {
      try {
        const transaction = database.transaction(STORE_NAME, 'readwrite')
        transaction.objectStore(STORE_NAME).put(entry)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => resolve()
        transaction.onabort = () => resolve()
      } catch {
        resolve()
      }
    })
  } catch {
    // Storage quota/private browsing failures must not break the page.
  }
}

/**
 * Update one record in an existing public list cache without fetching the list.
 * Returns false when this device has not cached the list yet.
 */
export async function updateBrowserCacheList<T extends { id: string; created_at?: string | null }>(
  key: string, itemId: string, item: T | null, ttlMs: number, limit: number
): Promise<boolean> {
  const cached = await readBrowserCache<T[]>(key)
  if (!cached || !Array.isArray(cached.value)) return false
  const next = cached.value.filter((row) => row.id !== itemId)
  if (item) next.push(item)
  next.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
  await writeBrowserCache(key, next.slice(0, limit), ttlMs)
  return true
}

export async function deleteBrowserCache(key: string): Promise<void> {
  if (!key) return
  memoryCache.delete(key)

  try {
    const database = await openDatabase()
    if (!database) return

    await new Promise<void>((resolve) => {
      try {
        const transaction = database.transaction(STORE_NAME, 'readwrite')
        transaction.objectStore(STORE_NAME).delete(key)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => resolve()
        transaction.onabort = () => resolve()
      } catch {
        resolve()
      }
    })
  } catch {
    // Cache invalidation is best-effort and must not block user actions.
  }
}

export async function deleteBrowserCachePrefix(prefix: string): Promise<void> {
  if (!prefix) return

  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) memoryCache.delete(key)
  }

  try {
    const database = await openDatabase()
    if (!database) return

    await new Promise<void>((resolve) => {
      try {
        const transaction = database.transaction(STORE_NAME, 'readwrite')
        const store = transaction.objectStore(STORE_NAME)
        const request = store.openCursor()

        request.onsuccess = () => {
          const cursor = request.result
          if (!cursor) return
          const key = String(cursor.key)
          if (key.startsWith(prefix)) cursor.delete()
          cursor.continue()
        }

        transaction.oncomplete = () => resolve()
        transaction.onerror = () => resolve()
        transaction.onabort = () => resolve()
      } catch {
        resolve()
      }
    })
  } catch {
    // Cache invalidation is best-effort.
  }
}

/**
 * Deduplicate identical in-flight requests in the current browser tab.
 * The key must include all request dimensions, including the user ID where
 * the underlying request is user-specific.
 */
export function dedupeBrowserRequest<T>(
  key: string,
  request: () => Promise<T>
): Promise<T> {
  const existing = inFlightRequests.get(key)
  if (existing) return existing as Promise<T>

  const promise = Promise.resolve()
    .then(request)
    .finally(() => {
      inFlightRequests.delete(key)
    })

  inFlightRequests.set(key, promise)
  return promise
}

/**
 * Return a cached value immediately when available and refresh stale data in
 * the background. If there is no cache yet, wait for the first successful fetch.
 * Failed refreshes never erase the last usable cached value.
 */
export async function getCachedOrFetchBrowser<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  onRevalidated?: (value: T) => void
): Promise<T> {
  const cached = await readBrowserCache<T>(key)

  if (cached?.isFresh) return cached.value

  const request = dedupeBrowserRequest(key, fetcher)

  if (cached) {
    void request
      .then(async (value) => {
        await writeBrowserCache(key, value, ttlMs)
        onRevalidated?.(value)
      })
      .catch(() => {
        // Preserve stale data when the network is unavailable.
      })

    return cached.value
  }

  const value = await request
  await writeBrowserCache(key, value, ttlMs)
  return value
}

const privateMemoryCache = new Map<string, StoredEntry>()

/**
 * Memory-only cache for user-specific dashboard data. This deliberately never
 * writes student data, scores, or private records to IndexedDB/localStorage.
 */
export function readMemoryCache<T>(key: string): BrowserCacheEntry<T> | null {
  if (typeof window === 'undefined') return null
  const entry = privateMemoryCache.get(key) as StoredEntry<T> | undefined
  if (!entry) return null

  return {
    value: entry.value,
    expiresAt: entry.expiresAt,
    updatedAt: entry.updatedAt,
    isFresh: entry.expiresAt > Date.now(),
  }
}

export function writeMemoryCache<T>(key: string, value: T, ttlMs: number): void {
  if (typeof window === 'undefined' || !key || !Number.isFinite(ttlMs) || ttlMs <= 0) return
  const now = Date.now()
  privateMemoryCache.set(key, {
    key,
    value,
    updatedAt: now,
    expiresAt: now + ttlMs,
  })
}

export function deleteMemoryCachePrefix(prefix: string): void {
  if (!prefix) return
  for (const key of privateMemoryCache.keys()) {
    if (key.startsWith(prefix)) privateMemoryCache.delete(key)
  }
}
