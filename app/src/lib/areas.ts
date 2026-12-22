// Filas: qual equipe recebe o quê e em qual aplicativo a fila dela aparece.
// Tudo isso é configurado em Painel de Acessos → Equipes → Fila e envio.
import type { Banco, Chamado, Equipe } from '../types'
import type { AppId } from './acessos'

export const EQUIPE_N1 = 'eq-atendimento' // onde cai o chamado que o cliente abre no portal
export const EQUIPE_N2 = 'eq-n2' // para onde o N1 escala
export const ASSUNTO_ACESSO = 'Acesso a sistema' // a equipe que tem este assunto na fila é quem entrega acesso

export const equipePorId = (b: Banco, id?: string): Equipe | undefined => b.equipes.find((e) => e.id === id)
export const nomeEquipe = (b: Banco, id?: string) => equipePorId(b, id)?.nome ?? 'Sem fila'
export const appDaFila = (b: Banco, equipeId?: string): AppId | undefined => equipePorId(b, equipeId)?.fila?.app
export const equipeDeAcesso = (b: Banco): Equipe | undefined => b.equipes.find((e) => e.fila?.assuntos.includes(ASSUNTO_ACESSO))

export const CATEGORIAS_EXTERNAS = ['Acesso ao portal', 'Agente com erro', 'Cobrança', 'Dúvida', 'Novo agente', 'Integração', 'Outro']
export function assuntosDe(b: Banco, c: Pick<Chamado, 'origem' | 'equipeId'>): string[] {
  if (c.origem === 'externo') return CATEGORIAS_EXTERNAS
  const lista = equipePorId(b, c.equipeId)?.fila?.assuntos ?? []
  return lista.length ? lista : ['Outro']
}

export const NOME_ATENDE = { clientes: 'Clientes', interno: 'Colegas da LN', ambos: 'Clientes e colegas' } as const

// Numeração única para chamados (CH), ocorrências internas (OC) e problemas (PB)
export function proximoNumero(b: Banco, prefixo: 'CH' | 'OC' | 'PB'): string {
  const maior = [...b.chamados, ...b.problemas].reduce((m, x) => Math.max(m, Number(x.numero.slice(3)) || 0), 0)
  return `${prefixo}-${String(maior + 1).padStart(4, '0')}`
}

// Abre um chamado ou um problema por cima de qualquer tela (painel, busca, sino), sem trocar de aplicativo
export const EVENTO_CHAMADO = 'crm-abrir-chamado'
export const EVENTO_PROBLEMA = 'crm-abrir-problema'
export function abrirChamado(id: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_CHAMADO, { detail: id }))
}
export function abrirProblema(id: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_PROBLEMA, { detail: id }))
}
