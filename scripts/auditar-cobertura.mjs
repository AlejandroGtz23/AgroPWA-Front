import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

// El JSON de Sonar se exporta aparte: no se necesitan tokens ni acceso de red.
const [sonarPath] = process.argv.slice(2)
if (!sonarPath) {
  console.error('Uso: node scripts/auditar-cobertura.mjs <sonar-archivos.json>')
  process.exit(1)
}

const normalizar = (value) => value.replaceAll('\\', '/')

async function fuentes(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = await Promise.all(entries.map((entry) => {
    const name = path.join(dir, entry.name)
    return entry.isDirectory() ? fuentes(name) : [name]
  }))
  return files.flat().filter((name) => /\.(js|jsx)$/.test(name)).map(normalizar)
}

async function lcov(file) {
  const content = await readFile(file, 'utf8')
  const records = new Map()
  for (const record of content.split('end_of_record')) {
    const lines = record.trim().split(/\r?\n/)
    const source = lines.find((line) => line.startsWith('SF:'))?.slice(3)
    if (!source) continue
    const name = normalizar(source)
    if (records.has(name)) throw new Error(`Archivo duplicado en ${file}: ${name}`)
    const counts = {}
    for (const line of lines) {
      const match = /^(LF|LH|BRF|BRH):(\d+)$/.exec(line)
      if (match) counts[match[1]] = Number(match[2])
    }
    records.set(name, counts)
  }
  if (!records.size) throw new Error(`LCOV vacío: ${file}`)
  return records
}

const [src, unit, ui, sonarText] = await Promise.all([
  fuentes('src'),
  lcov('coverage/lcov.info'),
  lcov('coverage-ui/lcov.info'),
  readFile(sonarPath, 'utf8'),
])
const sonar = JSON.parse(sonarText)
if (!Array.isArray(sonar.components) || sonar.paging?.total > sonar.components.length) {
  throw new Error('El inventario Sonar está incompleto o no contiene componentes')
}
const sonarFiles = new Map(sonar.components.filter((item) => item.qualifier === 'FIL').map((item) => [
  item.path,
  Object.fromEntries(item.measures.map(({ metric, value }) => [metric, Number(value)])),
]))
const inventory = src.sort().map((name) => ({
  archivo: name,
  sonar: sonarFiles.get(name) ?? null,
  unit: unit.get(name) ?? null,
  ui: ui.get(name) ?? null,
}))
const result = {
  advertencia: 'Los datos Sonar y LCOV pueden corresponder a commits y entornos distintos; no sumar ni fusionar sus contadores.',
  totales: {
    archivosSrc: src.length,
    sonarConMetricas: inventory.filter((item) => item.sonar && Object.keys(item.sonar).length).length,
    unit: inventory.filter((item) => item.unit).length,
    ui: inventory.filter((item) => item.ui).length,
    enAmbos: inventory.filter((item) => item.unit && item.ui).length,
  },
  fueraDeSrc: {
    unit: [...unit.keys()].filter((name) => !src.includes(name)),
    ui: [...ui.keys()].filter((name) => !src.includes(name)),
  },
  archivos: inventory,
}
console.log(JSON.stringify(result, null, 2))
