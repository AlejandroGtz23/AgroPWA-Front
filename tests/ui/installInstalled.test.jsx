import { expect, test } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import InstallAppProvider from '../../src/components/pwa/InstallAppProvider'
import InstallAppButton from '../../src/components/pwa/InstallAppButton'
import { act, render } from './render.jsx'

test('oculta los disparadores cuando la aplicación ya está instalada', async () => {
  const { container } = render(<MemoryRouter><InstallAppProvider><InstallAppButton /></InstallAppProvider></MemoryRouter>)
  expect(container.querySelector('.install-app')).not.toBeNull()

  await act(async () => { window.dispatchEvent(new Event('appinstalled')) })
  expect(container.querySelector('.install-app')).toBeNull()
})
