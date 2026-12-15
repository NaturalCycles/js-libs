import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { CRC32C, IdempotencyStrategy } from '@google-cloud/storage'
import type { File, Storage, StorageOptions } from '@google-cloud/storage'
import { PassThroughClient } from 'google-auth-library'
import type { Mock } from 'vitest'
import { expect, it, onTestFinished, vi } from 'vitest'
import { CloudStorage } from './cloudStorage.js'

// Creating a client makes no requests, and the clients that make requests to the fake GCS server
// below use PassThroughClient, which does not look up credentials,
// so no credentials are needed in these tests

it('should create a client that retries uploads up to 10 times by default', async () => {
  const { storage } = await CloudStorage.create()

  expect(storage.retryOptions).toMatchObject({
    maxRetries: 10,
    idempotencyStrategy: IdempotencyStrategy.RetryAlways,
  })
})

it('should create a client from a service account with the same default retry options', async () => {
  const { storage } = await CloudStorage.createFromGCPServiceAccount()

  expect(storage.retryOptions).toMatchObject({
    maxRetries: 10,
    idempotencyStrategy: IdempotencyStrategy.RetryAlways,
  })
})

it('should let storageOptions.retryOptions override the default retry options one by one', async () => {
  const { storage } = await CloudStorage.create({
    retryOptions: { maxRetries: 2, maxRetryDelay: 5 },
  })

  expect(storage.retryOptions).toMatchObject({
    maxRetries: 2,
    maxRetryDelay: 5,
    idempotencyStrategy: IdempotencyStrategy.RetryAlways,
  })
})

it('should keep the other storageOptions next to the default retry options', async () => {
  const { storage } = await CloudStorage.create({ projectId: 'some-project' })

  expect(storage.projectId).toBe('some-project')
  expect(storage.retryOptions.maxRetries).toBe(10)
})

it('should upload getFileWriteStream in a single request by default', () => {
  const { storage, createWriteStream } = fakeStorage()

  CloudStorage.createFromStorage(storage).getFileWriteStream('b', 'a/1')

  expect(createWriteStream).toHaveBeenCalledExactlyOnceWith({ chunkSize: undefined })
})

it('should upload getFileWriteStream in chunks of writeStreamChunkSize', () => {
  const { storage, createWriteStream } = fakeStorage()
  const writeStreamChunkSize = 8 * 1024 * 1024

  CloudStorage.createFromStorage(storage, { writeStreamChunkSize }).getFileWriteStream('b', 'a/1')

  expect(createWriteStream).toHaveBeenCalledExactlyOnceWith({ chunkSize: writeStreamChunkSize })
})

it('should retry a saveFile upload that fails with 503, and send the whole content again', async () => {
  const gcs = await startFakeGcs({ failures: 1 })
  const storage = await CloudStorage.create(gcs.storageOptions)

  await storage.saveFile('b', 'a/1', Buffer.from(FILE_CONTENT))

  expect(gcs.requests).toMatchObject([
    { uploadType: 'multipart', status: 503 },
    { uploadType: 'multipart', status: 200 },
  ])
  expect(gcs.requests.every(r => r.body.includes(FILE_CONTENT))).toBe(true)
})

it('should send the custom metadata of saveFile with the upload', async () => {
  const gcs = await startFakeGcs({ failures: 0 })
  const storage = await CloudStorage.create(gcs.storageOptions)

  await storage.saveFile('b', 'a/1', Buffer.from(FILE_CONTENT), {
    metadata: { contentHash: 'abc' },
  })

  expect(gcs.requests).toHaveLength(1)
  expect(gcs.requests[0]!.body).toContain('{"metadata":{"contentHash":"abc"}}')
})

it('should stop retrying a saveFile upload after maxRetries when GCS keeps returning 503', async () => {
  const gcs = await startFakeGcs({ failures: Infinity })
  const storage = await CloudStorage.create({
    ...gcs.storageOptions,
    retryOptions: { maxRetries: 2 },
  })

  await expect(storage.saveFile('b', 'a/1', Buffer.from(FILE_CONTENT))).rejects.toThrow(
    'Service Unavailable',
  )
  expect(gcs.requests).toHaveLength(3)
})

it('should stop retrying a read after maxRetries when GCS keeps returning 503', async () => {
  const gcs = await startFakeGcs({ failures: Infinity })
  const storage = await CloudStorage.create({
    ...gcs.storageOptions,
    retryOptions: { maxRetries: 2 },
  })

  await expect(storage.getFileMetadata('b', 'a/1')).rejects.toThrow('Service Unavailable')
  expect(gcs.requests).toHaveLength(3)
})

it('should stop retrying after maxRetries when a custom retryableErrorFn retries every error', async () => {
  const gcs = await startFakeGcs({ failures: Infinity })
  const storage = await CloudStorage.create({
    ...gcs.storageOptions,
    retryOptions: { maxRetries: 2, retryableErrorFn: () => true },
  })

  await expect(storage.saveFile('b', 'a/1', Buffer.from(FILE_CONTENT))).rejects.toThrow(
    'Service Unavailable',
  )
  expect(gcs.requests).toHaveLength(3)
})

it('should not retry an error that a custom retryableErrorFn does not retry', async () => {
  const gcs = await startFakeGcs({ failures: 1 })
  const storage = await CloudStorage.create({
    ...gcs.storageOptions,
    retryOptions: { retryableErrorFn: () => false },
  })

  await expect(storage.saveFile('b', 'a/1', Buffer.from(FILE_CONTENT))).rejects.toThrow(
    'Service Unavailable',
  )
  expect(gcs.requests).toHaveLength(1)
})

const FILE_CONTENT = 'some file content'

interface FakeGcsRequest {
  uploadType: string | null
  status: number
  body: string
}

async function startFakeGcs(opt: {
  failures: number
}): Promise<{ storageOptions: StorageOptions; requests: FakeGcsRequest[] }> {
  const requests: FakeGcsRequest[] = []
  const crc32c = new CRC32C()
  crc32c.update(Buffer.from(FILE_CONTENT))

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk)

    const status = requests.length < opt.failures ? 503 : 200
    requests.push({
      uploadType: new URL(req.url!, 'http://localhost').searchParams.get('uploadType'),
      status,
      body: Buffer.concat(chunks).toString(),
    })

    const responseBody =
      status === 503
        ? { error: { code: 503, message: 'Service Unavailable' } }
        : { name: 'a/1', bucket: 'b', crc32c: crc32c.toString() }
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(responseBody))
  })

  await new Promise<void>(resolve => server.listen(0, resolve))
  onTestFinished(() => {
    server.closeAllConnections()
    server.close()
  })

  const { port } = server.address() as AddressInfo
  const storageOptions: StorageOptions = {
    apiEndpoint: `http://localhost:${port}`,
    projectId: 'p',
    authClient: new PassThroughClient(),
  }
  return { storageOptions, requests }
}

/**
 * Only the part of Storage that getFileWriteStream calls.
 */
function fakeStorage(): { storage: Storage; createWriteStream: Mock<File['createWriteStream']> } {
  const createWriteStream = vi.fn<File['createWriteStream']>()
  const storage = {
    bucket: () => ({
      file: () => ({ createWriteStream }),
    }),
  } as any as Storage

  return { storage, createWriteStream }
}
