import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Linter } from 'eslint'

const raiz = fileURLToPath(new URL('../', import.meta.url))
const ler = arquivo => readFileSync(path.join(raiz, arquivo), 'utf8')
const codigo = texto => '`' + texto + '`'
const propriedade = (objeto, nome) => objeto.properties.find(item => (item.key?.name ?? item.key?.value) === nome)?.value

// O ESLint do projeto lê a árvore sintática sem executar o módulo da aplicação.
function visitar(arquivo, visitante, fonte = ler(arquivo)) {
  const linter = new Linter({ cwd: raiz })
  const mensagens = linter.verify(fonte, [{
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { docs: { rules: { extrair: { create: visitante } } } },
    rules: { 'docs/extrair': 'error' },
  }], { filename: path.join(raiz, arquivo), allowInlineConfig: false })
  if (mensagens.length) throw new Error(`${arquivo}: ${mensagens[0].message}`)
}

function tabela(titulos, linhas) {
  if (!linhas.length) throw new Error(`Nenhuma linha encontrada para ${titulos.join(', ')}`)
  const linha = campos => '| ' + campos.map(campo => campo.replaceAll('|', '\\|')).join(' | ') + ' |'
  return [linha(titulos), linha(titulos.map(() => '---')), ...linhas.map(linha)].join('\n')
}

function telas() {
  const linhas = []
  function lerRota(no, prefixo, acesso) {
    const elemento = propriedade(no, 'element')?.openingElement
    const nome = elemento?.name.name
    if (nome === 'RequireAuth') acesso = 'Aluno ou personal'
    if (nome === 'RequirePersonal') acesso = 'Personal'
    const declaracao = propriedade(no, 'path')
    const indice = propriedade(no, 'index')?.value === true
    let caminho = prefixo
    if (declaracao) {
      if (typeof declaracao.value !== 'string') throw new Error(`Caminho dinâmico na linha ${no.loc.start.line}.`)
      const absoluto = declaracao.value.startsWith('/') || (prefixo === '/' && declaracao.value === '*')
      caminho = absoluto ? declaracao.value : path.posix.join(prefixo, declaracao.value)
    }
    if (declaracao || indice) {
      const tela = nome ?? propriedade(no, 'lazy')?.name
      if (!tela) throw new Error(`Tela não reconhecida em ${caminho}.`)
      const destino = tela === 'Navigate'
        ? 'Redireciona para ' + codigo(elemento.attributes.find(item => item.name.name === 'to').value.value)
        : codigo(tela)
      linhas.push(['GET', codigo(caminho), acesso, destino])
    }
    const filhas = propriedade(no, 'children')
    if (filhas) filhas.elements.forEach(filha => lerRota(filha, caminho, acesso))
  }
  visitar('src/app/router.jsx', () => ({
    'CallExpression[callee.name="createBrowserRouter"]'(no) {
      no.arguments[0].elements.forEach(rota => lerRota(rota, '/', 'Pública'))
    },
  }))
  return tabela(['Método', 'Caminho', 'Acesso no roteador', 'Tela ou destino'], linhas)
}

function arquivosEm(diretorio) {
  const entradas = readdirSync(path.join(raiz, diretorio), { withFileTypes: true })
  return entradas.flatMap(entrada => {
    const arquivo = path.posix.join(diretorio, entrada.name)
    return entrada.isDirectory() ? arquivosEm(arquivo) : [arquivo]
  }).sort()
}

function rotasVercel() {
  const api = existsSync(path.join(raiz, 'api')) ? arquivosEm('api') : []
  const handlers = api.filter(arquivo => /\.(?:[cm]?[jt]sx?|py|go|rb|rs)$/i.test(arquivo))
  const endpoints = handlers.flatMap(arquivo => {
    // O nome do arquivo identifica a função, mas não revela seu controle de acesso.
    const operacoes = []
    for (const bloco of ler(arquivo).matchAll(/\/\*\*[\s\S]*?\*\//g)) {
      const rota = bloco[0].match(/@api\s+\{([a-z]+)\}\s+(\/api(?:\/[^\s]*)?)(?=\s)/i)
      if (!rota) continue
      const acesso = bloco[0].match(/@apiPermission[ \t]+([^\n*]+)/)?.[1].trim()
      if (!acesso) throw new Error(`Confira a autenticação de ${rota[2]} em ${arquivo}.`)
      operacoes.push([rota[1].toUpperCase(), codigo(rota[2]), acesso, `[${arquivo}](../${arquivo})`])
    }
    if (!operacoes.length) throw new Error(`Confira o método e a autenticação de ${arquivo} (@api e @apiPermission).`)
    return operacoes
  })

  const vercel = JSON.parse(ler('vercel.json'))
  const destinos = [
    ...(vercel.redirects ?? []).map(regra => [codigo(regra.source), codigo(regra.destination), regra.permanent ? 'Redirecionamento permanente' : 'Redirecionamento temporário']),
    ...(vercel.rewrites ?? []).map(regra => [codigo(regra.source), codigo(regra.destination), 'Reescrita']),
  ]
  if (vercel.routes?.length) throw new Error('Confira também as rotas declaradas em vercel.json no gerador.')
  const apiDocumentada = endpoints.length
    ? tabela(['Método', 'Caminho', 'Acesso declarado', 'Handler'], endpoints)
    : 'Nenhum endpoint HTTP implementado em `api/`.'
  return destinos.length
    ? apiDocumentada + '\n\n' + tabela(['Origem na Vercel', 'Destino', 'Comportamento'], destinos)
    : apiDocumentada
}

function inventarioRotas() {
  return ['## Telas', telas(), '## Vercel e /api/', rotasVercel()].join('\n\n')
}

function regrasFirestore() {
  // Mantém as quebras de linha para os links. Chaves de parâmetros, literais e
  // comentários não abrem escopos; o fechamento de um match volta ao caminho pai.
  const fonte = ler('firestore.rules').replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    texto => texto.startsWith('/') ? texto.replace(/[^\n]/g, ' ') : texto)
  const tokens = new RegExp([
    /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/.source,
    /\bmatch\s+(?<caminho>\/[^\s]+)\s*\{/.source,
    /\bfunction\s+(?<funcao>\w+)\s*\([^)]*\)\s*\{/.source,
    /\bdata\.keys\(\)\.(?<lista>hasAll|hasOnly)\(\s*\[(?<campos>[^\]]*)\]\s*\)/.source,
    /\ballow\s+(?<permissoes>[\w,\s]+?)\s*:\s*if\s+(?<condicao>(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[^;'"])+);/.source,
    /[{}]/.source,
  ].join('|'), 'g')
  const operacoes = { read: 'Ler', get: 'Obter um', list: 'Listar', write: 'Gravar', create: 'Criar', update: 'Alterar', delete: 'Excluir' }
  const pilha = []
  const linhas = []
  const validadores = []
  for (const token of fonte.matchAll(tokens)) {
    const { caminho, funcao, lista, campos, permissoes, condicao } = token.groups
    const pai = pilha.at(-1) ?? { caminho: '' }
    if (caminho) {
      pilha.push({ caminho: /^\/databases\/\{\w+\}\/documents$/.test(caminho) ? '' : pai.caminho + caminho })
    } else if (funcao) {
      const linha = fonte.slice(0, token.index).split('\n').length
      const validador = { funcao, linha }
      validadores.push(validador)
      pilha.push({ ...pai, validador })
    } else if (token[0] === '{') {
      pilha.push(pai)
    } else if (token[0] === '}') {
      pilha.pop()
    } else if (lista && pai.validador) {
      pai.validador[lista] = [...campos.matchAll(/['"]([^'"]+)['"]/g)].map(item => item[1])
    } else if (permissoes) {
      const tipos = permissoes.split(',').map(tipo => operacoes[tipo.trim()] ?? tipo.trim())
      const linha = fonte.slice(0, token.index).split('\n').length
      linhas.push([codigo(pai.caminho), tipos.join(', '), codigo(condicao.trim().replace(/\s+/g, ' ')), `[L${linha}](../firestore.rules#L${linha})`])
    }
  }
  const campos = validadores.filter(v => v.hasAll && v.hasOnly).map(v => {
    const opcionais = v.hasOnly.filter(campo => !v.hasAll.includes(campo))
    return [`[${v.funcao}](../firestore.rules#L${v.linha})`, v.hasAll.map(codigo).join(', '), opcionais.map(codigo).join(', ') || 'Nenhum']
  })
  return {
    regras: tabela(['Documento', 'Operação', 'Condição que libera o acesso', 'Regra'], linhas),
    campos: tabela(['Validador', 'Campos exigidos em `hasAll`', 'Demais campos aceitos em `hasOnly`'], campos),
  }
}

function caminhosDosStores() {
  const linhas = []
  let exportadas
  for (const arquivo of arquivosEm('src/lib')) {
    if (!/\.(?:jsx?|mjs)$/.test(arquivo) || arquivo.includes('.test.')) continue
    const fonte = ler(arquivo)
    if (!fonte.includes('firebase/firestore')) continue
    const caminhos = new Set()
    const construtores = new Map()
    const bancos = new Set()
    visitar(arquivo, () => ({
      ImportDeclaration(no) {
        for (const item of no.specifiers) {
          const nome = item.imported?.name
          if (no.source.value === 'firebase/firestore' && ['doc', 'collection'].includes(nome)) {
            construtores.set(item.local.name, nome)
          }
          if (nome === 'db') bancos.add(item.local.name)
        }
      },
      CallExpression(no) {
        const tipo = construtores.get(no.callee.name)
        if (!tipo || !bancos.has(no.arguments[0]?.name)) return
        const partes = no.arguments.slice(1).map((parte, i, args) => {
          if (typeof parte.value === 'string') return parte.value
          if (i % 2 === 0) throw new Error(`Coleção dinâmica em ${arquivo}:${no.loc.start.line}. Confira a origem do nome.`)
          return args[i - 1].value === 'users' ? '{uid}' : '{id}'
        })
        if (tipo === 'collection') partes.push('{id}')
        caminhos.add('/' + partes.join('/'))
      },
      'VariableDeclarator[id.name="SUBCOLECOES"]'(no) {
        if (arquivo === 'src/lib/exportacao/leitura.js') {
          exportadas = no.init.elements.map(item => item.value)
        }
      },
    }), fonte)
    if (caminhos.size) linhas.push([`[${arquivo}](../${arquivo})`, [...caminhos].sort().map(codigo).join(', ')])
  }
  if (!exportadas?.length || exportadas.some(nome => typeof nome !== 'string')) throw new Error('Confira as subcoleções de src/lib/exportacao/leitura.js.')
  return tabela(['Módulo', 'Caminhos construídos a partir de `db`'], linhas)
    + `\n\nO exportador pagina as subcoleções ${exportadas.map(codigo).join(', ')} sob o perfil (${exportadas.length} no total). [Leitor da exportação](../src/lib/exportacao/leitura.js)`
}

function scriptsNpm() {
  const { scripts } = JSON.parse(ler('package.json'))
  const usados = ['lint', 'pretest', 'test', 'build', 'skills']
  const demais = Object.keys(scripts).filter(nome => !usados.includes(nome))
  const linhas = Object.entries(scripts).filter(([nome]) => usados.includes(nome)).map(([nome, comando]) => [codigo(nome), codigo(comando)])
  return tabela(['Atalho usado nos gates ou no catálogo', 'O que o npm executa'], linhas)
    + `\n\nO pacote também declara ${demais.map(codigo).join(', ')}. [Definições no pacote](../package.json)`
}

// Valida todos os marcadores antes de escrever. O restante de cada arquivo fica como estava.
function sincronizar(documentos, conferir) {
  const mudancas = new Map()
  for (const [arquivo, blocos] of Object.entries(documentos)) {
    const antes = ler(arquivo)
    let depois = antes
    for (const [nome, conteudo] of Object.entries(blocos)) {
      const inicio = `<!-- docs-gen:inicio ${nome} -->`
      const fim = `<!-- docs-gen:fim ${nome} -->`
      const de = depois.indexOf(inicio)
      const ate = depois.indexOf(fim)
      if (de < 0 || ate < de || de !== depois.lastIndexOf(inicio) || ate !== depois.lastIndexOf(fim)) {
        throw new Error(`Confira os marcadores do bloco ${nome} em ${arquivo}.`)
      }
      depois = depois.slice(0, de + inicio.length) + '\n\n' + conteudo + '\n\n' + depois.slice(ate)
    }
    if (antes !== depois) mudancas.set(arquivo, depois)
  }
  for (const [arquivo, conteudo] of mudancas) {
    if (conferir) {
      console.error(`${arquivo} desatualizado. Rode node scripts/docs-gen.mjs.`)
      process.exitCode = 1
    } else {
      writeFileSync(path.join(raiz, arquivo), conteudo)
      console.log(`Atualizado: ${arquivo}`)
    }
  }
}

const argumentos = process.argv.slice(2)
if (argumentos.length === 1 && argumentos[0] === '--rotas') {
  console.log(inventarioRotas())
} else if (argumentos.length === 0 || (argumentos.length === 1 && argumentos[0] === '--check')) {
  sincronizar({
    'docs/ROTAS.md': { rotas: inventarioRotas() },
    'docs/MODELO-DE-DADOS.md': { stores: caminhosDosStores(), ...regrasFirestore() },
    'docs/COMO-RODAR.md': { scripts: scriptsNpm() },
  }, argumentos[0] === '--check')
} else {
  throw new Error('Uso: node scripts/docs-gen.mjs [--check | --rotas]')
}
