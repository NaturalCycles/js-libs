import { expect, it } from 'vitest'
import { comparators } from '../array/sort.js'
import { nowUnixMillis } from '../datetime/time.util.js'
import { ErrorMode } from '../error/errorMode.js'
import { commonLoggerCreate } from '../log/commonLogger.js'
import { pDefer } from './pDefer.js'
import { pDelay } from './pDelay.js'
import { PQueue } from './pQueue.js'
import { pState } from './pState.js'

const quietCfg = { logLevel: 'warn' as const }

it('should resolve a single job with its result', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const result = await queue.push(async () => 42)
  expect(result).toBe(42)
})

it('should run jobs one after another with concurrency 1', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const order: number[] = []

  const promises = [
    queue.push(async () => {
      order.push(1)
      await pDelay(10)
      order.push(2)
      return 'a'
    }),
    queue.push(async () => {
      order.push(3)
      await pDelay(10)
      order.push(4)
      return 'b'
    }),
    queue.push(async () => {
      order.push(5)
      await pDelay(10)
      order.push(6)
      return 'c'
    }),
  ]

  const results = await Promise.all(promises)
  expect(results).toEqual(['a', 'b', 'c'])
  expect(order).toEqual([1, 2, 3, 4, 5, 6])
})

it('should run at most 2 jobs at once with concurrency 2', async () => {
  const queue = new PQueue({ concurrency: 2, ...quietCfg })
  const maxConcurrent = { current: 0, max: 0 }
  const inFlight = { count: 0 }

  function createJob(id: number) {
    return async () => {
      inFlight.count++
      maxConcurrent.current++
      maxConcurrent.max = Math.max(maxConcurrent.max, maxConcurrent.current)
      await pDelay(20)
      maxConcurrent.current--
      inFlight.count--
      return id
    }
  }

  const promises = [
    queue.push(createJob(1)),
    queue.push(createJob(2)),
    queue.push(createJob(3)),
    queue.push(createJob(4)),
    queue.push(createJob(5)),
  ]

  const results = await Promise.all(promises)
  expect(results).toEqual([1, 2, 3, 4, 5])
  expect(maxConcurrent.max).toBe(2)
})

it('should start all jobs at once when concurrency exceeds the job count', async () => {
  const queue = new PQueue({ concurrency: 10, ...quietCfg })
  const gate = pDefer()
  const started: number[] = []

  const promises = [1, 2, 3].map(async id =>
    queue.push(async () => {
      started.push(id)
      await gate
      return id
    }),
  )

  expect(started).toEqual([1, 2, 3])
  expect(queue.inFlight).toBe(3)
  expect(queue.queueSize).toBe(0)

  gate.resolve()
  expect(await Promise.all(promises)).toEqual([1, 2, 3])
})

it('should run jobs in FIFO order', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const executionOrder: number[] = []

  const promises: Promise<number>[] = []
  for (let i = 0; i < 10; i++) {
    promises.push(
      queue.push(async () => {
        executionOrder.push(i)
        await pDelay(5)
        return i
      }),
    )
  }

  const results = await Promise.all(promises)
  expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  expect(executionOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
})

it('should report the number of waiting jobs in queueSize', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  expect(queue.queueSize).toBe(0)

  const jobs = [pDefer(), pDefer(), pDefer()]
  jobs.forEach(job => void queue.push(async () => await job))
  expect(queue.queueSize).toBe(2)
  expect(queue.inFlight).toBe(1)

  jobs[0]!.resolve()
  await pDelay()
  expect(queue.queueSize).toBe(1)
  expect(queue.inFlight).toBe(1)

  jobs.forEach(job => job.resolve())
  await queue.onIdle()
  expect(queue.queueSize).toBe(0)
  expect(queue.inFlight).toBe(0)
})

it('should report the number of running jobs in inFlight', async () => {
  const queue = new PQueue({ concurrency: 3, ...quietCfg })
  expect(queue.inFlight).toBe(0)

  const jobs = [pDefer(), pDefer(), pDefer(), pDefer(), pDefer()]
  jobs.forEach(job => void queue.push(async () => await job))
  expect(queue.inFlight).toBe(3)
  expect(queue.queueSize).toBe(2)

  jobs.slice(0, 3).forEach(job => job.resolve())
  await pDelay()
  expect(queue.inFlight).toBe(2)
  expect(queue.queueSize).toBe(0)

  jobs.forEach(job => job.resolve())
  await queue.onIdle()
  expect(queue.inFlight).toBe(0)
})

it('should reject the push promise with THROW_IMMEDIATELY', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.THROW_IMMEDIATELY,
    ...quietCfg,
  })

  const error = new Error('test error')
  await expect(
    queue.push(async () => {
      throw error
    }),
  ).rejects.toThrow('test error')
})

it('should resolve a failing job with undefined with SUPPRESS', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.SUPPRESS,
    ...quietCfg,
  })

  const result = await queue.push(async () => {
    throw new Error('suppressed error')
  })

  expect(result).toBeUndefined()
})

it('should keep running queued jobs after an error with SUPPRESS', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.SUPPRESS,
    ...quietCfg,
  })

  const r1 = await queue.push(async () => {
    throw new Error('suppressed')
  })
  const r2 = await queue.push(async () => 'success')

  expect([r1, r2]).toEqual([undefined, 'success'])
})

it('should resolve push when the job starts with resolveOn start', async () => {
  const queue = new PQueue({
    concurrency: 1,
    resolveOn: 'start',
    ...quietCfg,
  })

  let jobStarted = false
  let jobCompleted = false

  const pushPromise = queue.push(async () => {
    jobStarted = true
    await pDelay(50)
    jobCompleted = true
    return 'result'
  })

  // Push should resolve when job starts, not when it completes
  await pushPromise
  expect(jobStarted).toBe(true)
  expect(jobCompleted).toBe(false)

  await queue.onIdle()
  expect(jobCompleted).toBe(true)
})

it('should resolve push with undefined with resolveOn start', async () => {
  const queue = new PQueue({
    concurrency: 1,
    resolveOn: 'start',
    ...quietCfg,
  })

  const result = await queue.push(async () => 'my result')
  expect(result).toBeUndefined()
})

it('should not reject push on a job error with resolveOn start', async () => {
  const queue = new PQueue({
    concurrency: 1,
    resolveOn: 'start',
    ...quietCfg,
  })

  // Should not throw
  await queue.push(async () => {
    await pDelay(10)
    throw new Error('this error should not propagate')
  })

  await queue.onIdle()
})

it('should report an empty queue as idle and resolve onIdle right away', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  expect(queue.queueSize).toBe(0)
  expect(queue.inFlight).toBe(0)
  expect(await pState(queue.onIdle())).toBe('resolved')
})

it('should wait in onIdle for the running job', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  void queue.push(async () => {
    await pDelay(50)
    return 'done'
  })

  await pDelay(5) // Ensure job started
  expect(queue.inFlight).toBe(1)

  const start = nowUnixMillis()
  await queue.onIdle()
  expect(nowUnixMillis() - start).toBeGreaterThanOrEqual(40)
  expect(queue.inFlight).toBe(0)
})

it('should wait in onIdle for the queued jobs', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  void queue.push(async () => await pDelay(20))
  void queue.push(async () => await pDelay(20))
  void queue.push(async () => await pDelay(20))

  await pDelay(5)
  expect(queue.queueSize).toBe(2)

  const start = nowUnixMillis()
  await queue.onIdle()
  expect(nowUnixMillis() - start).toBeGreaterThanOrEqual(50)
})

it('should resolve every onIdle listener', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  void queue.push(async () => await pDelay(30))

  await pDelay(5)

  const resolved: number[] = []
  const p1 = queue.onIdle().then(() => resolved.push(1))
  const p2 = queue.onIdle().then(() => resolved.push(2))
  const p3 = queue.onIdle().then(() => resolved.push(3))

  await Promise.all([p1, p2, p3])
  expect(resolved.sort(comparators.numericAsc)).toEqual([1, 2, 3])
})

it('should run all 100 jobs with concurrency 5', async () => {
  const queue = new PQueue({ concurrency: 5, ...quietCfg })
  const executed = new Set<number>()

  const promises: Promise<number>[] = []
  for (let i = 0; i < 100; i++) {
    promises.push(
      queue.push(async () => {
        await pDelay(Math.random() * 10)
        executed.add(i)
        return i
      }),
    )
  }

  const results = await Promise.all(promises)

  expect(results).toHaveLength(100)
  expect(executed.size).toBe(100)
  for (let i = 0; i < 100; i++) {
    expect(executed.has(i)).toBe(true)
  }
})

it('should run every job over rapid push and complete rounds', async () => {
  const queue = new PQueue({ concurrency: 2, ...quietCfg })
  const executed: number[] = []

  for (let round = 0; round < 10; round++) {
    const promises: Promise<void>[] = []
    for (let i = 0; i < 5; i++) {
      const id = round * 5 + i
      promises.push(
        queue.push(async () => {
          await pDelay(1)
          executed.push(id)
        }),
      )
    }
    await Promise.all(promises)
  }

  expect(executed).toHaveLength(50)
  expect(new Set(executed).size).toBe(50)
})

it('should run every job when some fail with SUPPRESS', async () => {
  const queue = new PQueue({
    concurrency: 3,
    errorMode: ErrorMode.SUPPRESS,
    ...quietCfg,
  })
  const executed: number[] = []

  const promises: Promise<unknown>[] = []
  for (let i = 0; i < 30; i++) {
    promises.push(
      queue.push(async () => {
        await pDelay(Math.random() * 5)
        executed.push(i)
        if (i % 3 === 0) {
          throw new Error(`error ${i}`)
        }
        return i
      }),
    )
  }

  await Promise.all(promises)
  expect(executed).toHaveLength(30)
})

it('should resolve a job returning undefined with undefined', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const result = await queue.push(async () => undefined)
  expect(result).toBeUndefined()
})

it('should resolve a job returning null with null', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const result = await queue.push(async () => null)
  expect(result).toBeNull()
})

it('should resolve a job returning a promise with its value', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  // Test that nested promises are properly unwrapped
  const nestedPromise = Promise.resolve('nested')
  const result = await queue.push(() => nestedPromise)
  expect(result).toBe('nested')
})

it('should keep running queued jobs after a job throws synchronously with SUPPRESS', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.SUPPRESS,
    ...quietCfg,
  })
  let executed = false

  // oxlint-disable-next-line typescript/promise-function-async -- the job must throw synchronously
  function syncThrow(): Promise<void> {
    throw new Error('sync throw')
  }

  // First push - synchronous throw (handled gracefully)
  await queue.push(syncThrow)

  // Queue should continue working
  const result = await queue.push(async () => {
    executed = true
    return 'success'
  })

  expect(result).toBe('success')
  expect(executed).toBe(true)

  // Wait for queue to fully settle
  await queue.onIdle()
  expect(queue.inFlight).toBe(0)
})

it('should run a job pushed while onIdle is pending', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  void queue.push(async () => await pDelay(20))

  const onIdlePromise = queue.onIdle()

  // Push another job while waiting for idle
  const lateJob = queue.push(async () => 'late result')

  await onIdlePromise

  // The late job should complete
  const result = await lateJob
  expect(result).toBe('late result')
})

it('should run a job pushed from inside another job', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })
  const executed: string[] = []

  await queue.push(async () => {
    executed.push('outer-start')

    // Push from within a job
    void queue.push(async () => {
      executed.push('inner')
    })

    await pDelay(10)
    executed.push('outer-end')
  })

  await queue.onIdle()

  expect(executed).toContain('outer-start')
  expect(executed).toContain('outer-end')
  expect(executed).toContain('inner')
})

it('should resolve the other jobs when one job rejects with concurrency 2', async () => {
  const queue = new PQueue({
    concurrency: 2,
    errorMode: ErrorMode.THROW_IMMEDIATELY,
    ...quietCfg,
  })

  const results: { id: number; status: 'success' | 'error' }[] = []

  const promises = [
    queue
      .push(async () => await pDelay(10, 'a'))
      .then(
        () => results.push({ id: 1, status: 'success' }),
        () => results.push({ id: 1, status: 'error' }),
      ),
    queue
      .push(async () => {
        await pDelay(5)
        throw new Error('fail')
      })
      .then(
        () => results.push({ id: 2, status: 'success' }),
        () => results.push({ id: 2, status: 'error' }),
      ),
    queue
      .push(async () => await pDelay(15, 'c'))
      .then(
        () => results.push({ id: 3, status: 'success' }),
        () => results.push({ id: 3, status: 'error' }),
      ),
  ]

  await Promise.all(promises)

  expect(results.find(r => r.id === 1)?.status).toBe('success')
  expect(results.find(r => r.id === 2)?.status).toBe('error')
  expect(results.find(r => r.id === 3)?.status).toBe('success')
})

it('should run the remaining jobs in order after a rejection with THROW_IMMEDIATELY', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.THROW_IMMEDIATELY,
    ...quietCfg,
  })

  const executed: number[] = []

  // Queue several jobs, one will fail
  const p1 = queue
    .push(async () => {
      executed.push(1)
      throw new Error('fail')
    })
    .catch(() => {})

  const p2 = queue.push(async () => {
    executed.push(2)
    return 2
  })

  const p3 = queue.push(async () => {
    executed.push(3)
    return 3
  })

  await p1
  expect(await p2).toBe(2)
  expect(await p3).toBe(3)

  expect(executed).toEqual([1, 2, 3])
})

it('should reject push for both a returned rejected promise and a thrown error', async () => {
  const queue = new PQueue({
    concurrency: 1,
    errorMode: ErrorMode.THROW_IMMEDIATELY,
    ...quietCfg,
  })

  // Function returning a rejected promise (non-async to test this path)
  await expect(queue.push(() => Promise.reject(new Error('rejected promise')))).rejects.toThrow(
    'rejected promise',
  )

  // Async function that throws
  await expect(
    queue.push(async () => {
      throw new Error('thrown error')
    }),
  ).rejects.toThrow('thrown error')

  // Queue should still work
  expect(await queue.push(async () => 'ok')).toBe('ok')
})

it('should run all 500 immediately resolving jobs and end empty', async () => {
  const queue = new PQueue({ concurrency: 5, ...quietCfg })
  const count = 500
  const executed = new Set<number>()

  const promises = Array.from({ length: count }, (_, i) =>
    queue.push(async () => {
      executed.add(i)
      return i
    }),
  )

  await Promise.all(promises)

  expect(executed.size).toBe(count)
  expect(queue.queueSize).toBe(0)
  expect(queue.inFlight).toBe(0)
})

it('should resolve push with the job result with resolveOn finish', async () => {
  const queue = new PQueue({
    concurrency: 1,
    resolveOn: 'finish',
    ...quietCfg,
  })

  const result = await queue.push(async () => {
    await pDelay(10)
    return 'finished'
  })

  expect(result).toBe('finished')
})

it('should resolve onIdle again after each new job', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  void queue.push(async () => await pDelay(20))
  await queue.onIdle()

  void queue.push(async () => await pDelay(20))
  await queue.onIdle()

  void queue.push(async () => await pDelay(20))
  await queue.onIdle()

  expect(queue.inFlight).toBe(0)
  expect(queue.queueSize).toBe(0)
})

it('should resolve a job with the same object reference it returns', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  const complexResult = {
    nested: { value: 42, arr: [1, 2, 3] },
    fn: () => 'hello',
    // oxlint-disable-next-line no-restricted-globals -- a native Date is part of the complex result
    date: new Date('2024-01-01'),
  }

  const result = await queue.push(async () => complexResult)

  expect(result).toBe(complexResult) // Same reference
  expect(result.nested.value).toBe(42)
})

it('should reject push on a job error by default', async () => {
  const queue = new PQueue({ concurrency: 1, ...quietCfg })

  await expect(
    queue.push(async () => {
      throw new Error('test')
    }),
  ).rejects.toThrow('test')
})

it('should log debug messages with inFlight when logLevel is debug', async () => {
  const debugMessages: string[] = []
  const mockLogger = commonLoggerCreate(entry => {
    if (entry.level === 'debug') debugMessages.push(String(entry.msg))
  })

  // With logLevel: 'debug', createCommonLoggerAtLevel returns the original logger unchanged
  const queue = new PQueue({ concurrency: 1, logger: mockLogger, logLevel: 'debug' })
  await queue.push(async () => 'result')
  await queue.onIdle()

  expect(debugMessages.length).toBeGreaterThan(0)
  expect(debugMessages.some(m => m.includes('inFlight'))).toBe(true)
})

it('should log a job error only when it is suppressed', async () => {
  const errors: unknown[] = []
  const mockLogger = commonLoggerCreate(entry => {
    if (entry.level === 'error') errors.push(entry.err)
  })

  // THROW_IMMEDIATELY: error is re-thrown, NOT logged
  const queue1 = new PQueue({
    concurrency: 1,
    logger: mockLogger,
    errorMode: ErrorMode.THROW_IMMEDIATELY,
  })

  try {
    await queue1.push(async () => {
      throw new Error('thrown error')
    })
  } catch {
    // expected
  }

  expect(errors).toHaveLength(0) // Not logged because it's re-thrown

  // SUPPRESS: error is logged, not re-thrown
  const queue2 = new PQueue({
    concurrency: 1,
    logger: mockLogger,
    errorMode: ErrorMode.SUPPRESS,
  })

  const suppressedError = new Error('suppressed error')
  await queue2.push(async () => {
    throw suppressedError
  })

  expect(errors).toContain(suppressedError) // Logged because it's suppressed
})
