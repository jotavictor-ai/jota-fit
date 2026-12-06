import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execPath } from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import { expect, test } from 'vitest'

const raiz = fileURLToPath(new URL('../../', import.meta.url))

test('README indica as configurações de QA versionadas para emulador e Vite', () => {
  const readme = readFileSync(join(raiz, 'README.md'), 'utf8')
  expect(readme).toContain('firebase.e2e.json')
  expect(readme).toContain('tests/e2e/vite.config.js')
  expect(readme).not.toContain('.agent-context/firebase.q.json')
  expect(readme).not.toContain('.agent-context/vite.qa.config.js')
})

function executar(argumento, pasta = raiz) {
  const args = [join(pasta, 'scripts/docs-gen.mjs')]
  if (argumento) args.push(argumento)
  const resultado = spawnSync(execPath, args, { cwd: pasta, encoding: 'utf8' })
  if (resultado.error) throw resultado.error
  return resultado
}

function emCopia(verificar) {
  const pasta = mkdtempSync(join(tmpdir(), 'jotafit-docs-'))
  try {
    for (const item of ['src/app/router.jsx', 'src/lib', 'scripts/docs-gen.mjs', 'docs', 'firestore.rules', 'vercel.json', 'package.json']) {
      const destino = join(pasta, item)
      mkdirSync(dirname(destino), { recursive: true })
      cpSync(join(raiz, item), destino, { recursive: true })
    }
    symlinkSync(join(raiz, 'node_modules'), join(pasta, 'node_modules'), 'dir')
    verificar(pasta)
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}

test('os blocos de rotas, regras de acesso e scripts acompanham o código', () => {
  const resultado = executar('--check')
  expect(resultado.status, resultado.stderr).toBe(0)
})

test('imprime método, caminho e acesso das telas e o destino da Vercel', () => {
  const resultado = executar('--rotas')
  expect(resultado.status, resultado.stderr).toBe(0)
  expect(resultado.stdout).toContain('| GET | `/treino` | Aluno ou personal |')
  expect(resultado.stdout).toContain('| GET | `/alunos/:alunoId` | Personal |')
  expect(resultado.stdout).toContain('| GET | `/entrar` | Pública |')
  expect(resultado.stdout).toContain('https://jota-fit.web.app/$1')
})

test('uma rota nova reprova o documento e desfazer a rota devolve a checagem verde', () => {
  emCopia(pasta => {
    const gerado = executar(null, pasta)
    expect(gerado.status, gerado.stderr).toBe(0)
    const arquivo = join(pasta, 'src/app/router.jsx')
    const antes = readFileSync(arquivo, 'utf8')
    const alterado = antes.replace('createBrowserRouter([', "createBrowserRouter([{ path: '/prova-documental', element: <TodayPage /> },")
    expect(alterado).not.toBe(antes)
    writeFileSync(arquivo, alterado)

    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('docs/ROTAS.md desatualizado')
    expect(readFileSync(join(pasta, 'docs/ROTAS.md'), 'utf8')).not.toContain('/prova-documental')
    expect(executar('--rotas', pasta).stdout).toContain('| GET | `/prova-documental` | Pública |')

    writeFileSync(arquivo, antes)
    const restaurado = executar('--check', pasta)
    expect(restaurado.status, restaurado.stderr).toBe(0)
  })
})

test('um caminho novo no store reprova o modelo mesmo com as regras intactas', () => {
  emCopia(pasta => {
    const gerado = executar(null, pasta)
    expect(gerado.status, gerado.stderr).toBe(0)
    const arquivo = join(pasta, 'src/lib/food/store.js')
    const antes = readFileSync(arquivo, 'utf8')
    writeFileSync(arquivo, antes + "\nexport const daProva = uid => collection(db, 'users', uid, 'registrosDeProva')\n")
    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('docs/MODELO-DE-DADOS.md desatualizado')
  })
})

test('uma cláusula nova nas regras reprova o modelo e a regeneração mostra a permissão', () => {
  emCopia(pasta => {
    const arquivo = join(pasta, 'firestore.rules')
    const antes = readFileSync(arquivo, 'utf8')
    const abertura = 'match /users/{uid} {'
    const alterado = antes.replace(abertura, abertura + '\n      match /prova/{id} { allow read: if false; }')
    expect(alterado).not.toBe(antes)
    writeFileSync(arquivo, alterado)
    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('docs/MODELO-DE-DADOS.md desatualizado')
    const gerado = executar(null, pasta)
    expect(gerado.status, gerado.stderr).toBe(0)
    expect(readFileSync(join(pasta, 'docs/MODELO-DE-DADOS.md'), 'utf8'))
      .toContain('| `/users/{uid}/prova/{id}` | Ler | `false` |')
  })
})

test('uma mudança de campos no validador também reprova o modelo', () => {
  emCopia(pasta => {
    const arquivo = join(pasta, 'firestore.rules')
    const antes = readFileSync(arquivo, 'utf8')
    const campos = "data.keys().hasOnly(['skills', 'xp', 'level', 'lastSkill', 'updatedAt'])"
    const alterado = antes.replace(campos, campos.replace("'skills'", "'skills', 'campoDeProva'"))
    expect(alterado).not.toBe(antes)
    writeFileSync(arquivo, alterado)
    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('docs/MODELO-DE-DADOS.md desatualizado')
  })
})

test('o primeiro handler da Vercel exige conferir método e autenticação', () => {
  emCopia(pasta => {
    mkdirSync(join(pasta, 'api'), { recursive: true })
    writeFileSync(join(pasta, 'api/exemplo.js'), 'export default function handler() {}\n')
    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('método e a autenticação')
    expect(conferir.stderr).toContain('api/exemplo.js')
  })
})

test('um handler documentado no próprio arquivo entra no inventário gerado da API', () => {
  emCopia(pasta => {
    mkdirSync(join(pasta, 'api'), { recursive: true })
    writeFileSync(join(pasta, 'api/estado.js'), [
      '/**',
      ' * @api {get} /api/estado',
      ' * @apiPermission Pública',
      ' */',
      'export default function handler(req, res) {',
      "  if (req.method !== 'GET') return res.status(405).end()",
      '  return res.status(204).end()',
      '}',
    ].join('\n'))
    const conferir = executar('--check', pasta)
    expect(conferir.status).toBe(1)
    expect(conferir.stderr).toContain('docs/ROTAS.md desatualizado')
    const gerado = executar(null, pasta)
    expect(gerado.status, gerado.stderr).toBe(0)
    expect(readFileSync(join(pasta, 'docs/ROTAS.md'), 'utf8'))
      .toContain('| GET | `/api/estado` | Pública | [api/estado.js]')
  })
})
