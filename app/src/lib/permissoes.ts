import type { Papel, PapelCliente, PapelInterno } from '../types'

// Tudo que alguém pode fazer no CRM. A tela pergunta "pode(papel, acao)".
// No sistema real, as mesmas regras ficam no banco (Row Level Security), não só na tela.
export type Acao =
  | 'ver_painel_geral'
  | 'gerir_contas'
  | 'ver_custos'
  | 'ver_catalogo'
  | 'gerir_contratos'
  | 'ver_contratos'
  | 'gerir_agentes'
  | 'ver_agentes'
  | 'ver_consumo'
  | 'gerir_chamados'
  | 'abrir_chamado'
  | 'gerir_equipe'
  | 'ver_auditoria'
  | 'usar_crm'
  | 'editar_crm'
  | 'gerir_membros'
  | 'contratar'

export const PAPEIS_INTERNOS: PapelInterno[] = ['dono', 'comercial', 'tecnico', 'financeiro', 'suporte']
export const PAPEIS_CLIENTE: PapelCliente[] = ['admin_cliente', 'gestor', 'operador', 'leitura']

export const NOME_PAPEL: Record<Papel, string> = {
  dono: 'Dono',
  comercial: 'Comercial',
  tecnico: 'Técnico',
  financeiro: 'Financeiro',
  suporte: 'Suporte',
  admin_cliente: 'Admin do cliente',
  gestor: 'Gestor',
  operador: 'Operador',
  leitura: 'Só leitura',
}

export const NOME_ACAO: Record<Acao, string> = {
  ver_painel_geral: 'Ver painel geral (todas as contas)',
  gerir_contas: 'Criar e editar contas de clientes',
  ver_custos: 'Ver custo e margem',
  ver_catalogo: 'Ver catálogo de planos',
  gerir_contratos: 'Criar e assinar contratos',
  ver_contratos: 'Ver contratos',
  gerir_agentes: 'Ativar, pausar e configurar agentes',
  ver_agentes: 'Ver agentes',
  ver_consumo: 'Ver consumo',
  gerir_chamados: 'Andar com chamados (triagem → entrega)',
  abrir_chamado: 'Abrir chamado',
  gerir_equipe: 'Gerir equipe interna',
  ver_auditoria: 'Ver registro de auditoria',
  usar_crm: 'Ver contatos e vendas',
  editar_crm: 'Cadastrar contatos e vendas',
  gerir_membros: 'Convidar e remover membros da conta',
  contratar: 'Contratar planos e agentes',
}

const MATRIZ: Record<Papel, Acao[]> = {
  dono: [
    'ver_painel_geral', 'gerir_contas', 'ver_custos', 'ver_catalogo', 'gerir_contratos', 'ver_contratos',
    'gerir_agentes', 'ver_agentes', 'ver_consumo', 'gerir_chamados', 'abrir_chamado', 'gerir_equipe',
    'ver_auditoria', 'usar_crm',
  ],
  comercial: [
    'ver_painel_geral', 'gerir_contas', 'ver_catalogo', 'gerir_contratos', 'ver_contratos', 'ver_agentes',
    'gerir_chamados', 'abrir_chamado',
  ],
  tecnico: ['ver_catalogo', 'ver_contratos', 'gerir_agentes', 'ver_agentes', 'ver_consumo', 'gerir_chamados'],
  financeiro: [
    'ver_painel_geral', 'ver_custos', 'ver_catalogo', 'ver_contratos', 'ver_agentes', 'ver_consumo',
    'ver_auditoria',
  ],
  suporte: ['ver_agentes', 'gerir_chamados', 'abrir_chamado', 'ver_contratos'],
  admin_cliente: [
    'ver_catalogo', 'ver_contratos', 'ver_agentes', 'ver_consumo', 'abrir_chamado', 'ver_auditoria',
    'usar_crm', 'editar_crm', 'gerir_membros', 'contratar',
  ],
  gestor: ['ver_catalogo', 'ver_agentes', 'ver_consumo', 'abrir_chamado', 'usar_crm', 'editar_crm'],
  operador: ['ver_agentes', 'usar_crm', 'editar_crm'],
  leitura: ['ver_agentes', 'usar_crm'],
}

export function pode(papel: Papel, acao: Acao): boolean {
  return MATRIZ[papel].includes(acao)
}

export function ehInterno(papel: Papel): papel is PapelInterno {
  return (PAPEIS_INTERNOS as Papel[]).includes(papel)
}

export const TODAS_ACOES = Object.keys(NOME_ACAO) as Acao[]
