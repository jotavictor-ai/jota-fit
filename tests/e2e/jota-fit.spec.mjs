/* global URL, document, fetch, process */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '/root/.hermes/workspaces/apps/praxis/node_modules/playwright/index.mjs'
import { firestore, PEOPLE, seed } from './fixture.mjs'

const APP = 'http://127.0.0.1:5879'
const AUTH = 'http://127.0.0.1:9199'
const SHOTS = new URL('../../.agent-context/prints/', import.meta.url)
let browser

async function context() {
  return browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Fortaleza',
  })
}

async function screenshot(page, name) {
  await mkdir(SHOTS, { recursive: true })
  await page.screenshot({ path: new URL(`${name}.png`, SHOTS).pathname })
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  assert.ok(width <= 390, `${name}: conteúdo passou de 390 px (${width})`)
}

async function login(page, person) {
  await page.goto(`${APP}/entrar`)
  await page.getByLabel('E-mail', { exact: true }).fill(person.email)
  await page.getByRole('button', { name: 'Receber link no e-mail' }).click()
  await page.getByText(`Link enviado para ${person.email}`).waitFor()
  const response = await fetch(`${AUTH}/emulator/v1/projects/demo-jotafit/oobCodes`)
  assert.equal(response.status, 200)
  const { oobCodes } = await response.json()
  const code = oobCodes.filter((item) => item.email === person.email && item.requestType === 'EMAIL_SIGNIN').at(-1)
  assert.ok(code?.oobCode, `Link de ${person.email} ausente do emulador`)
  await page.goto(`${APP}/entrar/link?mode=signIn&oobCode=${code.oobCode}&apiKey=demo-key&lang=pt-BR`)
  await page.getByRole('heading', { level: 1, name: /Bom dia|Boa tarde|Boa noite/ }).waitFor({ timeout: 20_000 })
}

async function until(check, label) {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const value = await check()
    if (value) return value
    await delay(200)
  }
  throw new Error(`Não sincronizou: ${label}`)
}

before(async () => {
  await seed()
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome' })
})

after(async () => { await browser?.close() })

test('login pelo link de e-mail do Auth emulado em 390 px', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    await login(page, PEOPLE.aluno)
    assert.equal(await page.getByRole('link', { name: 'Treino' }).count() > 0, true)
    await screenshot(page, '01-login')
  } finally { await ctx.close() }
})

test('iniciar e concluir treino com série, depois ver histórico e progresso', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    await login(page, PEOPLE.aluno)
    await page.goto(`${APP}/treino/dia/dA`)
    await page.getByRole('heading', { name: 'Treino A' }).waitFor()
    await page.getByRole('link', { name: 'Começar treino' }).click()
    await page.getByRole('button', { name: /Marcar série 1 como feita/ }).waitFor()
    await screenshot(page, '02-serie-antes')
    await page.getByRole('button', { name: /Marcar série 1 como feita/ }).click()
    await page.getByRole('button', { name: /Desmarcar série 1/ }).waitFor()
    await screenshot(page, '03-serie-feita')
    await page.getByRole('button', { name: 'Concluir treino' }).click()
    await page.getByRole('dialog', { name: 'Concluir Treino A?' }).getByRole('button', { name: 'Concluir treino' }).click()
    await page.waitForURL(/\/treino\/resumo\//)
    await page.getByText('Treino concluído').waitFor()
    const database = await firestore()
    await until(async () => {
      const snap = await database.collection(`users/${PEOPLE.aluno.uid}/sessions`).where('status', '==', 'done').get()
      return snap.docs.some((doc) => doc.data().exercises?.[0]?.sets?.[0]?.done)
    }, 'sessão concluída com série feita')
    await screenshot(page, '04-resumo')
    await page.goto(`${APP}/treino/historico`)
    await page.getByRole('heading', { name: 'Histórico' }).waitFor()
    await page.getByRole('link', { name: /Treino A/ }).waitFor()
    await screenshot(page, '05-historico')
    await page.goto(`${APP}/progresso`)
    await page.getByRole('heading', { name: 'Progresso' }).waitFor()
    await page.getByRole('tab', { name: 'Treino' }).waitFor()
    await page.getByText('dia de treino').waitFor()
    await screenshot(page, '06-progresso')
  } finally { await ctx.close() }
})

test('registrar comida do dia pelo texto e confirmar no Firestore', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    await login(page, PEOPLE.aluno)
    await page.goto(`${APP}/comida`)
    await page.getByRole('link', { name: 'Escrever o que comi' }).click()
    await page.getByRole('textbox', { name: 'O que você comeu' }).fill('100g de arroz no almoço')
    await page.getByRole('button', { name: 'Interpretar' }).click()
    await page.getByRole('list', { name: 'Alimentos encontrados' }).getByText(/Arroz/i).first().waitFor()
    await screenshot(page, '07-comida-revisao')
    await page.getByRole('button', { name: /Lançar 1 item/ }).click()
    await page.waitForURL(/\/comida(?:\?|$)/)
    await page.getByRole('heading', { name: 'Refeições do dia' }).waitFor()
    const database = await firestore()
    await until(async () => {
      const snap = await database.collection(`users/${PEOPLE.aluno.uid}/foodDays`).get()
      return snap.docs.some((doc) => doc.data().items?.some((item) => /arroz/i.test(item.name)))
    }, 'arroz no dia de comida')
    const food = page.getByRole('button', { name: /arroz/i }).first()
    await food.waitFor()
    await food.scrollIntoViewIfNeeded()
    await screenshot(page, '08-comida-dia')
  } finally { await ctx.close() }
})

test('offline: tentativa fica local e sincroniza quando a rede volta', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    await login(page, PEOPLE.outro)
    await page.goto(`${APP}/skills/dead-hang`)
    await page.getByRole('button', { name: /^Registrar tentativa$/ }).waitFor()
    await ctx.setOffline(true)
    await page.getByRole('button', { name: /^Registrar tentativa$/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Registrar tentativa' })
    await dialog.getByRole('textbox', { name: 'Segundos' }).fill('22')
    await dialog.getByRole('button', { name: 'Salvar tentativa' }).click()
    await page.getByText('Melhor: 22 s').waitFor()
    assert.equal((await (await firestore()).doc(`users/${PEOPLE.outro.uid}/skills/progress`).get()).exists, false, 'offline não gravou no servidor')
    await screenshot(page, '09-offline')
    await ctx.setOffline(false)
    await until(async () => {
      const snap = await (await firestore()).doc(`users/${PEOPLE.outro.uid}/skills/progress`).get()
      return snap.data()?.skills?.['dead-hang']?.attempts?.[0]?.value === 22
    }, 'tentativa offline no servidor')
    await screenshot(page, '10-sincronizado')
  } finally { await ctx.setOffline(false); await ctx.close() }
})

test('JF-03: logout com duas abas avisa limpeza pendente e não mostra dados da conta anterior', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    // O SDK pode conseguir limpar mesmo com duas abas no emulador. Injeta uma única
    // recusa no logout para provar a resposta da tela; o retry usa o SDK real.
    await page.route((url) => url.pathname === '/src/features/auth/actions.js', async (route) => {
      const response = await route.fetch()
      const source = await response.text()
      const target = 'clearPersistence: () => clearIndexedDbPersistence(db),'
      assert.ok(source.includes(target), 'ponto de limpeza do logout mudou')
      await route.fulfill({ response, body: source.replace(target, "clearPersistence: () => { throw Object.assign(new Error('Outra aba aberta'), { code: 'failed-precondition' }) },") })
    })
    await login(page, PEOPLE.aluno)
    const otherTab = await ctx.newPage()
    await otherTab.goto(`${APP}/treino`)
    await otherTab.getByRole('heading', { name: 'Treino de Teste' }).waitFor()
    await page.goto(`${APP}/perfil`)
    await page.getByRole('button', { name: 'Sair' }).click()
    await page.waitForURL(/\/entrar/)
    await page.getByRole('alert').getByText('Os dados deste aparelho ainda não foram apagados.').waitFor()
    await otherTab.close()
    await screenshot(page, '11-logout-pendente')
    await page.getByRole('button', { name: 'Tentar apagar de novo' }).click()
    await page.waitForURL(`${APP}/entrar`)
    await login(page, PEOPLE.outro)
    await page.goto(`${APP}/treino`)
    await page.getByRole('heading', { name: 'Monte o seu treino' }).waitFor()
    assert.equal(await page.getByText('Treino de Teste').count(), 0, 'dados da conta anterior após logout')
    await screenshot(page, '12-outra-conta')
  } finally { await ctx.close() }
})

test('JF-08: personal vê primeira página e carrega o 21º aluno', async () => {
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    await login(page, PEOPLE.personal)
    await page.goto(`${APP}/perfil`)
    await page.getByRole('link', { name: 'Alunos ativos 21' }).waitFor()
    await page.goto(`${APP}/alunos`)
    await page.getByRole('heading', { name: 'Alunos' }).waitFor()
    await page.getByRole('link', { name: /Ana Teste/ }).waitFor()
    await page.getByRole('button', { name: 'Carregar mais alunos' }).waitFor()
    assert.equal(await page.getByRole('link', { name: /Aluno 20/ }).count(), 0, '21º aluno deve começar fora da primeira página')
    await screenshot(page, '13-alunos-primeira-pagina')
    await page.getByRole('button', { name: 'Carregar mais alunos' }).click()
    const last = page.getByRole('link', { name: /Aluno 20/ })
    await last.waitFor()
    await last.scrollIntoViewIfNeeded()
    await screenshot(page, '14-alunos-segunda-pagina')
  } finally { await ctx.close() }
})
