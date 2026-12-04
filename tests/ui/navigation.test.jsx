import { describe, expect, test } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Sidebar from '../../src/components/navigation/Sidebar'
import BottomNav from '../../src/components/navigation/BottomNav'
import InstallAppProvider from '../../src/components/pwa/InstallAppProvider'
import { render } from './render.jsx'

describe('navegación autenticada', () => {
  test('el sidebar muestra los cinco destinos y el acceso de instalación', () => {
    const { container } = render(<MemoryRouter><InstallAppProvider><Sidebar /></InstallAppProvider></MemoryRouter>)
    const enlaces = [...container.querySelectorAll('.sidebar nav a')]
    expect(enlaces.map((enlace) => enlace.textContent.trim())).toEqual(['Inicio', 'Mis cultivos', 'Mis parcelas', 'Sincronización', 'Perfil'])
    expect(container.querySelector('.sidebar nav a[href="/app/parcelas"]')).not.toBeNull()
    expect(container.querySelector('.sidebar .install-app button')?.textContent).toContain('Cómo instalar Agro')
  })

  test('la barra inferior conserva cinco destinos con texto visible', () => {
    const { container } = render(<MemoryRouter><BottomNav /></MemoryRouter>)
    const enlaces = [...container.querySelectorAll('.bottom-nav a')]
    expect(enlaces.map((enlace) => enlace.textContent.trim())).toEqual(['Inicio', 'Cultivos', 'Parcelas', 'Sincronía', 'Perfil'])
    expect(container.querySelector('.bottom-nav a[href="/app/parcelas"]')).not.toBeNull()
  })
})
