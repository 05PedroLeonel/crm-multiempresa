// Quem atende cada tipo de ocorrência interna (pedido de uma área para outra)
// e em qual aplicativo a fila de cada equipe aparece.
import type { AppId } from './acessos'

export interface AreaOcorrencia { equipeId: string; nome: string; para: string; ajuda: string; categorias: string[] }

export const AREAS_OCORRENCIA: AreaOcorrencia[] = [
  { equipeId: 'eq-central', nome: 'Central interna', para: 'a Central interna', ajuda: 'Acesso a sistema, equipamento, dúvida sobre o CRM', categorias: ['Acesso a sistema', 'Equipamento', 'Dúvida sobre o CRM', 'Outro'] },
  { equipeId: 'eq-comercial', nome: 'Vendas', para: 'Vendas', ajuda: 'Cliente quer proposta, desconto ou trocar de plano', categorias: ['Pedido de proposta', 'Desconto', 'Dúvida de cliente', 'Outro'] },
  { equipeId: 'eq-marketing', nome: 'Marketing', para: 'o Marketing', ajuda: 'Divulgar um projeto, fazer uma arte ou um texto', categorias: ['Divulgar projeto', 'Arte ou texto', 'Postagem', 'Outro'] },
  { equipeId: 'eq-juridico', nome: 'Jurídico', para: 'o Jurídico', ajuda: 'Revisar contrato, dúvida de LGPD, assinatura', categorias: ['Revisar contrato', 'Dúvida de LGPD', 'Assinatura', 'Outro'] },
  { equipeId: 'eq-financeiro', nome: 'Financeiro', para: 'o Financeiro', ajuda: 'Nota fiscal, reembolso, cobrança de cliente', categorias: ['Nota fiscal', 'Reembolso', 'Cobrança de cliente', 'Outro'] },
  { equipeId: 'eq-ia', nome: 'Operação de IA', para: 'a Operação de IA', ajuda: 'Ajuste em agente ou automação nova', categorias: ['Ajuste em agente', 'Nova automação', 'Outro'] },
]

export const categoriasInternas = (equipeId?: string) => AREAS_OCORRENCIA.find((a) => a.equipeId === equipeId)?.categorias ?? [...new Set(AREAS_OCORRENCIA.flatMap((a) => a.categorias))]

export const APP_DA_EQUIPE: Record<string, AppId> = {
  'eq-comercial': 'vendas', 'eq-marketing': 'marketing', 'eq-atendimento': 'atendimento', 'eq-central': 'atendimento',
  'eq-n2': 'ia', 'eq-ia': 'ia', 'eq-juridico': 'contratos', 'eq-financeiro': 'financeiro',
}

// Abre um chamado por cima de qualquer tela (painel, busca, sino), sem trocar de aplicativo
export const EVENTO_CHAMADO = 'crm-abrir-chamado'
export function abrirChamado(id: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_CHAMADO, { detail: id }))
}
