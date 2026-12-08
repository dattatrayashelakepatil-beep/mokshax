import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

export const SHARED_CRYSTAL_GLB_URL = '/assets/crystal.glb'

export interface FetchRetryOptions {
  maxAttempts?: number
  baseDelayMs?: number
  fetcher?: typeof fetch
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

export function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = (err as { name?: string }).name
  return name === 'AbortError'
}

export function createAbortError(): Error {
  const err = new Error('The operation was aborted')
  err.name = 'AbortError'
  return err
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortError())
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(createAbortError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Fetches an ArrayBuffer with bounded exponential backoff retries on transient
 * network failures (such as `TypeError: Failed to fetch` under cloud proxies).
 */
export async function fetchArrayBufferWithRetry(
  url: string,
  options: FetchRetryOptions = {},
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3)
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 350)
  const fetcher = options.fetcher ?? fetch
  const sleep = options.sleep ?? defaultSleep

  let lastError: unknown = new Error(`Failed to fetch ${url}`)

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw createAbortError()
    }
    try {
      const response = await fetcher(url, {
        cache: attempt === 0 ? 'default' : 'no-store',
        credentials: 'same-origin',
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading ${url}`)
      }
      const buffer = await response.arrayBuffer()
      if (buffer.byteLength === 0) {
        throw new Error(`Empty response body while loading ${url}`)
      }
      return buffer
    } catch (err) {
      if (signal?.aborted || isAbortLikeError(err)) {
        throw createAbortError()
      }
      lastError = err
      if (attempt < maxAttempts - 1) {
        const delay = baseDelayMs * Math.pow(2, attempt)
        await sleep(delay, signal)
      }
    }
  }

  throw lastError
}

/**
 * Deduplicating cache for binary assets so concurrent mounts (e.g. React StrictMode
 * or multiple Three.js systems) never fire duplicate multi-MB fetches.
 * A caller's AbortSignal cancels only that caller's wait without aborting the shared
 * underlying download for other live consumers.
 */
export class SharedAssetBufferCache {
  private cachedBuffer: ArrayBuffer | null = null
  private inflight: Promise<ArrayBuffer> | null = null

  public async getBuffer(
    url: string,
    options: FetchRetryOptions = {},
    signal?: AbortSignal
  ): Promise<ArrayBuffer> {
    if (signal?.aborted) {
      throw createAbortError()
    }
    if (this.cachedBuffer) {
      return this.cachedBuffer.slice(0)
    }

    if (!this.inflight) {
      this.inflight = fetchArrayBufferWithRetry(url, options)
        .then((buf) => {
          this.cachedBuffer = buf
          this.inflight = null
          return buf
        })
        .catch((err) => {
          this.inflight = null
          throw err
        })
    }

    const activePromise = this.inflight

    if (!signal) {
      const buf = await activePromise
      return buf.slice(0)
    }

    return new Promise<ArrayBuffer>((resolve, reject) => {
      if (signal.aborted) {
        reject(createAbortError())
        return
      }
      const onAbort = () => {
        reject(createAbortError())
      }
      signal.addEventListener('abort', onAbort, { once: true })
      activePromise.then(
        (buf) => {
          signal.removeEventListener('abort', onAbort)
          if (signal.aborted) {
            reject(createAbortError())
          } else {
            resolve(buf.slice(0))
          }
        },
        (err) => {
          signal.removeEventListener('abort', onAbort)
          reject(err)
        }
      )
    })
  }

  public clear(): void {
    this.cachedBuffer = null
    this.inflight = null
  }
}

const crystalBufferCache = new SharedAssetBufferCache()

/**
 * Loads and parses `/assets/crystal.glb` using a shared deduplicated ArrayBuffer cache
 * and automatic transient-error retries.
 */
export async function loadSharedCrystalGltf(signal?: AbortSignal): Promise<GLTF> {
  const arrayBuffer = await crystalBufferCache.getBuffer(
    SHARED_CRYSTAL_GLB_URL,
    { maxAttempts: 3, baseDelayMs: 400 },
    signal
  )

  if (signal?.aborted) {
    throw createAbortError()
  }

  const dracoLoader = new DRACOLoader()
  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)

  try {
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(arrayBuffer, '/assets/', resolve, reject)
    })
    return gltf
  } finally {
    dracoLoader.dispose()
  }
}
