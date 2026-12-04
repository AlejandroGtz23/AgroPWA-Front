// Hooks compartidos: validación de formularios, cambios sin guardar, media queries,
// refresco por sincronización e instalación de la PWA.
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { act, render } from './render'
import useFormValidation from '../../src/hooks/useFormValidation'
import useUnsavedChanges from '../../src/hooks/useUnsavedChanges'
import useMediaQuery from '../../src/hooks/useMediaQuery'
import useSyncRefresh from '../../src/hooks/useSyncRefresh'
import useInstallPrompt from '../../src/hooks/useInstallPrompt'

const esperarCuadro = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

function Sonda({ usar, api }) {
  api.current = usar()
  return null
}

const validar = (valores) => (valores.nombre === 'ok' ? {} : {
  nombre: valores.nombre ? '' : 'Escribe el nombre.',
  acepto: valores.acepto ? '' : 'Acepta los términos.',
  bloqueado: 'Campo bloqueado.',
  ...(valores.nombre === 'ctx' ? { contexto: 'Contexto no disponible.' } : {}),
})

function Formulario({ api, conResumen = true }) {
  const [values, setValues] = useState({ nombre: '', acepto: false })
  const [errors, setErrors] = useState({})
  const validacion = useFormValidation(values, validar, setErrors)
  api.current = { ...validacion, errors }
  return (
    <form {...validacion.formProps} onSubmit={(event) => event.preventDefault()}>
      <input name="bloqueado" disabled readOnly value="" />
      <input name="nombre" value={values.nombre} onChange={(event) => setValues((actual) => ({ ...actual, nombre: event.target.value }))} />
      <input type="checkbox" name="acepto" checked={values.acepto} onChange={(event) => setValues((actual) => ({ ...actual, acepto: event.target.checked }))} />
      <input aria-label="sin nombre" />
      {conResumen && <div data-validation-summary tabIndex={-1}>{validacion.resumen}</div>}
    </form>
  )
}

function escribir(input, valor) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, valor)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const salir = (elemento) => act(() => { elemento.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
const enviar = (form) => act(() => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })

describe('useFormValidation', () => {
  it('valida al salir, al cambiar y al enviar, y enfoca el primer error', async () => {
    const api = { current: null }
    const { container } = render(<Formulario api={api} />)
    const form = container.querySelector('form')
    const nombre = container.querySelector('[name="nombre"]')
    const acepto = container.querySelector('[name="acepto"]')

    // Sin formulario enviado todavía no hay a dónde mover el foco.
    act(() => api.current.mostrarErrores({ nombre: 'x' }))
    await esperarCuadro()
    act(() => api.current.mostrarErrores({}))
    expect(api.current.resumen).toBe('')

    salir(container.querySelector('[aria-label="sin nombre"]'))
    escribir(nombre, 'A')
    expect(api.current.errors.nombre).toBeUndefined()
    escribir(nombre, '')
    salir(nombre)
    expect(api.current.errors.nombre).toBe('Escribe el nombre.')
    escribir(nombre, 'Ana')
    expect(api.current.errors.nombre).toBeUndefined()
    act(() => acepto.click())
    act(() => acepto.click())
    expect(api.current.resumen).toBe('')

    enviar(form)
    await esperarCuadro()
    expect(document.activeElement).toBe(acepto)
    expect(api.current.resumen).toContain('Acepta')
    act(() => acepto.click())
    expect(api.current.errors.acepto).toBeUndefined()
    expect(api.current.resumen).toBe('Campo bloqueado.')

    act(() => api.current.mostrarErrores({ contexto: 'Sin contexto.' }))
    await esperarCuadro()
    expect(document.activeElement).toBe(container.querySelector('[data-validation-summary]'))

    act(() => api.current.reiniciar())
    expect(api.current.resumen).toBe('')
    escribir(nombre, 'ok')
    enviar(form)
    expect(api.current.errors).toEqual({})
  })

  it('no enfoca nada si el formulario ya no está o no hay resumen', async () => {
    const api = { current: null }
    const primero = render(<Formulario api={api} />)
    enviar(primero.container.querySelector('form'))
    primero.cleanup()
    await esperarCuadro()
    expect(document.activeElement).toBe(document.body)

    const segundo = render(<Formulario api={api} conResumen={false} />)
    escribir(segundo.container.querySelector('[name="nombre"]'), 'ctx')
    enviar(segundo.container.querySelector('form'))
    await esperarCuadro()
    expect(document.activeElement).toBe(document.body)
  })
})

function Pagina({ dirty }) {
  useUnsavedChanges(dirty)
  return (
    <div>
      <span>texto</span>
      <a href="#otra">otra</a>
      <a href="#nueva" target="_blank">nueva</a>
      <a href="#archivo" download>archivo</a>
      <a href={window.location.href}>misma</a>
    </div>
  )
}

describe('useUnsavedChanges', () => {
  const clic = (elemento) => {
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => { elemento.dispatchEvent(evento) })
    return evento.defaultPrevented
  }

  it('no hace nada sin cambios', () => {
    const confirmar = vi.spyOn(window, 'confirm')
    const { container } = render(<MemoryRouter><Pagina dirty={false} /></MemoryRouter>)
    expect(clic(container.querySelector('a'))).toBe(false)
    expect(confirmar).not.toHaveBeenCalled()
  })

  it('pide confirmación al salir por enlace, historial, recarga o evento propio', () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { container } = render(<MemoryRouter><Pagina dirty /></MemoryRouter>)
    const [otra, nueva, archivo, misma] = container.querySelectorAll('a')

    const recarga = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(recarga)
    expect(recarga.defaultPrevented).toBe(true)

    expect(clic(container.querySelector('span'))).toBe(false)
    expect(clic(nueva)).toBe(false)
    expect(clic(archivo)).toBe(false)
    expect(clic(misma)).toBe(false)
    expect(confirmar).not.toHaveBeenCalled()
    expect(clic(otra)).toBe(true)

    const push = vi.spyOn(window.history, 'pushState')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(push).toHaveBeenCalledTimes(1)
    const salida = new Event('agro-confirmar-salida', { cancelable: true })
    window.dispatchEvent(salida)
    expect(salida.defaultPrevented).toBe(true)

    confirmar.mockReturnValue(true)
    expect(clic(otra)).toBe(false)
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(push).toHaveBeenCalledTimes(1)
    const aceptada = new Event('agro-confirmar-salida', { cancelable: true })
    window.dispatchEvent(aceptada)
    expect(aceptada.defaultPrevented).toBe(false)
  })
})

describe('useMediaQuery y useSyncRefresh', () => {
  it('sigue los cambios de la media query y del evento de sincronización', () => {
    const oyentes = new Set()
    const media = { matches: true, addEventListener: (_tipo, fn) => oyentes.add(fn), removeEventListener: (_tipo, fn) => oyentes.delete(fn) }
    vi.spyOn(window, 'matchMedia').mockReturnValue(media)
    const consulta = { current: null }
    const { cleanup } = render(<Sonda usar={() => useMediaQuery('(max-width: 800px)')} api={consulta} />)
    expect(consulta.current).toBe(true)
    media.matches = false
    act(() => oyentes.forEach((fn) => fn()))
    expect(consulta.current).toBe(false)
    cleanup()
    expect(oyentes.size).toBe(0)

    const revision = { current: null }
    render(<Sonda usar={useSyncRefresh} api={revision} />)
    expect(revision.current).toBe(0)
    act(() => { window.dispatchEvent(new Event('agro-sync')) })
    expect(revision.current).toBe(1)
  })
})

describe('useInstallPrompt', () => {
  it('detecta Safari en iOS según el agente de usuario', () => {
    const casos = [
      ['', false],
      ['Mozilla/5.0 (iPhone) AppleWebKit Safari', true],
      ['Mozilla/5.0 (iPhone) AppleWebKit', false],
      ['Mozilla/5.0 (iPhone) CriOS Safari', false],
    ]
    for (const [agente, esperado] of casos) {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agente)
      const api = { current: null }
      const { cleanup } = render(<Sonda usar={useInstallPrompt} api={api} />)
      expect(api.current.iosSafari).toBe(esperado)
      cleanup()
    }
  })

  it('no instala si el navegador no ofreció la instalación', async () => {
    const api = { current: null }
    render(<Sonda usar={useInstallPrompt} api={api} />)
    expect(api.current.canInstall).toBe(false)
    await expect(api.current.install()).resolves.toBe('unavailable')
  })
})
