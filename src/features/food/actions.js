import { useCallback, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { recordInstallAction } from '@/features/profile/install'
import { addItems, emptyDay, recentFoods, removeItem, roomLeft, updateItem, waterDelta } from '@/lib/food/day'
import { registerWeight, removeWeightEntry } from '@/lib/food/service'
import {
  addToDayDoc,
  createFoodDoc,
  createMealDoc,
  deleteFoodDoc,
  deleteMealDoc,
  newFoodId,
  newMealId,
  removeFromDayDoc,
  replaceInDayDoc,
  saveNutritionProfileDoc,
  updateFoodDoc,
  updateMealDoc,
} from '@/lib/food/store'
import { goalOf } from '@/lib/food/totals'
import { applyNutritionChange, dayEntry, nutritionChange } from '@/lib/reports/nutrition'
import { localDateKey } from '@/lib/training/dates'
import { settleWrite } from '@/lib/writes'
import { foodDayQuery, foodKeys, useNutritionProfile, useNutritionStats } from './queries'

const RECENT_MAX = 20

function limitError() {
  const error = new Error('Limite do dia')
  error.code = 'food/limit'
  return error
}

// Recentes na hora: os itens novos na frente, sem repetir. Lista que ainda não carregou fica para a
// consulta (senão a tela mostraria só os novos, como se fossem todos).
function withRecent(old, items) {
  if (!old) return undefined
  const fresh = recentFoods([{ items }])
  const keys = new Set(fresh.map((entry) => entry.key))
  return [...fresh, ...old.filter((entry) => !keys.has(entry.key))].slice(0, RECENT_MAX)
}

// Uma fila por dia: dois toques seguidos (+250, +250) partem cada um do resultado do anterior.
const queues = new Map()

// Ações de um dia: a tela muda na hora (cache do React Query) e a gravação segue para o Firestore.
// Antes de mexer, o dia é carregado (cache do aparelho primeiro): nunca parte de um dia vazio inventado.
// Offline, fica na fila do aparelho. Erro (ex.: sem permissão): a tela volta ao que o Firestore tem.
export function useDayActions(uid, date) {
  const queryClient = useQueryClient()
  // A meta vigente vai junto com as gravações do dia de hoje (goalSnapshot): o dia guarda contra o que foi
  // medido. Mexer num dia passado não troca a meta que valia nele.
  const profile = useNutritionProfile(uid)
  // O resumo da dieta carregado (cache primeiro) é o que deixa tirar os dias que saíram da janela.
  useNutritionStats(uid)
  const isToday = date === localDateKey()
  const goal = useMemo(() => (isToday ? goalOf(profile.data) : null), [isToday, profile.data])

  const setDay = useCallback(
    (next) => {
      queryClient.setQueryData(foodKeys.day(uid, date), next)
      for (const query of queryClient.getQueryCache().findAll({ queryKey: ['foodRange', uid] })) {
        const [, , from, to] = query.queryKey
        if (date >= from && date <= to) queryClient.setQueryData(query.queryKey, (old) => old && { ...old, days: { ...old.days, [date]: next } })
      }
    },
    [queryClient, uid, date],
  )

  const resync = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: foodKeys.day(uid, date) })
    queryClient.invalidateQueries({ queryKey: ['foodRange', uid] })
    queryClient.invalidateQueries({ queryKey: foodKeys.nutritionStats(uid) })
  }, [queryClient, uid, date])

  // Resumo do dia para stats/nutrition (aderência), gravado no mesmo batch. Meta do dia: a de hoje, a que o
  // dia guardou ou a vigente. Dia que o aparelho não conhece (sem rede e sem cópia): o resumo fica para a
  // próxima mudança com o dia carregado (ou o recálculo), em vez de gravar um total pela metade.
  const nutritionFor = useCallback(
    (before, next) => {
      if (before.unknown) return null
      const entry = dayEntry(next, goal ?? before.goalSnapshot ?? goalOf(profile.data))
      const key = foodKeys.nutritionStats(uid)
      const change = nutritionChange(queryClient.getQueryData(key), date, entry, localDateKey())
      // Só mexe no que a tela já carregou (um resumo parcial viraria "o resumo").
      if (change) queryClient.setQueryData(key, (old) => (old === undefined ? undefined : applyNutritionChange(old, change)))
      return change
    },
    [queryClient, uid, date, goal, profile.data],
  )

  // prepare(dia) → { next, commit } (ou lança, ex.: limite do dia). A fila guarda só a preparação;
  // a confirmação do servidor (até 2,5 s) corre fora dela.
  const run = useCallback(
    (prepare) => {
      const id = `${uid}:${date}`
      const job = (queues.get(id) ?? Promise.resolve()).then(async () => {
        const before = (await queryClient.ensureQueryData(foodDayQuery(queryClient, uid, date))) ?? emptyDay(date)
        const { next, commit } = prepare(before)
        if (next) setDay(next)
        // Num objeto: a promessa devolvida direto seria adotada e a fila esperaria o servidor (sem internet, o
        // segundo toque só apareceria quando a rede voltasse).
        return { commit }
      })
      queues.set(
        id,
        job.catch(() => {}),
      )
      return job.then(({ commit }) =>
        commit
          ? settleWrite(commit, { onLateError: resync }).catch((error) => {
              resync()
              throw error
            })
          : 'saved',
      )
    },
    [queryClient, uid, date, setDay, resync],
  )

  return useMemo(
    () => ({
      // Lançar itens (catálogo, recente, texto, refeição salva, copiar ontem).
      add(items) {
        if (!items.length) return Promise.resolve('saved')
        return run((before) => {
          if (roomLeft(before) < items.length) throw limitError()
          queryClient.setQueryData(foodKeys.recent(uid), (old) => withRecent(old, items))
          const next = addItems(before, items)
          return { next, commit: addToDayDoc(uid, date, items, { goal, nutrition: nutritionFor(before, next) }) }
        }).then(recordInstallAction)
      },
      // Água: +250 / −250 ml (entre 0 e 10 litros).
      water(deltaMl) {
        return run((before) => {
          const delta = waterDelta(before.waterMl, deltaMl)
          if (!delta) return {}
          return { next: { ...before, waterMl: (before.waterMl ?? 0) + delta }, commit: addToDayDoc(uid, date, [], { waterMl: delta, goal }) }
        })
      },
      // Remover um item: sai só ele (o que outro aparelho lançou fica).
      remove(item) {
        return run((before) => {
          const next = removeItem(before, item.id)
          return { next, commit: removeFromDayDoc(uid, date, item, { goal, nutrition: nutritionFor(before, next) }) }
        })
      },
      // Mudar a quantidade e/ou a refeição de um item.
      update(item, { quantity, slot }) {
        const edited = updateItem({ items: [item] }, item.id, { quantity, slot }).items[0]
        return run((before) => {
          const next = updateItem(before, item.id, { quantity, slot })
          return { next, commit: replaceInDayDoc(uid, date, item, edited, { goal, nutrition: nutritionFor(before, next) }) }
        })
      },
    }),
    [run, queryClient, uid, date, goal, nutritionFor],
  )
}

// Alimentos próprios, do código de barras e favoritos do catálogo.
export function useFoodActions(uid) {
  const queryClient = useQueryClient()
  return useMemo(() => {
    const key = foodKeys.foods(uid)
    const settle = (commit) => settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: key }) })
    // Lista ainda não carregada fica para a consulta (o cache do Firestore já tem a gravação nova).
    const put = (food) => queryClient.setQueryData(key, (old) => old && [food, ...old.filter((item) => item.id !== food.id)])
    async function create(food, id = newFoodId(uid)) {
      const saved = { ...food, id, favorite: Boolean(food.favorite) }
      await settle(createFoodDoc(uid, id, saved))
      put(saved)
      return saved
    }
    async function update(food, patch) {
      await settle(updateFoodDoc(uid, food.id, patch))
      const saved = { ...food, ...patch }
      put(saved)
      return saved
    }
    async function remove(food) {
      await settle(deleteFoodDoc(uid, food.id))
      queryClient.setQueryData(key, (old) => old && old.filter((item) => item.id !== food.id))
    }
    return {
      create,
      update,
      remove,
      // Favorito do catálogo vira documento (source 'catalogo'); desfavoritar apaga. Próprio: só o campo.
      async toggleFavorite(food) {
        const own = (queryClient.getQueryData(key) ?? []).find((item) => item.id === food.id)
        if (food.source !== 'catalogo') return update(own ?? food, { favorite: !(own?.favorite ?? food.favorite) })
        if (own) {
          await remove(own)
          return { ...food, favorite: false }
        }
        const per = food.per ?? food
        const snapshot = {
          name: food.name,
          brand: food.brand ?? null,
          servingLabel: per.label ?? food.servingLabel,
          servingGrams: per.grams ?? food.servingGrams ?? null,
          kcal: per.kcal,
          proteinG: per.proteinG,
          carbsG: per.carbsG,
          fatG: per.fatG,
          fiberG: per.fiberG,
          barcode: null,
          favorite: true,
          source: 'catalogo',
        }
        await create(snapshot, food.id)
        return { ...food, favorite: true }
      },
    }
  }, [queryClient, uid])
}

export function useMealActions(uid) {
  const queryClient = useQueryClient()
  return useMemo(() => {
    const key = foodKeys.meals(uid)
    const settle = (commit) => settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: key }) })
    return {
      async create(meal) {
        const id = newMealId(uid)
        await settle(createMealDoc(uid, id, meal))
        const saved = { ...meal, id }
        queryClient.setQueryData(key, (old) => old && [saved, ...old])
        return saved
      },
      async update(id, meal) {
        await settle(updateMealDoc(uid, id, meal))
        queryClient.setQueryData(key, (old) => old && old.map((item) => (item.id === id ? { ...item, ...meal } : item)))
      },
      async remove(id) {
        await settle(deleteMealDoc(uid, id))
        queryClient.setQueryData(key, (old) => old && old.filter((item) => item.id !== id))
      },
    }
  }, [queryClient, uid])
}

export function useWeightActions(uid) {
  const queryClient = useQueryClient()
  return useMemo(() => {
    const key = foodKeys.body(uid)
    const settle = (commit) => settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: key }) })
    return {
      async register(entry) {
        const { stats, commit } = await registerWeight(uid, entry)
        queryClient.setQueryData(key, stats)
        return settle(commit)
      },
      async remove(date) {
        const { stats, commit } = await removeWeightEntry(uid, date)
        queryClient.setQueryData(key, stats)
        return settle(commit)
      },
    }
  }, [queryClient, uid])
}

// Meta do aluno (dono ou personal com vínculo ativo).
export function useSaveProfile(ownerUid) {
  const queryClient = useQueryClient()
  return useCallback(
    async (profile) => {
      const result = await settleWrite(saveNutritionProfileDoc(ownerUid, profile), {
        onLateError: () => queryClient.invalidateQueries({ queryKey: foodKeys.profile(ownerUid) }),
      })
      queryClient.setQueryData(foodKeys.profile(ownerUid), { id: 'profile', ...profile })
      return result
    },
    [queryClient, ownerUid],
  )
}
