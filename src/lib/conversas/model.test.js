import { describe, expect, test } from 'vitest'
import {
  MESSAGE_MAX,
  REPLY_HOURS_MAX,
  canDeleteMessage,
  canReportMessage,
  cleanMessageText,
  cleanReplyHours,
  clubChatId,
  coachChatId,
  coachPairId,
  countUnread,
  filterBlockedMessages,
  formatAuthorName,
  formatDayDivider,
  formatListTimestamp,
  formatTimeHm,
  groupMessages,
  hasUnread,
  mergeMessages,
  messageDocPath,
  nextReadTimestamp,
  parseChatId,
  previewText,
  pruneChatReads,
  replyHoursLabel,
  sortConversations,
  validateMessageText,
  validateReplyHours,
} from './model.js'

const TZ = 'America/Fortaleza'

describe('ids de conversa', () => {
  test('monta e interpreta ids de turma e conversa privada', () => {
    const cId = clubChatId('turma_manha-1')
    expect(cId).toBe('turma-turma_manha-1')
    expect(parseChatId(cId)).toEqual({
      kind: 'turma',
      chatId: 'turma-turma_manha-1',
      clubId: 'turma_manha-1',
      collectionPath: 'clubs/turma_manha-1/messages',
    })

    const pId = coachChatId('joao123', 'ana456')
    expect(pId).toBe('personal-joao123_ana456')
    expect(coachPairId('joao123', 'ana456')).toBe('joao123_ana456')
    expect(parseChatId(pId)).toEqual({
      kind: 'personal',
      chatId: 'personal-joao123_ana456',
      pairId: 'joao123_ana456',
      personalUid: 'joao123',
      alunoUid: 'ana456',
      docPath: 'coachChats/joao123_ana456',
      collectionPath: 'coachChats/joao123_ana456/messages',
    })
  })

  test('rejeita ids inválidos e gera caminho do documento da mensagem', () => {
    expect(parseChatId('')).toBeNull()
    expect(parseChatId('turma-')).toBeNull()
    expect(parseChatId('turma-a/b')).toBeNull()
    expect(parseChatId('personal-soUm')).toBeNull()
    expect(parseChatId('personal-a_b_c')).toBeNull()
    expect(parseChatId('personal-ana_ana')).toBeNull()
    expect(parseChatId('outro-123')).toBeNull()
    expect(() => clubChatId('com/barra')).toThrow()
    expect(() => coachChatId('ana', 'ana')).toThrow()
    expect(() => coachPairId('a_b', 'c')).toThrow()

    const parsed = parseChatId('turma-t1')
    expect(messageDocPath(parsed, 'msg1')).toBe('clubs/t1/messages/msg1')
    expect(messageDocPath(parsed, 'a/b')).toBeNull()
    expect(messageDocPath(null, 'msg1')).toBeNull()
  })
})

describe('validação, limpeza, bloqueio e permissões', () => {
  test('limpa e valida mensagens preservando quebras internas', () => {
    expect(cleanMessageText('  linha 1\r\nlinha 2  ')).toBe('linha 1\nlinha 2')
    expect(validateMessageText('   \n  ')).toBeTruthy()
    expect(validateMessageText('Oi')).toBeNull()
    expect(validateMessageText('a'.repeat(MESSAGE_MAX))).toBeNull()
    expect(validateMessageText('a'.repeat(MESSAGE_MAX + 1))).toBeTruthy()
  })

  test('valida horário de resposta e gera texto padrão sem horário', () => {
    expect(cleanReplyHours('  Seg   a  sex\n 8h  ')).toBe('Seg a sex 8h')
    expect(validateReplyHours('')).toBeNull()
    expect(validateReplyHours('a'.repeat(REPLY_HOURS_MAX))).toBeNull()
    expect(validateReplyHours('a'.repeat(REPLY_HOURS_MAX + 1))).toBeTruthy()

    expect(replyHoursLabel('Respondo de 8h às 18h', 'João Victor')).toBe('Respondo de 8h às 18h')
    expect(replyHoursLabel('', 'João Victor')).toBe('João responde quando puder.')
    expect(replyHoursLabel(null, '')).toBe('Responde quando puder.')
  })

  test('formata nome do autor e prévia em uma linha', () => {
    expect(formatAuthorName('  Ana   Souza ', 'ana@teste.com')).toBe('Ana Souza')
    expect(formatAuthorName('', 'ana@teste.com')).toBe('ana')
    expect(formatAuthorName('', '')).toBe('Participante')
    expect(previewText('Linha 1\nLinha 2', 30)).toBe('Linha 1 Linha 2')
    expect(previewText('a'.repeat(50), 20)).toBe(`${'a'.repeat(17)}...`)
  })

  test('oculta mensagens de autores bloqueados e calcula permissões de ação', () => {
    const msgs = [
      { id: '1', authorUid: 'ana', text: 'Oi' },
      { id: '2', authorUid: 'beto', text: 'Spam' },
      { id: '3', authorUid: 'joao', text: 'Bora' },
    ]
    expect(filterBlockedMessages(msgs, new Set(['beto'])).map((m) => m.id)).toEqual(['1', '3'])
    expect(filterBlockedMessages(msgs, new Set())).toHaveLength(3)

    expect(canDeleteMessage(msgs[0], { myUid: 'ana' })).toBe(true)
    expect(canDeleteMessage(msgs[1], { myUid: 'ana' })).toBe(false)
    expect(canDeleteMessage(msgs[1], { myUid: 'joao', isClubOwner: true })).toBe(true)
    expect(canDeleteMessage(msgs[0], { myUid: 'ana', readOnly: true })).toBe(false)

    expect(canReportMessage(msgs[0], { myUid: 'ana' })).toBe(false)
    expect(canReportMessage(msgs[1], { myUid: 'ana' })).toBe(true)
  })
})

describe('junção e agrupamento por dia e por pessoa', () => {
  test('junta mensagens antigas e ao vivo sem duplicar e mantendo pendentes no fim', () => {
    const older = [
      { id: 'm1', authorUid: 'ana', text: 'Primeira', atMs: 1000 },
      { id: 'm2', authorUid: 'joao', text: 'Segunda antiga', atMs: 2000 },
    ]
    const live = [
      { id: 'm2', authorUid: 'joao', text: 'Segunda atualizada', atMs: 2000 },
      { id: 'm3', authorUid: 'ana', text: 'Terceira', atMs: 3000 },
      { id: 'm4', authorUid: 'ana', text: 'Offline', atMs: null, localAtMs: 1500, pending: true },
    ]
    const merged = mergeMessages(older, live)
    expect(merged.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4'])
    expect(merged[1].text).toBe('Segunda atualizada')
  })

  test('agrupa por dia (Fortaleza) e por pessoa respeitando intervalo de 5 minutos', () => {
    // 2026-12-17 23:30 Fortaleza = 2026-12-18 02:30 UTC (ainda ontem em Fortaleza!)
    const ontemNoite = Date.parse('2026-12-18T02:30:00Z')
    // 2026-12-18 09:00, 09:02 e 09:15 Fortaleza
    const hoje0900 = Date.parse('2026-12-18T12:00:00Z')
    const hoje0902 = Date.parse('2026-12-18T12:02:00Z')
    const hoje0915 = Date.parse('2026-12-18T12:15:00Z')
    const hoje0916 = Date.parse('2026-12-18T12:16:00Z')
    const nowMs = Date.parse('2026-12-18T15:00:00Z')

    const days = groupMessages(
      [
        { id: 'm1', authorUid: 'joao', authorName: 'João', text: 'Boa noite', atMs: ontemNoite },
        { id: 'm2', authorUid: 'ana', authorName: 'Ana', text: 'Bom dia!', atMs: hoje0900 },
        { id: 'm3', authorUid: 'ana', authorName: 'Ana', text: 'Fiz o treino A', atMs: hoje0902 },
        { id: 'm4', authorUid: 'ana', authorName: 'Ana', text: 'Depois de 13 min', atMs: hoje0915 },
        { id: 'm5', authorUid: 'joao', authorName: 'João', text: 'Show!', atMs: hoje0916 },
      ],
      { myUid: 'ana', nowMs, timeZone: TZ },
    )

    expect(days.map((d) => ({ key: d.dateKey, label: d.label }))).toEqual([
      { key: '2026-12-17', label: 'Ontem' },
      { key: '2026-12-18', label: 'Hoje' },
    ])
    expect(days[0].groups).toHaveLength(1)
    expect(days[0].groups[0].isOwn).toBe(false)
    expect(days[0].groups[0].messages[0].timeLabel).toBe('23:30')

    // Hoje: Ana (m2+m3 agrupadas), Ana (m4 separada por >5 min), João (m5)
    expect(days[1].groups).toHaveLength(3)
    expect(days[1].groups[0].isOwn).toBe(true)
    expect(days[1].groups[0].messages.map((m) => [m.id, m.isFirstInGroup, m.isLastInGroup])).toEqual([
      ['m2', true, false],
      ['m3', false, true],
    ])
    expect(days[1].groups[1].messages.map((m) => [m.id, m.isFirstInGroup, m.isLastInGroup])).toEqual([
      ['m4', true, true],
    ])
    expect(days[1].groups[2].authorUid).toBe('joao')
  })

  test('formata divisores de data e horários da lista corretamente', () => {
    const nowMs = Date.parse('2026-12-18T15:00:00Z')
    expect(formatDayDivider('2026-12-18', '2026-12-18')).toBe('Hoje')
    expect(formatDayDivider('2026-12-17', '2026-12-18')).toBe('Ontem')
    expect(formatDayDivider('2026-10-15', '2026-12-18')).toBe('15 de out')
    expect(formatDayDivider('2025-10-15', '2026-12-18')).toBe('15 de out de 2025')

    expect(formatTimeHm(Date.parse('2026-12-18T12:05:00Z'), TZ)).toBe('09:05')
    expect(formatListTimestamp(Date.parse('2026-12-18T12:05:00Z'), nowMs, TZ)).toBe('09:05')
    expect(formatListTimestamp(Date.parse('2026-12-17T18:00:00Z'), nowMs, TZ)).toBe('Ontem')
    expect(formatListTimestamp(Date.parse('2026-10-15T18:00:00Z'), nowMs, TZ)).toBe('15 de out')
  })
})

describe('não lidas, poda de leituras e ordenação da lista', () => {
  test('marca não lida apenas para mensagem nova de outra pessoa não bloqueada', () => {
    const blocked = new Set(['beto'])
    // Sem mensagem
    expect(hasUnread({ lastMessageAtMs: null, myUid: 'ana' })).toBe(false)
    // Mensagem própria
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'ana', lastReadAtMs: 1000, myUid: 'ana' })).toBe(false)
    // Mensagem de bloqueado
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'beto', lastReadAtMs: 1000, myUid: 'ana', blockedSet: blocked })).toBe(false)
    // Nunca leu
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'joao', lastReadAtMs: null, myUid: 'ana' })).toBe(true)
    // Leu antes da mensagem
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'joao', lastReadAtMs: 4999, myUid: 'ana' })).toBe(true)
    // Leu exatamente ou depois da mensagem
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'joao', lastReadAtMs: 5000, myUid: 'ana' })).toBe(false)
    expect(hasUnread({ lastMessageAtMs: 5000, lastMessageAuthorUid: 'joao', lastReadAtMs: 6000, myUid: 'ana' })).toBe(false)

    expect(countUnread([{ unread: true }, { unread: false }, { unread: true }])).toBe(2)
    expect(nextReadTimestamp(4000, 5000)).toBe(5000)
    expect(nextReadTimestamp(6000, 5000)).toBe(6000)
  })

  test('poda leituras antigas para respeitar o limite do documento', () => {
    const many = {}
    for (let i = 1; i <= 5; i += 1) many[`turma-c${i}`] = i * 1000
    const pruned = pruneChatReads(many, 'turma-c6', 6000, 3)
    expect(Object.keys(pruned).sort()).toEqual(['turma-c4', 'turma-c5', 'turma-c6'])
    // Não regride timestamp já maior
    const kept = pruneChatReads({ 'turma-c1': 9000 }, 'turma-c1', 5000, 3)
    expect(kept['turma-c1']).toBe(9000)
  })

  test('ordena conversas pela última mensagem e depois por ordem alfabética', () => {
    const sorted = sortConversations([
      { id: 'c', title: 'Turma C', lastMessageAtMs: null },
      { id: 'a', title: 'Turma A', lastMessageAtMs: 1000 },
      { id: 'b', title: 'Turma B', lastMessageAtMs: null },
      { id: 'd', title: 'Turma D', lastMessageAtMs: 5000 },
    ])
    expect(sorted.map((x) => x.id)).toEqual(['d', 'a', 'b', 'c'])
  })
})
