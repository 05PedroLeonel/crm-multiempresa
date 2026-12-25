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
  | 'ver_conversas'
  | 'atender_conversas'
  | 'ver_agenda'
  | 'usar_agenda'
  | 'configurar_agenda'
  | 'pausar_agente'
  | 'homologar'
  | 'ver_resultados'
  | 'privacidade'
  | 'ver_caixa'

export const PAPEIS_CLIENTE: PapelCliente[] = ['admin_cliente', 'gestor', 'operador', 'leitura']

export const NOME_PAPEL: Record<PapelCliente, string> = {
  admin_cliente: 'Administrador da empresa',
  gestor: 'Gestor',
  operador: 'Operador',
  leitura: 'Só leitura',
}

export const DESCRICAO_PAPEL: Record<PapelCliente, string> = {
  admin_cliente: 'Faz tudo na conta: membros, contratos, faturas, agentes, aprovação e dados pessoais',
  gestor: 'Atende conversas, cuida da agenda, vê resultados e consumo, pausa o agente e abre chamados',
  operador: 'Atende conversas, marca horários e usa o CRM no dia a dia',
  leitura: 'Só consulta',
}

const LEITURA: AcaoPortal[] = ['ver_agentes', 'usar_crm', 'ver_conversas', 'ver_agenda']
const OPERADOR: AcaoPortal[] = [...LEITURA, 'editar_crm', 'atender_conversas', 'usar_agenda']
const GESTOR: AcaoPortal[] = [...OPERADOR, 'ver_consumo', 'abrir_chamado', 'configurar_agenda', 'pausar_agente', 'ver_resultados', 'ver_caixa']
const MATRIZ: Record<PapelCliente, AcaoPortal[]> = {
  admin_cliente: [...GESTOR, 'contratar', 'gerir_membros', 'ver_contratos', 'ver_auditoria', 'homologar', 'privacidade'],
  gestor: GESTOR,
  operador: OPERADOR,
  leitura: LEITURA,
}

export function podePortal(papel: PapelCliente | undefined, acao: AcaoPortal) {
  return !!papel && MATRIZ[papel].includes(acao)
}
