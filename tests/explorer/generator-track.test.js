import { describe, expect, test, vi } from 'vitest'
import {
  STORAGE_KEY,
  buildCommitBody,
  buildCommitUrl,
  detectChannel,
  fortalezaDate,
  recordFirstOrigin,
  sendStat,
} from '../../scripts/explorer/client/track.js'

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  }
}

describe('track.js: deteccao de canal (contrato 5)', () => {
  test('qr vence quando ha ?origem=qr-<nome> e grava campaign', () => {
    expect(detectChannel({ search: '?origem=qr-apice', referrer: 'https://www.google.com.br/' }))
      .toEqual({ channel: 'qr', campaign: 'apice' })
    expect(detectChannel({ search: '?origem=QR-demo-2026&utm_source=instagram' }))
      .toEqual({ channel: 'qr', campaign: 'demo-2026' })
  })

  test('instagram detecta utm_source instagram ou ig sem diferenciar maiusculas', () => {
    expect(detectChannel({ search: '?utm_source=instagram' })).toEqual({ channel: 'instagram' })
    expect(detectChannel({ search: '?utm_source=IG' })).toEqual({ channel: 'instagram' })
    expect(detectChannel({ search: '?utm_source=Instagram', referrer: 'https://www.google.com/' }))
      .toEqual({ channel: 'instagram' })
  })

  test('google detecta dominios google.* e ignora falsos positivos', () => {
    expect(detectChannel({ referrer: 'https://www.google.com/' })).toEqual({ channel: 'google' })
    expect(detectChannel({ referrer: 'https://www.google.com.br/search?q=parada+de+mao' })).toEqual({ channel: 'google' })
    expect(detectChannel({ referrer: 'https://google.pt/' })).toEqual({ channel: 'google' })
    expect(detectChannel({ referrer: 'https://notgoogle.com/' })).toEqual({ channel: 'outro' })
    expect(detectChannel({ referrer: 'https://google.evil.example.com/' })).toEqual({ channel: 'outro' })
  })

  test('direto sem referrer e outro para demais referrers', () => {
    expect(detectChannel({ search: '', referrer: '' })).toEqual({ channel: 'direto' })
    expect(detectChannel({ referrer: 'https://chatgpt.com/' })).toEqual({ channel: 'outro' })
    expect(detectChannel({ referrer: 'nao-e-url' })).toEqual({ channel: 'outro' })
  })
})

describe('track.js: localStorage jf.explorer.v1 (contrato 4)', () => {
  test('grava origin apenas na 1a visita e preserva quiz ja salvo', () => {
    const storage = createMemoryStorage()
    const t1 = new Date('2026-12-16T15:00:00.000Z')
    const first = recordFirstOrigin(storage, {
      search: '?origem=qr-apice',
      referrer: '',
      page: 'hub',
      now: t1,
    })

    expect(first).toEqual({
      channel: 'qr',
      page: 'hub',
      campaign: 'apice',
      at: '2026-12-16T15:00:00.000Z',
    })
    expect(JSON.parse(storage.getItem(STORAGE_KEY))).toEqual({ v: 1, origin: first })

    // 2a visita com outro canal nao sobrescreve origin
    const t2 = new Date('2026-12-17T10:00:00.000Z')
    const second = recordFirstOrigin(storage, {
      search: '?utm_source=instagram',
      referrer: 'https://www.google.com/',
      page: 'skill-parada-de-mao-livre',
      now: t2,
    })
    expect(second).toEqual(first)
    expect(JSON.parse(storage.getItem(STORAGE_KEY)).origin).toEqual(first)
  })

  test('preserva campo quiz preexistente ao gravar origin', () => {
    const quiz = { goal: 'parada-de-mao', start: { 'empurrar-frente': 'flexao' }, answers: { flexoes: 10 }, at: '2026-12-16T12:00:00.000Z' }
    const storage = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, quiz }) })
    recordFirstOrigin(storage, { search: '?utm_source=ig', page: 'teste', now: new Date('2026-12-16T12:01:00.000Z') })
    const saved = JSON.parse(storage.getItem(STORAGE_KEY))
    expect(saved.quiz).toEqual(quiz)
    expect(saved.origin.channel).toBe('instagram')
    expect(saved.origin.page).toBe('teste')
    expect(saved.origin.campaign).toBeUndefined()
  })
})

describe('track.js: commit anonimo Firestore REST (contrato 6)', () => {
  test('formata data no fuso America/Fortaleza (vira dia as 03:00 UTC)', () => {
    // 2026-12-17T01:30:00Z ainda e 2026-12-16 22:30 em Fortaleza (UTC-3)
    expect(fortalezaDate(new Date('2026-12-17T01:30:00.000Z'))).toBe('2026-12-16')
    expect(fortalezaDate(new Date('2026-12-17T03:05:00.000Z'))).toBe('2026-12-17')
  })

  test('monta URL e corpo exatos do :commit com incremento atomico de count', () => {
    const url = buildCommitUrl({ projectId: 'jota-fitnessapp', apiKey: 'chave-publica-teste' })
    expect(url).toBe('https://firestore.googleapis.com/v1/projects/jota-fitnessapp/databases/(default)/documents:commit?key=chave-publica-teste')

    const body = buildCommitBody({
      projectId: 'jota-fitnessapp',
      date: '2026-12-16',
      event: 'clique',
      page: 'skill-parada-de-mao-livre',
      channel: 'qr',
    })
    expect(body).toEqual({
      writes: [
        {
          update: {
            name: 'projects/jota-fitnessapp/databases/(default)/documents/explorerStats/2026-12-16_clique_skill-parada-de-mao-livre_qr',
            fields: {
              date: { stringValue: '2026-12-16' },
              event: { stringValue: 'clique' },
              page: { stringValue: 'skill-parada-de-mao-livre' },
              channel: { stringValue: 'qr' },
            },
          },
          updateMask: {
            fieldPaths: ['date', 'event', 'page', 'channel'],
          },
          updateTransforms: [
            {
              fieldPath: 'count',
              increment: { integerValue: '1' },
            },
          ],
        },
      ],
    })
  })

  test('recusa evento, canal ou pageKey fora do contrato', () => {
    expect(buildCommitBody({ projectId: 'p', date: '2026-12-16', event: 'invalido', page: 'hub', channel: 'qr' })).toBeNull()
    expect(buildCommitBody({ projectId: 'p', date: '2026-12-16', event: 'visita', page: 'HUB_BAD', channel: 'qr' })).toBeNull()
    expect(buildCommitBody({ projectId: 'p', date: '2026-12-16', event: 'visita', page: 'hub', channel: 'tiktok' })).toBeNull()
  })

  test('nao chama fetch quando measurement e null e envia com keepalive quando ativo', () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true }))
    expect(sendStat({ measurement: null, event: 'visita', page: 'inicio', channel: 'direto', fetchImpl: fetchMock })).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()

    const sent = sendStat({
      measurement: { projectId: 'demo-proj', apiKey: 'demo-key' },
      event: 'teste',
      page: 'teste',
      channel: 'instagram',
      now: new Date('2026-12-16T18:00:00.000Z'),
      fetchImpl: fetchMock,
    })
    expect(sent).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, options] = fetchMock.mock.calls[0]
    expect(calledUrl).toBe('https://firestore.googleapis.com/v1/projects/demo-proj/databases/(default)/documents:commit?key=demo-key')
    expect(options.method).toBe('POST')
    expect(options.keepalive).toBe(true)
    expect(JSON.parse(options.body).writes[0].update.name)
      .toBe('projects/demo-proj/databases/(default)/documents/explorerStats/2026-12-16_teste_teste_instagram')
  })

  test('falha de rede no fetch e silenciosa', () => {
    const failingFetch = vi.fn(() => Promise.reject(new Error('offline')))
    expect(() => sendStat({
      measurement: { projectId: 'demo-proj', apiKey: 'demo-key' },
      event: 'visita',
      page: 'hub',
      channel: 'direto',
      fetchImpl: failingFetch,
    })).not.toThrow()
  })
})
