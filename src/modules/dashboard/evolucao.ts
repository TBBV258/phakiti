// Evolução mensal da carteira, calculada no servidor por public.evolucao_carteira().
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { Decimal } from '@/lib/money'
import { useAuth } from '@/modules/auth/contexto'

export interface MesCarteira {
  /** AAAA-MM */
  mes: string
  carteira: Decimal
  par30: Decimal
  recebido: Decimal
}

/** null = a função ainda não existe na base (migração por aplicar) */
export function useEvolucaoCarteira(meses = 12, activo = true) {
  const { instituicao } = useAuth()
  return useQuery({
    queryKey: ['carteira', 'evolucao', instituicao?.id, meses],
    enabled: activo && !!instituicao,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MesCarteira[] | null> => {
      const { data, error } = await supabase.rpc('evolucao_carteira', { p_meses: meses })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') return null
        throw erroBD(error)
      }
      return (data as { mes: string; carteira: number | string; par30: number | string; recebido: number | string }[]).map((m) => ({
        mes: m.mes,
        carteira: new Decimal(m.carteira),
        par30: new Decimal(m.par30),
        recebido: new Decimal(m.recebido),
      }))
    },
  })
}

const NOMES_MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** "2026-12" → "Dez 26" */
export function rotuloMes(mes: string): string {
  const [ano, m] = mes.split('-')
  return `${NOMES_MES[Number(m) - 1]} ${ano.slice(2)}`
}

/** Valor curto para os eixos: 1 250 000 → "1,3 M"; 95 000 → "95 mil" */
export function valorCurto(v: number): string {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${(v / 1_000_000).toLocaleString('pt-MZ', { maximumFractionDigits: 1 })} M`
  if (a >= 1_000) return `${Math.round(v / 1_000).toLocaleString('pt-MZ')} mil`
  return v.toLocaleString('pt-MZ')
}

/** Tira os meses vazios antes do primeiro movimento (deixa pelo menos 3 meses). */
export function desdePrimeiroMovimento(dados: MesCarteira[]): MesCarteira[] {
  const inicio = dados.findIndex((m) => !m.carteira.isZero() || !m.recebido.isZero())
  return inicio > 0 ? dados.slice(Math.min(inicio, Math.max(dados.length - 3, 0))) : dados
}

/** PAR 30+ em percentagem da carteira (0 se a carteira for 0) */
export function percentagemPar(m: Pick<MesCarteira, 'carteira' | 'par30'>): Decimal {
  return m.carteira.isZero() ? new Decimal(0) : m.par30.div(m.carteira).mul(100)
}
