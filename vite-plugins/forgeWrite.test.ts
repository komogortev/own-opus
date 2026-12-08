import { describe, expect, it } from 'vitest'
import { forgeWriteBody } from './forgeWrite'

describe('forge write guard', () => {
  it('writes a def module and a forge PNG', () => {
    expect(forgeWriteBody({ path: 'src/entities/defs/yachtTern.ts', text: 'x' })).toMatchObject({ path: 'src/entities/defs/yachtTern.ts' })
    expect(forgeWriteBody({ path: 'docs/forge/front.png', dataUrl: 'data:image/png;base64,iVBO' })).toMatchObject({ path: 'docs/forge/front.png' })
  })
  it('refuses every other path (known positives)', () => {
    for (const path of ['src/entities/types.ts', 'src/entities/defs/../world.ts', 'src/entities/defs/a/b.ts', '../x.ts', 'docs/forge/x.ts', 'docs/forge/../../a.png', 'C:/x.png', 'vite.config.ts'])
      expect(forgeWriteBody({ path, text: 'x', dataUrl: 'data:image/png;base64,iVBO' }), path).toHaveProperty('error')
  })
})

// ── same-origin guard (orchestrator 2026-12-06): a page in another tab must not write a def file ──────────────────
import { createServer, request, type Server } from 'node:http'
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll } from 'vitest'
import { forgeHandlers, forgeRequestRefusal } from './forgeWrite'

describe('forge routes: same origin only', () => {
  let root = ''
  let server: Server
  let port = 0
  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'forge-guard-'))
    const h = forgeHandlers(root)
    server = createServer((req, res) => (req.url!.startsWith('/__forge/write') ? h.write(req, res) : h.module(req, res)))
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    port = (server.address() as { port: number }).port
  })
  afterAll(() => {
    server.close()
    rmSync(root, { recursive: true, force: true })
  })

  const post = (headers: Record<string, string>, stem: string) =>
    new Promise<number>((done, fail) => {
      const body = JSON.stringify({ path: `src/entities/defs/${stem}.ts`, text: 'export const X = 1\n' })
      const r = request({ host: '127.0.0.1', port, path: '/__forge/write', method: 'POST', headers: { host: `localhost:${port}`, ...headers } }, (res) => {
        res.resume()
        res.on('end', () => done(res.statusCode!))
      })
      r.on('error', fail)
      r.end(body)
    })
  const file = (stem: string) => join(root, 'src/entities/defs', `${stem}.ts`)
  const own = () => `http://localhost:${port}`

  it('known positive: a cross-origin POST is refused with 403 and writes nothing', async () => {
    expect(await post({ origin: 'https://evil.example', 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }, 'Evil')).toBe(403)
    expect(await post({ origin: 'https://evil.example', 'content-type': 'application/json' }, 'Evil2')).toBe(403)
    expect(await post({ 'sec-fetch-site': 'cross-site', 'content-type': 'text/plain' }, 'Evil3')).toBe(403)
    expect([existsSync(file('Evil')), existsSync(file('Evil2')), existsSync(file('Evil3'))]).toEqual([false, false, false])
  })

  it('a same-origin JSON POST still writes; the same request as text/plain is refused', async () => {
    expect(await post({ origin: own(), 'sec-fetch-site': 'same-origin', 'content-type': 'text/plain' }, 'Plain')).toBe(403)
    expect(existsSync(file('Plain'))).toBe(false)
    expect(await post({ origin: own(), 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, 'Good')).toBe(200)
    expect(readFileSync(file('Good'), 'utf8')).toBe('export const X = 1\n')
  })

  it('the module route answers 403 cross-site and serves same-origin', async () => {
    const get = (headers: Record<string, string>) =>
      new Promise<number>((done, fail) => {
        const r = request({ host: '127.0.0.1', port, path: '/__forge/module?path=src/entities/defs/Good.ts', headers: { host: `localhost:${port}`, ...headers } }, (res) => {
          res.resume()
          res.on('end', () => done(res.statusCode!))
        })
        r.on('error', fail)
        r.end()
      })
    expect(await get({ 'sec-fetch-site': 'cross-site' })).toBe(403)
    expect(await get({})).toBe(403) // no evidence either way
    expect(await get({ 'sec-fetch-site': 'same-origin' })).toBe(200)
  })

  it('the guard: loopback host, origin and fetch-site agree, JSON for writes', () => {
    const ok = { host: 'localhost:5196', origin: 'http://localhost:5196', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json; charset=utf-8' }
    expect(forgeRequestRefusal(ok, 'write')).toBeNull()
    expect(forgeRequestRefusal({ ...ok, host: 'evil.example:5196', origin: 'http://evil.example:5196' }, 'write')).toMatch(/not loopback/) // DNS rebinding
    expect(forgeRequestRefusal({ ...ok, origin: 'http://localhost:5173' }, 'write')).toMatch(/foreign origin/) // another dev server
    expect(forgeRequestRefusal({ ...ok, 'sec-fetch-site': 'same-site' }, 'write')).toMatch(/cross-site/)
    expect(forgeRequestRefusal({ host: 'localhost:5196', origin: 'http://localhost:5196' }, 'module')).toBeNull()
  })
})
