import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Monitor, Smartphone, Tablet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { situacaoLicenca } from '@/lib/licenca'
import { NOMES_PAPEL, NOMES_TIPO_DISPOSITIVO, type Dispositivo, type TipoDispositivo } from '@/lib/tipos'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { FormAlterarPalavraPasse } from '@/modules/auth/FormAlterarPalavraPasse'
import { CORES_ESTADO_DISPOSITIVO, NOMES_ESTADO_DISPOSITIVO, formatarDataHora } from '@/modules/dispositivos/formatos'

const ICONES: Record<TipoDispositivo, typeof Monitor> = { pc: Monitor, telemovel: Smartphone, tablet: Tablet }

function MeusDispositivos() {
  const { sessao, dispositivo: actual, licenca, sair } = useAuth()
  const qc = useQueryClient()
  const userId = sessao?.user.id

  const { data, isLoading, error } = useQuery({
    queryKey: ['meus-dispositivos', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dispositivos')
        .select('id, user_id, instituicao_id, tipo, nome, estado, registado_em, ultimo_acesso')
        .eq('user_id', userId!)
        .order('registado_em', { ascending: false })
      if (error) throw error
      return data as Dispositivo[]
    },
  })

  const revogar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('dispositivos').update({ estado: 'revogado' }).eq('id', id)
      if (error) throw error
      return id
    },
    onSuccess: async (id) => {
      if (id === actual?.id) return sair()
      await qc.invalidateQueries({ queryKey: ['meus-dispositivos'] })
    },
  })

  const usados = (t: TipoDispositivo) => (data ?? []).filter((d) => d.tipo === t && d.estado !== 'revogado').length
  const limites: Record<TipoDispositivo, number> = {
    pc: licenca?.limite_pc ?? 1,
    telemovel: licenca?.limite_telemovel ?? 2,
    tablet: licenca?.limite_tablet ?? 1,
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Os meus dispositivos</CardTitle>
        <CardDescription>
          Vagas usadas:{' '}
          {(Object.keys(limites) as TipoDispositivo[])
            .map((t) => `${NOMES_TIPO_DISPOSITIVO[t]} ${usados(t)}/${limites[t]}`)
            .join(' · ')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <Alerta>Não foi possível carregar os dispositivos.</Alerta>}
        {revogar.error && <Alerta>Não foi possível revogar o dispositivo.</Alerta>}
        {isLoading
          ? Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
          : (data ?? []).map((d) => {
              const Icone = ICONES[d.tipo]
              const eActual = d.id === actual?.id
              return (
                <div key={d.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <Icone size={20} className="text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {d.nome} {eActual && <span className="text-xs text-primary">(este dispositivo)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {NOMES_TIPO_DISPOSITIVO[d.tipo]} · último acesso {formatarDataHora(d.ultimo_acesso)}
                    </p>
                  </div>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', CORES_ESTADO_DISPOSITIVO[d.estado])}>
                    {NOMES_ESTADO_DISPOSITIVO[d.estado]}
                  </span>
                  {d.estado !== 'revogado' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={revogar.isPending}
                      onClick={() => {
                        const msg = eActual
                          ? 'Revogar este dispositivo? A sessão será terminada e terá de o registar de novo (ocupa uma vaga).'
                          : `Revogar "${d.nome}"? A vaga fica livre.`
                        if (window.confirm(msg)) revogar.mutate(d.id)
                      }}
                    >
                      {revogar.isPending && revogar.variables === d.id && <Loader2 size={14} className="mr-1 animate-spin" />}
                      Revogar
                    </Button>
                  )}
                </div>
              )
            })}
      </CardContent>
    </Card>
  )
}

export default function ContaPage() {
  const { perfil, instituicao, sessao, licenca } = useAuth()
  const s = situacaoLicenca(licenca)

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">A minha conta</h1>
        <p className="text-sm text-muted-foreground">Dados de acesso, licença e dispositivos.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Perfil</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-muted-foreground text-xs">Nome</p>
            <p className="font-medium">{perfil?.nome}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Email</p>
            <p className="font-medium">{sessao?.user.email}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Perfil</p>
            <p className="font-medium">{perfil && NOMES_PAPEL[perfil.papel]}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Instituição</p>
            <p className="font-medium">{instituicao?.nome ?? '—'}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Licença</p>
            <p className="font-medium">
              {s.tipo === 'trial'
                ? `Teste gratuito até ${formatarDataHora(licenca?.trial_fim).split(' às')[0]} (${s.dias} dias)`
                : s.tipo === 'activa'
                  ? 'Activa'
                  : s.tipo === 'suspensa'
                    ? 'Suspensa'
                    : s.tipo === 'expirada'
                      ? 'Expirada'
                      : '—'}
            </p>
          </div>
        </CardContent>
      </Card>

      <MeusDispositivos />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Alterar palavra-passe</CardTitle>
        </CardHeader>
        <CardContent>
          <FormAlterarPalavraPasse />
        </CardContent>
      </Card>
    </div>
  )
}
