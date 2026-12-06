import { Timestamp } from 'firebase/firestore'
import { expect, test } from 'vitest'
import { montarExportacao } from './montagem'

const quando = new Date('2026-12-06T05:00:00.000Z')
const conta = { uid: 'ana', email: 'ana@jotafit.test' }

test('identifica a pessoa e conta os documentos, inclusive as coleções vazias', () => {
  const entrada = {
    ...conta,
    perfil: { name: 'Ana', createdAt: Timestamp.fromDate(quando) },
    colecoes: {
      sessions: [{ id: 'praxis_9', dados: { id: 'antigo', date: '2026-12-05', series: [0, 8] } }],
      weights: [],
    },
    credencial: 'campo fora do arquivo',
  }
  expect(JSON.parse(JSON.stringify(montarExportacao(entrada, quando)))).toEqual({
    versaoFormato: 1, exportadoEm: quando.toISOString(), ...conta,
    contagens: { sessions: 1, weights: 0 },
    perfil: { name: 'Ana', createdAt: quando.toISOString() },
    colecoes: entrada.colecoes,
  })
})

test('converte horários aninhados e preserva precisão, data local, zero e nulos', () => {
  const instante = new Timestamp(0, 123456000)
  const dados = { taken: { dose: { at: 0 } }, dataLocal: '2026-12-05', valores: [instante, quando, null, 0] }
  const entrada = { ...conta, perfil: null, colecoes: { supplementDays: [{ id: 'dia', dados }] } }
  const arquivo = montarExportacao(entrada, quando)
  expect(arquivo.colecoes.supplementDays[0].dados).toEqual({
    taken: { dose: { at: '1970-01-01T00:00:00.000Z' } }, dataLocal: '2026-12-05',
    valores: ['1970-01-01T00:00:00.123456000Z', quando.toISOString(), null, 0],
  })
  expect(dados.taken.dose.at).toBe(0)
  expect(dados.valores[0]).toBe(instante)
})

test('leva os campos dos vínculos e convites sem incluir os códigos de acesso', () => {
  const colecoes = {
    invites: [{ id: 'codigo-ficticio', dados: { note: 'Acompanhamento', personalUid: 'ana' } }],
    coachLinks: [{ id: 'ana_lia', dados: { alunoName: 'Lia', inviteToken: 'codigo-ficticio' } }],
  }
  const arquivo = montarExportacao({ ...conta, perfil: null, colecoes }, quando)
  expect(arquivo.contagens).toEqual({ invites: 1, coachLinks: 1 })
  expect(arquivo.colecoes.invites).toEqual([{ dados: colecoes.invites[0].dados }])
  expect(arquivo.colecoes.coachLinks).toEqual([{ id: 'ana_lia', dados: { alunoName: 'Lia' } }])
})

test('uma conta sem registros continua identificada e suas contagens são zero', () => {
  const vazio = montarExportacao({ ...conta, perfil: null, colecoes: { skills: [], foodDays: [] } }, quando)
  expect(vazio.uid).toBe('ana')
  expect(vazio.perfil).toBeNull()
  expect(vazio.contagens).toEqual({ skills: 0, foodDays: 0 })
})
