export const DATABASE_NAME = 'agro-pwa'
export const DATABASE_VERSION = 2

export const STORE_NAMES = {
  crops: 'cultivos',
  activities: 'avances',
  photos: 'fotografias',
  syncQueue: 'colaSincronizacion',
  userCrops: 'cultivosUsuario',
  userActivities: 'avancesUsuario',
  userParcels: 'parcelasUsuario',
  userCatalogs: 'catalogosUsuario',
  userDashboard: 'resumenUsuario',
  userSyncQueue: 'colaSincronizacionUsuario',
  userSyncSettings: 'preferenciasSincronizacionUsuario',
}

const storeDefinitions = {
  [STORE_NAMES.crops]: ['updatedAt', 'syncStatus'],
  [STORE_NAMES.activities]: ['cultivoId', 'updatedAt', 'syncStatus'],
  [STORE_NAMES.photos]: ['avanceId', 'updatedAt', 'syncStatus'],
  [STORE_NAMES.syncQueue]: ['status', 'entityType', 'createdAt'],
}

const userStoreDefinitions = {
  [STORE_NAMES.userCrops]: ['userId', 'syncStatus'],
  [STORE_NAMES.userActivities]: ['userId', 'syncStatus', 'cultivoId'],
  [STORE_NAMES.userParcels]: ['userId', 'syncStatus'],
  [STORE_NAMES.userCatalogs]: ['userId', 'catalogType'],
  [STORE_NAMES.userDashboard]: ['userId'],
  [STORE_NAMES.userSyncQueue]: ['userId', 'status', 'entityType', 'createdAt'],
  [STORE_NAMES.userSyncSettings]: ['userId'],
}

function assertStoreName(storeName) {
  if (!Object.values(STORE_NAMES).includes(storeName)) {
    throw new Error(`Almacén de IndexedDB no válido: ${storeName}`)
  }
}

function createUserStore(database, storeName, indexes) {
  const store = database.createObjectStore(storeName, { keyPath: 'storageKey' })
  store.createIndex('userId', 'userId')
  store.createIndex('userAndId', ['userId', 'id'], { unique: true })
  indexes.forEach((indexName) => {
    if (indexName !== 'userId') store.createIndex(indexName, indexName)
  })
}

function createStore(database, storeName, indexes) {
  const store = database.createObjectStore(storeName, { keyPath: 'id' })
  indexes.forEach((indexName) => store.createIndex(indexName, indexName))
}

export function openAgroDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    let bloqueada = false
    request.onblocked = () => {
      bloqueada = true
      reject(new Error('Otra pestaña está usando una versión anterior del almacenamiento. Cierra esa pestaña y reintenta; no borres los datos del dispositivo.'))
    }

    request.onupgradeneeded = () => {
      const database = request.result

      Object.entries(storeDefinitions).forEach(([storeName, indexes]) => {
        if (!database.objectStoreNames.contains(storeName)) {
          createStore(database, storeName, indexes)
        }
      })

      Object.entries(userStoreDefinitions).forEach(([storeName, indexes]) => {
        if (!database.objectStoreNames.contains(storeName)) {
          createUserStore(database, storeName, indexes)
        }
      })
    }

    request.onsuccess = () => {
      if (bloqueada) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
}

function createRecord(record) {
  const timestamp = new Date().toISOString()

  return {
    ...record,
    id: record.id ?? crypto.randomUUID(),
    createdAt: record.createdAt ?? timestamp,
    updatedAt: timestamp,
  }
}

export async function saveRecord(storeName, record) {
  assertStoreName(storeName)
  const database = await openAgroDatabase()
  const value = createRecord(record)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    const request = transaction.objectStore(storeName).put(value)

    request.onsuccess = () => resolve(value)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function getRecord(storeName, id) {
  assertStoreName(storeName)
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).get(id)

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function deleteRecord(storeName, id) {
  assertStoreName(storeName)
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    const request = transaction.objectStore(storeName).delete(id)

    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

function validarUsuario(userId) {
  const id = String(userId ?? '').trim()
  if (!id) throw new Error('Se requiere una cuenta para acceder al almacenamiento local.')
  return id
}

function storageKey(userId, id) {
  return `${validarUsuario(userId)}:${String(id)}`
}

function assertUserStore(storeName) {
  if (!Object.hasOwn(userStoreDefinitions, storeName)) {
    throw new Error(`Almacén de usuario no válido: ${storeName}`)
  }
}

export async function guardarRegistroUsuario(storeName, userId, record) {
  assertUserStore(storeName)
  const ownerId = validarUsuario(userId)
  const value = {
    ...record,
    id: String(record.id),
    userId: ownerId,
    storageKey: storageKey(ownerId, record.id),
    updatedAt: new Date().toISOString(),
  }
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(value)
    transaction.oncomplete = () => { database.close(); resolve(value) }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('No se pudo guardar en el dispositivo.')) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('No se pudo guardar en el dispositivo.')) }
  })
}

export async function guardarOperacionUsuario(userId, storeName, record, operation) {
  assertUserStore(storeName)
  const ownerId = validarUsuario(userId)
  const recordValue = {
    ...record,
    id: String(record.id),
    userId: ownerId,
    storageKey: storageKey(ownerId, record.id),
    updatedAt: new Date().toISOString(),
  }
  const queueValue = {
    ...operation,
    id: String(operation.id),
    userId: ownerId,
    storageKey: storageKey(ownerId, operation.id),
    status: operation.status || 'pendiente',
    createdAt: operation.createdAt || new Date().toISOString(),
    attempts: operation.attempts || 0,
  }
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction([storeName, STORE_NAMES.userSyncQueue], 'readwrite')
    transaction.objectStore(storeName).put(recordValue)
    transaction.objectStore(STORE_NAMES.userSyncQueue).put(queueValue)
    transaction.oncomplete = () => { database.close(); resolve({ record: recordValue, operation: queueValue }) }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('No se pudo guardar el cambio pendiente.')) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('No se pudo guardar el cambio pendiente.')) }
  })
}

export async function obtenerRegistroUsuario(storeName, userId, id) {
  assertUserStore(storeName)
  const ownerId = validarUsuario(userId)
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).index('userAndId').get([ownerId, String(id)])
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function obtenerRegistrosUsuario(storeName, userId) {
  assertUserStore(storeName)
  const ownerId = validarUsuario(userId)
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).index('userId').getAll(ownerId)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function borrarRegistroUsuario(storeName, userId, id) {
  assertUserStore(storeName)
  const ownerId = validarUsuario(userId)
  const database = await openAgroDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).delete(storageKey(ownerId, id))
    transaction.oncomplete = () => { database.close(); resolve() }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('No se pudo actualizar el almacenamiento local.')) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('No se pudo actualizar el almacenamiento local.')) }
  })
}

export async function actualizarOperacionUsuario(userId, operationId, changes) {
  const ownerId = validarUsuario(userId)
  const current = await obtenerRegistroUsuario(STORE_NAMES.userSyncQueue, ownerId, operationId)
  if (!current) return undefined
  return guardarRegistroUsuario(STORE_NAMES.userSyncQueue, ownerId, { ...current, ...changes, id: operationId })
}

export async function contarRegistrosEnCola(userId) {
  const ownerId = validarUsuario(userId)
  const database = await openAgroDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAMES.userSyncQueue, 'readonly')
    const request = transaction.objectStore(STORE_NAMES.userSyncQueue).index('userId').getAll(ownerId)
    let total
    request.onsuccess = () => {
      total = request.result.filter((operation) => operation.status !== 'sincronizado').length
    }
    transaction.oncomplete = () => { database.close(); resolve(total) }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('No se pudo leer la cola.')) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('No se pudo leer la cola.')) }
  })
}

// All reads and writes stay inside one native transaction. The callback is
// synchronous: awaiting network or another transaction here would break atomicity.
export async function modificarDatosUsuario(userId, storeNames, modificar) {
  const ownerId = validarUsuario(userId)
  storeNames.forEach(assertUserStore)
  const database = await openAgroDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeNames, 'readwrite')
    const datos = {}
    let restantes = storeNames.length
    let resultado
    let fallo
    const contexto = {
      put(store, record) {
        const value = { ...record, id: String(record.id), userId: ownerId, storageKey: storageKey(ownerId, record.id), updatedAt: new Date().toISOString() }
        transaction.objectStore(store).put(value)
        return value
      },
      delete(store, id) { transaction.objectStore(store).delete(storageKey(ownerId, id)) },
    }
    storeNames.forEach((store) => {
      const request = transaction.objectStore(store).index('userId').getAll(ownerId)
      request.onsuccess = () => {
        datos[store] = request.result
        restantes -= 1
        if (restantes) return
        try { resultado = modificar(datos, contexto) } catch (error) { fallo = error; transaction.abort() }
      }
    })
    transaction.oncomplete = () => {
      database.close()
      window.dispatchEvent(new Event('agro-datos'))
      resolve(resultado)
    }
    transaction.onabort = transaction.onerror = () => {
      database.close()
      reject(fallo || transaction.error || new Error('No se pudo actualizar el almacenamiento. Conserva el formulario y libera espacio antes de reintentar.'))
    }
  })
}
