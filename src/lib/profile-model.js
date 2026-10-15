// Regras puras do perfil (sem Firebase), testadas em profile-model.test.js.

export const ROLES = { aluno: 'Aluno', personal: 'Personal' }

// Documento do primeiro login. O papel nasce sempre `aluno`: `personal` só via scripts/set-role.mjs.
export function buildNewProfile(user, now) {
  return {
    name: (user.displayName ?? '').trim().slice(0, 80),
    email: user.email ?? '',
    photoURL: user.photoURL ?? null,
    role: 'aluno',
    createdAt: now,
    updatedAt: now,
  }
}

export function cleanName(value) {
  return value.replace(/\s+/g, ' ').trim()
}

export function validateName(value) {
  const name = cleanName(value)
  if (name.length < 2) return 'Digite pelo menos 2 letras.'
  if (name.length > 80) return 'Nome muito longo. Use até 80 caracteres.'
  return null
}

// Papel efetivo: a claim manda (é o que as regras checam); o documento é espelho.
export function resolveRole(claimRole, profileRole) {
  if (claimRole === 'personal') return 'personal'
  if (claimRole) return 'aluno'
  return profileRole === 'personal' ? 'personal' : 'aluno'
}
