// Offline-start proof over CDP. Usage: node cdp.mjs <phase> ; phase = install | offline
// Connects to headless Chrome on :9333, drives one page at http://localhost:5192/.
const PORT = 9333, URL0 = 'http://localhost:5192/'
const phase = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  let t = list.find((x) => x.type === 'page')
  if (!t) t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json()
  return t
}

const t = await target()
const ws = new WebSocket(t.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
const failed = []
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === 'Network.loadingFailed') failed.push(m.params.errorText)
})
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value

await send('Network.enable')
await send('Page.enable')

const probe = `(async()=>{const keys=await caches.keys();let n=0,rap=null;for(const k of keys){const c=await caches.open(k);const rs=await c.keys();n+=rs.length;for(const q of rs)if(q.url.includes('rapier'))rap=q.url.split('/').pop()}
 const reg=await navigator.serviceWorker.getRegistration();
 let rapFetch=null; if(rap){try{const f=await fetch('/assets/'+rap);rapFetch=f.status+' '+(await f.arrayBuffer()).byteLength+' B'}catch(e){rapFetch=String(e)}}
 return {controller:!!navigator.serviceWorker.controller, sw:reg?.active?.state??null, caches:keys, entries:n, rapier:rap, rapFetch, title:document.title, text:document.body.innerText.slice(0,120)}})()`

if (phase === 'install') {
  await send('Page.navigate', { url: URL0 })
  for (let i = 0; i < 30; i++) {
    await sleep(1000)
    const v = await evalJs(`navigator.serviceWorker.getRegistration().then(r=>r?.active?.state??'none')`)
    if (v === 'activated') break
  }
  await send('Page.reload')
  await sleep(3000)
  console.log('INSTALL', JSON.stringify(await evalJs(probe)))
} else if (phase === 'offline') {
  const ok = await fetch(URL0).then(() => 'server UP (not offline!)', (e) => 'server DOWN: ' + e.cause?.code)
  console.log('PRECHECK', ok)
  await send('Page.reload')
  await sleep(4000)
  console.log('OFFLINE', JSON.stringify(await evalJs(probe)), 'loadingFailed:', JSON.stringify(failed))
}
ws.close()
