import { _isTruthy } from './is.util.js'
import type { NumberOfMilliseconds } from './types.js'

/**
 * Like AbortSignal, but it can "abort itself" via the `.abort()` method.
 *
 * Similar to how DeferredPromise is both a Promise and has `.resolve()` and `.reject()` methods.
 *
 * This is to simplify the AbortController/AbortSignal usage.
 *
 * Before this - you need to keep track of 2 things: AbortController and AbortSignal.
 *
 * After - you are good with only AbortableSignal, which can do both.
 * And it's compatible with AbortSignal (because it extends it).
 *
 * @experimental
 */
export interface AbortableSignal extends AbortSignal {
  abort: AbortController['abort']
}

/**
 * Creates AbortableSignal,
 * which is like AbortSignal, but can "abort itself" with `.abort()` method.
 *
 * @experimental
 */
export function createAbortableSignal(): AbortableSignal {
  const ac = new AbortController()
  return Object.assign(ac.signal, {
    abort: ac.abort.bind(ac),
  })
}

/**
 * Returns AbortSignal if ms is defined.
 * Otherwise returns undefined.
 */
export function abortSignalTimeoutOrUndefined(
  ms: NumberOfMilliseconds | undefined,
): AbortSignal | undefined {
  return ms ? abortSignalTimeout(ms) : undefined
}

/**
 * Returns an AbortSignal that aborts after `ms` with a "TimeoutError" DOMException.
 * Uses native `AbortSignal.timeout()` when available, falls back to a polyfill.
 */
export function abortSignalTimeout(ms: NumberOfMilliseconds): AbortSignal {
  // AbortSignal.timeout needs Chrome 103+ / Safari 16+, below our browser floor (Chrome 110, iOS 16.7),
  // but Fetcher calls it on every request and browsers like iOS 15 still visit our sites
  return typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : polyfilledAbortSignalTimeout(ms)
}

export function polyfilledAbortSignalTimeout(ms: NumberOfMilliseconds): AbortSignal {
  const ac = new AbortController()
  // Same reason as the native one, Fetcher tells a timeout from an abort by its name
  setTimeout(() => ac.abort(new DOMException('signal timed out', 'TimeoutError')), ms)
  return ac.signal
}

/**
 * Returns AbortSignal.any(signals) is the array (after filtering undefined inputs) is not empty,
 * otherwise undefined.
 */
export function abortSignalAnyOrUndefined(
  signals: readonly (AbortSignal | undefined)[],
): AbortSignal | undefined {
  const filtered = signals.filter(_isTruthy)
  return filtered.length ? abortSignalAny(filtered) : undefined
}

/**
 * Returns an AbortSignal that aborts when any of the given signals abort.
 * Uses native `AbortSignal.any()` when available, falls back to a polyfill.
 *
 * The abort reason is taken from the first signal that aborts.
 * If any input signal is already aborted, the returned signal is immediately aborted.
 *
 * If only 1 signal is passed in the input array - that Signal is returned as-is.
 */
export function abortSignalAny(signals: readonly AbortSignal[]): AbortSignal {
  if (signals.length === 1) {
    return signals[0]!
  }

  // AbortSignal.any needs Chrome 116+ / Safari 17.4+, above our browser floor (Chrome 110, iOS 16.7)
  return typeof AbortSignal.any === 'function'
    ? AbortSignal.any(signals as AbortSignal[]) // lib.dom types require a mutable array, but it is only read
    : polyfilledAbortSignalAny(signals)
}

export function polyfilledAbortSignalAny(signals: readonly AbortSignal[]): AbortSignal {
  const ac = new AbortController()

  for (const signal of signals) {
    if (signal.aborted) {
      ac.abort(signal.reason)
      return ac.signal
    }
  }

  for (const signal of signals) {
    signal.addEventListener('abort', () => ac.abort(signal.reason), {
      once: true,
      signal: ac.signal,
    })
  }

  return ac.signal
}
