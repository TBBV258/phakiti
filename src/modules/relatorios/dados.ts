// Consultas dos relatórios (leitura com RLS: cada utilizador só vê a sua instituição)
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { Decimal } from '@/lib/money'
import { NOMES_CLASSE_RISCO, type ClasseRisco } from '@/modules/cobranca/tipos'
import { NOMES_ESTADO_EMPRESTIMO, type EstadoEmprestimo } from '@/modules/emprestimos/tipos'
import { lerRelatorioMensal } from '@/modules/reclamacoes/api'
import { NOMES_CANAL, NOMES_CATEGORIA } from '@/modules/reclamacoes/tipos'
import { formatarValor, somar, type Relatorio, type Valor } from './modelo'

export interface Periodo {
  desde: string
  ate: string
}

const CLASSES: ClasseRisco[] = ['normal', 'atencao', 'risco', 'perda']

const NOMES_GARANTIA: Record<string, string> = {
  pessoal: 'Pessoal',
  solidaria: 'Solidária',
  fiador: 'Fiador',
  veiculo: 'Veículo',
  equipamento: 'Equipamento',
  imovel: 'Imóvel',
  processo_notarial: 'Processo notarial',
  outro: 'Outro',
}
const NOMES_ESTADO_GARANTIA: Record<string, string> = {
  registada: 'Registada',
  pendente: 'Pendente',
  libertada: 'Libertada',
  executada: 'Executada',
}
const NOMES_PERIODICIDADE: Record<string, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  unico: 'Pagamento único',
}

type Rel<T> = T | T[] | null
const um = <T,>(v: Rel<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

interface EmpBase {
  numero: string | null
  estado?: string
  cliente: Rel<{ nome: string; telefone?: string | null }>
  grupo: Rel<{ nome: string }>
  produto?: Rel<{ nome: string }>
}
const devedor = (e: EmpBase | null) => (e ? (um(e.cliente)?.nome ?? um(e.grupo)?.nome ?? '—') : '—')
const intervalo = (p: Periodo) => `${formatarValor(p.desde, 'data')} a ${formatarValor(p.ate, 'data')}`
/** Dia seguinte (limite exclusivo para colunas timestamptz) */
function diaSeguinte(iso: string) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// -----------------------------------------------------------------------------
// Carteira por classe de risco e por produto
// -----------------------------------------------------------------------------
export async function relatorioCarteira(): Promise<Relatorio> {
  const { data, error } = await supabase
    .from('situacao_credito')
    .select(
      'classe_risco, dias_atraso, capital_em_divida, valor_em_atraso, mora_em_divida, emprestimo:emprestimos(numero, estado, cliente:clientes(nome), grupo:grupos(nome), produto:produtos_credito(nome))',
    )
  if (error) throw erroBD(error)
  type L = { classe_risco: ClasseRisco; dias_atraso: number; capital_em_divida: string; valor_em_atraso: string; mora_em_divida: string; emprestimo: Rel<EmpBase> }
  const linhas = ((data ?? []) as unknown as L[]).filter((l) => um(l.emprestimo)?.estado === 'activo')

  const total = linhas.reduce((s, l) => s.plus(l.capital_em_divida), new Decimal(0))
  const pct = (v: Decimal) => (total.isZero() ? '0' : v.div(total).toFixed(6))

  const porClasse: Valor[][] = CLASSES.map((c) => {
    const ls = linhas.filter((l) => l.classe_risco === c)
    const cap = ls.reduce((s, l) => s.plus(l.capital_em_divida), new Decimal(0))
    const atraso = ls.reduce((s, l) => s.plus(l.valor_em_atraso), new Decimal(0))
    return [NOMES_CLASSE_RISCO[c], ls.length, cap.toFixed(2), atraso.toFixed(2), pct(cap)]
  })

  const produtos = new Map<string, { n: number; cap: Decimal; atraso: Decimal; par30: Decimal }>()
  for (const l of linhas) {
    const nome = um(um(l.emprestimo)?.produto ?? null)?.nome ?? 'Sem produto'
    const p = produtos.get(nome) ?? { n: 0, cap: new Decimal(0), atraso: new Decimal(0), par30: new Decimal(0) }
    p.n++
    p.cap = p.cap.plus(l.capital_em_divida)
    p.atraso = p.atraso.plus(l.valor_em_atraso)
    if (l.dias_atraso > 30) p.par30 = p.par30.plus(l.capital_em_divida)
    produtos.set(nome, p)
  }
  const porProduto: Valor[][] = [...produtos.entries()]
    .sort((a, b) => b[1].cap.cmp(a[1].cap))
    .map(([nome, p]) => [nome, p.n, p.cap.toFixed(2), p.atraso.toFixed(2), p.cap.isZero() ? '0' : p.par30.div(p.cap).toFixed(6)])

  const par = (d: number) => linhas.filter((l) => l.dias_atraso > d).reduce((s, l) => s.plus(l.capital_em_divida), new Decimal(0))

  return {
    titulo: 'Carteira por classe de risco e por produto',
    subtitulo: `Situação a ${new Date().toLocaleDateString('pt-MZ')} · empréstimos activos`,
    ficheiro: `Carteira-${new Date().toISOString().slice(0, 10)}`,
    resumo: [
      ['Empréstimos activos', String(linhas.length)],
      ['Capital em dívida', formatarValor(total.toFixed(2), 'mzn')],
      ['PAR 30', formatarValor(pct(par(30)), 'percentagem')],
      ['PAR 60', formatarValor(pct(par(60)), 'percentagem')],
      ['PAR 90', formatarValor(pct(par(90)), 'percentagem')],
    ],
    seccoes: [
      {
        titulo: 'Por classe de risco',
        colunas: [
          { titulo: 'Classe', largura: 40 },
          { titulo: 'Empréstimos', tipo: 'inteiro' },
          { titulo: 'Capital em dívida', tipo: 'mzn', largura: 32 },
          { titulo: 'Valor em atraso', tipo: 'mzn', largura: 32 },
          { titulo: '% da carteira', tipo: 'percentagem' },
        ],
        linhas: porClasse,
        totais: ['Total', linhas.length, total.toFixed(2), somar(porClasse, 3), total.isZero() ? null : '1'],
      },
      {
        titulo: 'Por produto',
        colunas: [
          { titulo: 'Produto', largura: 40 },
          { titulo: 'Empréstimos', tipo: 'inteiro' },
          { titulo: 'Capital em dívida', tipo: 'mzn', largura: 32 },
          { titulo: 'Valor em atraso', tipo: 'mzn', largura: 32 },
          { titulo: 'PAR 30', tipo: 'percentagem' },
        ],
        linhas: porProduto,
        totais: ['Total', linhas.length, total.toFixed(2), somar(porProduto, 3), null],
      },
    ],
    nota: 'PAR n: capital em dívida dos empréstimos com mais de n dias de atraso, sobre o capital em dívida total.',
  }
}

// -----------------------------------------------------------------------------
// Mapa de atrasos
// -----------------------------------------------------------------------------
export async function relatorioAtrasos(): Promise<Relatorio> {
  const { data, error } = await supabase
    .from('situacao_credito')
    .select(
      'classe_risco, dias_atraso, prestacoes_em_atraso, capital_em_divida, valor_em_atraso, mora_em_divida, emprestimo:emprestimos(numero, estado, cliente:clientes(nome, telefone), grupo:grupos(nome))',
    )
    .gt('dias_atraso', 0)
    .order('dias_atraso', { ascending: false })
  if (error) throw erroBD(error)
  type L = { classe_risco: ClasseRisco; dias_atraso: number; prestacoes_em_atraso: number; capital_em_divida: string; valor_em_atraso: string; mora_em_divida: string; emprestimo: Rel<EmpBase> }
  const ls = ((data ?? []) as unknown as L[]).filter((l) => um(l.emprestimo)?.estado === 'activo')
  const linhas: Valor[][] = ls.map((l) => {
    const e = um(l.emprestimo)
    return [
      e?.numero ?? '—',
      devedor(e),
      um(e?.cliente ?? null)?.telefone ?? '',
      l.dias_atraso,
      l.prestacoes_em_atraso,
      l.valor_em_atraso,
      l.mora_em_divida,
      l.capital_em_divida,
      NOMES_CLASSE_RISCO[l.classe_risco],
    ]
  })
  return {
    titulo: 'Mapa de atrasos',
    subtitulo: `Situação a ${new Date().toLocaleDateString('pt-MZ')}`,
    ficheiro: `Atrasos-${new Date().toISOString().slice(0, 10)}`,
    resumo: [
      ['Empréstimos em atraso', String(linhas.length)],
      ['Valor em atraso', formatarValor(somar(linhas, 5), 'mzn')],
      ['Mora em dívida', formatarValor(somar(linhas, 6), 'mzn')],
    ],
    seccoes: [
      {
        titulo: 'Empréstimos em atraso',
        colunas: [
          { titulo: 'Empréstimo', largura: 26 },
          { titulo: 'Cliente / grupo', largura: 40 },
          { titulo: 'Telefone', largura: 22 },
          { titulo: 'Dias', tipo: 'inteiro', largura: 12 },
          { titulo: 'Prest.', tipo: 'inteiro', largura: 12 },
          { titulo: 'Em atraso', tipo: 'mzn', largura: 24 },
          { titulo: 'Mora', tipo: 'mzn', largura: 20 },
          { titulo: 'Capital em dívida', tipo: 'mzn', largura: 26 },
          { titulo: 'Classe', largura: 18 },
        ],
        linhas,
        totais: ['Total', null, null, null, null, somar(linhas, 5), somar(linhas, 6), somar(linhas, 7), null],
        vazio: 'Nenhum empréstimo em atraso.',
      },
    ],
  }
}

// -----------------------------------------------------------------------------
// Mapa de recebimentos
// -----------------------------------------------------------------------------
export async function relatorioRecebimentos(p: Periodo): Promise<Relatorio> {
  const { data, error } = await supabase
    .from('pagamentos')
    .select(
      'id, tipo, estado, valor, data_pagamento, referencia_externa, recibo:recibos(numero), alocacoes:pagamento_alocacoes!pagamento_alocacoes_pagamento_id_instituicao_id_fkey(mora, juros, capital), emprestimo:emprestimos!pagamentos_emprestimo_inst_fk(numero, cliente:clientes(nome), grupo:grupos(nome))',
    )
    .in('estado', ['confirmado', 'estornado'])
    .gte('data_pagamento', p.desde)
    .lte('data_pagamento', p.ate)
    .order('data_pagamento')
  if (error) throw erroBD(error)
  type L = {
    tipo: string
    valor: string
    data_pagamento: string
    referencia_externa: string | null
    recibo: Rel<{ numero: string }>
    alocacoes: { mora: string; juros: string; capital: string }[]
    emprestimo: Rel<EmpBase>
  }
  const negativas = new Set<number>()
  const linhas: Valor[][] = ((data ?? []) as unknown as L[]).map((l, i) => {
    const sinal = l.tipo === 'estorno' ? -1 : 1
    if (sinal < 0) negativas.add(i)
    const soma = (k: 'mora' | 'juros' | 'capital') =>
      (l.alocacoes ?? []).reduce((s, a) => s.plus(a[k]), new Decimal(0)).times(sinal).toFixed(2)
    const e = um(l.emprestimo)
    return [
      l.data_pagamento,
      um(l.recibo)?.numero ?? '—',
      e?.numero ?? '—',
      devedor(e),
      l.tipo === 'estorno' ? 'Estorno' : l.tipo === 'normal' ? 'Pagamento' : l.tipo,
      new Decimal(l.valor).times(sinal).toFixed(2),
      soma('capital'),
      soma('juros'),
      soma('mora'),
    ]
  })
  return {
    titulo: 'Mapa de recebimentos',
    subtitulo: `Pagamentos confirmados de ${intervalo(p)} (estornos a negativo)`,
    ficheiro: `Recebimentos-${p.desde}-${p.ate}`,
    resumo: [
      ['Movimentos', String(linhas.length)],
      ['Recebido (líquido)', formatarValor(somar(linhas, 5), 'mzn')],
      ['Juros recebidos', formatarValor(somar(linhas, 7), 'mzn')],
      ['Mora recebida', formatarValor(somar(linhas, 8), 'mzn')],
    ],
    seccoes: [
      {
        titulo: 'Recebimentos',
        colunas: [
          { titulo: 'Data', tipo: 'data', largura: 20 },
          { titulo: 'Recibo', largura: 16 },
          { titulo: 'Empréstimo', largura: 26 },
          { titulo: 'Cliente / grupo', largura: 38 },
          { titulo: 'Tipo', largura: 18 },
          { titulo: 'Valor', tipo: 'mzn', largura: 24 },
          { titulo: 'Capital', tipo: 'mzn', largura: 24 },
          { titulo: 'Juros', tipo: 'mzn', largura: 22 },
          { titulo: 'Mora', tipo: 'mzn', largura: 18 },
        ],
        linhas,
        negativas,
        totais: ['Total', null, null, null, null, somar(linhas, 5), somar(linhas, 6), somar(linhas, 7), somar(linhas, 8)],
        vazio: 'Sem recebimentos no período.',
      },
    ],
  }
}

// -----------------------------------------------------------------------------
// Desembolsos
// -----------------------------------------------------------------------------
export async function relatorioDesembolsos(p: Periodo): Promise<Relatorio> {
  const { data, error } = await supabase
    .from('emprestimos')
    .select('numero, valor_principal, taxa_mensal, prazo_prestacoes, periodicidade, desembolsado_em, estado, cliente:clientes(nome), grupo:grupos(nome), produto:produtos_credito(nome)')
    .not('desembolsado_em', 'is', null)
    .gte('desembolsado_em', p.desde)
    .lt('desembolsado_em', diaSeguinte(p.ate))
    .order('desembolsado_em')
  if (error) throw erroBD(error)
  type L = EmpBase & { valor_principal: string; taxa_mensal: string; prazo_prestacoes: number; periodicidade: string; desembolsado_em: string }
  const linhas: Valor[][] = ((data ?? []) as unknown as L[]).map((e) => [
    e.desembolsado_em,
    e.numero ?? '—',
    devedor(e),
    um(e.produto ?? null)?.nome ?? '—',
    e.valor_principal,
    e.taxa_mensal,
    e.prazo_prestacoes,
    NOMES_PERIODICIDADE[e.periodicidade] ?? e.periodicidade,
    NOMES_ESTADO_EMPRESTIMO[e.estado as EstadoEmprestimo] ?? e.estado ?? '',
  ])
  return {
    titulo: 'Desembolsos',
    subtitulo: `Empréstimos desembolsados de ${intervalo(p)}`,
    ficheiro: `Desembolsos-${p.desde}-${p.ate}`,
    resumo: [
      ['Empréstimos', String(linhas.length)],
      ['Total desembolsado', formatarValor(somar(linhas, 4), 'mzn')],
      ['Valor médio', linhas.length ? formatarValor(new Decimal(somar(linhas, 4)).div(linhas.length).toFixed(2), 'mzn') : '—'],
    ],
    seccoes: [
      {
        titulo: 'Desembolsos',
        colunas: [
          { titulo: 'Data', tipo: 'data', largura: 20 },
          { titulo: 'Empréstimo', largura: 26 },
          { titulo: 'Cliente / grupo', largura: 40 },
          { titulo: 'Produto', largura: 28 },
          { titulo: 'Valor', tipo: 'mzn', largura: 26 },
          { titulo: 'Taxa mensal', tipo: 'percentagem', largura: 18 },
          { titulo: 'Prazo', tipo: 'inteiro', largura: 12 },
          { titulo: 'Periodicidade', largura: 20 },
          { titulo: 'Estado', largura: 18 },
        ],
        linhas,
        totais: ['Total', null, null, null, somar(linhas, 4), null, null, null, null],
        vazio: 'Sem desembolsos no período.',
      },
    ],
  }
}

// -----------------------------------------------------------------------------
// Garantias
// -----------------------------------------------------------------------------
export async function relatorioGarantias(estado: string): Promise<Relatorio> {
  let q = supabase
    .from('garantias')
    .select('tipo, descricao, valor_estimado, estado, registo_referencia, registado_em, criado_em, emprestimo:emprestimos(numero, estado, cliente:clientes(nome), grupo:grupos(nome))')
    .order('criado_em', { ascending: false })
  if (estado) q = q.eq('estado', estado)
  const { data, error } = await q
  if (error) throw erroBD(error)
  type L = { tipo: string; descricao: string; valor_estimado: string | null; estado: string; registo_referencia: string | null; registado_em: string | null; criado_em: string; emprestimo: Rel<EmpBase> }
  const ls = (data ?? []) as unknown as L[]
  const linhas: Valor[][] = ls.map((g) => {
    const e = um(g.emprestimo)
    return [
      e?.numero ?? '—',
      devedor(e),
      NOMES_ESTADO_EMPRESTIMO[e?.estado as EstadoEmprestimo] ?? '',
      NOMES_GARANTIA[g.tipo] ?? g.tipo,
      g.descricao,
      g.valor_estimado,
      NOMES_ESTADO_GARANTIA[g.estado] ?? g.estado,
      g.registo_referencia ?? '',
      g.registado_em ?? g.criado_em,
    ]
  })
  const porEstado = Object.keys(NOMES_ESTADO_GARANTIA).map((k) => {
    const sel = ls.filter((g) => g.estado === k)
    return [
      NOMES_ESTADO_GARANTIA[k],
      sel.length,
      sel.reduce((s, g) => (g.valor_estimado ? s.plus(g.valor_estimado) : s), new Decimal(0)).toFixed(2),
    ] as Valor[]
  })
  return {
    titulo: 'Garantias',
    subtitulo: estado ? `Garantias no estado «${NOMES_ESTADO_GARANTIA[estado]}»` : 'Todas as garantias registadas, pendentes, libertadas e executadas',
    ficheiro: `Garantias-${new Date().toISOString().slice(0, 10)}`,
    resumo: porEstado.map((l) => [String(l[0]), `${l[1]} · ${formatarValor(l[2], 'mzn')}`]),
    seccoes: [
      {
        titulo: 'Por estado',
        colunas: [{ titulo: 'Estado', largura: 40 }, { titulo: 'Quantidade', tipo: 'inteiro' }, { titulo: 'Valor estimado', tipo: 'mzn', largura: 32 }],
        linhas: porEstado,
        totais: ['Total', ls.length, somar(porEstado, 2)],
      },
      {
        titulo: 'Garantias',
        colunas: [
          { titulo: 'Empréstimo', largura: 26 },
          { titulo: 'Cliente / grupo', largura: 34 },
          { titulo: 'Est. empréstimo', largura: 20 },
          { titulo: 'Tipo', largura: 20 },
          { titulo: 'Descrição', largura: 40 },
          { titulo: 'Valor estimado', tipo: 'mzn', largura: 24 },
          { titulo: 'Estado', largura: 18 },
          { titulo: 'Registo', largura: 20 },
          { titulo: 'Data', tipo: 'data', largura: 18 },
        ],
        linhas,
        vazio: 'Sem garantias.',
      },
    ],
  }
}

// -----------------------------------------------------------------------------
// Extracto do cliente
// -----------------------------------------------------------------------------
export async function relatorioExtracto(clienteId: string): Promise<Relatorio> {
  const [cli, emps] = await Promise.all([
    supabase.from('clientes').select('nome, bi_numero, nuit, telefone, morada, bairro, distrito').eq('id', clienteId).single(),
    supabase
      .from('emprestimos')
      .select(
        'id, numero, estado, valor_principal, taxa_mensal, prazo_prestacoes, desembolsado_em, prestacoes(id, numero, data_vencimento, capital, juros, total, mora_devida, substituida_em), pagamentos!pagamentos_emprestimo_inst_fk(id, tipo, estado, valor, data_pagamento, recibo:recibos(numero), alocacoes:pagamento_alocacoes!pagamento_alocacoes_pagamento_id_instituicao_id_fkey(prestacao_id, mora, juros, capital))',
      )
      .eq('cliente_id', clienteId)
      .order('data_pedido'),
  ])
  if (cli.error) throw erroBD(cli.error)
  if (emps.error) throw erroBD(emps.error)
  const c = cli.data as { nome: string; bi_numero: string | null; nuit: string | null; telefone: string | null; morada: string | null; bairro: string | null; distrito: string | null }
  type Pag = { id: string; tipo: string; estado: string; valor: string; data_pagamento: string; recibo: Rel<{ numero: string }>; alocacoes: { prestacao_id: string; mora: string; juros: string; capital: string }[] }
  type Pre = { id: string; numero: number; data_vencimento: string; capital: string; juros: string; total: string; mora_devida: string; substituida_em: string | null }
  type E = { id: string; numero: string | null; estado: string; valor_principal: string; taxa_mensal: string; prazo_prestacoes: number; desembolsado_em: string | null; prestacoes: Pre[]; pagamentos: Pag[] }
  const lista = (emps.data ?? []) as unknown as E[]

  const resumoEmps: Valor[][] = []
  const seccoes: Relatorio['seccoes'] = []
  let totalPago = new Decimal(0)
  let totalAberto = new Decimal(0)

  for (const e of lista) {
    const validos = (e.pagamentos ?? []).filter((p) => p.estado === 'confirmado' || p.estado === 'estornado')
    // pago por prestação = alocações dos pagamentos menos as dos estornos
    const pagoPor = new Map<string, Decimal>()
    for (const p of validos) {
      const sinal = p.tipo === 'estorno' ? -1 : 1
      for (const a of p.alocacoes ?? []) {
        const v = new Decimal(a.mora).plus(a.juros).plus(a.capital).times(sinal)
        pagoPor.set(a.prestacao_id, (pagoPor.get(a.prestacao_id) ?? new Decimal(0)).plus(v))
      }
    }
    const prest = [...(e.prestacoes ?? [])]
      .filter((s) => !s.substituida_em || (pagoPor.get(s.id)?.gt(0) ?? false))
      .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento) || a.numero - b.numero)
    const linhasPrest: Valor[][] = prest.map((s) => {
      const devido = new Decimal(s.total).plus(s.mora_devida)
      const pago = pagoPor.get(s.id) ?? new Decimal(0)
      const aberto = s.substituida_em ? new Decimal(0) : Decimal.max(devido.minus(pago), 0)
      return [s.numero, s.data_vencimento, s.capital, s.juros, s.mora_devida, devido.toFixed(2), pago.toFixed(2), aberto.toFixed(2), s.substituida_em ? 'Substituída (renegociação)' : aberto.isZero() ? 'Paga' : ''] as Valor[]
    })
    const negativas = new Set<number>()
    const linhasPag: Valor[][] = [...validos]
      .sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento))
      .map((p, i) => {
        const sinal = p.tipo === 'estorno' ? -1 : 1
        if (sinal < 0) negativas.add(i)
        return [p.data_pagamento, um(p.recibo)?.numero ?? '—', p.tipo === 'estorno' ? 'Estorno' : 'Pagamento', new Decimal(p.valor).times(sinal).toFixed(2)] as Valor[]
      })
    const pago = new Decimal(somar(linhasPag, 3))
    const aberto = new Decimal(somar(linhasPrest, 7))
    totalPago = totalPago.plus(pago)
    if (e.estado === 'activo') totalAberto = totalAberto.plus(aberto)
    resumoEmps.push([e.numero ?? '—', NOMES_ESTADO_EMPRESTIMO[e.estado as EstadoEmprestimo] ?? e.estado, e.desembolsado_em, e.valor_principal, pago.toFixed(2), e.estado === 'activo' ? aberto.toFixed(2) : '0.00'])

    if (prest.length === 0 && linhasPag.length === 0) continue
    const ref = e.numero ?? 'pedido'
    seccoes.push({
      titulo: `Prestações — ${ref}`,
      colunas: [
        { titulo: 'N.º', tipo: 'inteiro', largura: 10 },
        { titulo: 'Vencimento', tipo: 'data', largura: 20 },
        { titulo: 'Capital', tipo: 'mzn', largura: 22 },
        { titulo: 'Juros', tipo: 'mzn', largura: 20 },
        { titulo: 'Mora', tipo: 'mzn', largura: 16 },
        { titulo: 'Devido', tipo: 'mzn', largura: 22 },
        { titulo: 'Pago', tipo: 'mzn', largura: 22 },
        { titulo: 'Em aberto', tipo: 'mzn', largura: 22 },
        { titulo: 'Nota', largura: 30 },
      ],
      linhas: linhasPrest,
      totais: ['Total', null, somar(linhasPrest, 2), somar(linhasPrest, 3), somar(linhasPrest, 4), somar(linhasPrest, 5), somar(linhasPrest, 6), somar(linhasPrest, 7), null],
    })
    seccoes.push({
      titulo: `Pagamentos — ${ref}`,
      colunas: [
        { titulo: 'Data', tipo: 'data', largura: 22 },
        { titulo: 'Recibo', largura: 22 },
        { titulo: 'Tipo', largura: 22 },
        { titulo: 'Valor', tipo: 'mzn', largura: 26 },
      ],
      linhas: linhasPag,
      negativas,
      totais: ['Total', null, null, pago.toFixed(2)],
      vazio: 'Sem pagamentos.',
    })
  }

  return {
    titulo: 'Extracto do cliente',
    subtitulo: `${c.nome} · emitido a ${new Date().toLocaleDateString('pt-MZ')}`,
    ficheiro: `Extracto-${c.nome.replace(/[^\p{L}\p{N}]+/gu, '-')}`,
    resumo: [
      ['Cliente', c.nome],
      ['BI', c.bi_numero ?? '—'],
      ['NUIT', c.nuit ?? '—'],
      ['Telefone', c.telefone ?? '—'],
      ['Morada', [c.morada, c.bairro, c.distrito].filter(Boolean).join(', ') || '—'],
      ['Total pago', formatarValor(totalPago.toFixed(2), 'mzn')],
      ['Em aberto (activos)', formatarValor(totalAberto.toFixed(2), 'mzn')],
    ],
    seccoes: [
      {
        titulo: 'Empréstimos',
        colunas: [
          { titulo: 'Empréstimo', largura: 28 },
          { titulo: 'Estado', largura: 22 },
          { titulo: 'Desembolso', tipo: 'data', largura: 22 },
          { titulo: 'Capital', tipo: 'mzn', largura: 26 },
          { titulo: 'Pago', tipo: 'mzn', largura: 26 },
          { titulo: 'Em aberto', tipo: 'mzn', largura: 26 },
        ],
        linhas: resumoEmps,
        totais: ['Total', null, null, somar(resumoEmps, 3), somar(resumoEmps, 4), somar(resumoEmps, 5)],
        vazio: 'O cliente ainda não tem empréstimos.',
      },
      ...seccoes,
    ],
  }
}

// -----------------------------------------------------------------------------
// Reclamações (mensal, para o BM)
// -----------------------------------------------------------------------------
export async function relatorioReclamacoes(ano: number, mes: number): Promise<Relatorio> {
  const r = await lerRelatorioMensal(ano, mes)
  const nomeMes = new Date(ano, mes - 1, 1).toLocaleDateString('pt-MZ', { month: 'long', year: 'numeric' })
  return {
    titulo: 'Relatório mensal de reclamações',
    subtitulo: `${nomeMes} · para envio ao Banco de Moçambique até ao dia 15 do mês seguinte`,
    ficheiro: `Reclamacoes-${r.periodo}`,
    resumo: [
      ['Pendentes no início do mês', String(r.pendentes_inicio)],
      ['Recebidas no mês', String(r.recebidas)],
      ['Respondidas no mês', String(r.respondidas)],
      ['Respondidas no prazo', String(r.respondidas_no_prazo)],
      ['Respondidas fora do prazo', String(r.respondidas_fora_prazo)],
      ['Prorrogadas no mês', String(r.prorrogadas)],
      ['Procedentes', String(r.procedentes)],
      ['Não procedentes', String(r.improcedentes)],
      ['Pendentes no fim do mês', String(r.pendentes_fim)],
      ['Pendentes fora do prazo', String(r.pendentes_fora_prazo)],
      ['Tempo médio de resposta', r.tempo_medio_dias === null ? '—' : `${String(r.tempo_medio_dias).replace('.', ',')} dias`],
    ],
    seccoes: [
      {
        titulo: 'Recebidas por assunto',
        colunas: [{ titulo: 'Assunto', largura: 60 }, { titulo: 'Quantidade', tipo: 'inteiro' }],
        linhas: r.por_categoria.map((c) => [NOMES_CATEGORIA[c.categoria] ?? c.categoria, c.quantidade]),
        vazio: 'Sem reclamações recebidas no mês.',
      },
      {
        titulo: 'Recebidas por canal',
        colunas: [{ titulo: 'Canal', largura: 60 }, { titulo: 'Quantidade', tipo: 'inteiro' }],
        linhas: r.por_canal.map((c) => [NOMES_CANAL[c.canal] ?? c.canal, c.quantidade]),
        vazio: 'Sem reclamações recebidas no mês.',
      },
      {
        titulo: 'Causas e medidas (respondidas no mês)',
        colunas: [
          { titulo: 'Número', largura: 24 },
          { titulo: 'Assunto', largura: 26 },
          { titulo: 'Decisão', largura: 22 },
          { titulo: 'Causa', largura: 50 },
          { titulo: 'Medidas', largura: 50 },
        ],
        linhas: r.causas.map((c) => [c.numero, NOMES_CATEGORIA[c.categoria] ?? c.categoria, c.procedente ? 'Procedente' : 'Não procedente', c.causa ?? '', c.medidas ?? '']),
        vazio: 'Sem respostas no mês.',
      },
    ],
    // TODO(confirmar): formato oficial do reporte mensal pedido pelo Banco de Moçambique
    // TODO(confirmar): formato oficial do reporte mensal ao Banco de Moçambique (Aviso n.º 9/GBM/2020)
    nota: 'Resumo interno. Confirme o formato do reporte com o Banco de Moçambique antes de o enviar.',
  }
}
