/* global URL, MutationObserver, document, window, requestAnimationFrame */
import assert from 'node:assert/strict'

// Roteiro Playwright para o diário com um alimento e uma refeição salvos no emulador.
// O adaptador de escrita simula uma recusa após 900 ms, antes do prazo da fila offline.
export async function verificarRecusa(page, caso, registrar = async () => {}) {
  const origem = new URL(page.url()).origin
  assert.equal(origem, 'http://127.0.0.1:5479')
  await page.route((url) => url.pathname === '/src/lib/food/store.js', async (route) => {
    const response = await route.fetch()
    const original = await response.text()
    const funcoes = /export function (?:addToDayDoc|replaceInDayDoc|removeFromDayDoc)\([^)]*\)\s*\{/g
    assert.equal([...original.matchAll(funcoes)].length, 3)
    const body = original.replace(funcoes, (inicio) => inicio +
      "\nreturn new Promise((_, rejeitar) => setTimeout(() => { window.__escritaRecusada = true; rejeitar(Object.assign(new Error('Recusa de teste'), { code: 'permission-denied' })); }, 900));\n")
    await route.fulfill({ response, body })
  })
  const rotas = {
    porcao: '/comida/adicionar?slot=almoco', editar: '/comida', remover: '/comida',
    texto: '/comida/escrever?slot=almoco', refeicao: '/comida/adicionar?tab=refeicoes&slot=almoco', copia: '/comida',
  }
  await page.goto(origem + rotas[caso])
  const dialog = page.getByRole('dialog')
  const texto = page.getByLabel('O que você comeu')
  if (caso === 'texto') {
    await texto.fill('2 ovos e 100g de arroz')
    await page.getByRole('button', { name: 'Interpretar', exact: true }).click()
    await page.getByRole('button', { name: /^Lançar/ }).click()
  } else if (caso === 'copia') {
    await page.getByRole('button', { name: 'Copiar ontem' }).click()
    await page.evaluate(() => new MutationObserver(() => {
      if (/item copiado do dia anterior/.test(document.body.innerText)) window.__copiaAnunciada = true
    }).observe(document.body, { subtree: true, childList: true, characterData: true }))
    await page.getByRole('button', { name: 'Copiar', exact: true }).click()
  } else if (caso === 'refeicao') {
    await page.getByRole('button', { name: /Refeição de teste/ }).click()
    await dialog.getByRole('button', { name: /^Lançar/ }).click()
  } else {
    if (caso === 'porcao') {
      await page.getByRole('searchbox').fill('banana')
      await page.getByRole('list', { name: /Resultados para/ }).getByRole('button').first().click()
    } else {
      await page.getByRole('button', { name: /Banana de teste/ }).click()
    }
    await dialog.locator('input').fill('3')
    await dialog.locator('input').press('Tab')
    const acao = { porcao: /^Adicionar ao/, editar: /^Salvar$/, remover: /^Remover do dia$/ }
    await dialog.getByRole('button', { name: acao[caso] }).click()
  }
  await page.waitForFunction(() => window.__escritaRecusada)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await registrar(page, caso)
  if (caso === 'texto') {
    assert.equal(new URL(page.url()).pathname, '/comida/escrever', 'A recusa deve preservar a revisão')
    assert.equal(await texto.inputValue(), '2 ovos e 100g de arroz')
    assert.equal(await page.getByRole('alert').isVisible(), true)
  } else if (caso === 'copia') {
    assert.equal(await page.evaluate(() => Boolean(window.__copiaAnunciada)), false, 'Só anuncia a cópia quando ela foi aceita')
    assert.equal(await page.getByRole('alert').isVisible(), true)
  } else {
    assert.equal(await dialog.isVisible(), true, 'A recusa deve manter a folha aberta')
    assert.equal(await dialog.getByRole('alert').isVisible(), true)
    if (caso !== 'refeicao') assert.equal(await dialog.locator('input').inputValue(), '3')
  }
}
