// Conta dona do painel anônimo do Explorer: mesma verificação aplicada em firestore.rules.
export const EXPLORER_OWNER_EMAIL = 'joaovs.goncalves1@gmail.com'

export function isExplorerOwner(user) {
  if (typeof user?.email !== 'string') return false
  return user.email.trim().toLowerCase() === EXPLORER_OWNER_EMAIL && user.emailVerified === true
}
