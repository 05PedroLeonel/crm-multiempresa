// Mostrar um agente para quem ainda não comprou: a pessoa cola o que sabe da empresa e conversa na hora.
// Tudo existe só na memória, numa empresa de mentira. Serve para a tela (simulador) e para o servidor (IA de verdade).
import type { Banco, ItemBase, ModeloAgente } from '../types'
import { criarDoModelo } from '../lib/operacao'
import { agendaDeExemplo } from './operacao'

const CONTA = 'demonstracao'
export const BASE_EXEMPLO = `Horário: segunda a sexta, das 8h às 18h. Sábado, das 9h às 13h.
Endereço: Rua das Flores, 100, Centro.
Preço: a consulta custa R$ 200,00.
Pagamento: Pix, cartão e dinheiro.`

/** "Assunto: resposta", um por linha. Linha solta continua o assunto de cima. */
export function lerBase(texto: string): ItemBase[] {
  const itens: ItemBase[] = []
  for (const linha of texto.slice(0, 6000).split('\n').map((x) => x.trim()).filter(Boolean)) {
    const m = linha.match(/^([^:]{2,40}):\s*(.+)$/)
    if (m) itens.push({ id: `b${itens.length + 1}`, titulo: m[1], texto: m[2] })
    else if (itens.length) itens[itens.length - 1].texto += ` ${linha}`
    else itens.push({ id: 'b1', titulo: 'Sobre a empresa', texto: linha })
  }
  return itens.slice(0, 40)
}

export function prepararDemonstracao(b: Banco, m: ModeloAgente, d: { empresa: string; base: string }) {
  const nome = d.empresa.trim().slice(0, 60) || 'Empresa de exemplo'
  const com: Banco = { ...b, contas: [...b.contas, { id: CONTA, nome, tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-01-01', codigoConvite: '' }] }
  const { agente, versao } = criarDoModelo(com, { contaId: CONTA, contratoId: '', planoId: m.planoId, modeloId: m.id, autor: '' })
  const a = { ...agente, id: `modelo-${m.id}`, status: 'teste' as const }
  return { agente: a, versao: { ...versao, id: `modelo-${m.id}`, agenteId: a.id, base: lerBase(d.base) }, banco: m.ferramentas.includes('consultar_agenda') ? { ...com, agendas: [...com.agendas, agendaDeExemplo(CONTA, a.id)] } : com }
}
