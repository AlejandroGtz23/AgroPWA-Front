import { expect, test, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AppLayout from '../../src/layouts/AppLayout'
import InstallAppProvider from '../../src/components/pwa/InstallAppProvider'
import { act, render } from './render.jsx'

vi.mock('../../src/components/ui/ConnectionStatus', () => ({ default: () => null }))
vi.mock('../../src/storage/syncService', () => ({ sincronizarCola: vi.fn(() => Promise.resolve()) }))

test('la cabecera móvil abre el único modal de instalación', async () => {
  sessionStorage.setItem('agro.sesion', JSON.stringify({
    accessToken: 'token',
    refreshToken: 'refresh',
    expiraUtc: new Date(Date.now() + 600000).toISOString(),
    usuario: { id: 'productor' },
  }))
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))

  const { container } = render(<MemoryRouter>
    <InstallAppProvider>
      <Routes><Route element={<AppLayout />}><Route index element={<p>Inicio</p>} /></Route></Routes>
    </InstallAppProvider>
  </MemoryRouter>)
  await act(async () => {})

  const boton = container.querySelector('.app-header__install button')
  expect(boton?.getAttribute('aria-label')).toBe('Cómo instalar Agro')
  expect(container.querySelectorAll('.install-modal')).toHaveLength(1)

  await act(async () => { boton.click() })
  expect(container.querySelector('.install-modal').hasAttribute('open')).toBe(true)
})

test('el drawer se cierra antes de abrir el modal desde el sidebar', async () => {
  sessionStorage.setItem('agro.sesion', JSON.stringify({
    accessToken: 'token',
    refreshToken: 'refresh',
    expiraUtc: new Date(Date.now() + 600000).toISOString(),
    usuario: { id: 'productor' },
  }))
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))

  const { container } = render(<MemoryRouter>
    <InstallAppProvider>
      <Routes><Route element={<AppLayout />}><Route index element={<p>Inicio</p>} /></Route></Routes>
    </InstallAppProvider>
  </MemoryRouter>)
  await act(async () => {})

  const abrirMenu = [...container.querySelectorAll('button')].find((elemento) => elemento.getAttribute('aria-label') === 'Abrir navegación')
  await act(async () => { abrirMenu.click() })
  const instalar = container.querySelector('dialog .sidebar .install-app button')

  await act(async () => { instalar.click() })
  expect(container.querySelectorAll('dialog[open]')).toHaveLength(1)
  expect(container.querySelector('.install-modal').hasAttribute('open')).toBe(true)
  expect(document.body.textContent).not.toContain('Ayuda y soporte')
})
