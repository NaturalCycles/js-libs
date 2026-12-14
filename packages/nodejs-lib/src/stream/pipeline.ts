import { Readable } from 'node:stream'
import type { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { createGzip, createUnzip, createZstdCompress, createZstdDecompress } from 'node:zlib'
import type { ZlibOptions, ZstdOptions } from 'node:zlib'
import { createAbortableSignal } from '@naturalcycles/js-lib'
import { _passthroughPredicate } from '@naturalcycles/js-lib/types'
import type {
  AbortableAsyncMapper,
  AbortableMapper,
  AsyncIndexedMapper,
  AsyncPredicate,
  END,
  IndexedMapper,
  Integer,
  NonEmptyArray,
  NonNegativeInteger,
  PositiveInteger,
  Predicate,
  SKIP,
} from '@naturalcycles/js-lib/types'
import { fs2 } from '../fs/fs2.js'
import { zip2 } from '../zip/zip2.js'
import {
  assertCloudStorageUrl,
  createCloudStorageReadStream,
  createCloudStorageWriteStream,
  isCloudStorageUrl,
} from './cloudStorageStream.js'
import { createReadStreamAsNDJson } from './ndjson/createReadStreamAsNDJson.js'
import { transformJsonParse } from './ndjson/transformJsonParse.js'
import { transformToNDJson } from './ndjson/transformToNDJson.js'
import { createReadableFromAsync } from './readable/createReadable.js'
import type {
  ReadableTyped,
  TransformOptions,
  TransformTyped,
  WritableTyped,
} from './stream.model.js'
import { PIPELINE_GRACEFUL_ABORT } from './stream.util.js'
import { transformChunk } from './transform/transformChunk.js'
import { transformFilterSync } from './transform/transformFilter.js'
import { transformFlatten, transformFlattenIfNeeded } from './transform/transformFlatten.js'
// oxlint-disable-next-line import/no-cycle -- intentional cycle
import { transformFork } from './transform/transformFork.js'
import { transformLimit } from './transform/transformLimit.js'
import { transformLogProgress } from './transform/transformLogProgress.js'
import type { TransformLogProgressOptions } from './transform/transformLogProgress.js'
import { transformMap } from './transform/transformMap.js'
import type { TransformMapOptions } from './transform/transformMap.js'
import { transformMapSimple } from './transform/transformMapSimple.js'
import type { TransformMapSimpleOptions } from './transform/transformMapSimple.js'
import { transformMapSync } from './transform/transformMapSync.js'
import type { TransformMapSyncOptions } from './transform/transformMapSync.js'
import { transformOffset } from './transform/transformOffset.js'
import type { TransformOffsetOptions } from './transform/transformOffset.js'
import { transformSplitOnNewline } from './transform/transformSplit.js'
import { transformTap, transformTapSync } from './transform/transformTap.js'
import { transformThrottle } from './transform/transformThrottle.js'
import type { TransformThrottleOptions } from './transform/transformThrottle.js'
import { transformThrottleByRSS } from './transform/transformThrottleByRSS.js'
import type { TransformThrottleByRSSOptions } from './transform/transformThrottleByRSS.js'
import { writablePushToArray } from './writable/writablePushToArray.js'
import { writableVoid } from './writable/writableVoid.js'

export class Pipeline<T = unknown> {
  private readonly source: Readable
  private transforms: NodeJS.ReadWriteStream[] = []
  private destination?: NodeJS.WritableStream
  private readableLimit?: Integer

  // oxlint-disable-next-line no-unused-private-class-members
  private objectMode: boolean
  private abortableSignal = createAbortableSignal()

  private constructor(source: ReadableTyped<T>, objectMode = true) {
    this.source = source
    this.objectMode = objectMode
  }

  static from<T>(source: ReadableTyped<T>): Pipeline<T> {
    return new Pipeline(source)
  }

  /**
   * Useful in cases when Readable is not immediately available,
   * but only available after an async operation is completed.
   * Implemented via a proxy Transform, which should be transparent.
   */
  static fromAsyncReadable<T = unknown>(fn: () => Promise<ReadableTyped<T>>): Pipeline<T> {
    return new Pipeline(createReadableFromAsync(fn))
  }

  static fromWeb<T>(webReadableStream: WebReadableStream<T>): Pipeline<T> {
    return new Pipeline(Readable.fromWeb(webReadableStream))
  }

  /**
   * Technically same as `fromIterable` (since Array is Iterable),
   * but named a bit friendlier.
   */
  static fromArray<T>(input: readonly T[]): Pipeline<T> {
    return new Pipeline(Readable.from(input))
  }

  static fromIterable<T>(input: Iterable<T> | AsyncIterable<T>): Pipeline<T> {
    return new Pipeline(Readable.from(input))
  }

  /**
   * sourceFilePath can be a local file path, or a Cloud Storage url (`gs://bucket/path/to/file`),
   * see `fromCloudStorageFile`.
   */
  static fromNDJsonFile<T>(sourceFilePath: string): Pipeline<T> {
    // Important that createReadStreamAsNDJson function is used
    // (and not Pipeline set of individual transforms),
    // because createReadStreamAsNDJson returns a Readable,
    // hence it allows to apply .take(limit) on it
    // e.g like Pipeline.fromNDJsonFile().limitSource(limit)
    return new Pipeline<T>(createReadStreamAsNDJson(sourceFilePath))
  }

  /**
   * sourceFilePath can be a local file path, or a Cloud Storage url (`gs://bucket/path/to/file`),
   * see `fromCloudStorageFile`.
   */
  static fromFile(sourceFilePath: string): Pipeline<Uint8Array> {
    if (isCloudStorageUrl(sourceFilePath)) return Pipeline.fromCloudStorageFile(sourceFilePath)

    return new Pipeline(
      fs2.createReadStream(sourceFilePath, {
        highWaterMark: 256 * 1024, // 64KB had no observed speedup over the default; 256KB is +6-12% end-to-end on ~9KB rows, neutral on ~180B rows, 1MB brings nothing more
      }),
      false,
    )
  }

  /**
   * Reads the Cloud Storage file at the given url (`gs://bucket/path/to/file`) as a binary stream.
   * Same as `fromFile`, but it throws if the url does not start with `gs://`.
   *
   * Requires `@naturalcycles/cloud-storage-lib` to be installed, it is an optional peer dependency.
   * Its default storage is used (see `getDefaultCloudStorage` there):
   * it authenticates with Application Default Credentials, and it is in-memory when APP_ENV=test.
   */
  static fromCloudStorageFile(url: string): Pipeline<Uint8Array> {
    return new Pipeline(createCloudStorageReadStream(url), false)
  }

  /**
   * Same as `fromNDJsonFile`, but it throws if the url does not start with `gs://`.
   * See `fromCloudStorageFile` for the requirements.
   */
  static fromCloudStorageNDJsonFile<T>(url: string): Pipeline<T> {
    assertCloudStorageUrl(url)
    // createReadStreamAsNDJson is used for the same reason as in fromNDJsonFile
    return new Pipeline<T>(createReadStreamAsNDJson(url))
  }

  /**
   * Limits the source Readable, but using `.take(limit)` on it.
   * This is THE preferred way of limiting the source.
   */
  limitSource(limit: NonNegativeInteger | undefined): this {
    this.readableLimit = limit
    return this
  }

  /**
   * If possible - STRONGLY PREFER applying `.take(limit)` on the source Readable,
   * as it's a clean graceful way of limiting the Readable. Example:
   *
   * Pipeline.from(myReadable.take(10))
   *
   * or
   *
   * Pipeline
   *   .from(myReadable)
   *   .limitSource(10)
   *
   * If applying `take` on Readable is not possible - use this method at your own risk.
   * Why warning?
   * The limit works by aborting the stream, and then catching the error - certainly
   * less clean than `.take()` on the source.
   */
  limit(limit: NonNegativeInteger | undefined): this {
    if (!this.transforms.length) {
      console.warn(
        `Pipeline.limit was used as a very first Transfrom - please use Pipeline.limitSource instead`,
      )
      this.limitSource(limit)
      return this
    }

    this.transforms.push(
      transformLimit({
        limit,
        signal: this.abortableSignal,
      }),
    )
    return this
  }

  chunk(chunkSize: PositiveInteger, opt?: TransformOptions): Pipeline<NonEmptyArray<T>> {
    this.transforms.push(transformChunk(chunkSize, opt))
    return this as any
  }

  flatten<TO>(this: Pipeline<readonly TO[]>): Pipeline<TO> {
    this.transforms.push(transformFlatten())
    return this as any
  }

  flattenIfNeeded(): Pipeline<T extends readonly (infer TO)[] ? TO : T> {
    this.transforms.push(transformFlattenIfNeeded())
    return this as any
  }

  // TransformLogProgressOptions intentionally doesn't have <T> passed, as it's inconvenient in many cases
  logProgress(opt?: TransformLogProgressOptions): this {
    this.transforms.push(transformLogProgress(opt))
    return this
  }

  map<TO>(
    mapper: AbortableAsyncMapper<T, TO | typeof SKIP | typeof END>,
    opt?: TransformMapOptions<T, TO>,
  ): Pipeline<TO> {
    this.transforms.push(
      transformMap(mapper, {
        ...opt,
        signal: this.abortableSignal,
      }),
    )
    return this as any
  }

  mapSync<TO>(
    mapper: IndexedMapper<T, TO | typeof SKIP | typeof END>,
    opt?: TransformMapSyncOptions,
  ): Pipeline<TO> {
    this.transforms.push(
      transformMapSync(mapper, {
        ...opt,
        signal: this.abortableSignal,
      }),
    )
    return this as any
  }

  mapSimple<TO>(mapper: IndexedMapper<T, TO>, opt?: TransformMapSimpleOptions): Pipeline<TO> {
    this.transforms.push(transformMapSimple(mapper, opt))
    return this as any
  }

  filter(asyncPredicate: AsyncPredicate<T>, opt?: TransformMapOptions): this {
    this.transforms.push(
      transformMap(v => v, {
        asyncPredicate,
        ...opt,
        signal: this.abortableSignal,
      }),
    )
    return this
  }

  filterSync(predicate: Predicate<T>, opt?: TransformOptions): this {
    this.transforms.push(transformFilterSync(predicate, opt))
    return this
  }

  offset(opt: TransformOffsetOptions): this {
    this.transforms.push(transformOffset(opt))
    return this
  }

  tap(fn: AsyncIndexedMapper<T, void>, opt?: TransformOptions): this {
    this.transforms.push(transformTap(fn, opt))
    return this
  }

  tapSync(fn: IndexedMapper<T, void>, opt?: TransformOptions): this {
    this.transforms.push(transformTapSync(fn, opt))
    return this
  }

  throttle(opt: TransformThrottleOptions): this {
    this.transforms.push(transformThrottle(opt))
    return this
  }

  throttleByRSS(opt: TransformThrottleByRSSOptions): this {
    this.transforms.push(transformThrottleByRSS(opt))
    return this
  }

  transform<TO>(transform: TransformTyped<T, TO>): Pipeline<TO> {
    this.transforms.push(transform)
    return this as any
  }

  /**
   * Helper method to add multiple transforms at once.
   * Not type safe! Prefer using singular `transform()` multiple times for type safety.
   */
  transformMany<TO>(transforms: readonly Transform[]): Pipeline<TO> {
    this.transforms.push(...transforms)
    return this as any
  }

  fork(fn: (pipeline: Pipeline<T>) => Promise<void>, opt?: TransformOptions): this {
    this.transforms.push(transformFork(fn, opt))
    return this
  }

  /**
   * Utility method just to conveniently type-cast the current Pipeline type.
   * No runtime effect.
   */
  typeCastAs<TO>(): Pipeline<TO> {
    return this as any
  }

  setObjectMode(objectMode: boolean): this {
    this.objectMode = objectMode
    return this
  }

  /**
   * Transform the stream of Objects into a stream of JSON lines.
   * Technically, it goes into objectMode=false, so it's a binary stream at the end.
   */
  toNDJson(): Pipeline<Uint8Array> {
    this.transforms.push(transformToNDJson())
    this.objectMode = false
    return this as any
  }

  parseNDJson<TO = unknown>(this: Pipeline<Uint8Array>): Pipeline<TO> {
    // It was said that transformJsonParse() separately is 10% or more slower than .map(line => JSON.parse(line))
    // Measured again on Node 24: the opposite, transformJsonParse() is 1.5x faster (Readable.map costs ~1µs per row), see createReadStreamAsNDJson
    this.transforms.push(transformSplitOnNewline(), transformJsonParse())
    this.objectMode = true
    return this as any
  }

  splitOnNewline(this: Pipeline<Uint8Array>): Pipeline<Buffer> {
    // Input: objectMode=false - binary stream
    // Output: objectMode=true - stream of Buffer objects (which are also strings?)
    this.transforms.push(transformSplitOnNewline())
    this.objectMode = true
    return this as any
  }

  parseJson<TO = unknown>(
    this: Pipeline<Buffer> | Pipeline<Uint8Array> | Pipeline<string>,
  ): Pipeline<TO> {
    // Input: objectMode=false - takes a stream of strings one by one
    // Output: objectMode=true - stream of json-parsed Objects
    this.transforms.push(transformJsonParse())
    this.objectMode = true
    return this as any
  }

  gzip(this: Pipeline<Uint8Array>, opt?: ZlibOptions): Pipeline<Uint8Array> {
    this.transforms.push(
      createGzip({
        // chunkSize: 64 * 1024, // no observed speedup
        ...opt,
      }),
    )
    this.objectMode = false
    return this
  }

  gunzip(this: Pipeline<Uint8Array>, opt?: ZlibOptions): Pipeline<Uint8Array> {
    this.transforms.push(
      createUnzip({
        chunkSize: 256 * 1024, // 64KB: speedup from ~3200 to 3800 rps! 256KB: +6-8% more on ~9KB rows, neutral on ~180B rows
        ...opt,
      }),
    )
    this.objectMode = false
    return this
  }

  zstdCompress(
    this: Pipeline<Uint8Array>,
    level?: Integer, // defaults to 3
    opt?: ZstdOptions,
  ): Pipeline<Uint8Array> {
    this.transforms.push(createZstdCompress(zip2.zstdLevelToOptions(level, opt)))
    this.objectMode = false
    return this
  }

  zstdDecompress(this: Pipeline<Uint8Array>, opt?: ZstdOptions): Pipeline<Uint8Array> {
    this.transforms.push(
      createZstdDecompress({
        chunkSize: 256 * 1024, // tested: 256KB is +10-12% over 64KB on ~9KB rows, neutral on ~180B rows
        ...opt,
      }),
    )
    this.objectMode = false
    return this
  }

  async toArray(opt?: TransformOptions): Promise<T[]> {
    const arr: T[] = []
    this.destination = writablePushToArray(arr, opt)
    await this.run()
    return arr
  }

  /**
   * Same as `toFile`, but it rejects if the url does not start with `gs://`.
   * See `fromCloudStorageFile` for the requirements.
   */
  async toCloudStorageFile(url: string): Promise<void> {
    this.requireCloudStorageUrl(url)
    await this.toFile(url)
  }

  /**
   * outputFilePath can be a local file path, or a Cloud Storage url (`gs://bucket/path/to/file`),
   * see `fromCloudStorageFile` for the requirements.
   */
  async toFile(outputFilePath: string): Promise<void> {
    this.destination = await this.createFileWriteStream(outputFilePath)
    await this.run()
  }

  /**
   * Same as `toNDJsonFile`, but it rejects if the url does not start with `gs://`.
   * See `fromCloudStorageFile` for the requirements.
   */
  async toCloudStorageNDJsonFile(url: string, level?: Integer): Promise<void> {
    this.requireCloudStorageUrl(url)
    await this.toNDJsonFile(url, level)
  }

  /**
   * level corresponds to zstd compression level (if filename ends with .zst),
   * or gzip compression level (if filename ends with .gz).
   * Default levels are:
   * gzip: 6
   * zlib: 3 (optimized for throughput, not size, may be larger than gzip at its default level)
   *
   * outputFilePath can be a local file path, or a Cloud Storage url (`gs://bucket/path/to/file`),
   * see `fromCloudStorageFile` for the requirements.
   */
  async toNDJsonFile(outputFilePath: string, level?: Integer): Promise<void> {
    this.transforms.push(transformToNDJson())
    if (outputFilePath.endsWith('.gz')) {
      this.transforms.push(
        createGzip({
          level,
          // chunkSize: 64 * 1024, // no observed speedup
        }),
      )
    } else if (outputFilePath.endsWith('.zst')) {
      this.transforms.push(createZstdCompress(zip2.zstdLevelToOptions(level)))
    }
    this.destination = await this.createFileWriteStream(outputFilePath)
    await this.run()
  }

  async to(destination: WritableTyped<T>): Promise<void> {
    this.destination = destination
    await this.run()
  }

  async forEach(
    fn: AbortableAsyncMapper<T, void>,
    opt: TransformMapOptions<T, void> & TransformLogProgressOptions<T> = {},
  ): Promise<void> {
    this.transforms.push(
      transformMap(fn, {
        predicate: opt.logEvery ? _passthroughPredicate : undefined, // for the logger to work
        ...opt,
        signal: this.abortableSignal,
      }),
    )
    if (opt.logEvery) {
      this.transforms.push(transformLogProgress(opt))
    }
    await this.run()
  }

  async forEachSync(
    fn: AbortableMapper<T, void>,
    opt: TransformMapSyncOptions<T, void> & TransformLogProgressOptions<T> = {},
  ): Promise<void> {
    this.transforms.push(
      transformMapSync(fn, {
        predicate: opt.logEvery ? _passthroughPredicate : undefined, // for the logger to work
        ...opt,
        signal: this.abortableSignal,
      }),
    )
    if (opt.logEvery) {
      this.transforms.push(transformLogProgress(opt))
    }
    await this.run()
  }

  async run(): Promise<void> {
    this.destination ||= writableVoid()
    let { source } = this
    if (this.readableLimit) {
      source = source.take(this.readableLimit)
    }

    try {
      await pipeline([source, ...this.transforms, this.destination], {
        signal: this.abortableSignal,
      })
    } catch (err) {
      // The abort reason is checked on the signal rather than on `err.cause`: when the source has
      // already emitted `end` by the time the abort lands (small `Readable.from` sources), node's
      // pipeline reports ERR_STREAM_PREMATURE_CLOSE without a cause instead of the AbortError.
      if (this.isGracefullyAborted()) {
        console.log('pipeline gracefully aborted') // todo: this message may be removed later
        return
      }
      throw err
    }
  }

  private isGracefullyAborted(): boolean {
    const { aborted, reason } = this.abortableSignal
    return aborted && reason instanceof Error && reason.message === PIPELINE_GRACEFUL_ABORT
  }

  /**
   * Returns a Writable for a local file, or for a Cloud Storage file if outputFilePath is a `gs://` url.
   */
  private async createFileWriteStream(outputFilePath: string): Promise<NodeJS.WritableStream> {
    try {
      if (isCloudStorageUrl(outputFilePath)) {
        return await createCloudStorageWriteStream(outputFilePath)
      }

      fs2.ensureFile(outputFilePath)

      return fs2.createWriteStream(outputFilePath, {
        // highWaterMark: 64 * 1024, // no observed speedup
      })
    } catch (err) {
      // The pipeline does not run, so nothing else closes the source, which can hold an open file
      // or connection. It is destroyed without the error: nothing listens to its 'error' event here.
      this.source.destroy()
      throw err
    }
  }

  private requireCloudStorageUrl(url: string): void {
    try {
      assertCloudStorageUrl(url)
    } catch (err) {
      // Same as in createFileWriteStream: the pipeline does not run, so the source is closed here
      this.source.destroy()
      throw err
    }
  }
}
