// Árvore de skills no Firestore: users/{uid}/skills/progress, um documento só (o mapa, o Hoje e o painel do
// personal leem 1 documento). Mostrar: o cache do aparelho na hora, o servidor confere atrás (src/lib/reads.js).
// Gravar: offline-first; cada gravação muda uma skill só, por merge na entrada dela (status, melhor marca,
// tentativas, data da conquista), mais o resumo (xp, nível) e `lastSkill`, que as regras usam para conferir a
// entrada. A validação do personal (`validatedBy`) nunca vai junto: quem grava é ele, só aquele campo.
import { deleteField, doc, FieldPath, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { readCacheFirst } from '@/lib/reads'

const progressRef = (uid) => doc(db, 'users', uid, 'skills', 'progress')

// Sem documento = ninguém começou ainda (mapa vazio).
function toProgress(snap) {
  if (!snap.exists()) return { skills: {}, xp: 0, level: 1 }
  const data = snap.data()
  const skills = data.skills && typeof data.skills === 'object' && !Array.isArray(data.skills) ? data.skills : {}
  return { skills, xp: data.xp ?? 0, level: data.level ?? 1 }
}

export async function getSkillProgress(uid, onServer) {
  return toProgress(await readCacheFirst(progressRef(uid), onServer && ((fresh) => onServer(toProgress(fresh)))))
}

// Dono: a entrada limpa (lib/skills/model.js: sanitizeEntry) ou null para apagá-la. `clear`: campos que saem
// (desfazer a conquista leva achievedAt e validatedBy).
export function commitSkill(uid, skillId, { entry, clear = [], summary }) {
  let value = deleteField()
  let fields = [new FieldPath('skills', skillId)]
  if (entry) {
    value = { ...entry }
    for (const key of clear) value[key] = deleteField()
    // Substitui best por inteiro: uma marca livre não herda assist ou checked da anterior.
    // Os campos do personal ficam fora da máscara, inclusive se ele validar em outro aparelho.
    fields = Object.keys(value).map((key) => new FieldPath('skills', skillId, key))
  }
  return setDoc(
    progressRef(uid),
    { skills: { [skillId]: value }, xp: summary.xp, level: summary.level, lastSkill: skillId, updatedAt: serverTimestamp() },
    { mergeFields: [...fields, 'xp', 'level', 'lastSkill', 'updatedAt'] },
  )
}

// Personal: valida (coach = { uid, name }, o nome igual ao do perfil dele) ou desfaz (null) a skill do aluno.
export function commitValidation(alunoId, skillId, coach, technique) {
  const value = coach ? { uid: coach.uid, name: coach.name, at: serverTimestamp(), ...(technique ? { technique } : {}) } : deleteField()
  return updateDoc(progressRef(alunoId), new FieldPath('skills', skillId, 'validatedBy'), value, 'lastSkill', skillId, 'updatedAt', serverTimestamp())
}
