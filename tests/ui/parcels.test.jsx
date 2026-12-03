import { expect, test, vi } from 'vitest'
import ParcelsPage from '../../src/pages/ParcelsPage'
import { render } from './render.jsx'

vi.mock('../../src/components/parcelas/MisParcelas', () => ({ default: () => null }))

test('la vista de parcelas reutiliza el gestor y tiene cabecera propia', () => {
  const { container } = render(<ParcelsPage />)
  expect(container.querySelector('h1')?.textContent).toBe('Mis parcelas')
  expect(container.textContent).toContain('GESTIÓN AGRÍCOLA')
})
