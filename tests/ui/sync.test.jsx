import { beforeEach, expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import SyncPage from '../../src/pages/SyncPage'
import { act, render } from './render.jsx'
import { listarColaOffline, obtenerAjusteSync } from '../../src/storage/offlineData'
import { sincronizarCola } from '../../src/storage/syncService'

vi.mock('../../src/storage/offlineData', () => ({
  listarColaOffline: vi.fn(),
  obtenerAjusteSync: vi.fn(),
}))

vi.mock('../../src/storage/syncService', () => ({
  actualizarPreferenciasSync: vi.fn(),
  sincronizarCola: vi.fn(),
  esConexionWifi: vi.fn(() => true),
}))

beforeEach(() => {
  sessionStorage.setItem('agro.sesion', JSON.stringify({
    accessToken: 'token',
    refreshToken: 'refresh',
    expiraUtc: new Date(Date.now() + 600000).toISOString(),
    usuario: { id: 'productor' },
  }))
  obtenerAjusteSync.mockResolvedValue({ sincronizarAuto: true, soloWifi: false })
})

test('la lectura inicial de la cola usa el spinner accesible', () => {
  listarColaOffline.mockReturnValue(new Promise(() => {}))
  const { container } = render(<MemoryRouter><SyncPage /></MemoryRouter>)
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Leyendo la cola del dispositivo…')
  expect(container.querySelector('.spinner')).not.toBeNull()
})

test('sincronizar muestra el panel indeterminado y lo retira al terminar', async () => {
  listarColaOffline.mockResolvedValue([{ id: '1', status: 'pendiente', createdAt: '2026-12-03T10:00:00Z', entityType: 'parcela', operation: 'crear' }])
  let resolver
  sincronizarCola.mockReturnValue(new Promise((resolve) => { resolver = resolve }))
  const { container } = render(<MemoryRouter><SyncPage /></MemoryRouter>)
  await act(async () => {})

  const boton = [...container.querySelectorAll('button')].find((elemento) => elemento.textContent.includes('Sincronizar ahora'))
  expect(boton).toBeDefined()
  await act(async () => { boton.click() })

  expect(boton.getAttribute('aria-busy')).toBe('true')
  expect(boton.disabled).toBe(true)
  expect(container.textContent).toContain('Sincronizando cambios con Agro…')
  expect(container.textContent).toContain('Verificando cultivos, parcelas y avances guardados en este dispositivo.')
  expect(container.querySelectorAll('.spinner').length).toBeGreaterThanOrEqual(2)

  await act(async () => {
    resolver({ sincronizados: 1, errores: 0, pendientes: 0 })
    await Promise.resolve()
  })

  expect(container.textContent).not.toContain('Sincronizando cambios con Agro…')
  expect(container.textContent).toContain('Se sincronizaron 1 cambios.')
})
