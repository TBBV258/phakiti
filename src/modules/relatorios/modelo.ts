// Modelo comum dos relatórios: o mesmo objecto alimenta o ecrã, o PDF e o Excel.
import { Decimal, formatMZN } from '@/lib/money'
import type { Instituicao } from '@/lib/tipos'
import type { LinhaTabela } from '@/lib/pdf'

export type TipoColuna = 'texto' | 'mzn' | 'data' | 'datahora' | 'inteiro' | 'percentagem'
/** Valores crus: dinheiro em string decimal ("1234.50"), datas em ISO */
export type Valor = string | number | null

export interface Coluna {
  titulo: string
  tipo?: TipoColuna
  /** Peso relativo da largura no PDF */
  largura?: number
}

export interface Seccao {
  titulo: string
  colunas: Coluna[]
  linhas: Valor[][]
  /** Linha de totais (mesmas colunas) */
  totais?: Valor[]
  /** Linhas a vermelho (ex.: estornos), por índice */
  negativas?: Set<number>
  vazio?: string
}

export interface Relatorio {
  titulo: string
  subtitulo?: string
  /** Nome base do ficheiro (sem extensão) */
  ficheiro: string
  resumo?: [string, string][]
  seccoes: Seccao[]
  nota?: string
}

const ehData = (v: string) => /^\d{4}-\d{2}-\d{2}/.test(v)

export function formatarValor(v: Valor, tipo: TipoColuna = 'texto'): string {
  if (v === null || v === '') return '—'
  switch (tipo) {
    case 'mzn':
      return formatMZN(new Decimal(v))
    case 'data':
      return typeof v === 'string' && ehData(v)
        ? new Date(v.length === 10 ? `${v}T00:00:00` : v).toLocaleDateString('pt-MZ')
        : String(v)
    case 'datahora':
      return typeof v === 'string' ? new Date(v).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' }) : String(v)
    case 'percentagem':
      return `${new Decimal(v).times(100).toDecimalPlaces(2).toString().replace('.', ',')}%`
    case 'inteiro':
      return String(v)
    default:
      return String(v)
  }
}

/** Soma de uma coluna de dinheiro com decimal.js */
export function somar(linhas: Valor[][], indice: number): string {
  return linhas.reduce<Decimal>((s, l) => (l[indice] === null || l[indice] === '' ? s : s.plus(new Decimal(l[indice] as string))), new Decimal(0)).toFixed(2)
}

const alinhaDireita = (t?: TipoColuna) => t === 'mzn' || t === 'inteiro' || t === 'percentagem'

export async function exportarPdf(r: Relatorio, instituicao: Instituicao | null) {
  const { DocumentoPdf } = await import('@/lib/pdf')
  const doc = await DocumentoPdf.criar({
    titulo: r.titulo,
    subtitulo: r.subtitulo,
    instituicao,
    notaRodape: r.nota,
  })
  if (r.resumo?.length) {
    doc.seccao('Resumo')
    doc.campos(r.resumo, 3)
  }
  for (const s of r.seccoes) {
    doc.seccao(s.titulo)
    if (s.linhas.length === 0) {
      doc.paragrafo(s.vazio ?? 'Sem registos.', { tamanho: 9 })
      continue
    }
    const colunas = s.colunas.map((c) => ({
      titulo: c.titulo,
      largura: c.largura ?? (c.tipo === 'texto' || !c.tipo ? 30 : 22),
      alinhar: alinhaDireita(c.tipo) ? ('right' as const) : ('left' as const),
    }))
    const linhas: LinhaTabela[] = s.linhas.map((l, i) => ({
      celulas: l.map((v, j) => formatarValor(v, s.colunas[j]?.tipo)),
      destaque: s.negativas?.has(i) ? 'negativo' : undefined,
    }))
    if (s.totais) linhas.push({ celulas: s.totais.map((v, j) => (v === null ? '' : formatarValor(v, s.colunas[j]?.tipo))), negrito: true })
    doc.tabela(colunas, linhas)
  }
  doc.guardar(`${r.ficheiro}.pdf`)
}

/** Nome de folha válido no Excel (máx. 31 caracteres, sem []:*?/\) */
function nomeFolha(t: string, usados: Set<string>) {
  const base = t.replace(/[[\]:*?/\\]/g, ' ').slice(0, 28).trim() || 'Folha'
  let nome = base
  let n = 2
  while (usados.has(nome)) nome = `${base.slice(0, 25)} ${n++}`
  usados.add(nome)
  return nome
}

export async function exportarExcel(r: Relatorio) {
  const XLSX = await import('xlsx')
  const livro = XLSX.utils.book_new()
  const usados = new Set<string>()

  const capa: (string | number)[][] = [[r.titulo]]
  if (r.subtitulo) capa.push([r.subtitulo])
  capa.push([`Emitido em ${new Date().toLocaleString('pt-MZ')}`], [])
  for (const [k, v] of r.resumo ?? []) capa.push([k, v])
  if (r.nota) capa.push([], [r.nota])
  XLSX.utils.book_append_sheet(livro, XLSX.utils.aoa_to_sheet(capa), nomeFolha('Resumo', usados))

  for (const s of r.seccoes) {
    // dinheiro e inteiros vão como números para o Excel poder somar; datas como texto dd/mm/aaaa
    const celula = (v: Valor, t?: TipoColuna): string | number => {
      if (v === null || v === '') return ''
      if (t === 'mzn' || t === 'inteiro') return Number(v)
      if (t === 'percentagem') return Number(v)
      if (t === 'data' || t === 'datahora') return formatarValor(v, t)
      return String(v)
    }
    const aoa: (string | number)[][] = [s.colunas.map((c) => c.titulo)]
    for (const l of s.linhas) aoa.push(l.map((v, j) => celula(v, s.colunas[j]?.tipo)))
    if (s.totais) aoa.push(s.totais.map((v, j) => celula(v, s.colunas[j]?.tipo)))
    const folha = XLSX.utils.aoa_to_sheet(aoa)
    folha['!cols'] = s.colunas.map((c) => ({ wch: c.tipo === 'texto' || !c.tipo ? 28 : 14 }))
    // formato numérico com 2 casas nas colunas de dinheiro
    s.colunas.forEach((c, j) => {
      if (c.tipo !== 'mzn' && c.tipo !== 'percentagem') return
      for (let i = 1; i < aoa.length; i++) {
        const ref = XLSX.utils.encode_cell({ r: i, c: j })
        if (folha[ref] && typeof folha[ref].v === 'number') folha[ref].z = c.tipo === 'mzn' ? '#,##0.00' : '0.00%'
      }
    })
    if (aoa.length > 1) folha['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: s.colunas.length - 1 } }) }
    XLSX.utils.book_append_sheet(livro, folha, nomeFolha(s.titulo, usados))
  }
  XLSX.writeFile(livro, `${r.ficheiro}.xlsx`)
}
