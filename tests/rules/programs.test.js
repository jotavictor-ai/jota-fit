import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  documentId,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, exerciseData, newProgram, personal, programData, seed } from './setup.js'

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
})

afterAll(async () => {
  await env?.cleanup()
})

function programRef(db, owner, id) {
  return doc(db, 'users', owner, 'programs', id)
}

// Edição como o app faz: documento inteiro, updatedAt do servidor, createdAt preservado.
function edited(createdBy, overrides = {}) {
  return programData(createdBy, { updatedAt: serverTimestamp(), ...overrides })
}

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

describe('programs: personal', () => {
  test('personal ativo cria e edita o programa do aluno', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO, { name: 'Hipertrofia', active: false })))
    await assertSucceeds(setDoc(programRef(db, ANA, 'p1'), edited(JOAO, { name: 'Força A (semana 2)' })))
    await assertSucceeds(updateDoc(programRef(db, ANA, 'p1'), { active: false, updatedAt: serverTimestamp() }))
  })

  test('personal ativo troca o programa ativo num batch só', async () => {
    const db = personal(env, JOAO)
    const batch = writeBatch(db)
    batch.set(programRef(db, ANA, 'p2'), newProgram(JOAO, { name: 'Bloco 2' }))
    batch.update(programRef(db, ANA, 'p1'), { active: false, updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())
  })

  test('personal pausado não cria, não edita e não lê o programa', async () => {
    await pauseJoaoAndAna()
    const db = personal(env, JOAO)
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO)))
    await assertFails(setDoc(programRef(db, ANA, 'p1'), edited(JOAO, { name: 'Outro' })))
    await assertFails(getDoc(programRef(db, ANA, 'p1')))
  })

  test('personal sem vínculo não cria, não edita e não lê', async () => {
    const db = personal(env, PAULA)
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(PAULA)))
    await assertFails(setDoc(programRef(db, ANA, 'antigo'), edited(PAULA, { name: 'Volta' })))
    await assertFails(getDocs(collection(db, 'users', ANA, 'programs')))
    await assertFails(setDoc(programRef(db, BETO, 'p9'), newProgram(PAULA)))
  })

  test('personal não grava programa em nome de outra pessoa', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(ANA)))
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(PAULA)))
  })

  test('edição como o app grava: update só do conteúdo, createdBy e createdAt intocados', async () => {
    const content = {
      name: 'Força A v2',
      goal: null,
      days: programData(JOAO).days,
      videoUrls: ['https://youtu.be/abc123'],
      updatedAt: serverTimestamp(),
    }
    await assertSucceeds(updateDoc(programRef(personal(env, JOAO), ANA, 'p1'), content))
    await assertSucceeds(updateDoc(programRef(aluno(env, BETO), BETO, 'b1'), { ...content, name: 'Meu treino v2' }))
    await assertFails(updateDoc(programRef(aluno(env, ANA), ANA, 'p1'), content))
    await assertFails(updateDoc(programRef(personal(env, JOAO), ANA, 'p1'), { ...content, videoUrls: ['https://evil.com/x'] }))
  })

  test('personal ativo apaga programa do aluno', async () => {
    await assertSucceeds(deleteDoc(programRef(personal(env, JOAO), ANA, 'p1')))
  })
})

describe('programs: aluno', () => {
  test('aluno lê o próprio programa ativo com uma consulta', async () => {
    const db = aluno(env, ANA)
    const active = query(collection(db, 'users', ANA, 'programs'), where('active', '==', true), limit(1))
    await assertSucceeds(getDocs(active))
    await assertSucceeds(getDoc(programRef(db, ANA, 'p1')))
  })

  test('dono cria e edita um alternativo inativo, sem trocar o programa principal', async () => {
    const db = aluno(env, BETO)
    const ref = programRef(db, BETO, 'alt_superiores_completo')
    await assertSucceeds(setDoc(ref, newProgram(BETO, { name: 'Superiores completo', active: false })))
    await assertSucceeds(updateDoc(ref, { name: 'Superiores', updatedAt: serverTimestamp() }))
    const programs = collection(db, 'users', BETO, 'programs')
    const alternates = query(programs, where(documentId(), '>=', 'alt_'), where(documentId(), '<', 'alt`'))
    expect((await assertSucceeds(getDocs(alternates))).docs.map(doc => doc.id)).toEqual(['alt_superiores_completo'])
    expect((await assertSucceeds(getDocs(query(programs, where('active', '==', true))))).docs.map(doc => doc.id)).toEqual(['b1'])
    await assertFails(setDoc(ref, newProgram(BETO, { name: 'Segunda criação', active: false })))
    await assertFails(getDoc(programRef(aluno(env, ANA), BETO, 'alt_superiores_completo')))
  })

  test('aluno não edita nem apaga programa montado pelo personal', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(programRef(db, ANA, 'p1'), edited(JOAO, { name: 'Mudei' })))
    await assertFails(updateDoc(programRef(db, ANA, 'p1'), { name: 'Mudei', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(programRef(db, ANA, 'p1'), { active: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(programRef(db, ANA, 'p1')))
  })

  test('aluno sem personal cria, edita e apaga o próprio programa', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(setDoc(programRef(db, BETO, 'b2'), newProgram(BETO, { name: 'Casa', active: false })))
    await assertSucceeds(setDoc(programRef(db, BETO, 'b1'), edited(BETO, { name: 'Meu treino v2' })))
    await assertSucceeds(deleteDoc(programRef(db, BETO, 'b2')))
  })

  test('aluno não cria programa fingindo que foi o personal', async () => {
    await assertFails(setDoc(programRef(aluno(env, BETO), BETO, 'b2'), newProgram(JOAO)))
  })

  test('aluno desativa programa de quem não é mais o personal dele, só o campo active', async () => {
    const db = aluno(env, ANA)
    const ref = programRef(db, ANA, 'antigo')
    await assertFails(updateDoc(ref, { name: 'Meu agora', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { active: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { active: false, updatedAt: serverTimestamp() }))
  })

  test('outro aluno e anônimo não leem nem escrevem', async () => {
    const db = aluno(env, BETO)
    await assertFails(getDoc(programRef(db, ANA, 'p1')))
    await assertFails(getDocs(query(collection(db, 'users', ANA, 'programs'), where('active', '==', true))))
    await assertFails(setDoc(programRef(db, ANA, 'p9'), newProgram(BETO)))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(programRef(anon, ANA, 'p1')))
  })
})

describe('programs: formato', () => {
  test('o dono pode salvar o grupo e a trilha em days, e outro aluno não pode trocá-los', async () => {
    const ref = programRef(aluno(env, BETO), BETO, 'b1')
    const day = { ...programData(BETO).days[0], split: 'legs', ladderTrack: 'extensao-perna' }
    const patch = { days: [day], updatedAt: serverTimestamp() }
    await assertSucceeds(updateDoc(ref, patch))
    expect((await getDoc(ref)).data().days).toEqual([day])
    await assertFails(updateDoc(programRef(aluno(env, ANA), BETO, 'b1'), patch))
  })

  test('createdByName não muda depois de criado', async () => {
    await assertFails(
      updateDoc(programRef(personal(env, JOAO), ANA, 'antigo'), { createdByName: 'João', updatedAt: serverTimestamp() }),
    )
    await assertFails(setDoc(programRef(personal(env, JOAO), ANA, 'p1'), edited(JOAO, { createdByName: 'Outro nome' })))
  })

  test('createdBy e createdAt não mudam', async () => {
    await assertFails(setDoc(programRef(personal(env, JOAO), ANA, 'p1'), edited(ANA)))
    await assertFails(updateDoc(programRef(personal(env, JOAO), ANA, 'p1'), { createdBy: PAULA, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(programRef(aluno(env, BETO), BETO, 'b1'), { createdBy: JOAO, updatedAt: serverTimestamp() }))
    await assertFails(
      updateDoc(programRef(aluno(env, BETO), BETO, 'b1'), { createdAt: Timestamp.now(), updatedAt: serverTimestamp() }),
    )
  })

  test('chaves fora do modelo são recusadas', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO, { xp: 100 })))
    await assertFails(updateDoc(programRef(db, ANA, 'p1'), { ownerOverride: true, updatedAt: serverTimestamp() }))
    const missing = newProgram(JOAO)
    delete missing.createdByName
    await assertFails(setDoc(programRef(db, ANA, 'p3'), missing))
  })

  test('até 14 dias, nome de 1 a 80 caracteres, active booleano', async () => {
    const db = personal(env, JOAO)
    const day = programData(JOAO).days[0]
    const days = (n) => Array.from({ length: n }, (_, i) => ({ ...day, id: `d${i}` }))
    await assertSucceeds(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO, { days: days(14) })))
    await assertFails(setDoc(programRef(db, ANA, 'p3'), newProgram(JOAO, { days: days(15) })))
    await assertFails(setDoc(programRef(db, ANA, 'p3'), newProgram(JOAO, { days: { d1: day } })))
    await assertSucceeds(setDoc(programRef(db, ANA, 'p3'), newProgram(JOAO, { name: 'x'.repeat(80) })))
    await assertFails(setDoc(programRef(db, ANA, 'p4'), newProgram(JOAO, { name: 'x'.repeat(81) })))
    await assertFails(setDoc(programRef(db, ANA, 'p4'), newProgram(JOAO, { name: '' })))
    await assertFails(setDoc(programRef(db, ANA, 'p4'), newProgram(JOAO, { active: 'sim' })))
    await assertFails(setDoc(programRef(db, ANA, 'p4'), newProgram(JOAO, { goal: 'x'.repeat(81) })))
  })

  test('datas vêm do servidor', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO, { createdAt: Timestamp.now() })))
    await assertFails(setDoc(programRef(db, ANA, 'p1'), programData(JOAO, { name: 'Sem data nova' })))
  })

  test('links de vídeo: só https de YouTube e Instagram', async () => {
    const db = personal(env, JOAO)
    const ok = ['https://www.youtube.com/watch?v=abc123', 'https://youtu.be/abc123', 'https://www.instagram.com/reel/xyz/']
    await assertSucceeds(setDoc(programRef(db, ANA, 'p2'), newProgram(JOAO, { videoUrls: ok })))
    for (const bad of [
      'http://youtu.be/abc123',
      'https://evil.com/watch',
      'https://youtube.com.evil.com/x',
      'javascript:alert(1)',
      'https://youtu.be/ok https://evil.com',
    ]) {
      await assertFails(setDoc(programRef(db, ANA, 'p3'), newProgram(JOAO, { videoUrls: ['https://youtu.be/ok', bad] })))
    }
    const many = Array.from({ length: 101 }, (_, i) => `https://youtu.be/v${i}`)
    await assertFails(setDoc(programRef(db, ANA, 'p3'), newProgram(JOAO, { videoUrls: many })))
  })

  test('dias ficam dentro do documento: subcoleção no programa é negada', async () => {
    await assertFails(setDoc(doc(personal(env, JOAO), 'users', ANA, 'programs', 'p1', 'days', 'd1'), { name: 'Dia 1' }))
    await assertFails(setDoc(doc(aluno(env, BETO), 'users', BETO, 'programs', 'b1', 'days', 'd1'), { name: 'Dia 1' }))
  })
})

describe('exercises: exercício próprio', () => {
  test('só o dono lê e escreve', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(getDoc(doc(db, 'users', ANA, 'exercises', 'e1')))
    await assertSucceeds(getDocs(collection(db, 'users', ANA, 'exercises')))
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'exercises', 'e2'), exerciseData({ name: 'Remada no cabo baixo' })))
    await assertSucceeds(deleteDoc(doc(db, 'users', ANA, 'exercises', 'e2')))
  })

  test('outro aluno e o personal do aluno não leem nem escrevem', async () => {
    await assertFails(getDoc(doc(aluno(env, BETO), 'users', ANA, 'exercises', 'e1')))
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', ANA, 'exercises', 'e1')))
    await assertFails(getDocs(collection(personal(env, JOAO), 'users', ANA, 'exercises')))
    await assertFails(setDoc(doc(personal(env, JOAO), 'users', ANA, 'exercises', 'e3'), exerciseData()))
    await assertFails(deleteDoc(doc(aluno(env, BETO), 'users', ANA, 'exercises', 'e1')))
  })

  test('personal cria os exercícios dele', async () => {
    await assertSucceeds(setDoc(doc(personal(env, JOAO), 'users', JOAO, 'exercises', 'x1'), exerciseData()))
  })

  test('formato validado: custom, grupo, equipamento, registro e chaves', async () => {
    const ref = doc(aluno(env, ANA), 'users', ANA, 'exercises', 'e4')
    await assertFails(setDoc(ref, exerciseData({ custom: false })))
    await assertFails(setDoc(ref, exerciseData({ group: 'Pernas' })))
    await assertFails(setDoc(ref, exerciseData({ equipment: 'Bola' })))
    await assertFails(setDoc(ref, exerciseData({ tracking: 'calorias' })))
    await assertFails(setDoc(ref, exerciseData({ name: '' })))
    await assertFails(setDoc(ref, exerciseData({ gifUrl: 'https://x/y.gif' })))
    await assertFails(setDoc(ref, exerciseData({ createdAt: Timestamp.now() })))
    await assertSucceeds(setDoc(ref, exerciseData()))
    await assertSucceeds(updateDoc(ref, { name: 'Remada máquina articulada', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { createdAt: Timestamp.now(), updatedAt: serverTimestamp() }))
  })
})
