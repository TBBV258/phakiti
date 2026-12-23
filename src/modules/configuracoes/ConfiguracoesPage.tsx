import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Monitor, Smartphone, Tablet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  NOMES_PAPEL,
  NOMES_TIPO_DISPOSITIVO,
  type Dispositivo,
  type EstadoDispositivo,
  type Perfil,
  type TipoDispositivo,
} from '@/lib/tipos'
import { useAuth } from '@/modules/auth/contexto'
import { RegrasClientes } from './RegrasClientes'
import { RegrasCobranca } from './RegrasCobranca'
import { TrabalhoOffline } from './TrabalhoOffline'
import { Alerta } from '@/modules/auth/componentes'
import { traduzirErro } from '@/modules/auth/erros'
import { CORES_ESTADO_DISPOSITIVO, NOMES_ESTADO_DISPOSITIVO, formatarDataHora } from '@/modules/dispositivos/formatos'

const ICONES: Record<TipoDispositivo, typeof Monitor> = { pc: Monitor, telemovel: Smartphone, tablet: Tablet }

function DadosInstituicao() {
  const { instituicao } = useAuth()
  if (!instituicao) return null
  const linhas: [string, string | null][] = [
    ['Nome', instituicao.nome],
    ['NUIT', instituicao.nuit],
    ['Registo no BM', instituicao.nr_registo_bm],
    ['Contacto', instituicao.contacto],
    ['Morada', instituicao.morada],
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Instituição</CardTitle>
        <CardDescription>A edição completa dos dados chega com as configurações (Fase 3).</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
        {linhas.map(([k, v]) => (
          <div key={k}>
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="font-medium">{v || '—'}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function UtilizadoresDispositivos() {
  const { instituicao, dispositivo: actual, recarregar } = useAuth()
  const qc = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-dispositivos', instituicao?.id],
    enabled: !!instituicao,
    queryFn: async () => {
      const [perfis, dispositivos] = await Promise.all([
        supabase.from('perfis').select('user_id, instituicao_id, nome, papel, activo').order('nome'),
        supabase
          .from('dispositivos')
          .select('id, user_id, instituicao_id, tipo, nome, estado, registado_em, ultimo_acesso')
          .order('registado_em', { ascending: false }),
      ])
      if (perfis.error) throw perfis.error
      if (dispositivos.error) throw dispositivos.error
      return { perfis: perfis.data as Perfil[], dispositivos: dispositivos.data as Dispositivo[] }
    },
  })

  const mudarEstado = useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: EstadoDispositivo }) => {
      const { data, error } = await supabase.from('dispositivos').update({ estado }).eq('id', id).select('id')
      if (error) throw new Error(error.message)
      if (!data?.length) throw new Error('Sem permissão para alterar este dispositivo.')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-dispositivos'] }),
  })

  const aprovacao = instituicao?.configuracoes?.aprovacao_dispositivos === true
  const mudarAprovacao = useMutation({
    mutationFn: async (valor: boolean) => {
      const { error } = await supabase
        .from('instituicoes')
        .update({ configuracoes: { ...instituicao!.configuracoes, aprovacao_dispositivos: valor } })
        .eq('id', instituicao!.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => recarregar(),
  })

  const pendentes = data?.dispositivos.filter((d) => d.estado === 'pendente').length ?? 0

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Utilizadores e dispositivos</CardTitle>
        <CardDescription>
          Aprove novos dispositivos, revogue os perdidos e liberte vagas. {pendentes > 0 && <strong>{pendentes} pendente(s).</strong>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={aprovacao}
            disabled={mudarAprovacao.isPending}
            onChange={(e) => mudarAprovacao.mutate(e.target.checked)}
          />
          <span>
            <span className="font-medium">Exigir aprovação de novos dispositivos</span>
            <span className="block text-muted-foreground">
              Os dispositivos de utilizadores (excepto administradores) ficam pendentes até serem aprovados aqui.
            </span>
          </span>
        </label>

        {error && <Alerta>{traduzirErro(error)}</Alerta>}
        {mudarEstado.error && <Alerta>{traduzirErro(mudarEstado.error)}</Alerta>}
        {mudarAprovacao.error && <Alerta>{traduzirErro(mudarAprovacao.error)}</Alerta>}

        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          data?.perfis.map((p) => {
            const lista = data.dispositivos.filter((d) => d.user_id === p.user_id)
            return (
              <div key={p.user_id} className="space-y-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{p.nome}</p>
                  <span className="text-xs text-muted-foreground">{NOMES_PAPEL[p.papel]}</span>
                  {!p.activo && <span className="text-xs text-destructive">(inactivo)</span>}
                </div>
                {lista.length === 0 && <p className="text-xs text-muted-foreground pl-1">Sem dispositivos registados.</p>}
                {lista.map((d) => {
                  const Icone = ICONES[d.tipo]
                  return (
                    <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                      <Icone size={18} className="text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-[10rem]">
                        <p className="text-sm">
                          {d.nome}
                          {d.id === actual?.id && <span className="text-xs text-primary"> (este dispositivo)</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {NOMES_TIPO_DISPOSITIVO[d.tipo]} · registado {formatarDataHora(d.registado_em)} · último acesso{' '}
                          {formatarDataHora(d.ultimo_acesso)}
                        </p>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', CORES_ESTADO_DISPOSITIVO[d.estado])}>
                        {NOMES_ESTADO_DISPOSITIVO[d.estado]}
                      </span>
                      <div className="flex gap-2">
                        {d.estado === 'pendente' && (
                          <Button size="sm" disabled={mudarEstado.isPending} onClick={() => mudarEstado.mutate({ id: d.id, estado: 'activo' })}>
                            Aprovar
                          </Button>
                        )}
                        {d.estado === 'revogado' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={mudarEstado.isPending}
                            onClick={() => mudarEstado.mutate({ id: d.id, estado: 'activo' })}
                          >
                            Reactivar
                          </Button>
                        )}
                        {d.estado !== 'revogado' && d.id !== actual?.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={mudarEstado.isPending}
                            onClick={() => {
                              if (window.confirm(`Revogar "${d.nome}" de ${p.nome}? A vaga fica livre.`)) {
                                mudarEstado.mutate({ id: d.id, estado: 'revogado' })
                              }
                            }}
                          >
                            {d.estado === 'pendente' ? 'Recusar' : 'Revogar'}
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })
        )}
        {/* TODO(Fase 2+): convidar/criar utilizadores (Edge Function com service role) */}
      </CardContent>
    </Card>
  )
}

export default function ConfiguracoesPage() {
  const { tem } = useAuth()
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configurações da instituição</h1>
        <p className="text-sm text-muted-foreground">Dados da instituição, regras de clientes e de cobrança, utilizadores e dispositivos.</p>
      </div>
      <DadosInstituicao />
      <RegrasClientes />
      <RegrasCobranca />
      <TrabalhoOffline />
      {tem('utilizadores.editar') && <UtilizadoresDispositivos />}
    </div>
  )
}
