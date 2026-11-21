// Older browsers and HTTP previews can still coordinate through an origin-wide
// read/write transaction when the Web Locks API is unavailable.
function withStorageTransaction<T>(action: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('moc-request-drafts', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('locks')
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject(new Error('Draft storage is blocked.'))
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction('locks', 'readwrite')
      const request = transaction.objectStore('locks').count()
      transaction.oncomplete = () => database.close()
      transaction.onabort = () => { database.close(); reject(transaction.error) }
      request.onsuccess = () => {
        try { resolve(action()) } catch (error) { reject(error) }
      }
    }
  })
}

export async function withDraftLock<T>(key: string, action: () => T): Promise<T> {
  let started = false
  function run(): T {
    started = true
    return action()
  }

  try {
    if (globalThis.navigator?.locks) return await navigator.locks.request(key, run)
    if (globalThis.indexedDB) return await withStorageTransaction(run)
  } catch (error) {
    if (started) throw error
    if (globalThis.navigator?.locks && globalThis.indexedDB) {
      try { return await withStorageTransaction(run) } catch (fallbackError) {
        if (started) throw fallbackError
      }
    }
  }

  // Private or blocked storage can leave only synchronous session storage.
  return run()
}
