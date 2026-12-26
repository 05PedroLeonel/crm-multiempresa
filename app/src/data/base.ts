// O que é fixo e qualquer parte do sistema pode usar: quem é a empresa, os planos e a versão do banco.
// Este arquivo não importa nenhuma regra nem dado de exemplo. É isso que evita um módulo depender dele mesmo.
import type { Plano } from '../types'
import { UAI } from './edicao'
import planosJson from './planos.json'
import { PLANOS_UAI } from './planosUai'

export { dia } from '../lib/datas'

export const EMPRESA_PRINCIPAL = 'ln' // código interno da empresa dona do CRM, igual nas duas edições
export const NOME_EMPRESA = UAI ? 'uAIInvest' : 'LN'
export const VERSAO_BANCO = 13
export const PLANOS = (UAI ? PLANOS_UAI : planosJson.planos) as Plano[]
export const META = planosJson.meta
export const planoPorId = (id: string) => PLANOS.find((p) => p.id === id)

export function gerarCodigoConvite(nome: string) {
  const letras = nome.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X')
  const sufixo = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${letras}-${sufixo}`
}
