import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, CampoTextoLongo } from '@/components/formulario'
import { Alerta, Campo } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { useGrupo, useGuardarGrupo, type DadosGrupo } from './api'
import type { Grupo } from './tipos'

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))

const esquema = z.object({
  nome: z.string().trim().min(3, 'Indique o nome do grupo.').max(200),
  data_constituicao: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida.')
    .transform((v) => (v === '' ? null : v)),
  local_reuniao: opcional(200),
  periodicidade_reuniao: opcional(60),
  responsabilidade_solidaria: z.boolean(),
  observacoes: opcional(2000),
})
type Form = z.input<typeof esquema>

export default function GrupoFormPage() {
  const { id } = useParams()
  const { data, isLoading, error } = useGrupo(id)
  if (id && isLoading) return <Skeleton className="h-80 w-full" />
  if (id && error) return <Alerta>{error.message}</Alerta>
  if (id && !data) return <Alerta>Grupo não encontrado.</Alerta>
  return <Formulario grupo={data ?? null} />
}

function Formulario({ grupo }: { grupo: Grupo | null }) {
  const navigate = useNavigate()
  const { tem } = useAuth()
  const novo = !grupo
  const id = useMemo(() => grupo?.id ?? crypto.randomUUID(), [grupo])
  const guardar = useGuardarGrupo()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form, unknown, DadosGrupo>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nome: grupo?.nome ?? '',
      data_constituicao: grupo?.data_constituicao ?? '',
      local_reuniao: grupo?.local_reuniao ?? '',
      periodicidade_reuniao: grupo?.periodicidade_reuniao ?? '',
      responsabilidade_solidaria: grupo?.responsabilidade_solidaria ?? true,
      observacoes: grupo?.observacoes ?? '',
    },
  })
  const podeGuardar = novo ? tem('clientes.criar') : tem('clientes.editar')
  const voltar = novo ? '/app/grupos' : `/app/grupos/${grupo.id}`

  const submeter = handleSubmit(async (dados) => {
    try {
      const guardado = await guardar.mutateAsync({ id, dados, novo })
      navigate(`/app/grupos/${guardado}`, { replace: true })
    } catch {
      // erro mostrado via guardar.error
    }
  })

  return (
    <form onSubmit={submeter} noValidate className="max-w-3xl">
      <CabecalhoPagina
        titulo={novo ? 'Novo grupo solidário' : `Editar: ${grupo.nome}`}
        descricao={novo ? 'Depois de criar o grupo adicione os membros e carregue a acta e o termo de responsabilidade.' : undefined}
      >
        <Button variant="ghost" asChild>
          <Link to={voltar}>
            <ArrowLeft size={16} className="mr-2" />
            Voltar
          </Link>
        </Button>
      </CabecalhoPagina>

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
          <Campo id="nome" label="Nome do grupo *" erro={errors.nome?.message} className="sm:col-span-2" {...register('nome')} />
          <Campo
            id="data_constituicao"
            type="date"
            label="Data de constituição"
            erro={errors.data_constituicao?.message}
            {...register('data_constituicao')}
          />
          <Campo
            id="periodicidade_reuniao"
            label="Periodicidade das reuniões"
            placeholder="Semanal, quinzenal…"
            erro={errors.periodicidade_reuniao?.message}
            {...register('periodicidade_reuniao')}
          />
          <Campo
            id="local_reuniao"
            label="Local de reunião"
            erro={errors.local_reuniao?.message}
            className="sm:col-span-2"
            {...register('local_reuniao')}
          />
          <label className="sm:col-span-2 flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input type="checkbox" className="mt-1" {...register('responsabilidade_solidaria')} />
            <span>
              <span className="font-medium">Responsabilidade solidária</span>
              <span className="block text-muted-foreground">
                O atraso de um membro afecta todo o grupo na cobrança. {/* TODO(confirmar) minuta do termo com jurista */}
              </span>
            </span>
          </label>
          <CampoTextoLongo id="observacoes" label="Observações" className="sm:col-span-2" {...register('observacoes')} />
        </CardContent>
      </Card>

      {guardar.error && (
        <div className="mt-4">
          <Alerta>{guardar.error.message}</Alerta>
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate(voltar)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting || !podeGuardar}>
          {isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
          {novo ? 'Criar grupo' : 'Guardar alterações'}
        </Button>
      </div>
    </form>
  )
}
