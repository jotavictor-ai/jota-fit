import { useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { recordInstallAction } from '@/features/profile/install'
import { addAttempt, confirmTechnique, conquer, criterionMet, isAchieved, meetsCriterion, removeAttempt, sameAttempt, sanitizeEntry, storedSummary, unconquer } from '@/lib/skills/model'
import { commitSkill, commitValidation } from '@/lib/skills/store'
import { settleWrite } from '@/lib/writes'
import { conquestFeedback } from './conquestFeedback'
import { skillKeys, skillProgressQuery } from './queries'

// Uma fila por pessoa: duas gravações seguidas (tentativa, conquista) partem cada uma do resultado da anterior.
const queues = new Map()

// Ações da própria pessoa no mapa: a tela muda na hora (cache do React Query) e a gravação segue para o
// Firestore; sem internet, fica na fila do aparelho ('queued'). Recusa do servidor: a tela volta ao que ele tem.
// `catalog` e `context` (desde quando tem personal) entram no resumo gravado (xp, nível).
export function useSkillActions(uid, { catalog, context, onConquest }) {
  const queryClient = useQueryClient()

  return useMemo(() => {
    const key = skillKeys.progress(uid)
    const resync = () => queryClient.invalidateQueries({ queryKey: key })
    const settle = (commit) =>
      settleWrite(commit, { onLateError: resync }).catch((error) => {
        resync()
        throw error
      })

    // transform(entrada atual ou null) -> entrada nova ou null (apagar). Devolve 'saved' | 'queued'.
    function change(skill, transform) {
      const job = (queues.get(uid) ?? Promise.resolve()).then(async () => {
        const progress = (await queryClient.ensureQueryData(skillProgressQuery(queryClient, uid))) ?? { skills: {} }
        const before = progress.skills[skill.id] ?? null
        const next = transform(before)
        const skills = { ...progress.skills }
        // A validação do personal fica na tela enquanto a conquista continua (a gravação não toca nela).
        if (next) skills[skill.id] = next
        else delete skills[skill.id]
        const summary = storedSummary(catalog, { skills }, context)
        queryClient.setQueryData(key, { ...progress, skills, ...summary })
        const feedback = conquestFeedback(catalog, progress, context, skill, next, summary.xp)
        if (feedback) onConquest(feedback)
        const clear = ['achievedAt', 'validatedBy'].filter((field) => before?.[field] && !next?.[field])
        // Num objeto: a promessa devolvida direto seria adotada e a fila esperaria o servidor (sem internet, o
        // próximo toque só apareceria quando a rede voltasse).
        return { commit: commitSkill(uid, skill.id, { entry: next ? sanitizeEntry(skill, next) : null, clear, summary }) }
      })
      queues.set(
        uid,
        job.catch(() => {}),
      )
      return job.then(({ commit }) => settle(commit))
    }

    return {
      addAttempt: (skill, attempt, options) => change(skill, (entry) => addAttempt(skill, entry, attempt, options)).then(recordInstallAction),
      confirmTechnique: (skill, candidate, checked, today) => change(skill, (entry) => {
        const next = confirmTechnique(skill, entry, candidate, checked, today)
        if (next === entry) throw new Error('A tentativa mudou. Confira a marca atual e tente de novo.')
        return next
      }),
      removeAttempt: (skill, index) => change(skill, (entry) => (entry ? removeAttempt(skill, entry, index) : null)),
      conquer: (skill, date) => change(skill, (entry) => {
        if (!criterionMet(skill, entry)) throw new Error('Registre uma tentativa que atinja o critério da skill.')
        return isAchieved(entry) ? entry : conquer(entry, date)
      }),
      unconquer: (skill) => change(skill, (entry) => (entry ? unconquer(entry) : null)),
    }
  }, [queryClient, uid, catalog, context, onConquest])
}

// Personal: validar (ou desfazer) a skill conquistada do aluno. Só o campo validatedBy muda.
export function useValidationActions(alunoId, coach) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMemo(() => {
    const key = skillKeys.progress(alunoId)
    function set(skill, validated, technique) {
      const value = validated ? { ...coach, at: Date.now(), ...(technique ? { technique } : {}) } : null
      queryClient.setQueryData(key, (old) => {
        if (!old?.skills?.[skill.id]) return old
        const entry = { ...old.skills[skill.id] }
        if (value) entry.validatedBy = value
        else delete entry.validatedBy
        return { ...old, skills: { ...old.skills, [skill.id]: entry } }
      })
      return settleWrite(commitValidation(alunoId, skill.id, validated ? coach : null, technique), {
        onLateError: () => queryClient.invalidateQueries({ queryKey: key }),
      }).catch((error) => {
        queryClient.invalidateQueries({ queryKey: key })
        throw error
      })
    }
    async function validate(skill, candidate, checked) {
      const entry = queryClient.getQueryData(key)?.skills?.[skill.id]
      if (candidate) {
        if (entry?.status !== 'aguardando_tecnica' || !sameAttempt(entry.best, candidate) || !meetsCriterion(skill, { ...candidate, checked })) {
          throw Object.assign(new Error('Confira a tentativa atual.'), { code: 'aborted' })
        }
        return set(skill, true, { ...candidate, checked: [...checked].sort((a, b) => a - b) })
      }
      if (entry?.status === 'aguardando_tecnica') {
        navigate(`/skills/${skill.id}?aluno=${alunoId}`)
        return
      }
      return set(skill, true)
    }
    return { validate, undo: (skill) => set(skill, false) }
  }, [queryClient, alunoId, coach, navigate])
}
