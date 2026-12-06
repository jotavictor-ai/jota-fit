import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, test } from 'vitest'
import { createServer } from 'vite'

const firestorePort = process.env.FIRESTORE_EMULATOR_HOST?.split(':').at(-1)
const authPort = process.env.FIREBASE_AUTH_EMULATOR_HOST?.split(':').at(-1)

async function browser(profile, url) {
  rmSync(join(profile, 'DevToolsActivePort'), { force: true })
  const chrome = spawn('/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
    '--no-default-browser-check', '--remote-allow-origins=*', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], detached: true })
  let stderr = ''
  chrome.stderr.on('data', (chunk) => { stderr += chunk.toString() })
  let socket
  let command
  try {
    const portFile = join(profile, 'DevToolsActivePort')
    for (let attempt = 0; attempt < 100 && !existsSync(portFile); attempt++) await delay(100)
    if (!existsSync(portFile)) throw new Error('Chrome não abriu a porta de depuração.')
    const port = readFileSync(portFile, 'utf8').split('\n')[0]
    let target
    for (let attempt = 0; attempt < 30 && !target; attempt++) {
      try { target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json() }
      catch { await delay(100) }
    }
    if (!target?.webSocketDebuggerUrl) throw new Error(`Chrome não abriu uma aba de teste. Saída ${chrome.exitCode}: ${stderr.slice(-1500)}`)
    socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolveOpen, rejectOpen) => {
      socket.addEventListener('open', resolveOpen, { once: true })
      socket.addEventListener('error', rejectOpen, { once: true })
    })
    let sequence = 0
    const pending = new Map()
    const exceptions = []
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text)
      if (!message.id || !pending.has(message.id)) return
      const { resolveResult, rejectResult } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) rejectResult(new Error(message.error.message))
      else resolveResult(message.result)
    })
    command = (method, params = {}) => new Promise((resolveResult, rejectResult) => {
      const id = ++sequence
      pending.set(id, { resolveResult, rejectResult })
      socket.send(JSON.stringify({ id, method, params }))
    })
    await command('Runtime.enable')
    await command('Page.enable')
    await command('Page.navigate', { url })
    for (let attempt = 0; attempt < 600; attempt++) {
      const response = await command('Runtime.evaluate', { expression: 'window.__result', returnByValue: true })
      const result = response.result.value
      if (result?.done) return result
      await delay(100)
    }
    throw new Error(`Tempo esgotado no Chrome: ${exceptions.join('; ')}`)
  } finally {
    const exited = chrome.exitCode !== null || chrome.signalCode !== null
      ? Promise.resolve() : new Promise((resolveExit) => chrome.once('exit', resolveExit))
    if (command) await Promise.race([command('Browser.close').catch(() => {}), delay(1000)])
    socket?.close()
    await Promise.race([exited, delay(5000)])
    if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) {
      try { process.kill(-chrome.pid, 'SIGTERM') } catch { /* Chrome já encerrou */ }
      await Promise.race([exited, delay(5000)])
    }
  }
}

test.skipIf(!firestorePort || !authPort)('offline: dois lotes sobrevivem ao fechamento e retomam completos no emulador', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'jf07-offline-'))
  const root = process.cwd()
  const vite = await createServer({
    configFile: false,
    root,
    resolve: { alias: [
      { find: '@/lib/firebase', replacement: resolve(root, 'tests/browser/jf07-firebase.js') },
      { find: '@', replacement: resolve(root, 'src') },
    ] },
    server: { host: '127.0.0.1', port: 4291, strictPort: true },
    optimizeDeps: { entries: ['tests/browser/jf07-offline.html'], include: ['react/jsx-runtime'] },
    logLevel: 'error',
  })
  try {
    await vite.listen()
    const base = `http://127.0.0.1:4291/tests/browser/jf07-offline.html?firestorePort=${firestorePort}&authPort=${authPort}`
    const queued = await browser(profile, `${base}&phase=queue`)
    expect(queued.error).toBeUndefined()
    expect(queued).toMatchObject({ stage: 'queued', parent: true, exercises: 20, sets: 400 })
    const reopened = await browser(profile, `${base}&phase=reopen`)
    expect(reopened.error).toBeUndefined()
    expect(reopened).toMatchObject({ stage: 'reopened', before: { parent: true, exercises: 20, sets: 400 }, serverConsistent: true })
  } finally {
    await vite.close()
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }) }
    catch { /* O Chrome pode liberar o perfil após a saída do processo principal. */ }
  }
}, 120000)
