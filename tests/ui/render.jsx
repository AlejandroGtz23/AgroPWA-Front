import { act } from 'react'
import { createRoot } from 'react-dom/client'

export function render(ui) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => root.render(ui))
  const cleanup = () => {
    act(() => root.unmount())
    container.remove()
  }
  globalThis.__agroCleanups.push(cleanup)
  return { container, cleanup }
}

export { act }
