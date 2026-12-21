import { expect, it } from 'vitest'
import { _Memo } from './memo.decorator.js'
import { BoundedMemoCache } from './memo.util.js'

it('should evict the oldest entry when the cache is full', () => {
  const cache = new BoundedMemoCache<string, number>(2)

  cache.set('a', 1)
  cache.set('b', 2)
  cache.set('c', 3)

  expect(cache.has('a')).toBe(false)
  expect(cache.get('b')).toBe(2)
  expect(cache.get('c')).toBe(3)
})

it('should not evict when an existing key is set again', () => {
  const cache = new BoundedMemoCache<string, number>(2)

  cache.set('a', 1)
  cache.set('b', 2)
  cache.set('a', 10)

  expect(cache.get('a')).toBe(10)
  expect(cache.get('b')).toBe(2)
})

it('should free a slot when an entry is deleted', () => {
  const cache = new BoundedMemoCache<string, number>(2)

  cache.set('a', 1)
  cache.set('b', 2)
  cache.delete('a')
  cache.set('c', 3)

  expect(cache.has('b')).toBe(true)
  expect(cache.has('c')).toBe(true)
})

it('should be empty after clear', () => {
  const cache = new BoundedMemoCache<string, number>(2)

  cache.set('a', 1)
  cache.clear()

  expect(cache.has('a')).toBe(false)
})

it('should bound the cache of a memoized method', () => {
  class Doubler {
    calls = 0

    @_Memo({ cacheFactory: () => new BoundedMemoCache(2) })
    double(n: number): number {
      this.calls++
      return n * 2
    }
  }

  const doubler = new Doubler()

  doubler.double(1)
  doubler.double(2)
  doubler.double(3)
  doubler.double(3)
  doubler.double(1)

  expect(doubler.calls).toBe(4)
})
