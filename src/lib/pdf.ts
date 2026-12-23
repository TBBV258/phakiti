/**
 * Modelo comum dos documentos internos em PDF (FINC, plano de prestações, recibos…).
 * Cabeçalho com o logótipo Phakiti e os dados da instituição, rodapé com data de
 * emissão e paginação. O jsPDF é carregado só quando é preciso gerar um documento.
 */
import type { jsPDF as JsPDF } from 'jspdf'
import type { Instituicao } from './tipos'

type Cor = readonly [number, number, number]

/** Cores da marca (iguais aos tokens de src/index.css) */
export const CORES_PDF = {
  primaria: [0, 96, 102],
  primariaSuave: [224, 244, 245],
  marca: [38, 64, 68],
  dourado: [247, 181, 0],
  texto: [24, 28, 29],
  cinza: [105, 114, 116],
  linha: [214, 222, 223],
  zebra: [246, 248, 248],
  negativo: [176, 32, 32],
} as const satisfies Record<string, Cor>

const MARGEM = 15
const LARGURA = 210
const ALTURA = 297
const DIREITA = LARGURA - MARGEM
const LIMITE_CONTEUDO = ALTURA - 22

/**
 * As fontes base do PDF só cobrem Latin-1: troca travessões, aspas curvas e
 * reticências por equivalentes simples (os acentos portugueses ficam intactos).
 */
export function textoPdf(s: string): string {
  return s
    .replace(/[–—−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[  ]/g, ' ')
}

interface Logo {
  dataUrl: string
  largura: number
  altura: number
}

let logoEmCache: Promise<Logo | null> | null = null

/** Logótipo (símbolo) em data URL; se falhar, o documento sai só com o nome. */
function carregarLogo(): Promise<Logo | null> {
  logoEmCache ??= (async () => {
    try {
      const resp = await fetch(`${import.meta.env.BASE_URL}logo-simbolo.png`)
      if (!resp.ok) return null
      const blob = await resp.blob()
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const leitor = new FileReader()
        leitor.onload = () => resolve(String(leitor.result))
        leitor.onerror = () => reject(leitor.error)
        leitor.readAsDataURL(blob)
      })
      const img = new Image()
      img.src = dataUrl
      await img.decode()
      return { dataUrl, largura: img.naturalWidth, altura: img.naturalHeight }
    } catch {
      return null
    }
  })()
  return logoEmCache
}

export interface OpcoesDocumento {
  titulo: string
  subtitulo?: string
  /** Número ou referência do documento, mostrado à direita do título */
  referencia?: string
  instituicao?: Pick<Instituicao, 'nome' | 'nuit' | 'morada' | 'contacto' | 'nr_registo_bm'> | null
  /** Nota fixa no rodapé de todas as páginas (ex.: aviso legal) */
  notaRodape?: string
  /** O documento é composto por vias (ver iniciarVia); o cabeçalho só é desenhado em cada via */
  porVias?: boolean
}

/** Vias dos documentos fiscais (recibos, facturas): o original fica com o cliente. */
export const VIAS_FISCAIS = ['Original', 'Duplicado'] as const

export interface ColunaTabela {
  titulo: string
  /** Largura em mm */
  largura: number
  alinhar?: 'left' | 'right' | 'center'
}

export interface LinhaTabela {
  celulas: string[]
  /** Pinta a linha a vermelho (ex.: estornos) */
  destaque?: 'negativo'
  negrito?: boolean
}

export class DocumentoPdf {
  readonly pdf: JsPDF
  /** Posição vertical actual (mm) */
  y = 0
  private readonly opcoes: OpcoesDocumento
  private readonly logo: Logo | null
  /** Via actual (ex.: "Original") e via de cada página, para o rodapé */
  private via: string | null = null
  private readonly viaPorPagina: (string | null)[] = []
  private paginaEmBranco = false

  private constructor(pdf: JsPDF, opcoes: OpcoesDocumento, logo: Logo | null) {
    this.pdf = pdf
    this.opcoes = opcoes
    this.logo = logo
  }

  static async criar(opcoes: OpcoesDocumento): Promise<DocumentoPdf> {
    const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), carregarLogo()])
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    pdf.setProperties({ title: textoPdf(opcoes.titulo), creator: 'Phakiti' })
    const doc = new DocumentoPdf(pdf, opcoes, logo)
    if (opcoes.porVias) doc.paginaEmBranco = true
    else doc.cabecalho(false)
    return doc
  }

  private cor(c: Cor, tipo: 'texto' | 'preenchimento' | 'traco' = 'texto') {
    if (tipo === 'texto') this.pdf.setTextColor(c[0], c[1], c[2])
    else if (tipo === 'preenchimento') this.pdf.setFillColor(c[0], c[1], c[2])
    else this.pdf.setDrawColor(c[0], c[1], c[2])
  }

  private fonte(tamanho: number, estilo: 'normal' | 'bold' = 'normal', cor: Cor = CORES_PDF.texto) {
    this.pdf.setFont('helvetica', estilo)
    this.pdf.setFontSize(tamanho)
    this.cor(cor)
  }

  private escrever(texto: string, x: number, y: number, opcoes?: { align?: 'left' | 'right' | 'center'; maxWidth?: number }) {
    this.pdf.text(textoPdf(texto), x, y, opcoes)
  }

  /** Cabeçalho: logótipo + nome à esquerda, instituição à direita, título por baixo. */
  private cabecalho(compacto: boolean) {
    this.viaPorPagina[this.pdf.getNumberOfPages() - 1] = this.via
    const { titulo, subtitulo, referencia, instituicao } = this.opcoes
    const alturaLogo = compacto ? 8 : 13
    let xNome = MARGEM
    if (this.logo) {
      const larguraLogo = (this.logo.largura / this.logo.altura) * alturaLogo
      // alias: a imagem é incluída uma só vez mesmo com várias páginas
      this.pdf.addImage(this.logo.dataUrl, 'PNG', MARGEM, 10, larguraLogo, alturaLogo, 'logo-phakiti', 'FAST')
      xNome = MARGEM + larguraLogo + 3
    }
    this.fonte(compacto ? 11 : 15, 'bold', CORES_PDF.marca)
    this.escrever('PHAKITI', xNome, compacto ? 15.5 : 18)
    if (!compacto) {
      this.fonte(7.5, 'normal', CORES_PDF.cinza)
      this.escrever('Gestão de microcrédito', xNome, 22.5)
    }

    if (instituicao) {
      this.fonte(compacto ? 8 : 10, 'bold', CORES_PDF.texto)
      this.escrever(instituicao.nome, DIREITA, compacto ? 15.5 : 14, { align: 'right' })
      if (!compacto) {
        const detalhes = [
          instituicao.nuit && `NUIT ${instituicao.nuit}`,
          instituicao.nr_registo_bm && `Registo BM ${instituicao.nr_registo_bm}`,
          instituicao.morada,
          instituicao.contacto,
        ].filter(Boolean) as string[]
        this.fonte(7.5, 'normal', CORES_PDF.cinza)
        detalhes.slice(0, 3).forEach((d, i) => this.escrever(d, DIREITA, 18.5 + i * 3.6, { align: 'right' }))
      }
    }

    // Filete da marca: verde-petróleo com remate dourado
    const yLinha = compacto ? 21 : 30
    this.cor(CORES_PDF.primaria, 'preenchimento')
    this.pdf.rect(MARGEM, yLinha, DIREITA - MARGEM - 22, 0.9, 'F')
    this.cor(CORES_PDF.dourado, 'preenchimento')
    this.pdf.rect(DIREITA - 22, yLinha, 22, 0.9, 'F')

    if (compacto) {
      this.fonte(8, 'normal', CORES_PDF.cinza)
      this.escrever(
        titulo + (referencia ? ` · ${referencia}` : '') + (this.via ? ` · ${this.via.toUpperCase()}` : ''),
        MARGEM,
        yLinha + 5,
      )
      this.y = yLinha + 11
      return
    }

    this.fonte(15, 'bold', CORES_PDF.marca)
    this.escrever(titulo, MARGEM, yLinha + 10)
    let yRef = yLinha + 10
    if (this.via) {
      // selo da via (ORIGINAL / DUPLICADO)
      const rotulo = textoPdf(this.via.toUpperCase())
      this.fonte(9, 'bold', CORES_PDF.primaria)
      const largura = this.pdf.getTextWidth(rotulo) + 8
      this.cor(CORES_PDF.primaria, 'traco')
      this.pdf.setLineWidth(0.5)
      this.pdf.roundedRect(DIREITA - largura, yLinha + 4.5, largura, 7.5, 1.5, 1.5, 'S')
      this.pdf.text(rotulo, DIREITA - largura / 2, yLinha + 9.6, { align: 'center' })
      yRef = yLinha + 16.5
    }
    if (referencia) {
      this.fonte(9, 'bold', CORES_PDF.primaria)
      this.escrever(referencia, DIREITA, yRef, { align: 'right' })
    }
    this.y = yLinha + 10
    if (subtitulo) {
      this.fonte(8.5, 'normal', CORES_PDF.cinza)
      const linhas = this.pdf.splitTextToSize(textoPdf(subtitulo), DIREITA - MARGEM) as string[]
      this.pdf.text(linhas, MARGEM, this.y + 5)
      this.y += 5 + (linhas.length - 1) * 3.8
    }
    this.y += 8
  }

  /**
   * Começa uma via do documento (Original, Duplicado…). A primeira via usa a
   * página já aberta; as seguintes começam numa página nova com cabeçalho completo.
   */
  iniciarVia(nome: string) {
    this.via = nome
    if (this.paginaEmBranco) this.paginaEmBranco = false
    else this.pdf.addPage()
    this.cabecalho(false)
  }

  /** Muda de página se o bloco seguinte não couber. */
  garantirEspaco(altura: number) {
    if (this.y + altura > LIMITE_CONTEUDO) {
      this.pdf.addPage()
      this.cabecalho(true)
    }
  }

  espaco(mm = 4) {
    this.y += mm
  }

  seccao(titulo: string) {
    this.y += 3
    this.garantirEspaco(14)
    this.fonte(9, 'bold', CORES_PDF.primaria)
    this.escrever(titulo.toUpperCase(), MARGEM, this.y)
    this.cor(CORES_PDF.linha, 'traco')
    this.pdf.setLineWidth(0.2)
    this.pdf.line(MARGEM, this.y + 1.8, DIREITA, this.y + 1.8)
    this.y += 7
  }

  /** Pares rótulo/valor em grelha (por defeito 2 colunas). */
  campos(pares: [string, string][], colunas = 2) {
    const largura = (DIREITA - MARGEM) / colunas
    for (let i = 0; i < pares.length; i += colunas) {
      this.garantirEspaco(10)
      const linha = pares.slice(i, i + colunas)
      let alturaLinha = 9
      linha.forEach(([rotulo, valor], j) => {
        const x = MARGEM + j * largura
        this.fonte(7.5, 'normal', CORES_PDF.cinza)
        this.escrever(rotulo, x, this.y)
        this.fonte(10, 'bold', CORES_PDF.texto)
        const texto = this.pdf.splitTextToSize(textoPdf(valor || '-'), largura - 4) as string[]
        this.pdf.text(texto, x, this.y + 4.6)
        alturaLinha = Math.max(alturaLinha, 5 + texto.length * 4.4)
      })
      this.y += alturaLinha
    }
  }

  paragrafo(texto: string, opcoes: { tamanho?: number; cor?: Cor; negrito?: boolean } = {}) {
    const tamanho = opcoes.tamanho ?? 9
    this.fonte(tamanho, opcoes.negrito ? 'bold' : 'normal', opcoes.cor ?? CORES_PDF.texto)
    const linhas = this.pdf.splitTextToSize(textoPdf(texto), DIREITA - MARGEM) as string[]
    const alturaLinha = tamanho * 0.45
    for (const l of linhas) {
      this.garantirEspaco(alturaLinha + 1)
      this.pdf.text(l, MARGEM, this.y)
      this.y += alturaLinha
    }
    this.y += 2
  }

  /** Tabela com cabeçalho repetido em cada página e linhas alternadas. */
  tabela(colunas: ColunaTabela[], linhas: LinhaTabela[]) {
    const alturaLinha = 6
    const total = colunas.reduce((s, c) => s + c.largura, 0)
    const escala = (DIREITA - MARGEM) / total
    const xs: number[] = []
    let x = MARGEM
    for (const c of colunas) {
      xs.push(x)
      x += c.largura * escala
    }
    const posTexto = (i: number) => {
      const c = colunas[i]
      const w = c.largura * escala
      if (c.alinhar === 'right') return xs[i] + w - 2
      if (c.alinhar === 'center') return xs[i] + w / 2
      return xs[i] + 2
    }

    const desenharCabecalho = () => {
      this.cor(CORES_PDF.primariaSuave, 'preenchimento')
      this.pdf.rect(MARGEM, this.y, DIREITA - MARGEM, alturaLinha + 0.5, 'F')
      this.fonte(8, 'bold', CORES_PDF.marca)
      colunas.forEach((c, i) => this.escrever(c.titulo, posTexto(i), this.y + 4.2, { align: c.alinhar ?? 'left' }))
      this.y += alturaLinha + 0.5
    }

    this.garantirEspaco(alturaLinha * 3)
    desenharCabecalho()
    linhas.forEach((linha, n) => {
      if (this.y + alturaLinha > LIMITE_CONTEUDO) {
        this.pdf.addPage()
        this.cabecalho(true)
        desenharCabecalho()
      }
      if (n % 2 === 1) {
        this.cor(CORES_PDF.zebra, 'preenchimento')
        this.pdf.rect(MARGEM, this.y, DIREITA - MARGEM, alturaLinha, 'F')
      }
      const corTexto = linha.destaque === 'negativo' ? CORES_PDF.negativo : CORES_PDF.texto
      this.fonte(8.5, linha.negrito ? 'bold' : 'normal', corTexto)
      linha.celulas.forEach((celula, i) => {
        // corta o texto que não cabe na coluna (relatórios com muitas colunas)
        const max = (colunas[i]?.largura ?? total) * escala - 3
        let t = textoPdf(celula)
        if (this.pdf.getTextWidth(t) > max) {
          while (t.length > 1 && this.pdf.getTextWidth(`${t}...`) > max) t = t.slice(0, -1)
          t = `${t}...`
        }
        this.pdf.text(t, posTexto(i), this.y + 4.1, { align: colunas[i]?.alinhar ?? 'left' })
      })
      this.y += alturaLinha
    })
    this.cor(CORES_PDF.linha, 'traco')
    this.pdf.setLineWidth(0.2)
    this.pdf.line(MARGEM, this.y, DIREITA, this.y)
    this.y += 4
  }

  /** Caixa de destaque para um valor principal (ex.: total pago). */
  destaque(rotulo: string, valor: string) {
    this.garantirEspaco(18)
    this.cor(CORES_PDF.primariaSuave, 'preenchimento')
    this.pdf.roundedRect(MARGEM, this.y, DIREITA - MARGEM, 14, 2, 2, 'F')
    this.fonte(8.5, 'normal', CORES_PDF.marca)
    this.escrever(rotulo, MARGEM + 4, this.y + 8.6)
    this.fonte(14, 'bold', CORES_PDF.primaria)
    this.escrever(valor, DIREITA - 4, this.y + 9.2, { align: 'right' })
    this.y += 19
  }

  /** Linhas de assinatura lado a lado. */
  assinaturas(rotulos: string[]) {
    this.garantirEspaco(30)
    this.y += 14
    const largura = (DIREITA - MARGEM - (rotulos.length - 1) * 10) / rotulos.length
    this.cor(CORES_PDF.texto, 'traco')
    this.pdf.setLineWidth(0.3)
    rotulos.forEach((r, i) => {
      const x = MARGEM + i * (largura + 10)
      this.pdf.line(x, this.y, x + largura, this.y)
      this.fonte(8, 'normal', CORES_PDF.cinza)
      this.escrever(r, x + largura / 2, this.y + 4.5, { align: 'center' })
    })
    this.y += 10
  }

  /** Rodapé em todas as páginas e descarga do ficheiro. */
  guardar(nomeFicheiro: string) {
    const total = this.pdf.getNumberOfPages()
    const emitido = new Date().toLocaleString('pt-MZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    // paginação contada dentro de cada via
    const paginas = Array.from({ length: total }, (_, i) => this.viaPorPagina[i] ?? null)
    for (let p = 1; p <= total; p++) {
      this.pdf.setPage(p)
      const via = paginas[p - 1]
      const daVia = paginas.map((v, i) => ({ v, i })).filter((x) => x.v === via)
      const n = daVia.findIndex((x) => x.i === p - 1) + 1
      this.cor(CORES_PDF.linha, 'traco')
      this.pdf.setLineWidth(0.2)
      this.pdf.line(MARGEM, ALTURA - 15, DIREITA, ALTURA - 15)
      this.fonte(7, 'normal', CORES_PDF.cinza)
      this.escrever(`Documento interno emitido pelo Phakiti em ${emitido}`, MARGEM, ALTURA - 10.5)
      this.escrever(
        `${via ? `${via} · ` : ''}Página ${n} de ${daVia.length}`,
        DIREITA,
        ALTURA - 10.5,
        { align: 'right' },
      )
      if (this.opcoes.notaRodape) this.escrever(this.opcoes.notaRodape, MARGEM, ALTURA - 7, { maxWidth: DIREITA - MARGEM - 25 })
    }
    this.pdf.save(nomeFicheiro)
  }
}

/** Data ISO (aaaa-mm-dd) → dd/mm/aaaa */
export function dataPdf(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso) : iso
  return d.toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
