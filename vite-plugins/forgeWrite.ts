/**
 * Forge F0, server side (dev server only): `POST /__forge/write` { path, text | dataUrl } writes one file the bench
 * made, and only where the forge may write: a def module `src/entities/defs/<stem>.ts` or a PNG `docs/forge/<name>.png`.
 * Anything else is refused. `GET /__forge/module?path=src/entities/defs/<stem>.ts` returns that def file as JS,
 * transformed here and not through Vite's module graph: a module the page imported through the graph would turn the
 * next save into an HMR full reload of the bench. A production build never has the routes (`apply: 'serve'`).
 *
 * Same-origin only (orchestrator, 2026-12-06): a page the owner opens in another tab could otherwise POST here and
 * overwrite a def file, i.e. put code into the dev app. Both routes answer 403 unless the request comes from the dev
 * server's own origin on a loopback host (`forgeRequestRefusal`), and a write must be `content-type: application/json`
 * (which a cross-site page cannot send without a CORS preflight, and this server answers none).
 */
import { normalizePath, transformWithEsbuild, type Plugin } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, resolve } from 'node:path'

export const FORGE_WRITABLE = [/^src\/entities\/defs\/[A-Za-z][A-Za-z0-9]*\.ts$/, /^docs\/forge\/[A-Za-z0-9_-]+\.png$/]

/** The bytes to write for a request, or the reason it is refused. */
export function forgeWriteBody(body: { path?: unknown; text?: unknown; dataUrl?: unknown }): { path: string; bytes: Buffer } | { error: string } {
  const path = typeof body.path === 'string' ? body.path : ''
  if (!FORGE_WRITABLE.some((re) => re.test(path))) return { error: `path not writable by the forge: '${path}'` }
  if (path.endsWith('.ts')) {
    if (typeof body.text !== 'string' || !body.text.length) return { error: 'a .ts write needs text' }
    return { path, bytes: Buffer.from(body.text, 'utf8') }
  }
  const m = typeof body.dataUrl === 'string' ? /^data:image\/png;base64,(.+)$/.exec(body.dataUrl) : null
  if (!m) return { error: 'a .png write needs a data:image/png;base64 URL' }
  return { path, bytes: Buffer.from(m[1]!, 'base64') }
}

type Headers = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Loopback host names only: a rebound DNS name (evil.example → 127.0.0.1) carries its own Host and is refused. */
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\]|[a-z0-9-]+\.localhost)(:\d+)?$/i

/**
 * Why a forge request is refused, or null when it may proceed. It must name a loopback Host, and either
 * `Sec-Fetch-Site: same-origin` or an `Origin` equal to `http(s)://<Host>`; a header that says otherwise refuses even
 * when the other agrees. A write must also be JSON.
 */
export function forgeRequestRefusal(h: Headers, kind: 'write' | 'module'): string | null {
  const host = one(h.host) ?? ''
  if (!LOOPBACK.test(host)) return `host not loopback: '${host}'`
  const site = one(h['sec-fetch-site'])
  const origin = one(h.origin)
  if (site !== undefined && site !== 'same-origin') return `cross-site request (sec-fetch-site: ${site})`
  if (origin !== undefined && origin !== `http://${host}` && origin !== `https://${host}`) return `foreign origin: '${origin}'`
  if (site !== 'same-origin' && origin === undefined) return 'no same-origin evidence (neither Origin nor Sec-Fetch-Site)'
  if (kind === 'write' && !/^application\/json\s*(;|$)/i.test(one(h['content-type']) ?? '')) return 'a write must be content-type: application/json'
  return null
}

/** The two routes as plain connect handlers over a project root (the plugin mounts them; tests serve them directly). */
export function forgeHandlers(root: string, onWrite: (file: string, path: string, bytes: number) => void = () => {}) {
  const refuse = (req: IncomingMessage, res: ServerResponse, kind: 'write' | 'module'): boolean => {
    const why = forgeRequestRefusal(req.headers, kind)
    if (!why) return false
    res.statusCode = 403
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ error: `forge: ${why}` }))
    return true
  }
  const module = (req: IncomingMessage, res: ServerResponse) => {
    if (refuse(req, res, 'module')) return
    const path = new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? ''
    res.setHeader('cache-control', 'no-store')
    if (!FORGE_WRITABLE[0]!.test(path)) {
      res.statusCode = 400
      return res.end(`// not a forge def path: ${path}`)
    }
    const file = resolve(root, path)
    transformWithEsbuild(readFileSync(file, 'utf8'), file, { loader: 'ts', format: 'esm' })
      .then((r) => {
        res.setHeader('content-type', 'text/javascript')
        res.end(r.code)
      })
      .catch((e: unknown) => {
        res.statusCode = 500
        res.end(`// ${String(e)}`)
      })
  }
  const write = (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, o: object) => {
      res.statusCode = code
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(o))
    }
    if (req.method !== 'POST') return send(405, { error: 'POST only' })
    if (refuse(req, res, 'write')) return req.resume()
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      try {
        const out = forgeWriteBody(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        if ('error' in out) return send(400, out)
        const file = resolve(root, out.path)
        mkdirSync(dirname(file), { recursive: true })
        onWrite(file, out.path, out.bytes.length)
        writeFileSync(file, out.bytes)
        send(200, { path: out.path, bytes: out.bytes.length })
      } catch (e) {
        send(500, { error: String(e) })
      }
    })
  }
  return { module, write }
}

/** How long after its own write the plugin swallows the file's HMR event (ms). */
const OWN_WRITE_MS = 3000

export function forgeWritePlugin(): Plugin {
  // A file the forge just wrote: the page does not import it, but the dev server still reloads the page for it
  // (measured 2026-12-06: "page reload src/entities/defs/yachtTern.ts" after a save), which would drop the bench.
  const written = new Map<string, number>()
  return {
    name: 'forge-write',
    apply: 'serve',
    hotUpdate({ file }) {
      const t = written.get(normalizePath(file))
      if (t !== undefined && Date.now() - t < OWN_WRITE_MS) return []
    },
    configureServer(server) {
      const h = forgeHandlers(server.config.root, (file, path, bytes) => {
        written.set(normalizePath(file), Date.now())
        server.config.logger.info(`[forge] wrote ${path} (${bytes} B)`, { timestamp: true })
      })
      server.middlewares.use('/__forge/module', h.module)
      server.middlewares.use('/__forge/write', h.write)
    },
  }
}
