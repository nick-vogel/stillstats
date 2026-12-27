/**
 * One object store in the extension origin's IndexedDB, in a database of its own: runs one request
 * in it, resolving with the request's result once its transaction commits and rejecting if it
 * aborts. The background keeps here what must outlive an idle stop, as `indexedDbInstallHold` says.
 */
export function indexedDbStore(
  indexedDB: IDBFactory,
  { database: name, store }: { database: string; store: string },
) {
  function opened(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(store)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  return async <T>(
    mode: IDBTransactionMode,
    requestOf: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const database = await opened()
    try {
      return await new Promise<T>((resolve, reject) => {
        // Strict, so a value counts as kept only once it is on disk, not just handed to the OS.
        const transaction = database.transaction(store, mode, { durability: 'strict' })
        const request = requestOf(transaction.objectStore(store))
        transaction.oncomplete = () => resolve(request.result)
        transaction.onabort = () => reject(transaction.error)
      })
    } finally {
      database.close()
    }
  }
}
