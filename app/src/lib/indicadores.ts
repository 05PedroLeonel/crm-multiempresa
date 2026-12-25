// Os números que dizem se a empresa vai bem: negócio, agentes e equipe.
// Tudo calculado do que já está no CRM. Quando falta dado, mostra "—" em vez de chutar.
import type { Banco } from '../types'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { escondida } from '../data/edicao'
import { margemDaConta } from './cobranca'
import { sla } from './chamados'
import { dia, diasAte } from './datas'
import { numero, reais } from './formato'
import { caminho, leadsNoPeriodo, medir, noPeriodo } from './marketing'
import { atrasada, somaUso } from './operacao'

export interface IndicadorCalc { nome: string; valor: string; detalhe: string; tom?: 'bom' | 'ruim' }
const media = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null)
const casas = (v: number, n = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: n })

export function indicadores(b: Banco): { grupo: string; itens: IndicadorCalc[] }[] {
  const implanta = !escondida('implantacoes')
  const desde = dia(30)
  const contas = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  const margens = contas.map((c) => ({ c, m: margemDaConta(b, c, desde) })).filter((x) => x.m.receita > 0)
  const receita = margens.reduce((s, x) => s + x.m.receita, 0), margem = margens.reduce((s, x) => s + x.m.margem, 0)
  const negativas = margens.filter((x) => x.m.margem < 0).length
  // Saiu: tinha anexo e hoje não tem nenhum assinado
  const anexos = (id: string, st: string) => b.contratos.some((c) => c.contaId === id && c.tipo === 'anexo' && c.status === st)
  const saiu = contas.filter((c) => anexos(c.id, 'encerrado') && !anexos(c.id, 'assinado')).length, ficou = contas.filter((c) => anexos(c.id, 'assinado')).length
  const anuncios = medir(noPeriodo(b, 30), b.config.marketing.impostoMeta).total
  const vendasAnuncio = caminho(b, leadsNoPeriodo(b, 30)).vendas
  const noAr = media(b.implantacoes.filter((i) => i.publicadaEm).map((i) => (diasAte(i.publicadaEm) ?? 0) - (diasAte(i.criadaEm) ?? 0)))
  const uso = somaUso(b, (c) => c.data >= desde)
  const notas = b.conversas.flatMap((c) => (c.nota ? [c.nota] : []))
  const nota = media(notas)
  const resolvidos = b.chamados.filter((c) => c.status === 'entregue')
  const noPrazo = resolvidos.filter((c) => sla(c, b.config).solucao === 'cumprido').length
  const andando = b.implantacoes.filter((i) => i.etapa !== 'publicado'), atrasadas = andando.filter(atrasada).length
  const voltas = b.versoes.filter((v) => v.motivo.startsWith('Volta para')).length, ajustes = b.implantacoes.filter((i) => i.homologacao?.situacao === 'ajustes').length
  return [
    { grupo: 'Negócio', itens: [
      { nome: 'Receita por mês', valor: reais(receita), detalhe: `${margens.length} clientes pagam` },
      { nome: 'Margem dos clientes', valor: receita ? `${Math.round((margem / receita) * 100)}%` : '—', detalhe: `${reais(margem)} antes dos custos fixos${negativas ? `, ${negativas} no prejuízo` : ''}`, tom: margem < 0 ? 'ruim' : 'bom' },
      { nome: 'Cancelamento', valor: ficou + saiu ? `${Math.round((saiu / (ficou + saiu)) * 100)}%` : '—', detalhe: `${saiu} de ${ficou + saiu} saíram`, tom: saiu ? 'ruim' : 'bom' },
      { nome: 'Custo para conquistar cliente', valor: vendasAnuncio ? reais(anuncios / vendasAnuncio) : '—', detalhe: `anúncios em 30 dias ÷ ${numero(vendasAnuncio)} ${vendasAnuncio === 1 ? 'venda' : 'vendas'} deles` },
      ...(implanta ? [{ nome: 'Da venda até o agente no ar', valor: noAr === null ? '—' : `${casas(noAr, 0)} dias`, detalhe: 'média das implantações terminadas' }] : []),
    ] },
    { grupo: 'Agentes', itens: [
      { nome: 'Resolvido sem pessoa', valor: uso.conversas ? `${Math.round(uso.pctResolvidas)}%` : '—', detalhe: `${numero(uso.resolvidas)} de ${numero(uso.conversas)} conversas` },
      { nome: 'Passaram para pessoa', valor: numero(uso.transferidas), detalhe: 'em 30 dias' },
      { nome: 'Erros', valor: numero(uso.erros), detalhe: `em ${numero(uso.respostas)} respostas`, tom: uso.respostas && uso.erros / uso.respostas > 0.01 ? 'ruim' : 'bom' },
      { nome: 'Nota das pessoas', valor: nota === null ? '—' : casas(nota), detalhe: `${notas.length} avaliações, de 1 a 5` },
      { nome: 'Tempo de resposta', valor: uso.respostas ? `${casas(uso.tempoMedio)} s` : '—', detalhe: 'média' },
      { nome: 'Custo por conversa resolvida', valor: uso.resolvidas ? reais(uso.custoPorResolvida) : '—', detalhe: 'IA e WhatsApp' },
    ] },
    { grupo: 'Equipe', itens: [
      { nome: 'Chamados no prazo', valor: resolvidos.length ? `${Math.round((noPrazo / resolvidos.length) * 100)}%` : '—', detalhe: `${noPrazo} de ${resolvidos.length}` },
      ...(implanta ? [
        { nome: 'Implantações atrasadas', valor: String(atrasadas), detalhe: `de ${andando.length} em andamento`, tom: atrasadas ? 'ruim' as const : 'bom' as const },
        { nome: 'Retrabalho', valor: String(voltas + ajustes), detalhe: 'versões que voltaram e ajustes pedidos pelo cliente', tom: voltas + ajustes ? undefined : 'bom' as const },
      ] : []),
    ] },
  ]
}
