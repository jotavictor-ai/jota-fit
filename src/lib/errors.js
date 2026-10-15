// Erros do Firebase em PT-BR. `null` = erro silencioso (a pessoa só fechou a janela).
const MESSAGES = {
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/user-cancelled': null,
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups ou tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Confira a internet e tente de novo.',
  'auth/invalid-email': 'Esse e-mail não parece certo. Confira e tente de novo.',
  'auth/missing-email': 'Digite seu e-mail.',
  'auth/invalid-action-code': 'Esse link já foi usado ou não vale mais. Peça um novo.',
  'auth/expired-action-code': 'Esse link expirou. Peça um novo.',
  'auth/too-many-requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  'auth/quota-exceeded': 'Limite de e-mails de hoje atingido. Entre com o Google ou tente amanhã.',
  'auth/unauthorized-domain': 'Este endereço não está liberado para login. Abra o app em jota-fit.web.app.',
  'auth/unauthorized-continue-uri': 'Este endereço não está liberado para o link de login. Abra o app em jota-fit.web.app.',
  'auth/operation-not-allowed': 'Esse jeito de entrar está desligado agora. Use o outro: Google ou link no e-mail.',
  'auth/user-disabled': 'Essa conta foi desativada. Entre com outro e-mail.',
  'auth/account-exists-with-different-credential': 'Esse e-mail já entra de outro jeito. Use o link por e-mail.',
  'auth/web-storage-unsupported': 'O navegador está bloqueando o armazenamento. Saia da aba anônima e tente de novo.',
  'auth/internal-error': 'O login falhou do lado do Google. Tente de novo.',
  'auth/timeout': 'O Google demorou para responder. Tente de novo.',
  'permission-denied': 'Sem permissão para isso.',
  'not-found': 'Isso não existe mais. Atualize a tela.',
  'already-exists': 'Isso já existe. Atualize a tela.',
  'failed-precondition': 'O servidor ainda está se preparando para isso. Tente de novo em alguns minutos.',
  aborted: 'Outra mudança chegou ao mesmo tempo. Tente de novo.',
  'resource-exhausted': 'O app chegou ao limite de uso de hoje. Tente de novo mais tarde.',
  unauthenticated: 'Sua sessão expirou. Entre de novo.',
  unavailable: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
  'deadline-exceeded': 'O servidor demorou demais. Tente de novo.',
}

const FALLBACK = 'Não deu certo agora. Tente de novo.'

export function errorMessage(error) {
  const code = error?.code
  if (code && Object.hasOwn(MESSAGES, code)) return MESSAGES[code]
  return FALLBACK
}
