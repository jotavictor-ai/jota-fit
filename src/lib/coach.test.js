import { getDocs, limit, query, startAfter } from 'firebase/firestore'
import { expect, test, vi } from 'vitest'
import { listMyCoaches, listStudents } from './coach'

vi.mock('firebase/firestore', { spy: true })

test('consulta vazia de vínculos só confirma ausência quando vem do servidor', async () => {
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: true } })
  await expect(listMyCoaches('ana')).rejects.toMatchObject({ code: 'unavailable' })
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: false } })
  await expect(listMyCoaches('ana')).resolves.toEqual([])
})

test('primeira página de 100 alunos limita a leitura inicial a 21 vínculos e mostra 20', async () => {
  const turma = Array.from({ length: 100 }, (_, index) => ({
    id: `aluno-${index}`,
    data: () => ({ alunoId: `aluno-${index}`, status: 'active' }),
  }))
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: false, docs: turma.slice(0, 21), metadata: { fromCache: false } })

  const page = await listStudents('ana', { size: 20 })

  expect(page.links).toHaveLength(20)
  expect(page.cursor).toBe(turma[19])
  expect(vi.mocked(limit)).toHaveBeenCalledWith(21)
})

test('página seguinte começa depois do último aluno exibido', async () => {
  const turma = Array.from({ length: 40 }, (_, index) => ({
    id: `aluno-${index}`,
    data: () => ({ alunoId: `aluno-${index}`, status: 'active' }),
  }))
  vi.mocked(getDocs)
    .mockResolvedValueOnce({ empty: false, docs: turma.slice(0, 21), metadata: { fromCache: false } })
    .mockResolvedValueOnce({ empty: false, docs: turma.slice(20, 40), metadata: { fromCache: false } })

  const first = await listStudents('ana', { size: 20 })
  vi.mocked(startAfter).mockImplementationOnce(() => ({}))
  vi.mocked(query).mockImplementationOnce((...parts) => parts)
  const second = await listStudents('ana', { size: 20, cursor: first.cursor })

  expect(second.links.map((link) => link.id)).toEqual(turma.slice(20, 40).map((doc) => doc.id))
  expect(second.cursor).toBeNull()
  expect(vi.mocked(startAfter)).toHaveBeenCalledWith(turma[19])
})
