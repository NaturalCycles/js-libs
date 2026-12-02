import type { AnyObject, FalsyValue, NullishValue, PlainObject, Primitive } from './types.js'

type Nullish<T> = T extends NullishValue ? T : never
type Truthy<T> = T extends FalsyValue ? never : T
type Falsy<T> = T extends FalsyValue ? T : never

export function _isNull<T>(v: T): v is T extends null ? T : never {
  return v === null
}

export function _isUndefined<T>(v: T): v is T extends undefined ? T : never {
  return v === undefined
}

export function _isNullish<T>(v: T): v is Nullish<T> {
  return v === undefined || v === null
}

export function _isNotNullish<T>(v: T): v is NonNullable<T> {
  return v !== undefined && v !== null
}

/**
 * Same as Boolean, but with correct type output.
 * Related:
 * https://github.com/microsoft/TypeScript/issues/16655
 * https://www.karltarvas.com/2021/03/11/typescript-array-filter-boolean.html
 *
 * @example
 *
 * [1, 2, undefined].filter(_isTruthy)
 * // => [1, 2]
 */
export function _isTruthy<T>(v: T): v is Truthy<T> {
  return !!v
}

export function _isFalsy<T>(v: T): v is Falsy<T> {
  return !v
}

/**
 * Returns true if item is Object, not null and not Array.
 *
 * Currently treats RegEx as Object too, e.g _isObject(/some/) === true
 */
export function _isObject(obj: any): obj is AnyObject {
  return (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) || false
}

/**
 * Returns true if item is an object literal: not an Array, Error, RegExp or class instance.
 */
export function _isPlainObject(v: any): v is PlainObject {
  if (typeof v !== 'object' || v === null) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

export function _isPrimitive(v: any): v is Primitive {
  return (
    v === null ||
    v === undefined ||
    typeof v === 'number' ||
    typeof v === 'boolean' ||
    typeof v === 'string' ||
    typeof v === 'bigint' ||
    typeof v === 'symbol'
  )
}

export function _isEmptyObject(obj: AnyObject): boolean {
  // for...in with early return avoids allocating the full Object.keys array.
  // Object.hasOwn matches Object.keys() semantics (own enumerable keys only).
  for (const k in obj) {
    if (Object.hasOwn(obj, k)) return false
  }
  return true
}

export function _isNotEmptyObject(obj: AnyObject): boolean {
  for (const k in obj) {
    if (Object.hasOwn(obj, k)) return true
  }
  return false
}

/**
 * Object is considered empty if it's one of:
 * undefined
 * null
 * '' (empty string)
 * [] (empty array)
 * {} (empty object)
 * new Map() (empty Map)
 * new Set() (empty Set)
 */
export function _isEmpty(obj: any): boolean {
  if (obj === undefined || obj === null) return true

  if (typeof obj === 'string' || Array.isArray(obj)) {
    return obj.length === 0
  }

  if (obj instanceof Map || obj instanceof Set) {
    return obj.size === 0
  }

  if (typeof obj === 'object') {
    for (const k in obj) {
      if (Object.hasOwn(obj, k)) return false
    }
    return true
  }

  return false
}

/**
 * @see _isEmpty
 */
export function _isNotEmpty(obj: any): boolean {
  return !_isEmpty(obj)
}
