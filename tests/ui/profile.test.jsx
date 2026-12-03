import { expect, test, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProfilePage from '../../src/pages/ProfilePage'
import { render } from './render.jsx'

vi.mock('../../src/api/perfil', () => ({
  obtenerPerfil: vi.fn(() => new Promise(() => {})),
  actualizarPerfil: vi.fn(),
  actualizarContrasena: vi.fn(),
}))

test('las URLs antiguas de parcelas redirigen a la vista independiente', () => {
  const { container } = render(<MemoryRouter initialEntries={['/app/perfil?seccion=parcelas']}>
    <Routes>
      <Route path="/app/perfil" element={<ProfilePage />} />
      <Route path="/app/parcelas" element={<p>Vista de parcelas</p>} />
    </Routes>
  </MemoryRouter>)
  expect(container.textContent).toBe('Vista de parcelas')
})

test('el perfil solo conserva sus secciones de cuenta', () => {
  const { container } = render(<MemoryRouter initialEntries={['/app/perfil?seccion=seguridad']}>
    <Routes><Route path="/app/perfil" element={<ProfilePage />} /></Routes>
  </MemoryRouter>)
  const enlaces = [...container.querySelectorAll('.account-nav a')]
  expect(enlaces.map((enlace) => enlace.textContent)).toEqual(['Mi perfil', 'Seguridad'])
  expect(container.querySelector('.account-nav a[href*="parcelas"]')).toBeNull()
})
