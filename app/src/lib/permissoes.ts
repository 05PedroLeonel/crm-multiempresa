import type { PapelCliente } from '../types'

// Perfis do Portal do Cliente. Dentro do portal tudo já é preso à conta do cliente;
// o perfil só decide o que a pessoa pode fazer lá dentro.
export type AcaoPortal =
  | 'ver_agentes'
  | 'ver_consumo'
  | 'usar_crm'
  | 'editar_crm'
  | 'abrir_chamado'
  | 'contratar'
  | 'gerir_membros'
  | 'ver_contratos'
  | 'ver_auditoria'

export const PAPEIS_CLIENTE: PapelCliente[] = ['admin_cliente', 'gestor', 'operador', 'leitura']

export const NOME_PAPEL: Record<PapelCliente, string> = {
  admin_cliente: 'Administrador da empresa',
  gestor: 'Gestor',
  operador: 'Operador',
  leitura: 'Só leitura',
}

export const DESCRICAO_PAPEL: Record<PapelCliente, string> = {
  admin_cliente: 'Faz tudo na conta: membros, contratos, agentes e CRM',
  gestor: 'Usa o CRM, vê consumo e abre chamados',
  operador: 'Usa o CRM no dia a dia',
  leitura: 'Só consulta',
}

const MATRIZ: Record<PapelCliente, AcaoPortal[]> = {
  admin_cliente: ['ver_agentes', 'ver_consumo', 'usar_crm', 'editar_crm', 'abrir_chamado', 'contratar', 'gerir_membros', 'ver_contratos', 'ver_auditoria'],
  gestor: ['ver_agentes', 'ver_consumo', 'usar_crm', 'editar_crm', 'abrir_chamado'],
  operador: ['ver_agentes', 'usar_crm', 'editar_crm'],
  leitura: ['ver_agentes', 'usar_crm'],
}

export function podePortal(papel: PapelCliente | undefined, acao: AcaoPortal) {
  return !!papel && MATRIZ[papel].includes(acao)
}
