// Lectura, validación y compresión de fotografías con APIs del navegador simuladas.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { leerFotografia, validarFotografia, MAX_ENTRADA_FOTO } from '../src/components/cultivos/validarFotografia.js'
import { comprimirFotografia } from '../src/components/cultivos/comprimirFotografia.js'

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]
const JPG = [255, 216, 255, 224]
const archivo = (cabecera, tipo, nombre = 'foto', tamano = cabecera.length) => {
  const bytes = new Uint8Array(tamano)
  bytes.set(cabecera)
  return new File([bytes], nombre, { type: tipo })
}

let liberadas = 0
let blobs = []
let contexto = {}
const llamadasToBlob = []
beforeEach(() => {
  liberadas = 0
  blobs = []
  contexto = { clearRect() {}, drawImage() {} }
  llamadasToBlob.length = 0
  globalThis.createImageBitmap = async () => ({ width: 4800, height: 2400, close() { liberadas += 1 } })
  globalThis.document = {
    createElement: () => ({
      getContext: () => contexto,
      toBlob(callback, tipo, calidad) { llamadasToBlob.push({ tipo, calidad }); callback(blobs.shift()) },
    }),
  }
})

test('leerFotografia: tipo, tamaño y firma del contenido', async () => {
  await assert.rejects(leerFotografia(null), /JPG o PNG/)
  await assert.rejects(leerFotografia({ type: 'image/gif', size: 1 }), /JPG o PNG/)
  await assert.rejects(leerFotografia({ type: 'image/png', size: 0 }), /más de 0/)
  await assert.rejects(leerFotografia({ type: 'image/png', size: MAX_ENTRADA_FOTO + 1 }), /hasta 5 MiB/)
  await assert.rejects(leerFotografia(archivo(JPG, 'image/png')), /no coincide/)
  for (const cabecera of [PNG, [255, 0, 255], [255, 216, 0]]) {
    await assert.rejects(leerFotografia(archivo(cabecera, 'image/jpeg')), /no coincide/)
  }
})

test('leerFotografia: createImageBitmap válido, vacío y corrupto', async () => {
  const imagen = await leerFotografia(archivo(PNG, 'image/png'))
  assert.equal(imagen.ancho, 4800)
  imagen.liberar()
  assert.equal(liberadas, 1)
  await validarFotografia(archivo(JPG, 'image/jpeg'))
  assert.equal(liberadas, 2)

  for (const dimensiones of [{ width: 0, height: 5 }, { width: 5, height: 0 }]) {
    globalThis.createImageBitmap = async () => ({ ...dimensiones, close() { liberadas += 1 } })
    await assert.rejects(leerFotografia(archivo(PNG, 'image/png')), /decodificar/)
  }
  assert.equal(liberadas, 4)
  globalThis.createImageBitmap = async () => { throw new Error('corrupta') }
  await assert.rejects(leerFotografia(archivo(PNG, 'image/png')), /decodificar/)
})

test('leerFotografia: alternativa con Image y URL de objeto', async () => {
  delete globalThis.createImageBitmap
  const revocadas = []
  const crear = URL.createObjectURL
  const revocar = URL.revokeObjectURL
  URL.createObjectURL = () => 'blob:foto'
  URL.revokeObjectURL = (url) => revocadas.push(url)
  let falla = false
  globalThis.Image = class {
    naturalWidth = 10
    naturalHeight = 20
    set src(url) { queueMicrotask(() => (falla ? this.onerror() : this.onload())) }
  }
  try {
    const imagen = await leerFotografia(archivo(PNG, 'image/png'))
    assert.deepEqual([imagen.ancho, imagen.alto], [10, 20])
    imagen.liberar()
    falla = true
    await assert.rejects(leerFotografia(archivo(PNG, 'image/png')), /decodificar/)
    assert.deepEqual(revocadas, ['blob:foto', 'blob:foto'])
  } finally {
    URL.createObjectURL = crear
    URL.revokeObjectURL = revocar
    delete globalThis.Image
  }
})

const GRANDE = 2 * 1024 * 1024
const blob = (tamano) => new Blob([new Uint8Array(tamano)])

test('comprimirFotografia: sin compresión, JPG con varios intentos y PNG sin nombre', async () => {
  const pequena = archivo(JPG, 'image/jpeg')
  assert.equal(await comprimirFotografia(pequena), pequena)

  blobs = [blob(GRANDE), blob(1000)]
  const jpg = await comprimirFotografia(archivo(JPG, 'image/jpeg', 'campo.jpeg', GRANDE))
  assert.equal(jpg.name, 'campo.jpg')
  assert.equal(jpg.type, 'image/jpeg')
  assert.deepEqual(llamadasToBlob.map((l) => l.calidad), [0.88, 0.8])

  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })
  blobs = [blob(1000)]
  const png = await comprimirFotografia(archivo(PNG, 'image/png', '.png', GRANDE))
  assert.equal(png.name, 'fotografia.png')
  assert.equal(llamadasToBlob.at(-1).calidad, undefined)
})

test('comprimirFotografia: sin canvas, sin blob, vacía o demasiado grande', async () => {
  const grande = () => archivo(JPG, 'image/jpeg', 'campo.jpg', GRANDE)
  contexto = null
  await assert.rejects(comprimirFotografia(grande()), /no puede comprimir/)
  contexto = { clearRect() {}, drawImage() {} }
  blobs = [null]
  await assert.rejects(comprimirFotografia(grande()), /No se pudo procesar/)
  blobs = [blob(0)]
  await assert.rejects(comprimirFotografia(grande()), /tamaño requerido/)
  blobs = Array.from({ length: 8 }, () => blob(GRANDE))
  await assert.rejects(comprimirFotografia(grande()), /tamaño requerido/)
  assert.equal(llamadasToBlob.length, 10)
})
