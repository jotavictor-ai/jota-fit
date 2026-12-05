/* global document, location */
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDocsFromServer, serverTimestamp, setDoc } from 'firebase/firestore'
import { loadCatalog } from '../../src/lib/catalog/catalog.js'
import { auth, db } from '../../src/lib/firebase.js'
import { createItem } from '../../src/lib/program/model.js'
import { addDays, localDateKey } from '../../src/lib/training/dates.js'

// Abra tests/browser/session-start.html no Vite da J3. ?caso=retroativo roda só aquele caminho.
const caminhos = ['dia', 'hoje', 'alternativo', 'retroativo']
export const casos = [
  ...caminhos.map((origem) => ({ id: origem, origem, comFixo: true, vinculado: true })),
  ...caminhos.map((origem) => ({ id: origem + '-so-degrau', origem, comFixo: false, vinculado: true })),
  { id: 'alternativo-fixo', origem: 'alternativo', comFixo: true, vinculado: false },
]

function conferir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem)
}

async function aguardar(ler, descricao) {
  const limite = Date.now() + 15_000
  do {
    const resultado = await ler()
    if (resultado) return resultado
    await new Promise((resolve) => setTimeout(resolve, 100))
  } while (Date.now() < limite)
  throw new Error('Tempo esgotado aguardando ' + descricao)
}

function acao(tela, texto) {
  return aguardar(() => [...tela.contentDocument.querySelectorAll('a, button')].find((el) =>
    el.textContent.trim() === texto && !el.disabled && el.getClientRects().length), texto)
}

async function abrirAcao(tela, origem) {
  const rotas = { dia: '/treino/dia/a', hoje: '/', alternativo: '/treino?aba=alternativos', retroativo: '/treino' }
  tela.src = rotas[origem]
  if (origem === 'retroativo') {
    const registrar = await acao(tela, 'Registrar treino de outro dia')
    registrar.click()
    const anteontem = await acao(tela, 'Anteontem')
    anteontem.click()
    return acao(tela, 'Registrar Treino A de anteontem')
  }
  return acao(tela, { dia: 'Começar pelo degrau', hoje: 'Começar treino', alternativo: 'Começar Treino A' }[origem])
}

// updateTime é a versão gravada pelo Firestore. Só ler o documento de novo não muda essa versão.
async function versaoDoPrograma(ref) {
  const url = 'http://127.0.0.1:8380/v1/projects/demo-jotafit/databases/(default)/documents/' + ref.path
  const resposta = await fetch(url, { headers: { Authorization: 'Bearer owner' } })
  conferir(resposta.ok, 'O emulador não conseguiu ler ' + ref.path)
  const { updateTime } = await resposta.json()
  conferir(updateTime, 'Documento sem versão de gravação.')
  return updateTime
}

async function gravarPrograma(pessoa, id, dia, ativo) {
  const ref = doc(pessoa, 'programs', id)
  await setDoc(ref, {
    name: ativo ? 'Principal' : 'Alternativo', active: ativo, createdBy: pessoa.id, createdByName: 'Aluno J3',
    days: [dia], videoUrls: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  })
  return { ref, versao: await versaoDoPrograma(ref) }
}

export async function verificarInicio({ origem, comFixo, vinculado }) {
  conferir(location.origin === 'http://127.0.0.1:5373' && auth.app.options.projectId === 'demo-jotafit' &&
    auth.emulatorConfig?.port === 9399 && db.toJSON().settings.host === '127.0.0.1:8380', 'Este teste requer os emuladores da J3.')
  const email = crypto.randomUUID() + '@example.invalid'
  const { user } = await createUserWithEmailAndPassword(auth, email, crypto.randomUUID())
  const pessoa = doc(db, 'users', user.uid)
  const tela = document.createElement('iframe')
  try {
    await setDoc(pessoa, { name: 'Aluno J3', email, role: 'aluno', photoURL: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    const supino = createItem((await loadCatalog()).byId.get('barbell-bench-press'), () => 'supino')
    const dia = { id: 'a', name: 'Treino A', items: comFixo ? [supino] : [] }
    if (vinculado) Object.assign(dia, { split: 'push', ladderTrack: 'empurrar-cima' })
    const alternativo = origem === 'alternativo'
    const salvo = await gravarPrograma(pessoa, alternativo ? 'alt_extra' : 'principal', dia, !alternativo)
    // Mesmo id de dia nos dois programas, para detectar uma troca de programa na rota.
    const principal = alternativo && await gravarPrograma(pessoa, 'principal', { id: 'a', name: 'Outro treino', items: [] }, true)
    document.body.append(tela)
    const iniciar = await abrirAcao(tela, origem)
    if (origem === 'dia') conferir(tela.contentDocument.querySelector('ol[aria-label^="Exercícios"] li')?.textContent.includes('Flexão com o corpo à frente'), 'A prévia inicial deveria mostrar o primeiro degrau.')
    const hoje = localDateKey()
    const retro = origem === 'retroativo'
    const dataEscolhida = retro && tela.contentDocument.querySelector('input[type="date"]').value
    if (retro) conferir(dataEscolhida === addDays(hoje, -2), 'O registro deve usar a data escolhida no formulário.')
    const skill = 'flexao-ombro-frente'
    await setDoc(doc(pessoa, 'skills', 'progress'), {
      skills: { [skill]: { status: 'conquistada', best: null, achievedAt: hoje, attempts: [] } },
      lastSkill: skill, xp: 35, level: 1, updatedAt: serverTimestamp(),
    })
    iniciar.click()
    const sessoes = await aguardar(async () => {
      const resultado = await getDocsFromServer(collection(pessoa, 'sessions'))
      return resultado.empty ? null : resultado.docs
    }, 'a gravação da sessão')
    conferir(sessoes.length === 1, 'O início deve criar uma única sessão.')
    const sessao = sessoes[0].data()
    const esperados = [...(vinculado ? ['scapula-push-up'] : []), ...(comFixo ? ['barbell-bench-press'] : []), ...(vinculado ? ['prancha'] : [])]
    const recebidos = sessao.exercises.map((ex) => ex.exerciseId)
    conferir(JSON.stringify(esperados) === JSON.stringify(recebidos), `Exercícios esperados: ${esperados.join(', ')}. Recebidos: ${recebidos.join(', ')}.`)
    conferir(sessao.programId === salvo.ref.id && sessao.dayId === dia.id && sessao.status === 'active', 'A sessão deve pertencer ao programa e ao dia escolhidos.')
    conferir(sessao.retro === retro && sessao.date === (dataEscolhida || localDateKey(sessao.startedAt.toMillis())), 'O modo e a data da sessão precisam corresponder ao início escolhido.')
    for (const antes of [salvo, principal].filter(Boolean)) {
      conferir(antes.versao === await versaoDoPrograma(antes.ref), 'O documento do programa mudou: ' + antes.ref.id)
    }
  } finally {
    tela.remove()
    await signOut(auth)
  }
}
