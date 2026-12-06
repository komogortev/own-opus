/**
 * Dev-only mount of the tuning panel into a scene container: a small "Tune" button toggles the
 * panel; every change calls `onChange(tunables)`. Returns the disposer (the scene tracks it, so the
 * leak check covers it). Scenes import this lazily under `import.meta.env.DEV`, so production
 * builds do not carry it.
 */
import { createApp, h, reactive } from 'vue'
import TuningPanel from './TuningPanel.vue'
import { defaultTunables, type Tunables } from './tunables'

export function mountTuningPanel(container: HTMLElement, onChange: (t: Tunables) => void): () => void {
  const tunables = reactive(defaultTunables()) as Tunables
  const root = document.createElement('div')
  root.style.cssText = 'position:absolute;left:16px;bottom:16px;z-index:20;font:12px system-ui,sans-serif'
  root.dataset.testid = 'tuning-root'
  const button = document.createElement('button')
  button.textContent = 'Tune'
  button.dataset.testid = 'tuning-toggle'
  button.style.cssText = 'padding:2px 8px;border-radius:6px;background:#27272a;color:#e4e4e7;border:1px solid #3f3f46;cursor:pointer'
  const host = document.createElement('div')
  host.style.cssText = 'display:none;margin-bottom:6px'
  root.append(host, button)
  container.appendChild(root)
  // Keep scene keys and drags from acting while the panel is used.
  const stop = (e: Event) => e.stopPropagation()
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'wheel']) root.addEventListener(ev, stop)

  const app = createApp({ render: () => h(TuningPanel, { tunables, onChange: () => onChange(tunables) }) })
  app.mount(host)
  button.onclick = () => (host.style.display = host.style.display === 'none' ? 'block' : 'none')
  onChange(tunables)

  return () => {
    app.unmount()
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'wheel']) root.removeEventListener(ev, stop)
    root.remove()
  }
}
