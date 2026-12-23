// Importação de clientes a partir de Excel (.xlsx/.xls) ou CSV.
// Cada linha passa pelas mesmas regras do formulário (esquemaCliente) antes de ir para a base.
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { Decimal } from '@/lib/money'
import { NOMES_ESTADO_CIVIL, PROVINCIAS } from './tipos'
import { esquemaCliente, formVazio, normalizarBI, type DadosCliente, type FormCliente } from './validacao'

/** A biblioteca de Excel (~400 KB) só é carregada quando é precisa */
const carregarXLSX = () => import('xlsx')

export const MAX_LINHAS = 2000
export const MAX_TAMANHO = 5 * 1024 * 1024
export const ACCEPT_EXCEL = '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv'

type Chave = keyof FormCliente
type TipoColuna = 'texto' | 'data' | 'dinheiro' | 'genero' | 'estado_civil' | 'risco' | 'estado'

interface Coluna {
  chave: Chave
  titulo: string
  obrigatorio?: boolean
  tipo: TipoColuna
  formato: string
  exemplo: string
  /** Outros nomes de cabeçalho aceites (comparados sem acentos nem maiúsculas) */
  sinonimos?: string[]
}

export const COLUNAS: Coluna[] = [
  { chave: 'nome', titulo: 'Nome completo', obrigatorio: true, tipo: 'texto', formato: 'Nome e apelidos', exemplo: 'Ana Maria Macuácua', sinonimos: ['nome', 'nome do cliente'] },
  { chave: 'bi_numero', titulo: 'Número do BI', obrigatorio: true, tipo: 'texto', formato: '12 dígitos e 1 letra', exemplo: '110100123456A', sinonimos: ['bi', 'n bi', 'no bi', 'n do bi', 'numero bi', 'bilhete de identidade'] },
  { chave: 'bi_validade', titulo: 'Validade do BI', tipo: 'data', formato: 'Data (dd/mm/aaaa)', exemplo: '15/03/2030', sinonimos: ['validade bi'] },
  { chave: 'nuit', titulo: 'NUIT', tipo: 'texto', formato: '9 dígitos', exemplo: '123456789' },
  { chave: 'telefone', titulo: 'Telefone', obrigatorio: true, tipo: 'texto', formato: 'Telemóvel 82–87 (com ou sem +258)', exemplo: '84 123 4567', sinonimos: ['telemovel', 'celular', 'contacto', 'telefone principal'] },
  { chave: 'telefone_alternativo', titulo: 'Telefone alternativo', tipo: 'texto', formato: 'Telemóvel 82–87', exemplo: '86 765 4321', sinonimos: ['telefone 2', 'outro telefone', 'telemovel alternativo'] },
  { chave: 'email', titulo: 'Email', tipo: 'texto', formato: 'nome@dominio.co.mz', exemplo: 'ana@exemplo.co.mz', sinonimos: ['e mail', 'correio electronico'] },
  { chave: 'genero', titulo: 'Género', tipo: 'genero', formato: 'Feminino / Masculino (ou F / M)', exemplo: 'Feminino', sinonimos: ['sexo'] },
  { chave: 'data_nascimento', titulo: 'Data de nascimento', tipo: 'data', formato: 'Data (dd/mm/aaaa); mínimo 18 anos', exemplo: '20/06/1985', sinonimos: ['nascimento', 'data nascimento'] },
  { chave: 'estado_civil', titulo: 'Estado civil', tipo: 'estado_civil', formato: Object.values(NOMES_ESTADO_CIVIL).join(' / '), exemplo: 'Casado(a)' },
  { chave: 'provincia', titulo: 'Província', tipo: 'texto', formato: PROVINCIAS.join(', '), exemplo: 'Maputo Cidade' },
  { chave: 'distrito', titulo: 'Distrito', tipo: 'texto', formato: 'Texto', exemplo: 'KaMpfumo', sinonimos: ['distrito municipal'] },
  { chave: 'bairro', titulo: 'Bairro', tipo: 'texto', formato: 'Texto', exemplo: 'Polana Caniço A' },
  { chave: 'morada', titulo: 'Morada', tipo: 'texto', formato: 'Rua, quarteirão, n.º de casa', exemplo: 'Rua 3, Q. 12, casa 45', sinonimos: ['endereco', 'residencia'] },
  { chave: 'actividade', titulo: 'Actividade', tipo: 'texto', formato: 'Texto', exemplo: 'Venda de capulanas', sinonimos: ['atividade', 'profissao', 'ocupacao'] },
  { chave: 'local_trabalho', titulo: 'Local de trabalho', tipo: 'texto', formato: 'Texto', exemplo: 'Mercado Xipamanine', sinonimos: ['local trabalho', 'empresa'] },
  { chave: 'rendimento_declarado', titulo: 'Rendimento declarado (MZN)', tipo: 'dinheiro', formato: 'Valor em meticais, ex.: 15000 ou 15 000,00', exemplo: '15000', sinonimos: ['rendimento', 'rendimento mensal'] },
  { chave: 'risco_cliente', titulo: 'Risco', tipo: 'risco', formato: 'Baixo / Médio / Alto (vazio = Médio)', exemplo: 'Médio', sinonimos: ['risco do cliente', 'nivel de risco'] },
  { chave: 'estado', titulo: 'Estado', tipo: 'estado', formato: 'Activo / Inactivo / Bloqueado (vazio = Activo)', exemplo: 'Activo', sinonimos: ['situacao'] },
  { chave: 'observacoes', titulo: 'Observações', tipo: 'texto', formato: 'Texto livre', exemplo: '', sinonimos: ['obs', 'notas'] },
]

const TITULO: Record<Chave, string> = Object.fromEntries(COLUNAS.map((c) => [c.chave, c.titulo])) as Record<Chave, string>

/** "Número do BI *" → "numero do bi" (sem acentos, asteriscos nem parênteses) */
function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\*/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const MAPA_CABECALHOS = new Map<string, Chave>()
for (const c of COLUNAS) {
  for (const nome of [c.titulo, c.chave.replace(/_/g, ' '), ...(c.sinonimos ?? [])]) MAPA_CABECALHOS.set(normalizar(nome), c.chave)
}

// ---------------------------------------------------------------------------
// Modelo para descarregar
// ---------------------------------------------------------------------------

export async function descarregarModelo() {
  const XLSX = await carregarXLSX()
  const cabecalhos = COLUNAS.map((c) => (c.obrigatorio ? `${c.titulo} *` : c.titulo))
  const folha = XLSX.utils.aoa_to_sheet([cabecalhos])
  folha['!cols'] = COLUNAS.map((c) => ({ wch: Math.max(14, c.titulo.length + 4) }))
  folha['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 0, c: COLUNAS.length - 1 } }) }

  const instrucoes = XLSX.utils.aoa_to_sheet([
    ['Como preencher'],
    ['1. Preencha a folha "Clientes": um cliente por linha, a partir da linha 2. Não altere os títulos das colunas.'],
    ['2. As colunas com * são obrigatórias. As restantes podem ficar vazias.'],
    ['3. Escreva o BI, o NUIT e os telefones como texto (sem fórmulas). As datas podem ser datas do Excel ou dd/mm/aaaa.'],
    ['4. Clientes cujo BI ou NUIT já exista na instituição são ignorados (não são substituídos).'],
    [`5. Máximo de ${MAX_LINHAS} clientes por ficheiro. Os documentos (BI, declaração do bairro, etc.) carregam-se depois, na ficha de cada cliente.`],
    [],
    ['Coluna', 'Obrigatória', 'Formato / valores aceites', 'Exemplo'],
    ...COLUNAS.map((c) => [c.titulo, c.obrigatorio ? 'Sim' : 'Não', c.formato, c.exemplo]),
  ])
  instrucoes['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 70 }, { wch: 26 }]

  const exemplo = XLSX.utils.aoa_to_sheet([cabecalhos, COLUNAS.map((c) => c.exemplo)])
  exemplo['!cols'] = folha['!cols']

  const livro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(livro, folha, 'Clientes')
  XLSX.utils.book_append_sheet(livro, instrucoes, 'Instruções')
  XLSX.utils.book_append_sheet(livro, exemplo, 'Exemplo')
  XLSX.writeFile(livro, 'phakiti-modelo-clientes.xlsx', { compression: true })
}

// ---------------------------------------------------------------------------
// Leitura e validação
// ---------------------------------------------------------------------------

export type EstadoLinha = 'valida' | 'erro' | 'duplicada' | 'importada' | 'falhou'

export interface LinhaImportacao {
  /** Número da linha no Excel (para o utilizador encontrar) */
  linha: number
  nome: string
  bi: string
  telefone: string
  estado: EstadoLinha
  erros: string[]
  dados?: DadosCliente
  /** Valores originais por coluna (para o relatório de erros) */
  original: Partial<Record<Chave, string>>
}

export interface ResultadoLeitura {
  folha: string
  linhas: LinhaImportacao[]
  colunasIgnoradas: string[]
}

type Celula = string | number | boolean | Date | null | undefined
type Conversao = { v: string } | { erro: string }

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function dataValida(a: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(a, m - 1, d))
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && a >= 1900 && a <= 2200
}

function converterData(c: Celula, ssf: { parse_date_code: (n: number) => { y: number; m: number; d: number } }): Conversao {
  if (c === null || c === undefined || c === '') return { v: '' }
  let a: number, m: number, d: number
  if (typeof c === 'number') {
    const p = ssf.parse_date_code(c)
    if (!p) return { erro: 'data inválida' }
    ;[a, m, d] = [p.y, p.m, p.d]
  } else if (c instanceof Date) {
    ;[a, m, d] = [c.getFullYear(), c.getMonth() + 1, c.getDate()]
  } else {
    const s = String(c).trim()
    let r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
    if (r) [d, m, a] = [+r[1], +r[2], +r[3]]
    else if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) [a, m, d] = [+r[1], +r[2], +r[3]]
    else return { erro: `data inválida "${s}" (use dd/mm/aaaa)` }
  }
  if (!dataValida(a, m, d)) return { erro: 'data inválida' }
  return { v: `${a}-${pad(m)}-${pad(d)}` }
}

function converterDinheiro(c: Celula): Conversao {
  if (c === null || c === undefined || c === '') return { v: '' }
  if (typeof c === 'number') {
    // números do Excel são exactos até 15 dígitos; passam logo a Decimal com 2 casas
    return Number.isFinite(c) ? { v: new Decimal(String(c)).toDecimalPlaces(2).toFixed(2) } : { erro: 'valor inválido' }
  }
  let s = String(c).replace(/\s| /g, '').replace(/(MT|MZN|Mt)$/i, '')
  // "15.000,50" → "15000,50"; "15,000.50" → "15000.50"
  if (s.includes('.') && s.includes(',')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '') : s.replace(/,/g, '')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  return { v: s }
}

const opcoes = <T extends string>(mapa: [string, T][]) => (c: Celula, campo: string): Conversao => {
  const s = normalizar(String(c ?? ''))
  if (!s) return { v: '' }
  for (const [prefixo, valor] of mapa) if (s === prefixo || s.startsWith(prefixo)) return { v: valor }
  return { erro: `${campo}: valor "${String(c)}" não reconhecido` }
}

const converterGenero = opcoes([['f', 'feminino'], ['mulher', 'feminino'], ['m', 'masculino'], ['homem', 'masculino']])
const converterEstadoCivil = opcoes([
  ['solteir', 'solteiro'],
  ['casad', 'casado'],
  ['uniao', 'uniao_facto'],
  ['marital', 'uniao_facto'],
  ['divorc', 'divorciado'],
  ['separad', 'divorciado'],
  ['viuv', 'viuvo'],
])
const converterRisco = opcoes([['baix', 'baixo'], ['medi', 'medio'], ['alt', 'alto']])
const converterEstado = opcoes([
  ['activ', 'activo'],
  ['ativ', 'activo'],
  ['inactiv', 'inactivo'],
  ['inativ', 'inactivo'],
  ['bloque', 'bloqueado'],
])

function textoCelula(c: Celula): string {
  if (c === null || c === undefined) return ''
  if (c instanceof Date) return c.toISOString().slice(0, 10)
  if (typeof c === 'number') return Number.isInteger(c) ? c.toFixed(0) : String(c)
  return String(c).trim()
}

/** Lê o ficheiro, encontra a linha de cabeçalhos e valida cada cliente */
export async function lerFicheiro(ficheiro: File): Promise<ResultadoLeitura> {
  if (ficheiro.size > MAX_TAMANHO) throw new Error('O ficheiro excede 5 MB.')
  const XLSX = await carregarXLSX()
  let livro
  try {
    livro = XLSX.read(await ficheiro.arrayBuffer(), { type: 'array', cellDates: false, dense: true })
  } catch {
    throw new Error('Não foi possível ler o ficheiro. Use o modelo em Excel (.xlsx) ou um CSV.')
  }
  // Preferir a folha "Clientes"; senão a primeira
  const nomeFolha = livro.SheetNames.find((n) => normalizar(n) === 'clientes') ?? livro.SheetNames[0]
  const folha = livro.Sheets[nomeFolha]
  if (!folha) throw new Error('O ficheiro não tem folhas.')
  const tabela = XLSX.utils.sheet_to_json<Celula[]>(folha, { header: 1, raw: true, defval: '', blankrows: false })

  // Cabeçalho: a primeira das 10 primeiras linhas com pelo menos 2 colunas reconhecidas
  let iCab = -1
  let mapa: (Chave | null)[] = []
  for (let i = 0; i < Math.min(10, tabela.length); i++) {
    const m = tabela[i].map((t) => MAPA_CABECALHOS.get(normalizar(String(t ?? ''))) ?? null)
    if (m.filter(Boolean).length >= 2) {
      iCab = i
      mapa = m
      break
    }
  }
  if (iCab < 0) throw new Error('Não encontrei os títulos das colunas. Use o modelo (Nome completo, Número do BI, Telefone, …).')

  const encontradas = new Set(mapa.filter(Boolean))
  const colunasEmFalta = COLUNAS.filter((c) => c.obrigatorio && !encontradas.has(c.chave)).map((c) => c.titulo)
  if (colunasEmFalta.length) throw new Error(`Faltam colunas obrigatórias: ${colunasEmFalta.join(', ')}.`)
  const colunasIgnoradas = tabela[iCab]
    .filter((t, j) => String(t ?? '').trim() && !mapa[j])
    .map((t) => String(t).trim())

  const corpo = tabela.slice(iCab + 1)
  const linhas: LinhaImportacao[] = []
  for (let i = 0; i < corpo.length; i++) {
    const celulas = corpo[i]
    if (!celulas.some((c) => textoCelula(c) !== '')) continue
    if (linhas.length >= MAX_LINHAS) throw new Error(`O ficheiro tem mais de ${MAX_LINHAS} clientes. Divida-o em vários ficheiros.`)

    const form: FormCliente = { ...formVazio }
    const original: Partial<Record<Chave, string>> = {}
    const erros: string[] = []
    const comErro = new Set<Chave>()
    mapa.forEach((chave, j) => {
      if (!chave) return
      const c = celulas[j]
      original[chave] = textoCelula(c)
      const col = COLUNAS.find((x) => x.chave === chave)!
      let r: Conversao
      switch (col.tipo) {
        case 'data': r = converterData(c, XLSX.SSF); break
        case 'dinheiro': r = converterDinheiro(c); break
        case 'genero': r = converterGenero(c, col.titulo); break
        case 'estado_civil': r = converterEstadoCivil(c, col.titulo); break
        case 'risco': r = converterRisco(c, col.titulo); break
        case 'estado': r = converterEstado(c, col.titulo); break
        default: r = { v: textoCelula(c) }
      }
      if ('erro' in r) {
        comErro.add(chave)
        erros.push(r.erro.startsWith(col.titulo) ? r.erro : `${col.titulo}: ${r.erro}`)
      }
      // Risco e estado vazios ficam com o valor por omissão (Médio / Activo)
      else if (r.v !== '' || (col.tipo !== 'risco' && col.tipo !== 'estado')) (form as Record<string, string>)[chave] = r.v
    })

    // Províncias escritas sem acentos ("Zambezia") ficam com o nome oficial
    if (form.provincia) form.provincia = PROVINCIAS.find((p) => normalizar(p) === normalizar(form.provincia)) ?? form.provincia

    // Valida sempre todas as regras, para mostrar de uma vez todos os erros da linha
    // (os campos que já falharam na conversão ficaram vazios e não repetem o erro)
    let dados: DadosCliente | undefined
    const validacao = esquemaCliente.safeParse(form)
    if (validacao.success) {
      if (!erros.length) dados = validacao.data
    } else {
      for (const e of validacao.error.issues) {
        const campo = e.path[0] as Chave
        if (!comErro.has(campo)) erros.push(`${TITULO[campo] ?? e.path.join('.')}: ${e.message}`)
      }
    }

    linhas.push({
      linha: iCab + 2 + i,
      nome: original.nome ?? '',
      bi: original.bi_numero ? normalizarBI(original.bi_numero) : '',
      telefone: original.telefone ?? '',
      estado: erros.length ? 'erro' : 'valida',
      erros,
      dados,
      original,
    })
  }
  if (!linhas.length) throw new Error('O ficheiro não tem clientes preenchidos por baixo dos títulos.')

  marcarDuplicadosNoFicheiro(linhas)
  await marcarExistentes(linhas)
  return { folha: nomeFolha, linhas, colunasIgnoradas }
}

function marcarDuplicadosNoFicheiro(linhas: LinhaImportacao[]) {
  const bis = new Map<string, number>()
  const nuits = new Map<string, number>()
  for (const l of linhas) {
    if (l.estado !== 'valida' || !l.dados) continue
    const bi = l.dados.bi_numero
    const nuit = l.dados.nuit
    if (bis.has(bi)) {
      l.estado = 'erro'
      l.erros.push(`BI repetido no ficheiro (igual à linha ${bis.get(bi)}).`)
    } else bis.set(bi, l.linha)
    if (nuit) {
      if (nuits.has(nuit)) {
        l.estado = 'erro'
        l.erros.push(`NUIT repetido no ficheiro (igual à linha ${nuits.get(nuit)}).`)
      } else nuits.set(nuit, l.linha)
    }
  }
}

/** Clientes cujo BI ou NUIT já existe na instituição ficam como "duplicada" (não são importados) */
async function marcarExistentes(linhas: LinhaImportacao[]) {
  const validas = linhas.filter((l) => l.estado === 'valida' && l.dados)
  const bis = validas.map((l) => l.dados!.bi_numero)
  const nuits = validas.map((l) => l.dados!.nuit).filter((n): n is string => !!n)
  const biExistentes = new Map<string, string>()
  const nuitExistentes = new Map<string, string>()
  for (let i = 0; i < bis.length; i += 150) {
    const { data, error } = await supabase.from('clientes').select('nome, bi_numero').in('bi_numero', bis.slice(i, i + 150))
    if (error) throw erroBD(error)
    for (const c of data) biExistentes.set(c.bi_numero, c.nome)
  }
  for (let i = 0; i < nuits.length; i += 150) {
    const { data, error } = await supabase.from('clientes').select('nome, nuit').in('nuit', nuits.slice(i, i + 150))
    if (error) throw erroBD(error)
    for (const c of data) if (c.nuit) nuitExistentes.set(c.nuit, c.nome)
  }
  for (const l of validas) {
    const d = l.dados!
    if (biExistentes.has(d.bi_numero)) {
      l.estado = 'duplicada'
      l.erros.push(`Já existe o cliente "${biExistentes.get(d.bi_numero)}" com este BI.`)
    } else if (d.nuit && nuitExistentes.has(d.nuit)) {
      l.estado = 'duplicada'
      l.erros.push(`Já existe o cliente "${nuitExistentes.get(d.nuit)}" com este NUIT.`)
    }
  }
}

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------

const LOTE = 100

/**
 * Insere as linhas válidas em lotes de 100 (ids gerados no cliente).
 * Se um lote falhar, tenta cliente a cliente para indicar exactamente quais falharam.
 */
export async function importarLinhas(linhas: LinhaImportacao[], aoProgresso: (feitas: number, total: number) => void) {
  const aImportar = linhas.filter((l) => l.estado === 'valida' && l.dados)
  let feitas = 0
  aoProgresso(0, aImportar.length)
  for (let i = 0; i < aImportar.length; i += LOTE) {
    const lote = aImportar.slice(i, i + LOTE)
    const { error } = await supabase.from('clientes').insert(lote.map((l) => ({ id: crypto.randomUUID(), ...l.dados! })))
    if (!error) {
      for (const l of lote) l.estado = 'importada'
    } else {
      // Sem ligação ou sem permissão: não vale a pena tentar um a um
      const e = erroBD(error)
      if (error.code === '42501' || /ligação/.test(e.message)) {
        for (const l of aImportar.slice(i)) {
          l.estado = 'falhou'
          l.erros.push(e.message)
        }
        aoProgresso(aImportar.length, aImportar.length)
        return
      }
      for (const l of lote) {
        const { error: e1 } = await supabase.from('clientes').insert({ id: crypto.randomUUID(), ...l.dados! })
        if (e1) {
          l.estado = 'falhou'
          l.erros.push(erroBD(e1).message)
        } else l.estado = 'importada'
      }
    }
    feitas += lote.length
    aoProgresso(feitas, aImportar.length)
  }
}

/** Excel com as linhas que não entraram e o motivo, para corrigir e voltar a importar */
export async function descarregarRelatorio(linhas: LinhaImportacao[]) {
  const XLSX = await carregarXLSX()
  const problemas = linhas.filter((l) => l.estado === 'erro' || l.estado === 'falhou' || l.estado === 'duplicada')
  const cab = [...COLUNAS.map((c) => (c.obrigatorio ? `${c.titulo} *` : c.titulo)), 'Linha original', 'Motivo']
  const corpo = problemas.map((l) => [...COLUNAS.map((c) => l.original[c.chave] ?? ''), l.linha, l.erros.join(' | ')])
  const folha = XLSX.utils.aoa_to_sheet([cab, ...corpo])
  folha['!cols'] = [...COLUNAS.map((c) => ({ wch: Math.max(14, c.titulo.length + 4) })), { wch: 10 }, { wch: 80 }]
  const livro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(livro, folha, 'Clientes')
  XLSX.writeFile(livro, 'phakiti-clientes-por-corrigir.xlsx', { compression: true })
}
