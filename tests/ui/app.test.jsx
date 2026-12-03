import { expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App'
import { act, render } from './render.jsx'

vi.mock('../../src/auth/autenticacion', () => ({ verificarSesionGuardada: vi.fn(() => Promise.resolve('valida')) }))
vi.mock('../../src/components/ui/ConnectionStatus', () => ({ default: () => null }))
vi.mock('../../src/storage/syncService', () => ({ sincronizarCola: vi.fn(() => Promise.resolve()) }))
vi.mock('../../src/pages/ParcelsPage', () => ({ default: () => <p>Ruta de parcelas registrada</p> }))

test('App registra la ruta autenticada de parcelas y el proveedor de instalación', async () => {
  sessionStorage.setItem('agro.sesion', JSON.stringify({
    accessToken: 'token',
    refreshToken: 'refresh',
    expiraUtc: new Date(Date.now() + 600000).toISOString(),
    usuario: { id: 'productor' },
  }))
  const { container } = render(<MemoryRouter initialEntries={['/app/parcelas']}><App /></MemoryRouter>)
  await act(async () => { await Promise.resolve() })

  expect(container.textContent).toContain('Ruta de parcelas registrada')
  expect(container.querySelector('.sidebar nav a[href="/app/parcelas"]')).not.toBeNull()
  expect(container.querySelector('.install-modal')).not.toBeNull()
})
