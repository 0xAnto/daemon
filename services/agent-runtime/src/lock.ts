/** Lets work with the same key run one after the other. It works only in one process. */
export class KeyedLock {
  private tails = new Map<string, Promise<void>>()

  /** Waits for all earlier holders of the key. The caller must call the returned function when its work ends. */
  async acquire(key: string, signal?: AbortSignal): Promise<() => void> {
    const previous = this.tails.get(key)
    const { promise: released, resolve: release } = Promise.withResolvers<void>()
    // Includes `previous`, because this caller can stop its wait while an earlier holder still works.
    const tail: Promise<void> = Promise.all([previous, released]).then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key)
    })
    this.tails.set(key, tail)
    try {
      await waitFor(previous, signal)
    } catch (err) {
      release()
      throw err
    }
    return release
  }
}

/** Rejects if the signal aborts before the promise resolves. */
async function waitFor(promise: Promise<void> | undefined, signal?: AbortSignal): Promise<void> {
  if (!signal) return promise
  signal.throwIfAborted()
  const abort = Promise.withResolvers<never>()
  const onAbort = () => abort.reject(signal.reason)
  signal.addEventListener('abort', onAbort)
  try {
    await Promise.race([promise, abort.promise])
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}
