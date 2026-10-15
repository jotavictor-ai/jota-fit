import { useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { applyStatsChange, removeItemFromStats, statsChange } from '@/lib/supplements/history'
import { LIMITS, buildSupplement, emptySupplementDay, nextOrder, sanitizeSupplement, setMark } from '@/lib/supplements/model'
import { commitMark, commitOrder, createSupplementDoc, deleteSupplementDoc, newSupplementId, setSupplementActiveDoc, updateSupplementDoc } from '@/lib/supplements/store'
import { localDateKey } from '@/lib/training/dates'
import { settleWrite } from '@/lib/writes'
import { supplementDayQuery, supplementKeys, useSupplementStats } from './queries'

function limitError() {
  const error = new Error('Limite de itens')
  error.code = 'supplements/limit'
  return error
}

// Uma fila por dia: dois toques seguidos (marcar, desfazer) partem cada um do resultado do anterior.
const queues = new Map()

// Ações dos suplementos e remédios: a tela muda na hora (cache do React Query) e a gravação segue para o
// Firestore; sem internet, fica na fila do aparelho ('queued'). Recusa do servidor: a tela volta ao que ele tem.
export function useSupplementActions(uid) {
  const queryClient = useQueryClient()
  // O resumo carregado (cache primeiro) é o que deixa tirar os meses velhos e mostrar o histórico na hora.
  useSupplementStats(uid)

  return useMemo(() => {
    const listKey = supplementKeys.list(uid)
    const statsKey = supplementKeys.stats(uid)

    const resync = (date) => {
      if (date) queryClient.invalidateQueries({ queryKey: supplementKeys.day(uid, date) })
      queryClient.invalidateQueries({ queryKey: statsKey })
    }
    const resyncList = () => {
      queryClient.invalidateQueries({ queryKey: listKey })
      queryClient.invalidateQueries({ queryKey: statsKey })
    }
    const settle = (commit, onError) =>
      settleWrite(commit, { onLateError: onError }).catch((error) => {
        onError()
        throw error
      })
    const putItem = (item) => queryClient.setQueryData(listKey, (old) => old && old.map((entry) => (entry.id === item.id ? item : entry)))

    return {
      // Marcar (entry = { at }) ou desmarcar (null) o item no dia. Desfazer = chamar de novo com o de antes.
      mark(item, date, entry) {
        const id = `${uid}:${date}`
        const job = (queues.get(id) ?? Promise.resolve()).then(async () => {
          const before = (await queryClient.ensureQueryData(supplementDayQuery(queryClient, uid, date))) ?? emptySupplementDay(date)
          queryClient.setQueryData(supplementKeys.day(uid, date), setMark(before, item.id, entry))
          const known = queryClient.getQueryData(statsKey)
          const change = statsChange(known, { itemId: item.id, date, taken: Boolean(entry), today: localDateKey() })
          // Resumo que a tela ainda não carregou fica para a consulta (um parcial viraria "o resumo").
          if (change && known !== undefined) queryClient.setQueryData(statsKey, applyStatsChange(known, change))
          // Num objeto: a promessa devolvida direto seria adotada e a fila esperaria o servidor (sem internet,
          // o próximo toque só apareceria quando a rede voltasse).
          return { commit: commitMark(uid, { date, itemId: item.id, entry, change }) }
        })
        queues.set(
          id,
          job.catch(() => {}),
        )
        return job.then(({ commit }) => settle(commit, () => resync(date)))
      },

      async create(form) {
        const items = queryClient.getQueryData(listKey) ?? []
        if (items.length >= LIMITS.items) throw limitError()
        const id = newSupplementId(uid)
        const doc = sanitizeSupplement({ ...buildSupplement(form), active: true, order: nextOrder(items) })
        const saved = { ...doc, id, since: localDateKey() }
        queryClient.setQueryData(listKey, (old) => (old ? [...old, saved] : [saved]))
        await settle(createSupplementDoc(uid, id, doc), resyncList)
        return saved
      },

      // Editar o cadastro: ativo e ordem ficam como estavam.
      async update(item, form) {
        const doc = sanitizeSupplement({ ...buildSupplement(form), active: item.active, order: item.order })
        const saved = { ...item, ...doc }
        putItem(saved)
        await settle(updateSupplementDoc(uid, item.id, doc), resyncList)
        return saved
      },

      // Pausar (some do Hoje, o histórico fica) ou ativar de novo.
      async setActive(item, active) {
        const saved = { ...item, active }
        putItem(saved)
        await settle(setSupplementActiveDoc(uid, item.id, active), resyncList)
        return saved
      },

      // Apagar: some da lista e do histórico (a linha do resumo sai junto).
      async remove(item) {
        queryClient.setQueryData(listKey, (old) => old && old.filter((entry) => entry.id !== item.id))
        queryClient.setQueryData(statsKey, (old) => (old === undefined ? undefined : removeItemFromStats(old, item.id)))
        await settle(deleteSupplementDoc(uid, item.id), resyncList)
      },

      // Nova ordem (lib/supplements/model.js: reorder): [{ id, order }].
      async reorder(changes) {
        if (!changes.length) return 'saved'
        const orders = new Map(changes.map((change) => [change.id, change.order]))
        queryClient.setQueryData(listKey, (old) => old && old.map((entry) => (orders.has(entry.id) ? { ...entry, order: orders.get(entry.id) } : entry)))
        return settle(commitOrder(uid, changes), resyncList)
      },
    }
  }, [queryClient, uid])
}
