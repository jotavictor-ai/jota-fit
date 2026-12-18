import { describe, expect, test } from 'vitest'
import {
  CAPTION_MAX,
  buildSocialProfileData,
  buildWorkoutCard,
  cleanCaption,
  followButtonState,
  followId,
  mergeAndSortFeed,
  normalizeName,
  parseReportTarget,
  validateCaption,
  workoutPostId,
} from './model.js'

const sampleSession = {
  id: 'sess-123',
  programId: 'prog-1',
  programName: 'Força Calistenia',
  dayId: 'd1',
  dayName: 'Treino A · Empurrar',
  status: 'done',
  date: '2026-12-18',
  durationSec: 3120.4,
  totals: { sets: 14, reps: 118, volumeKg: 3420.25, durationSec: 0 },
  prs: [{ exerciseId: 'bench', kind: 'weight', value: 70, before: 65 }],
  muscles: ['chest', 'triceps', 'chest', 'invalid-muscle'],
  exercises: [
    {
      exerciseId: 'bench',
      ex: { name: 'Supino reto', tracking: 'weight_reps' },
      sets: [{ type: 'work', weightKg: 70, reps: 8, done: true }],
    },
  ],
  // Campos sensíveis simulados que JAMAIS podem vazar para o card publicado:
  weightKg: 81.2,
  bodyWeight: 81.2,
  food: 'frango',
  kcal: 2200,
  photo: 'https://exemplo.com/privado.jpg',
  note: 'Dor no ombro hoje',
}

const author = { uid: 'ana', name: 'Ana Souza', photoURL: 'https://exemplo.com/ana.jpg' }

describe('normalizeName e perfil social', () => {
  test('remove acentos, espaços extras e normaliza caixa', () => {
    expect(normalizeName('  João   Víctor  ')).toBe('joao victor')
    expect(normalizeName('Ágata Conceição')).toBe('agata conceicao')
  })

  test('perfil nasce fechado por padrão', () => {
    const profile = buildSocialProfileData({ name: '  João Victor ' })
    expect(profile).toEqual({
      name: 'João Victor',
      nameLower: 'joao victor',
      photoURL: null,
      private: true,
    })
  })

  test('recusa nome vazio', () => {
    expect(() => buildSocialProfileData({ name: '   ' })).toThrow()
  })
})

describe('buildWorkoutCard', () => {
  test('monta o card apenas com dados do treino concluído e bloqueia dados sensíveis', () => {
    const card = buildWorkoutCard(sampleSession, author, '  Treino bom demais!\r\n\r\n\r\nFoco total.  ')
    expect(card).toEqual({
      kind: 'workout',
      authorUid: 'ana',
      authorName: 'Ana Souza',
      authorPhotoURL: 'https://exemplo.com/ana.jpg',
      sessionId: 'sess-123',
      workoutName: 'Treino A · Empurrar',
      date: '2026-12-18',
      durationSec: 3120,
      sets: 14,
      reps: 118,
      volumeKg: 3420.3,
      prCount: 1,
      prHighlight: 'Supino reto · 70 kg',
      muscles: ['chest', 'triceps'],
      caption: 'Treino bom demais!\n\nFoco total.',
      hidden: false,
    })

    // Garantia explícita: nenhum dado de saúde/comida/peso/foto/nota entra.
    for (const forbidden of ['weightKg', 'bodyWeight', 'food', 'kcal', 'photo', 'note', 'exercises']) {
      expect(card).not.toHaveProperty(forbidden)
    }
  })

  test('recusa sessão não concluída e legenda acima de 280 caracteres', () => {
    expect(() => buildWorkoutCard({ ...sampleSession, status: 'active' }, author)).toThrow()
    expect(() => buildWorkoutCard(sampleSession, author, 'a'.repeat(CAPTION_MAX + 1))).toThrow()
    expect(validateCaption('a'.repeat(CAPTION_MAX))).toBeNull()
    expect(validateCaption('a'.repeat(CAPTION_MAX + 1))).toContain('280')
    expect(cleanCaption('  oi   mundo  ')).toBe('oi mundo')
  })

  test('gera postId determinístico seguro', () => {
    expect(workoutPostId('praxis_42')).toBe('w_praxis_42')
    expect(followId('ana', 'beto')).toBe('ana_beto')
  })
})

describe('followButtonState', () => {
  const openProfile = { name: 'Ana', private: false }
  const closedProfile = { name: 'Carla', private: true }

  test('cobre todos os estados do botão seguir', () => {
    expect(followButtonState({ viewerUid: 'ana', targetUid: 'ana', targetProfile: openProfile })).toMatchObject({
      status: 'self',
      action: null,
    })
    expect(
      followButtonState({ viewerUid: 'ana', targetUid: 'beto', targetProfile: openProfile, blockedByMe: true }),
    ).toMatchObject({ status: 'blocked', label: 'Bloqueado', action: 'unblock' })
    expect(
      followButtonState({ viewerUid: 'ana', targetUid: 'beto', targetProfile: openProfile, viewerHasProfile: false }),
    ).toMatchObject({ status: 'needs_profile', action: 'join' })
    expect(
      followButtonState({ viewerUid: 'ana', targetUid: 'beto', targetProfile: openProfile }),
    ).toMatchObject({ status: 'follow', label: 'Seguir', action: 'follow' })
    expect(
      followButtonState({ viewerUid: 'ana', targetUid: 'carla', targetProfile: closedProfile }),
    ).toMatchObject({ status: 'request', label: 'Pedir para seguir', action: 'follow' })
    expect(
      followButtonState({
        viewerUid: 'ana',
        targetUid: 'carla',
        targetProfile: closedProfile,
        follow: { status: 'pending' },
      }),
    ).toMatchObject({ status: 'requested', label: 'Pedido enviado', action: 'cancel' })
    expect(
      followButtonState({
        viewerUid: 'ana',
        targetUid: 'carla',
        targetProfile: closedProfile,
        follow: { status: 'accepted' },
      }),
    ).toMatchObject({ status: 'following', label: 'Seguindo', action: 'unfollow' })
  })
})

describe('mergeAndSortFeed', () => {
  const makePost = (authorUid, id, ms, extra = {}) => ({
    id,
    authorUid,
    date: '2026-12-18',
    hidden: false,
    createdAt: { toMillis: () => ms },
    ...extra,
  })

  test('junta, filtra ocultos e bloqueados, deduplica e ordena do mais recente ao mais antigo', () => {
    const anaPosts = [
      makePost('ana', 'p1', 1000),
      makePost('ana', 'p2', 3000),
      makePost('ana', 'p3', 4000, { hidden: true }),
    ]
    const carlaPosts = [
      makePost('carla', 'p1', 2000),
      makePost('ana', 'p2', 3000), // duplicado
    ]
    const betoPosts = [makePost('beto', 'p9', 5000)]

    const result = mergeAndSortFeed([anaPosts, carlaPosts, betoPosts], {
      blockedUids: new Set(['beto']),
      pageSize: 2,
      page: 1,
    })

    expect(result.total).toBe(3)
    expect(result.items.map((p) => `${p.authorUid}/${p.id}`)).toEqual(['ana/p2', 'carla/p1'])
    expect(result.hasMore).toBe(true)
    expect(result.nextCursor).toEqual({ createdMs: 2000, date: '2026-12-18', key: 'carla/p1' })

    const page2 = mergeAndSortFeed([anaPosts, carlaPosts, betoPosts], {
      blockedUids: new Set(['beto']),
      pageSize: 2,
      cursor: result.nextCursor,
    })
    expect(page2.items.map((p) => `${p.authorUid}/${p.id}`)).toEqual(['ana/p1'])
    expect(page2.hasMore).toBe(false)
    expect(page2.nextCursor).toBeNull()
  })

  test('desempata timestamps idênticos por chave sem perder itens na paginação por cursor', () => {
    const posts = [
      makePost('ana', 'a', 1000),
      makePost('beto', 'b', 1000),
      makePost('carla', 'c', 1000),
    ]
    const p1 = mergeAndSortFeed([posts], { pageSize: 2 })
    expect(p1.items.map((p) => p.authorUid)).toEqual(['carla', 'beto'])
    const p2 = mergeAndSortFeed([posts], { pageSize: 2, cursor: p1.nextCursor })
    expect(p2.items.map((p) => p.authorUid)).toEqual(['ana'])
  })
})

describe('parseReportTarget', () => {
  test('identifica post, perfil e outros alvos', () => {
    expect(parseReportTarget({ kind: 'post', path: 'social/ana/posts/w_1' })).toEqual({
      kind: 'post',
      authorUid: 'ana',
      postId: 'w_1',
      path: 'social/ana/posts/w_1',
    })
    expect(parseReportTarget({ kind: 'perfil', path: 'profiles/beto' })).toEqual({
      kind: 'perfil',
      profileUid: 'beto',
      path: 'profiles/beto',
    })
    expect(parseReportTarget({ kind: 'mensagem', path: 'clubs/c1/messages/m1' })).toEqual({
      kind: 'mensagem',
      path: 'clubs/c1/messages/m1',
    })
  })
})
