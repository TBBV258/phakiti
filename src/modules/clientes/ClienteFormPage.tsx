import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, CampoSelect, CampoTextoLongo } from '@/components/formulario'
import { Alerta, Campo } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { useCliente, useGuardarCliente } from './api'
import {
  NOMES_ESTADO_CIVIL,
  NOMES_ESTADO_CLIENTE,
  NOMES_GENERO,
  NOMES_RISCO,
  PROVINCIAS,
  type Cliente,
} from './tipos'
import {
  dinheiroParaForm,
  esquemaCliente,
  formatarTelefone,
  formVazio,
  type DadosCliente,
  type FormCliente,
} from './validacao'

function paraForm(c: Cliente): FormCliente {
  const tel = (t: string | null) => (t ? formatarTelefone(t).replace(/^\+258 /, '') : '')
  return {
    nome: c.nome,
    genero: c.genero ?? '',
    data_nascimento: c.data_nascimento ?? '',
    estado_civil: c.estado_civil ?? '',
    bi_numero: c.bi_numero,
    bi_validade: c.bi_validade ?? '',
    nuit: c.nuit ?? '',
    telefone: tel(c.telefone),
    telefone_alternativo: tel(c.telefone_alternativo),
    email: c.email ?? '',
    provincia: c.provincia ?? '',
    distrito: c.distrito ?? '',
    bairro: c.bairro ?? '',
    morada: c.morada ?? '',
    actividade: c.actividade ?? '',
    local_trabalho: c.local_trabalho ?? '',
    rendimento_declarado: dinheiroParaForm(c.rendimento_declarado),
    risco_cliente: c.risco_cliente,
    estado: c.estado,
    observacoes: c.observacoes ?? '',
  }
}

export default function ClienteFormPage() {
  const { id } = useParams()
  const novo = !id
  const { data: cliente, isLoading, error } = useCliente(id)

  if (!novo && isLoading) return <Skeleton className="h-96 w-full" />
  if (!novo && error) return <Alerta>{error.message}</Alerta>
  if (!novo && !cliente) return <Alerta>Cliente não encontrado.</Alerta>

  return <Formulario cliente={cliente ?? null} />
}

function Formulario({ cliente }: { cliente: Cliente | null }) {
  const navigate = useNavigate()
  const { tem } = useAuth()
  const novo = !cliente
  // uuid gerado no cliente (offline/idempotência: reenviar não duplica)
  const id = useMemo(() => cliente?.id ?? crypto.randomUUID(), [cliente])
  const guardar = useGuardarCliente()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormCliente, unknown, DadosCliente>({
    resolver: zodResolver(esquemaCliente),
    defaultValues: cliente ? paraForm(cliente) : formVazio,
  })

  const podeGuardar = novo ? tem('clientes.criar') : tem('clientes.editar')

  const submeter = handleSubmit(async (dados) => {
    try {
      const guardado = await guardar.mutateAsync({ id, dados, novo })
      if (guardado.offline) {
        // ainda não existe no servidor: volta à lista, onde o aviso de sincronização aparece
        navigate('/app/clientes', {
          replace: true,
          state: { aviso: `Sem ligação: ${novo ? 'o cliente' : 'a alteração'} ficou guardad${novo ? 'o' : 'a'} neste dispositivo e é enviad${novo ? 'o' : 'a'} quando houver ligação.` },
        })
        return
      }
      navigate(`/app/clientes/${guardado.id}`, { replace: true })
    } catch {
      // a mensagem aparece via guardar.error
    }
  })

  const voltar = novo ? '/app/clientes' : `/app/clientes/${cliente.id}`

  return (
    <form onSubmit={submeter} noValidate className="max-w-4xl">
      <CabecalhoPagina
        titulo={novo ? 'Novo cliente' : `Editar: ${cliente.nome}`}
        descricao="Campos com * são obrigatórios. BI e NUIT não podem repetir-se na instituição."
      >
      </CabecalhoPagina>

      {!podeGuardar && <Alerta tipo="info">O seu perfil só permite consultar clientes.</Alerta>}

      <div className="space-y-5 mt-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Identificação</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Campo id="nome" label="Nome completo *" erro={errors.nome?.message} className="sm:col-span-2" {...register('nome')} />
            <Campo
              id="bi_numero"
              label="N.º do BI *"
              placeholder="110100123456A"
              autoCapitalize="characters"
              erro={errors.bi_numero?.message}
              {...register('bi_numero')}
            />
            <Campo id="bi_validade" type="date" label="Validade do BI" erro={errors.bi_validade?.message} {...register('bi_validade')} />
            <Campo
              id="nuit"
              label="NUIT"
              inputMode="numeric"
              placeholder="9 dígitos"
              erro={errors.nuit?.message}
              {...register('nuit')}
            />
            <Campo
              id="data_nascimento"
              type="date"
              label="Data de nascimento"
              erro={errors.data_nascimento?.message}
              {...register('data_nascimento')}
            />
            <CampoSelect id="genero" label="Género" opcoes={NOMES_GENERO} vazio="—" {...register('genero')} />
            <CampoSelect id="estado_civil" label="Estado civil" opcoes={NOMES_ESTADO_CIVIL} vazio="—" {...register('estado_civil')} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contactos e residência</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="telefone"
              type="tel"
              label="Telefone *"
              placeholder="84 123 4567"
              erro={errors.telefone?.message}
              {...register('telefone')}
            />
            <Campo
              id="telefone_alternativo"
              type="tel"
              label="Telefone alternativo"
              placeholder="82 123 4567"
              erro={errors.telefone_alternativo?.message}
              {...register('telefone_alternativo')}
            />
            <Campo id="email" type="email" label="Email" erro={errors.email?.message} className="sm:col-span-2" {...register('email')} />
            <CampoSelect
              id="provincia"
              label="Província"
              opcoes={PROVINCIAS.map((p) => [p, p] as [string, string])}
              vazio="—"
              {...register('provincia')}
            />
            <Campo id="distrito" label="Distrito / cidade" erro={errors.distrito?.message} {...register('distrito')} />
            <Campo id="bairro" label="Bairro" erro={errors.bairro?.message} {...register('bairro')} />
            <Campo id="morada" label="Morada (rua, quarteirão, casa)" erro={errors.morada?.message} {...register('morada')} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Actividade e risco</CardTitle>
            <CardDescription>O risco é a avaliação inicial do oficial; a classificação de crédito chega na Fase 5.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Campo id="actividade" label="Actividade / profissão" erro={errors.actividade?.message} {...register('actividade')} />
            <Campo id="local_trabalho" label="Local de trabalho / negócio" erro={errors.local_trabalho?.message} {...register('local_trabalho')} />
            <Campo
              id="rendimento_declarado"
              label="Rendimento mensal declarado (MT)"
              inputMode="decimal"
              placeholder="15 000,00"
              erro={errors.rendimento_declarado?.message}
              {...register('rendimento_declarado')}
            />
            <CampoSelect id="risco_cliente" label="Risco inicial" opcoes={NOMES_RISCO} {...register('risco_cliente')} />
            {!novo && <CampoSelect id="estado" label="Estado" opcoes={NOMES_ESTADO_CLIENTE} {...register('estado')} />}
            <CampoTextoLongo id="observacoes" label="Observações" className="sm:col-span-2" {...register('observacoes')} />
          </CardContent>
        </Card>

        {guardar.error && <Alerta>{guardar.error.message}</Alerta>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(voltar)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting || !podeGuardar}>
            {isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
            {novo ? 'Registar cliente' : 'Guardar alterações'}
          </Button>
        </div>
      </div>
    </form>
  )
}
