// Testes do fluxo Explorer no app: leitura de jf.explorer.v1, critério de conta nova,
// gravação única em users/{uid}/explorer/entrada e fallback silencioso quando a regra recusa.
import { describe, expect, test, vi } from 'vitest'
import {
  STORAGE_KEY,
  buildExplorerEntry,
  clearExplorerStorage,
  isNewAccount,
  pickEffectiveQuiz,
  placementStartByTrack,
  placementStartSet,
  readExplorerStorage,
} from './storage.js'

vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({
  doc: (...parts) => parts.slice(1).join('/'),
  getDoc: vi.fn(),
  getDocFromServer: vi.fn(),
  increment: (n) => ({ __inc: n }),
  serverTimestamp: () => '__SERVER_TIME__',
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}))

const { buildAccountStatPayload, readExplorerEntry, saveIntakeQuiz, syncExplorerEntry } = await import('./store.js')

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

const VALID_ORIGIN = { channel: 'qr', page: 'teste', campaign: 'teste', at: '2026-12-16T14:00:00.000Z' }
const VALID_QUIZ = {
  goal: 'parada-de-mao',
  start: {
    'empurrar-frente': 'flexao',
    'puxar-vertical': 'dead-hang',
    core: 'prancha',
    agachamento: 'agachamento',
  },
  answers: { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
  at: '2026-12-16T14:02:00.000Z',
}

describe('storage e critério de conta nova', () => {
  test('lê jf.explorer.v1 válido e ignora lixo ou versão desconhecida', () => {
    const store = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: VALID_ORIGIN, quiz: VALID_QUIZ }) })
    const read = readExplorerStorage(store)
    expect(read.origin).toEqual(VALID_ORIGIN)
    expect(read.quiz).toEqual(VALID_QUIZ)

    expect(readExplorerStorage(memoryStorage({ [STORAGE_KEY]: '{quebrado' }))).toBeNull()
    expect(readExplorerStorage(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 2, origin: VALID_ORIGIN }) }))).toBeNull()
    expect(readExplorerStorage(memoryStorage({}))).toBeNull()
  })

  test('isNewAccount só retorna true quando profile.isNew === true', () => {
    expect(isNewAccount({ name: '', isNew: true })).toBe(true)
    expect(isNewAccount({ name: 'Ana', isNew: false })).toBe(false)
    expect(isNewAccount({ name: 'Ana' })).toBe(false)
    expect(isNewAccount(null)).toBe(false)
  })

  test('conta nova grava origem + teste; conta antiga nunca grava origem', () => {
    const stored = { v: 1, origin: VALID_ORIGIN, quiz: VALID_QUIZ }
    expect(buildExplorerEntry(stored, { isNew: true })).toEqual({
      channel: 'qr',
      page: 'teste',
      campaign: 'teste',
      originAt: VALID_ORIGIN.at,
      quiz: VALID_QUIZ,
    })

    // Conta antiga com quiz: grava só quiz (origem fica nula)
    expect(buildExplorerEntry(stored, { isNew: false })).toEqual({
      channel: null,
      page: null,
      campaign: null,
      originAt: null,
      quiz: VALID_QUIZ,
    })

    // Conta antiga que só visitou página pública sem quiz: não grava nada
    expect(buildExplorerEntry({ v: 1, origin: VALID_ORIGIN, quiz: null }, { isNew: false })).toBeNull()

    // Conta nova que veio de página de skill sem quiz: grava origem e quiz=null
    expect(buildExplorerEntry({ v: 1, origin: VALID_ORIGIN, quiz: null }, { isNew: true })).toEqual({
      channel: 'qr',
      page: 'teste',
      campaign: 'teste',
      originAt: VALID_ORIGIN.at,
      quiz: null,
    })
  })

  test('extrai degraus de partida e prefere o teste mais recente entre Firestore e localStorage', () => {
    const newer = { ...VALID_QUIZ, at: '2026-12-16T15:00:00.000Z', start: { ...VALID_QUIZ.start, 'empurrar-frente': 'flexao-diamante' } }
    expect(pickEffectiveQuiz({ quiz: VALID_QUIZ }, { quiz: newer })).toEqual(newer)
    expect(pickEffectiveQuiz({ quiz: newer }, { quiz: VALID_QUIZ })).toEqual(newer)
    expect(pickEffectiveQuiz(null, { quiz: VALID_QUIZ })).toEqual(VALID_QUIZ)
    expect(placementStartByTrack(VALID_QUIZ)['empurrar-frente']).toBe('flexao')
    expect(placementStartSet(VALID_QUIZ).has('flexao')).toBe(true)
    expect(placementStartSet(VALID_QUIZ).has('parada-livre')).toBe(false)
  })
})

describe('syncExplorerEntry, contador conta e fallback quando a regra recusa', () => {
  test('grava users/{uid}/explorer/entrada, soma 1 no evento conta e limpa jf.explorer.v1', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: { ...VALID_ORIGIN, campaign: 'apice' }, quiz: VALID_QUIZ }) })
    const getServer = vi.fn().mockResolvedValue({ exists: () => false })
    const writeDoc = vi.fn().mockResolvedValue(undefined)
    const writeStat = vi.fn().mockResolvedValue(undefined)
    const at = Date.parse('2026-12-18T01:30:00.000Z') // 22:30 do dia 17/12 em Fortaleza

    const result = await syncExplorerEntry('uid-novo', {
      isNew: true,
      storage,
      getServer,
      writeDoc,
      writeStat,
      now: () => '__TS__',
      statAt: () => at,
    })
    expect(result.status).toBe('created')
    expect(writeDoc).toHaveBeenCalledOnce()
    expect(writeDoc.mock.calls[0][0]).toBe('users/uid-novo/explorer/entrada')
    expect(writeDoc.mock.calls[0][1]).toMatchObject({
      channel: 'qr',
      page: 'teste',
      campaign: 'apice',
      quiz: VALID_QUIZ,
      createdAt: '__TS__',
    })
    expect(writeStat).toHaveBeenCalledOnce()
    expect(writeStat.mock.calls[0]).toEqual([
      'explorerStats/2026-12-17_conta_teste_qr_apice',
      {
        date: '2026-12-17',
        event: 'conta',
        page: 'teste',
        channel: 'qr',
        campaign: 'apice',
        count: { __inc: 1 },
      },
      { merge: true },
    ])
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })

  test('evento conta omite campaign em canal não-qr e quando campanha não é slug válido', () => {
    const at = Date.parse('2026-12-17T15:00:00.000Z')
    expect(buildAccountStatPayload({ channel: 'google', page: 'hub', campaign: 'apice' }, { at })).toEqual({
      docId: '2026-12-17_conta_hub_google',
      data: { date: '2026-12-17', event: 'conta', page: 'hub', channel: 'google' },
    })
    expect(buildAccountStatPayload({ channel: 'qr', page: 'hub', campaign: 'APICE' }, { at })).toEqual({
      docId: '2026-12-17_conta_hub_qr_apice',
      data: { date: '2026-12-17', event: 'conta', page: 'hub', channel: 'qr', campaign: 'apice' },
    })
    expect(buildAccountStatPayload({ channel: 'qr', page: 'hub', campaign: 'apice_invalida' }, { at })).toEqual({
      docId: '2026-12-17_conta_hub_qr',
      data: { date: '2026-12-17', event: 'conta', page: 'hub', channel: 'qr' },
    })
    expect(buildAccountStatPayload({ channel: null, page: null }, { at })).toBeNull()
  })

  test('conta antiga que só fez o teste não incrementa evento conta', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: VALID_ORIGIN, quiz: VALID_QUIZ }) })
    const getServer = vi.fn().mockResolvedValue({ exists: () => false })
    const writeDoc = vi.fn().mockResolvedValue(undefined)
    const writeStat = vi.fn().mockResolvedValue(undefined)

    const result = await syncExplorerEntry('uid-antigo', { isNew: false, storage, getServer, writeDoc, writeStat, now: () => '__TS__' })
    expect(result.status).toBe('created')
    expect(writeDoc).toHaveBeenCalledOnce()
    expect(writeStat).not.toHaveBeenCalled()
  })

  test('falha ao somar evento conta é silenciosa e não atrapalha o cadastro', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: VALID_ORIGIN, quiz: null }) })
    const getServer = vi.fn().mockResolvedValue({ exists: () => false })
    const writeDoc = vi.fn().mockResolvedValue(undefined)
    const writeStat = vi.fn().mockRejectedValue(new Error('permission-denied'))

    const result = await syncExplorerEntry('uid-novo', { isNew: true, storage, getServer, writeDoc, writeStat, now: () => '__TS__' })
    expect(result.status).toBe('created')
    expect(writeDoc).toHaveBeenCalledOnce()
    expect(writeStat).toHaveBeenCalledOnce()
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })

  test('não sobrescreve documento já existente no servidor nem soma conta de novo', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: VALID_ORIGIN, quiz: VALID_QUIZ }) })
    const existing = { channel: 'google', page: 'hub', campaign: null, originAt: VALID_ORIGIN.at, quiz: null }
    const getServer = vi.fn().mockResolvedValue({ exists: () => true, data: () => existing })
    const writeDoc = vi.fn()
    const writeStat = vi.fn()

    const result = await syncExplorerEntry('uid-1', { isNew: true, storage, getServer, writeDoc, writeStat })
    expect(result.status).toBe('exists')
    expect(result.entry).toEqual(existing)
    expect(writeDoc).not.toHaveBeenCalled()
    expect(writeStat).not.toHaveBeenCalled()
  })

  test('se o Firestore recusar (permission-denied na prévia), segue normal e mantém o localStorage', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, origin: VALID_ORIGIN, quiz: VALID_QUIZ }) })
    const denied = Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' })
    const getServer = vi.fn().mockRejectedValue(denied)
    const writeDoc = vi.fn()

    const result = await syncExplorerEntry('uid-previa', { isNew: true, storage, getServer, writeDoc })
    expect(result.status).toBe('fallback')
    expect(result.entry.quiz).toEqual(VALID_QUIZ)
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull()

    const readBack = await readExplorerEntry('uid-previa', { storage, readDoc: vi.fn().mockRejectedValue(denied) })
    expect(readBack.quiz).toEqual(VALID_QUIZ)
  })

  test('clearExplorerStorage tolera storage bloqueado', () => {
    expect(() => clearExplorerStorage({ removeItem: () => { throw new Error('blocked') } })).not.toThrow()
  })
})

describe('saveIntakeQuiz (teste dentro do cadastro)', () => {
  test('cria users/{uid}/explorer/entrada sem origem quando não existe e nunca toca explorerStats', async () => {
    const storage = memoryStorage()
    const getServer = vi.fn().mockResolvedValue({ exists: () => false })
    const writeDoc = vi.fn().mockResolvedValue(undefined)
    const updateEntry = vi.fn()

    const result = await saveIntakeQuiz('uid-cadastro', VALID_QUIZ, {
      storage,
      getServer,
      writeDoc,
      updateEntry,
      now: () => '__TS__',
    })
    expect(result.status).toBe('created')
    expect(writeDoc).toHaveBeenCalledOnce()
    expect(writeDoc.mock.calls[0]).toEqual([
      'users/uid-cadastro/explorer/entrada',
      {
        channel: null,
        page: null,
        campaign: null,
        originAt: null,
        quiz: VALID_QUIZ,
        createdAt: '__TS__',
      },
    ])
    expect(updateEntry).not.toHaveBeenCalled()
    expect(buildAccountStatPayload(result.entry)).toBeNull()
  })

  test('acrescenta quiz via updateDoc quando a entrada já existe só com origem (quiz == null)', async () => {
    const existing = {
      channel: 'google',
      page: 'skill-parada-de-mao-livre',
      campaign: null,
      originAt: '2026-12-16T14:00:00.000Z',
      quiz: null,
    }
    const getServer = vi.fn().mockResolvedValue({ exists: () => true, data: () => existing })
    const writeDoc = vi.fn()
    const updateEntry = vi.fn().mockResolvedValue(undefined)

    const result = await saveIntakeQuiz('uid-origem', VALID_QUIZ, {
      storage: memoryStorage(),
      getServer,
      writeDoc,
      updateEntry,
    })
    expect(result.status).toBe('updated')
    expect(writeDoc).not.toHaveBeenCalled()
    expect(updateEntry).toHaveBeenCalledOnce()
    expect(updateEntry.mock.calls[0]).toEqual([
      'users/uid-origem/explorer/entrada',
      { quiz: VALID_QUIZ },
    ])
    expect(result.entry).toEqual({ ...existing, quiz: VALID_QUIZ })
  })

  test('não sobrescreve quando a entrada já possui quiz gravado', async () => {
    const existing = { channel: 'qr', page: 'teste', campaign: 'apice', originAt: VALID_ORIGIN.at, quiz: VALID_QUIZ }
    const otherQuiz = { ...VALID_QUIZ, goal: 'barra' }
    const getServer = vi.fn().mockResolvedValue({ exists: () => true, data: () => existing })
    const writeDoc = vi.fn()
    const updateEntry = vi.fn()

    const result = await saveIntakeQuiz('uid-ja-tem', otherQuiz, {
      storage: memoryStorage(),
      getServer,
      writeDoc,
      updateEntry,
    })
    expect(result.status).toBe('exists')
    expect(result.entry).toEqual(existing)
    expect(writeDoc).not.toHaveBeenCalled()
    expect(updateEntry).not.toHaveBeenCalled()
  })

  test('fallback local sem inventar origem quando o Firestore recusa', async () => {
    const storage = memoryStorage()
    const denied = Object.assign(new Error('permission-denied'), { code: 'permission-denied' })
    const getServer = vi.fn().mockResolvedValue({ exists: () => false })
    const writeDoc = vi.fn().mockRejectedValue(denied)

    const result = await saveIntakeQuiz('uid-fallback', VALID_QUIZ, {
      storage,
      getServer,
      writeDoc,
    })
    expect(result.status).toBe('fallback')
    const savedLocal = readExplorerStorage(storage)
    expect(savedLocal.origin).toBeNull()
    expect(savedLocal.quiz).toEqual(VALID_QUIZ)
  })
})
