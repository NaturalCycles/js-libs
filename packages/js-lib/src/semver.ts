import { _range } from './array/range.js'
import { _assert } from './error/assert.js'
import type { SortOptions } from './types.js'

export type SemverInput = string | Semver
export type SemverInputNullable = SemverInput | null | undefined
export type SemverTokens = [major: number, minor: number, patch: number]

/**
 * Simple Semver implementation.
 *
 * Suitable for Browser usage, unlike npm `semver` which is Node-targeted and simply too big for the Browser.
 *
 * Parsing algorithm is simple:
 * 1. Split by `.`
 * 2. parseInt each of 3 tokens, set to 0 if falsy
 *
 * toString returns `major.minor.patch`
 * Missing tokens are replaced with 0.
 *
 * _semver('1').toString() === '1.0.0'
 *
 * 4-part strings are treated as equal to 3-part strings, e.g.: '1.2.3.4' === '1.2.3'
 *
 * @experimental
 */
export class Semver {
  constructor(public tokens: SemverTokens) {}

  get major(): number {
    return this.tokens[0]
  }

  get minor(): number {
    return this.tokens[1]
  }

  get patch(): number {
    return this.tokens[2]
  }

  isAfter = (other: SemverInput): boolean => this.compare(other) > 0
  isSameOrAfter = (other: SemverInput): boolean => this.compare(other) >= 0
  isBefore = (other: SemverInput): boolean => this.compare(other) < 0
  isSameOrBefore = (other: SemverInput): boolean => this.compare(other) <= 0
  isSame = (other: SemverInput): boolean => this.compare(other) === 0

  /**
   * Returns 1 if this > other
   * returns 0 if they are equal
   * returns -1 if this < other
   */
  compare(other: SemverInput): -1 | 0 | 1 {
    const { tokens } = semver2.fromInput(other)
    for (let i = 0; i < 3; i++) {
      if (this.tokens[i]! < tokens[i]!) return -1
      if (this.tokens[i]! > tokens[i]!) return 1
    }
    return 0
  }

  toJSON = (): string => this.toString()

  toString(): string {
    return this.tokens.join('.')
  }
}

class SemverFactory {
  fromInput(input: SemverInput): Semver {
    const s = this.fromInputOrUndefined(input)

    _assert(s, `Cannot parse "${input}" into Semver`, {
      input,
    })

    return s
  }

  fromInputOrUndefined(input: SemverInputNullable): Semver | undefined {
    if (!input) return
    if (input instanceof Semver) return input

    const t = input.split('.')
    return new Semver(_range(3).map(i => parseInt(t[i]!) || 0) as SemverTokens)
  }

  /**
   * Returns the highest (max) Semver from the array, or undefined if the array is empty.
   */
  maxOrUndefined(items: readonly SemverInputNullable[]): Semver | undefined {
    let max: Semver | undefined
    for (const item of items) {
      const input = this.fromInputOrUndefined(item)
      if (!max || input?.isAfter(max)) {
        max = input
      }
    }
    return max
  }

  /**
   * Returns the highest Semver from the array.
   * Throws if the array is empty.
   */
  max(items: readonly SemverInputNullable[]): Semver {
    const max = this.maxOrUndefined(items)
    _assert(max, 'semver.max called on empty array')
    return max
  }

  /**
   * Returns the lowest (min) Semver from the array, or undefined if the array is empty.
   */
  minOrUndefined(items: readonly SemverInputNullable[]): Semver | undefined {
    let min: Semver | undefined
    for (const item of items) {
      const input = this.fromInputOrUndefined(item)
      if (!min || input?.isBefore(min)) {
        min = input
      }
    }
    return min
  }

  /**
   * Returns the lowest Semver from the array.
   * Throws if the array is empty.
   */
  min(items: readonly SemverInputNullable[]): Semver {
    const min = this.minOrUndefined(items)
    _assert(min, 'semver.min called on empty array')
    return min
  }

  /**
   * Sorts an array of Semvers in `dir` order (ascending by default).
   */
  sort(items: Semver[], opt: SortOptions = {}): Semver[] {
    const mod = opt.dir === 'desc' ? -1 : 1

    function cmp(a: Semver, b: Semver): number {
      return a.compare(b) * mod
    }

    return opt.mutate ? items.sort(cmp) : items.slice().sort(cmp)
  }
}

interface SemverFn extends SemverFactory {
  (input: SemverInput): Semver
}

// Built inside a function, so the whole construct can be marked pure and tree-shaken (see treeshake.test.ts)
export const semver2 = /* @__PURE__ */ createSemverFn()

function createSemverFn(): SemverFn {
  const semverFactory = new SemverFactory()
  const fn = semverFactory.fromInput.bind(semverFactory) as SemverFn
  // The line below is the blackest of black magic I have ever written in 2024.
  // And probably 2023 as well.
  Object.setPrototypeOf(fn, semverFactory)
  return fn
}

/**
 * Returns 1 if a > b
 * returns 0 if they are equal
 * returns -1 if a < b
 *
 * Quick&dirty implementation, which should suffice for 95% of the cases.
 *
 * Credit: https://stackoverflow.com/a/47159772/4919972
 */
export function _quickSemverCompare(a: string, b: string): -1 | 0 | 1 {
  const t1 = a.split('.')
  const t2 = b.split('.')
  const s1 = _range(3)
    .map(i => (t1[i] || '').padStart(5))
    .join('')
  const s2 = _range(3)
    .map(i => (t2[i] || '').padStart(5))
    .join('')
  if (s1 < s2) return -1
  if (s1 > s2) return 1
  return 0
}
