// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import TuningPanel from './TuningPanel.vue'
import { judge } from './harness'
import { targetById } from './targets'
import { defaultTunables, exportTunables } from './tunables'

describe('TuningPanel', () => {
  it('writes the tunables object in place, shows target and verdict, exports JSON', async () => {
    const t = reactive(defaultTunables())
    let json = ''
    const el = document.createElement('div')
    document.body.appendChild(el)
    const results = [judge(targetById('char.run'), { id: 'char.run', value: 5 })]
    const app = createApp({ render: () => h(TuningPanel, { tunables: t, results, onExport: (j: string) => (json = j) }) })
    app.mount(el)

    const field = el.querySelector('[data-key="walker.walkSpeed"]')!
    expect(field.textContent).toContain('target 5')
    expect(field.textContent).toContain('pass')
    const input = field.querySelector('input')!
    input.value = '6.5'
    input.dispatchEvent(new Event('change'))
    expect(t.walker.walkSpeed).toBe(6.5)

    ;(el.querySelector('[data-testid="export"]') as HTMLButtonElement).click()
    await nextTick()
    expect(json).toBe(exportTunables(t))
    expect(JSON.parse(json).walker.walkSpeed).toBe(6.5)
    expect((el.querySelector('[data-testid="json"]') as HTMLTextAreaElement).value).toBe(json)
    app.unmount()
  })
})
