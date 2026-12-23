// Ficheiros no bucket privado "documentos" do Supabase Storage.
// Caminho: <instituicao_id>/<clientes|grupos>/<id>/<uuid>.<ext>
import { supabase } from '@/lib/supabase'

export const BUCKET_DOCUMENTOS = 'documentos'
export const TAMANHO_MAXIMO = 10 * 1024 * 1024 // 10 MB (igual ao limite do bucket)
export const TIPOS_ACEITES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const ACCEPT_INPUT = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp'

export type PastaDocumentos = 'clientes' | 'grupos' | 'garantias' | 'pagamentos' | 'licencas'

export function validarFicheiro(f: File): string | null {
  if (!TIPOS_ACEITES.includes(f.type)) return 'Formato não aceite. Use PDF, JPG, PNG ou WEBP.'
  if (f.size > TAMANHO_MAXIMO) return 'O ficheiro excede 10 MB.'
  if (f.size === 0) return 'O ficheiro está vazio.'
  return null
}

function extensao(f: File): string {
  const daNome = f.name.split('.').pop()?.toLowerCase()
  if (daNome && /^[a-z0-9]{2,5}$/.test(daNome)) return daNome
  return f.type === 'application/pdf' ? 'pdf' : f.type.split('/')[1] ?? 'bin'
}

/** Carrega o ficheiro e devolve o caminho no bucket */
export async function carregarFicheiro(
  instituicaoId: string,
  pasta: PastaDocumentos,
  entidadeId: string,
  ficheiro: File,
): Promise<string> {
  const erroFicheiro = validarFicheiro(ficheiro)
  if (erroFicheiro) throw new Error(erroFicheiro)
  const caminho = `${instituicaoId}/${pasta}/${entidadeId}/${crypto.randomUUID()}.${extensao(ficheiro)}`
  const { error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .upload(caminho, ficheiro, { contentType: ficheiro.type, upsert: false })
  if (error) throw new Error(`Falha ao carregar o ficheiro: ${error.message}`)
  return caminho
}

export async function apagarFicheiro(caminho: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET_DOCUMENTOS).remove([caminho])
  if (error) throw new Error(`Falha ao apagar o ficheiro: ${error.message}`)
}

/**
 * Limpeza sem falhar: usada para remover ficheiros órfãos depois de um erro ou
 * depois de a linha na base já ter sido apagada. Não esconde o erro original.
 */
export async function limparFicheiro(caminho: string): Promise<void> {
  try {
    await apagarFicheiro(caminho)
  } catch (e) {
    console.warn('Não foi possível remover o ficheiro do armazenamento:', caminho, e)
  }
}

/** URL assinada de curta duração (2 minutos) para ver/descarregar */
export async function abrirFicheiro(caminho: string): Promise<void> {
  // abre a janela antes do await para não ser bloqueada pelo navegador
  const janela = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET_DOCUMENTOS).createSignedUrl(caminho, 120)
  if (error || !data) {
    janela?.close()
    throw new Error('Não foi possível abrir o documento.')
  }
  if (janela) janela.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}
