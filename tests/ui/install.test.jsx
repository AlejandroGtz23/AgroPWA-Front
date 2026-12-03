import { expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import InstallAppProvider from '../../src/components/pwa/InstallAppProvider'
import InstallAppButton from '../../src/components/pwa/InstallAppButton'
import { act, render } from './render.jsx'

function eventoInstalacion(outcome = 'accepted', falla = false) {
  const evento = new Event('beforeinstallprompt', { cancelable: true })
  evento.prompt = falla ? vi.fn().mockRejectedValue(new Error('sin prompt')) : vi.fn().mockResolvedValue()
  evento.userChoice = Promise.resolve({ outcome })
  return evento
}

function abrirInstalacion(container) {
  const disparador = container.querySelector('.install-app button')
  disparador.focus()
  act(() => disparador.click())
  return disparador
}

test('el modal muestra ambas plataformas, cierra y devuelve el foco', async () => {
  const { container } = render(<MemoryRouter><InstallAppProvider><InstallAppButton /></InstallAppProvider></MemoryRouter>)
  const disparador = abrirInstalacion(container)
  const modal = document.querySelector('.install-modal')

  expect(modal.hasAttribute('open')).toBe(true)
  expect(modal.getAttribute('aria-modal')).toBe('true')
  expect(modal.textContent).toContain('Cómo instalar AGRO')
  expect(modal.textContent).toContain('Android y escritorio')
  expect(modal.textContent).toContain('iPhone y iPad')
  expect(modal.textContent).toContain('Funciona sin conexión')
  expect(document.activeElement.textContent).toBe('Cómo instalar AGRO')

  const entendido = [...modal.querySelectorAll('button')].find((boton) => boton.textContent === 'Entendido')
  await act(async () => { entendido.click() })
  expect(modal.hasAttribute('open')).toBe(false)
  expect(document.activeElement).toBe(disparador)
})

test('el modal se cierra con Escape, con el botón de cierre y con el fondo', async () => {
  const { container } = render(<MemoryRouter><InstallAppProvider><InstallAppButton /></InstallAppProvider></MemoryRouter>)
  const disparador = abrirInstalacion(container)
  const modal = document.querySelector('.install-modal')

  await act(async () => { modal.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true })) })
  expect(modal.hasAttribute('open')).toBe(false)
  expect(document.activeElement).toBe(disparador)

  await act(async () => { disparador.click() })
  const cerrar = document.querySelector('.install-modal [aria-label="Cerrar instrucciones de instalación"]')
  await act(async () => { cerrar.click() })
  expect(document.querySelector('.install-modal').hasAttribute('open')).toBe(false)

  await act(async () => { disparador.click() })
  const abierto = document.querySelector('.install-modal')
  await act(async () => { abierto.click() })
  expect(abierto.hasAttribute('open')).toBe(false)
})

test('gestiona rechazo, error y aceptación del prompt del navegador', async () => {
  act(() => { window.dispatchEvent(eventoInstalacion('dismissed')) })
  const { container } = render(<MemoryRouter><InstallAppProvider><InstallAppButton /></InstallAppProvider></MemoryRouter>)
  abrirInstalacion(container)
  expect(container.ownerDocument.body.textContent).toContain('Instalar ahora')

  const instalar = () => [...document.querySelectorAll('.install-modal button')].find((boton) => boton.textContent === 'Instalar ahora')
  await act(async () => { instalar().click() })
  expect(document.querySelector('.install-modal').textContent).toContain('La instalación no se completó')

  act(() => { window.dispatchEvent(eventoInstalacion('accepted', true)) })
  await act(async () => { instalar().click() })
  expect(document.querySelector('.install-modal').textContent).toContain('No se pudo abrir la ventana de instalación')

  const evento = eventoInstalacion('accepted')
  act(() => { window.dispatchEvent(evento) })
  await act(async () => { instalar().click() })
  expect(evento.prompt).toHaveBeenCalledOnce()
  expect(document.querySelector('.install-modal').hasAttribute('open')).toBe(false)
})
