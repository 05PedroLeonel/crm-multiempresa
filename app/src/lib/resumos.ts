// =====================================================================
// Resumo de cada área para a tela inicial: uma frase, os números que
// importam, dois gráficos e o que pede atenção.
// O "leitor" diz o que a pessoa pode ver. No geral da empresa ele soma tudo,
// mas só mostra nome de cliente se a pessoa também puder ler aquela tabela.
// Cobranças e atividades ficam de fora do Início de propósito.
// =====================================================================
import type { Banco } from '../types'
import type { AcessoCampo, AppId, CampoId, Privilegio, TabelaId } from './acessos'
import type { Ponto } from '../components/graficos'
import { EMPRESA_PRINCIPAL, NOME_EMPRESA } from '../data/base'
import { escondida } from '../data/edicao'
import { usoProprio } from './cobranca'
import { dia, diasAte } from './datas'
import { ETAPAS_OPORTUNIDADE, NOME_STATUS_CHAMADO, custoConta, numero, plural, reais, receitaConta, somaConsumo } from './formato'
import { analisar, caminho, leadsNoPeriodo, medir, noPeriodo, verbaDoMes } from './marketing'
import { chaveData } from './exibicoes'
import { emAberto, passouDoPrazo, sla } from './chamados'
import { atrasada, franquiaDe, gastoDe, somaUso } from './operacao'
import { riscoDe } from './risco'
import { appDaFila, equipeDeAcesso } from './areas'

export interface Leitor {
  ve: (t: TabelaId) => boolean
  lista: <T extends { id: string }>(t: TabelaId, l: T[]) => T[]
  campo: (c: CampoId) => AcessoCampo
  nomes: (t: TabelaId) => boolean // pode citar cliente, pessoa ou empresa pelo nome
}

export const AREAS: AppArea[] = ['marketing', 'vendas', 'contratos', 'ia', 'atendimento', 'financeiro', 'acessos'] // na ordem em que o cliente passa pela empresa
/** Lê tudo: só para conta do sistema, nunca direto na tela de alguém. */
export const LEITOR_TOTAL: Leitor = { ve: () => true, lista: (_t, l) => l, campo: () => 3, nomes: () => true }
export interface NumeroResumo { rotulo: string; valor: string; detalhe?: string; tom?: 'bom' | 'ruim' }
/** As áreas do dia a dia. A Gestão olha para elas, então não tem resumo próprio. */
export type AppArea = Exclude<AppId, 'gestao'>
export interface AtencaoResumo { id: string; app: AppArea; texto: string; detalhe: string; tom: 'vermelho' | 'ambar'; ir: string; decisao?: [TabelaId, Privilegio] } // decisao = quem tem este acesso resolve
export interface GraficoResumo { titulo: string; tipo: 'barras' | 'colunas' | 'linha'; dados: Ponto[]; moeda?: boolean }
export interface ResumoArea {
  app: AppArea
  frase: string
  numeros: NumeroResumo[]
  graficos: GraficoResumo[]
  atencao: AtencaoResumo[]
  situacao: 'bom' | 'atencao' | 'ruim'
}

export const DA_AREA: Record<AppArea, string> = { vendas: 'de Vendas', marketing: 'do Marketing', atendimento: 'do Atendimento', contratos: 'de Contratos', financeiro: 'do Financeiro', ia: 'da Operação de IA', acessos: 'de Acessos' }
export const NOME_AREA: Record<AppArea, string> = { vendas: 'Vendas', marketing: 'Marketing', atendimento: 'Atendimento', contratos: 'Contratos', financeiro: 'Financeiro', ia: 'Operação de IA', acessos: 'Acessos' }

const pl = plural
const soma = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0)
const RESTRITO = 'Restrito'

function contar<T>(lista: T[], chave: (x: T) => string | undefined, nome: (k: string) => string): Ponto[] {
  const m = new Map<string, number>()
  for (const x of lista) { const k = chave(x) ?? '~'; m.set(k, (m.get(k) ?? 0) + 1) }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ chave: k, rotulo: k === '~' ? '(sem definir)' : nome(k), valor: v }))
}

// Um ponto por dia, inclusive os dias zerados
export function porDia<T>(lista: T[], quando: (x: T) => string, valor: (x: T) => number, dias = 30): Ponto[] {
  const m = new Map<string, number>()
  for (const x of lista) { const k = chaveData(quando(x), 'dia')?.chave; if (k) m.set(k, (m.get(k) ?? 0) + valor(x)) }
  return Array.from({ length: dias }, (_, i) => { const d = dia(dias - 1 - i); return { chave: d, rotulo: chaveData(d, 'dia')!.rotulo, valor: m.get(d) ?? 0 } })
}

function fechar(r: Omit<ResumoArea, 'situacao'>): ResumoArea {
  return { ...r, situacao: r.atencao.some((a) => a.tom === 'vermelho') ? 'ruim' : r.atencao.length ? 'atencao' : 'bom' }
}

// ---------------------------------------------------------------------
function vendas(b: Banco, L: Leitor): ResumoArea {
  const ops = L.lista('oportunidades', b.oportunidades)
  const abertas = ops.filter((o) => !['ganha', 'perdida'].includes(o.etapa))
  const v = L.campo('oportunidades.valor') >= 2
  const total = soma(abertas, (o) => o.valorMensal)
  const previsto = soma(abertas, (o) => o.valorMensal * (ETAPAS_OPORTUNIDADE.find((e) => e.id === o.etapa)?.chance ?? 0))
  const ganhas = ops.filter((o) => o.etapa === 'ganha')
  const ganhas30 = ganhas.filter((o) => o.criadaEm >= dia(30))
  const fechadas = ops.filter((o) => ['ganha', 'perdida'].includes(o.etapa)).length
  const semDono = abertas.filter((o) => !o.donoId)
  const enviadas = L.ve('propostas') ? L.lista('propostas', b.propostas).filter((p) => p.status === 'enviada') : []
  const vencendo = enviadas.filter((p) => (diasAte(p.validade) ?? 99) <= 3)
  const maior = [...abertas].sort((x, y) => y.valorMensal - x.valorMensal)[0]
  const saindo = L.ve('contas') ? L.lista('contas', b.contas).filter((x) => riscoDe(b, x)?.nivel === 'alto') : []
  const origens = { cadastro: 'Cadastro no portal', indicacao: 'Indicação', site: 'Site', manual: 'Manual', anuncio: 'Anúncio no Meta' } as Record<string, string>
  return fechar({
    app: 'vendas',
    frase: abertas.length
      ? `${pl(abertas.length, 'negócio em aberto', 'negócios em aberto')}${v ? `, somando ${reais(total)} por mês` : ''}.${maior && v && L.nomes('oportunidades') ? ` O maior é ${maior.empresa}, em ${ETAPAS_OPORTUNIDADE.find((e) => e.id === maior.etapa)?.nome.toLowerCase()}.` : ''}`
      : 'Nenhum negócio em aberto.',
    numeros: [
      { rotulo: 'Negócios em aberto', valor: String(abertas.length), detalhe: L.ve('propostas') ? `${enviadas.length} com proposta enviada` : undefined },
      { rotulo: 'Previsão por mês', valor: v ? reais(previsto) : RESTRITO, detalhe: 'valor × chance de fechar' },
      { rotulo: 'Fechados em 30 dias', valor: String(ganhas30.length), detalhe: v ? `${reais(soma(ganhas30, (o) => o.valorMensal))} por mês` : undefined, tom: ganhas30.length ? 'bom' : undefined },
      { rotulo: 'Conversão', valor: fechadas ? `${Math.round((ganhas.length / fechadas) * 100)}%` : '—', detalhe: `${ganhas.length} de ${fechadas} que terminaram` },
    ],
    graficos: [
      { titulo: 'Negócios por etapa', tipo: 'barras', dados: ETAPAS_OPORTUNIDADE.filter((e) => e.id !== 'perdida').map((e) => ({ chave: e.id, rotulo: e.nome, valor: ops.filter((o) => o.etapa === e.id).length })) },
      { titulo: 'De onde vêm os negócios', tipo: 'barras', dados: contar(ops, (o) => o.origem, (k) => origens[k] ?? k) },
    ],
    atencao: [
      ...(saindo.length ? [{ id: 'v-risco', app: 'vendas' as const, texto: `${pl(saindo.length, 'cliente pode', 'clientes podem')} sair`, detalhe: L.nomes('contas') ? saindo.map((x) => x.nome).join(', ') : 'uso caindo, reclamação ou atraso', tom: 'vermelho' as const, ir: 'vendas/contas' }] : []),
      ...(semDono.length ? [{ id: 'v-semdono', app: 'vendas' as const, texto: `${pl(semDono.length, 'lead espera', 'leads esperam')} alguém assumir`, detalhe: L.nomes('oportunidades') ? semDono.map((o) => o.empresa).slice(0, 3).join(', ') : 'sem responsável', tom: 'ambar' as const, ir: 'vendas/paineis' }] : []),
      ...vencendo.map((p) => ({ id: `v-${p.id}`, app: 'vendas' as const, texto: `Proposta ${p.numero} ${(diasAte(p.validade) ?? 0) < 0 ? 'venceu' : 'vence em breve'}`, detalhe: L.nomes('propostas') ? p.empresa : 'sem resposta do cliente', tom: 'ambar' as const, ir: `vendas/propostas/${p.id}` })),
    ],
  })
}

// ---------------------------------------------------------------------
function atendimento(b: Banco, L: Leitor): ResumoArea {
  // Só as equipes do Atendimento. As ocorrências das outras áreas contam no aplicativo de cada uma.
  const ch = L.lista('chamados', b.chamados).filter((c) => appDaFila(b, c.equipeId) === 'atendimento')
  const abertos = ch.filter(emAberto)
  const clientes = abertos.filter((c) => c.origem === 'externo').length
  const internas = abertos.length - clientes
  const estourados = abertos.filter((c) => passouDoPrazo(c, b.config))
  const semDono = abertos.filter((c) => !c.responsavelId)
  const filasLivres = [...new Set(semDono.map((c) => b.equipes.find((e) => e.id === c.equipeId)?.nome ?? 'sem fila'))]
  const notas = ch.filter((c) => c.avaliacao && c.origem === 'externo')
  const nota = notas.length ? soma(notas, (c) => c.avaliacao ?? 0) / notas.length : null
  const resolvidos = ch.filter((c) => c.status === 'entregue')
  const noPrazo = resolvidos.filter((c) => sla(c, b.config).solucao === 'cumprido').length
  return fechar({
    app: 'atendimento',
    frase: abertos.length
      ? `${pl(abertos.length, 'pedido em aberto', 'pedidos em aberto')}: ${pl(clientes, 'chamado de cliente', 'chamados de clientes')} e ${pl(internas, 'ocorrência interna', 'ocorrências internas')}. ${estourados.length ? `${numero(estourados.length)} ${estourados.length === 1 ? 'passou' : 'passaram'} do prazo.` : 'Todos no prazo.'}`
      : 'Nenhum chamado em aberto.',
    numeros: [
      { rotulo: 'Em aberto', valor: String(abertos.length), detalhe: `${semDono.length} sem responsável` },
      { rotulo: 'Fora do prazo', valor: String(estourados.length), tom: estourados.length ? 'ruim' : 'bom' },
      { rotulo: 'Nota dos clientes', valor: nota ? nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—', detalhe: `${pl(notas.length, 'avaliação', 'avaliações')}, de 1 a 5` },
      { rotulo: 'Resolvidos no prazo', valor: resolvidos.length ? `${Math.round((noPrazo / resolvidos.length) * 100)}%` : '—', detalhe: `${noPrazo} de ${resolvidos.length}` },
    ],
    graficos: [
      { titulo: 'Em aberto por fila', tipo: 'barras', dados: contar(abertos, (c) => c.equipeId, (k) => b.equipes.find((e) => e.id === k)?.nome ?? k) },
      { titulo: 'Em aberto por situação', tipo: 'barras', dados: contar(abertos, (c) => c.status, (k) => NOME_STATUS_CHAMADO[k as keyof typeof NOME_STATUS_CHAMADO] ?? k) },
    ],
    atencao: [
      ...(estourados.length ? [{ id: 'a-prazo', app: 'atendimento' as const, texto: `${pl(estourados.length, 'pedido passou', 'pedidos passaram')} do prazo`, detalhe: L.nomes('chamados') ? estourados.map((c) => c.titulo).slice(0, 2).join(' · ') : 'chamados e ocorrências', tom: 'vermelho' as const, ir: 'atendimento/painel' }] : []),
      ...(semDono.length ? [{ id: 'a-semdono', app: 'atendimento' as const, texto: `${pl(semDono.length, 'pedido', 'pedidos')} sem responsável`, detalhe: filasLivres.length > 3 ? `em ${filasLivres.length} filas diferentes` : `na fila ${filasLivres.join(' e ')}`, tom: 'ambar' as const, ir: 'atendimento/paineis' }] : []),
    ],
  })
}

// ---------------------------------------------------------------------
function contratos(b: Banco, L: Leitor): ResumoArea {
  const ct = L.lista('contratos', b.contratos)
  const assinados = ct.filter((c) => c.status === 'assinado')
  const comContrato = new Set(assinados.filter((c) => c.tipo === 'mestre').map((c) => c.contaId)).size
  const esperando = ct.filter((c) => c.status === 'enviado')
  const faltaLN = esperando.filter((c) => !(c.assinaturas ?? []).some((a) => a.papel === NOME_EMPRESA))
  const vencem = assinados.filter((c) => c.fim && (diasAte(c.fim) ?? 999) >= 0 && (diasAte(c.fim) ?? 999) <= 90)
  const urgentes = vencem.filter((c) => !c.renovacaoAutomatica && (diasAte(c.fim) ?? 99) <= 30)
  const lgpd = L.ve('lgpd') ? b.lgpd.filter((l) => !['concluida', 'negada'].includes(l.status)) : []
  const lgpdCurto = lgpd.filter((l) => (diasAte(l.prazo) ?? 99) <= 5)
  const nomeConta = (id: string) => b.contas.find((c) => c.id === id)?.nome ?? ''
  const situacoes = { rascunho: 'Rascunho', enviado: 'Esperando assinatura', assinado: 'Assinado', encerrado: 'Encerrado' } as Record<string, string>
  return fechar({
    app: 'contratos',
    frase: `${pl(comContrato, 'cliente com contrato assinado', 'clientes com contrato assinado')}.${esperando.length ? ` ${pl(esperando.length, 'documento espera', 'documentos esperam')} assinatura.` : ''}${urgentes.length ? ` ${pl(urgentes.length, 'vence', 'vencem')} em menos de 30 dias e não ${urgentes.length === 1 ? 'renova' : 'renovam'} sozinho${urgentes.length === 1 ? '' : 's'}.` : ''}`,
    numeros: [
      { rotulo: 'Clientes com contrato', valor: String(comContrato), detalhe: `${assinados.length} documentos assinados` },
      { rotulo: 'Esperando assinatura', valor: String(esperando.length) },
      { rotulo: 'Vencem em 90 dias', valor: String(vencem.length), detalhe: pl(vencem.filter((c) => c.renovacaoAutomatica).length, 'renova sozinho', 'renovam sozinhos'), tom: urgentes.length ? 'ruim' : undefined },
      { rotulo: 'Pedidos de LGPD', valor: L.ve('lgpd') ? String(lgpd.length) : RESTRITO, detalhe: 'em aberto, prazo de 15 dias' },
    ],
    graficos: [
      { titulo: 'Documentos por situação', tipo: 'barras', dados: contar(ct, (c) => c.status, (k) => situacoes[k] ?? k) },
      { titulo: 'Quanto falta para vencer', tipo: 'barras', dados: [['Até 30 dias', 0, 30], ['31 a 90 dias', 31, 90], ['91 a 180 dias', 91, 180], ['Mais de 180 dias', 181, 9999]].map(([nome, de, ate]) => ({ chave: String(nome), rotulo: String(nome), valor: assinados.filter((c) => c.fim && (diasAte(c.fim) ?? -1) >= Number(de) && (diasAte(c.fim) ?? -1) <= Number(ate)).length })) },
    ],
    atencao: [
      ...(faltaLN.length ? [{ id: 'c-ln', app: 'contratos' as const, texto: `${pl(faltaLN.length, 'contrato espera', 'contratos esperam')} a assinatura da LN`, detalhe: L.nomes('contratos') ? faltaLN.map((c) => nomeConta(c.contaId)).join(', ') : 'falta só a nossa', tom: 'ambar' as const, ir: 'contratos/contratos', decisao: ['contratos', 'editar'] as [TabelaId, Privilegio] }] : []),
      ...(urgentes.length ? [{ id: 'c-vence', app: 'contratos' as const, texto: `${pl(urgentes.length, 'contrato vence', 'contratos vencem')} em até 30 dias`, detalhe: `${L.nomes('contratos') ? [...new Set(urgentes.map((c) => nomeConta(c.contaId)))].join(', ') + ', ' : ''}precisa renovar à mão`, tom: urgentes.some((c) => (diasAte(c.fim) ?? 99) <= 10) ? 'vermelho' as const : 'ambar' as const, ir: 'contratos/renovacoes' }] : []),
      ...(lgpdCurto.length ? [{ id: 'c-lgpd', app: 'contratos' as const, texto: `${pl(lgpdCurto.length, 'pedido de LGPD', 'pedidos de LGPD')} com prazo curto`, detalhe: 'faltam 5 dias ou menos', tom: 'vermelho' as const, ir: 'contratos/lgpd' }] : []),
    ],
  })
}

// ---------------------------------------------------------------------
export function contasDoMes(b: Banco) {
  const contas = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  const custos = contas.map((c) => custoConta(b, c))
  const receita = soma(contas, (c) => receitaConta(b, c.id))
  const casa = usoProprio(b) // agentes da própria empresa
  const ia = soma(custos, (c) => c.ia) + casa.ia
  const whats = soma(custos, (c) => c.whats) + casa.whats
  const impostos = soma(custos, (c) => c.impostos)
  const fixos = soma(b.custos, (c) => c.valorMensal)
  const anuncios = medir(noPeriodo(b, 30), b.config.marketing.impostoMeta).total
  const saidas = ia + whats + impostos + fixos + anuncios
  return { contas, receita, ia, whats, impostos, fixos, anuncios, saidas, resultado: Math.abs(receita - saidas) < 0.005 ? 0 : receita - saidas }
}

function financeiro(b: Banco, L: Leitor): ResumoArea {
  const c = contasDoMes(b)
  const v = L.campo('faturas.valor') >= 2
  const k = L.campo('consumo.custo') >= 2 && L.ve('custos') && L.campo('campanhas.gasto') >= 2
  const pagantes = c.contas.filter((x) => receitaConta(b, x.id) > 0)
  const noVermelho = c.contas.filter((x) => x.desconto < 1 && receitaConta(b, x.id) > 0 && receitaConta(b, x.id) - custoConta(b, x).total < 0)
  return fechar({
    app: 'financeiro',
    frase: !v ? 'Os valores do financeiro são restritos para o seu acesso.'
      : `Entram ${reais(c.receita)} por mês${k ? ` e saem ${reais(c.saidas)}. ${c.resultado >= 0 ? `Sobram ${reais(c.resultado)}.` : `Faltam ${reais(-c.resultado)} para empatar.`}` : '.'}`,
    numeros: [
      { rotulo: 'Receita por mês', valor: v ? reais(c.receita) : RESTRITO, detalhe: `${pl(pagantes.length, 'cliente paga', 'clientes pagam')}` },
      { rotulo: 'Custos em 30 dias', valor: k ? reais(c.saidas) : RESTRITO, detalhe: 'fixos, IA, WhatsApp, anúncios e impostos' },
      { rotulo: 'Resultado', valor: v && k ? reais(c.resultado) : RESTRITO, tom: v && k ? (c.resultado >= 0 ? 'bom' : 'ruim') : undefined, detalhe: 'receita menos custos' },
      { rotulo: 'Média por cliente', valor: v ? (pagantes.length ? reais(c.receita / pagantes.length) : '—') : RESTRITO, detalhe: 'por mês' },
    ],
    graficos: [
      ...(k ? [{ titulo: 'Para onde vai o dinheiro (30 dias)', tipo: 'barras' as const, moeda: true, dados: [['Custos fixos', c.fixos], ['Anúncios, com imposto', c.anuncios], ['Impostos sobre a receita', c.impostos], ['IA dos agentes', c.ia], ['WhatsApp', c.whats]].map(([n, x]) => ({ chave: String(n), rotulo: String(n), valor: Number(x) })) }] : []),
      ...(v ? [{ titulo: 'Receita por cliente', tipo: 'barras' as const, moeda: true, dados: pagantes.map((x, i) => ({ chave: x.id, rotulo: L.nomes('contas') ? x.nome : `Cliente ${i + 1}`, valor: receitaConta(b, x.id) })).sort((x, y) => y.valor - x.valor) }] : []),
    ],
    atencao: [
      ...(v && k && c.resultado < 0 ? [{ id: 'f-mes', app: 'financeiro' as const, texto: 'O mês fecha no vermelho', detalhe: `faltam ${reais(-c.resultado)} para empatar`, tom: 'vermelho' as const, ir: 'financeiro/resultado' }] : []),
      ...(v && k && noVermelho.length ? [{ id: 'f-margem', app: 'financeiro' as const, texto: `${pl(noVermelho.length, 'cliente dá prejuízo', 'clientes dão prejuízo')}`, detalhe: L.nomes('contas') ? noVermelho.map((x) => x.nome).join(', ') : 'custo maior que a mensalidade', tom: 'ambar' as const, ir: 'financeiro/resultado' }] : []),
    ],
  })
}

// ---------------------------------------------------------------------
function ia(b: Banco, L: Leitor): ResumoArea {
  const ag = L.lista('agentes', b.agentes)
  const ativos = ag.filter((a) => a.status === 'ativo')
  const consumo = b.consumo.filter((c) => ag.some((a) => a.id === c.agenteId))
  const respostas = somaConsumo(consumo).respostas
  const inc = L.ve('incidentes') ? b.incidentes.filter((i) => !i.resolvido && ag.some((a) => a.id === i.agenteId)) : []
  const incSemDono = inc.filter((i) => !i.responsavelId)
  const impl = L.ve('implantacoes') ? b.implantacoes.filter((i) => i.etapa !== 'publicado') : []
  const noLimite = ativos.filter((a) => franquiaDe(b, a).aviso > 0), passou = noLimite.filter((a) => franquiaDe(b, a).aviso === 2)
  const gastando = ativos.filter((a) => gastoDe(b, a).pct >= 80)
  const uso = somaUso(b, (c) => ag.some((a) => a.id === c.agenteId))
  const parados = L.ve('execucoes') ? b.eventos.filter((e) => e.situacao === 'parado') : []
  const atrasadas = impl.filter(atrasada)
  const sugestoes = L.ve('avaliacoes') ? b.avaliacoes.filter((a) => a.situacao === 'nova' && a.sugestao) : []
  return fechar({
    app: 'ia',
    frase: `${pl(ativos.length, 'agente no ar deu', 'agentes no ar deram')} ${pl(respostas, 'resposta', 'respostas')} em 30 dias.${L.ve('incidentes') ? (inc.length ? ` ${pl(inc.length, 'incidente em aberto', 'incidentes em aberto')}.` : ' Nenhum incidente em aberto.') : ''}`,
    numeros: [
      { rotulo: 'Agentes no ar', valor: String(ativos.length), detalhe: `${ag.length - ativos.length} fora do ar ou em preparação` },
      { rotulo: 'Resolvido sem pessoa', valor: uso.conversas ? `${Math.round(uso.pctResolvidas)}%` : '—', detalhe: `${numero(uso.conversas)} conversas em 30 dias` },
      { rotulo: 'Incidentes abertos', valor: L.ve('incidentes') ? String(inc.length) : RESTRITO, detalhe: L.ve('incidentes') ? `${incSemDono.length} sem responsável` : undefined, tom: inc.length ? 'ruim' : 'bom' },
      escondida('implantacoes') ? { rotulo: 'Erros parados', valor: L.ve('execucoes') ? String(parados.length) : RESTRITO, detalhe: 'tentaram várias vezes e não foram', tom: parados.length ? 'ruim' : 'bom' } :
      { rotulo: 'Implantações andando', valor: L.ve('implantacoes') ? String(impl.length) : RESTRITO, detalhe: L.ve('implantacoes') && atrasadas.length ? `${atrasadas.length} fora do prazo` : undefined },
    ],
    graficos: [
      { titulo: 'Respostas por dia', tipo: 'linha', dados: porDia(consumo, (c) => c.data, (c) => c.respostas) },
      { titulo: 'Respostas por agente (30 dias)', tipo: 'barras', dados: ag.map((a) => ({ chave: a.id, rotulo: a.nome, valor: somaConsumo(b.consumo.filter((c) => c.agenteId === a.id)).respostas })).sort((x, y) => y.valor - x.valor).slice(0, 7) },
    ],
    atencao: [
      ...(incSemDono.length ? [{ id: 'i-inc', app: 'ia' as const, texto: `${pl(incSemDono.length, 'incidente', 'incidentes')} sem ninguém olhando`, detalhe: L.nomes('incidentes') ? incSemDono[0].descricao : 'falha em agente de cliente', tom: 'vermelho' as const, ir: 'ia/paineis' }] : []),
      ...(parados.length ? [{ id: 'i-erros', app: 'ia' as const, texto: `${pl(parados.length, 'erro parado', 'erros parados')} na fila`, detalhe: L.nomes('execucoes') ? parados[0].erro : 'tentou várias vezes e não foi', tom: 'vermelho' as const, ir: 'ia/execucoes' }] : []),
      ...(atrasadas.length ? [{ id: 'i-atraso', app: 'ia' as const, texto: `${pl(atrasadas.length, 'implantação atrasada', 'implantações atrasadas')}`, detalhe: L.nomes('implantacoes') ? atrasadas.map((i) => i.titulo).slice(0, 2).join(' · ') : 'passou do prazo combinado', tom: 'ambar' as const, ir: 'ia/implantacoes' }] : []),
      ...(gastando.length ? [{ id: 'i-gasto', app: 'ia' as const, texto: `${pl(gastando.length, 'agente perto', 'agentes perto')} do limite de gasto`, detalhe: 'em 100% ele para sozinho', tom: 'ambar' as const, ir: 'ia/saude' }] : []),
      ...(sugestoes.length ? [{ id: 'i-auditor', app: 'ia' as const, texto: `${pl(sugestoes.length, 'sugestão do auditor espera', 'sugestões do auditor esperam')} revisão`, detalhe: 'o que faltou na base dos agentes', tom: 'ambar' as const, ir: 'ia/auditor' }] : []),
      ...(noLimite.length ? [{ id: 'i-franquia', app: 'ia' as const, texto: passou.length ? `${pl(passou.length, 'agente passou', 'agentes passaram')} da franquia do plano` : `${pl(noLimite.length, 'agente perto', 'agentes perto')} da franquia do plano`, detalhe: 'dá para oferecer o plano acima', tom: 'ambar' as const, ir: 'ia/saude' }] : []),
    ],
  })
}

// ---------------------------------------------------------------------
function marketing(b: Banco, L: Leitor): ResumoArea {
  const linhas = noPeriodo(b, 30)
  const m = medir(linhas, b.config.marketing.impostoMeta)
  const leads = leadsNoPeriodo(b, 30)
  const c = caminho(b, leads)
  const v = L.campo('campanhas.gasto') >= 2
  const verba = verbaDoMes(b)
  const aprovar = b.campanhas.filter((x) => x.status === 'aprovacao')
  const caras = b.campanhas.filter((x) => x.status === 'ativa' && analisar(b, x).conselho.tom === 'ruim')
  const ganho = L.campo('oportunidades.valor') >= 2
  return fechar({
    app: 'marketing',
    frase: m.gasto === 0 ? 'Nenhum anúncio rodou nos últimos 30 dias.'
      : `${v ? `${reais(m.gasto)} em anúncios trouxeram` : 'Os anúncios trouxeram'} ${pl(m.leads, 'contato', 'contatos')} em 30 dias${v && m.cpl ? `, a ${reais(m.cpl)} cada` : ''}. ${numero(c.oportunidades)} ${c.oportunidades === 1 ? 'virou' : 'viraram'} negócio e ${numero(c.vendas)} ${c.vendas === 1 ? 'fechou' : 'fecharam'}.`,
    numeros: [
      { rotulo: 'Contatos em 30 dias', valor: String(m.leads), detalhe: `${c.novos} esperando resposta` },
      { rotulo: 'Custo por contato', valor: v ? (m.cpl ? reais(m.cpl) : '—') : RESTRITO, detalhe: 'sem imposto, como no Meta' },
      { rotulo: 'Gasto em 30 dias', valor: v ? reais(m.gasto) : RESTRITO, detalhe: v ? `${reais(m.total)} com imposto` : undefined },
      { rotulo: 'Vendas dos anúncios', valor: String(c.vendas), detalhe: ganho ? `${reais(c.receita)} por mês` : undefined, tom: c.vendas ? 'bom' : undefined },
    ],
    graficos: [
      { titulo: 'Contatos por dia', tipo: 'colunas', dados: porDia(linhas, (l) => l.data, (l) => l.leads) },
      { titulo: 'Contatos por campanha', tipo: 'barras', dados: b.campanhas.map((x) => ({ chave: x.id, rotulo: x.nome, valor: soma(linhas.filter((l) => l.campanhaId === x.id), (l) => l.leads) })).filter((x) => x.valor > 0).sort((x, y) => y.valor - x.valor) },
    ],
    atencao: [
      ...aprovar.map((x) => ({ id: `m-${x.id}`, app: 'marketing' as const, texto: `Aprovar a verba de “${x.nome}”`, detalhe: v ? `${reais(x.orcamentoDiario)} por dia` : 'campanha pronta, falta a verba', tom: 'ambar' as const, ir: `marketing/campanhas/${x.id}`, decisao: ['verbamkt', 'editar'] as [TabelaId, Privilegio] })),
      ...(verba.estoura && v ? [{ id: 'm-verba', app: 'marketing' as const, texto: 'A verba do mês vai passar do teto', detalhe: `previsto ${reais(verba.previsto)} para um teto de ${reais(verba.teto)}`, tom: 'vermelho' as const, ir: 'marketing/verba', decisao: ['verbamkt', 'editar'] as [TabelaId, Privilegio] }] : []),
      ...caras.map((x) => ({ id: `m-cara-${x.id}`, app: 'marketing' as const, texto: `Contato caro demais em “${x.nome}”`, detalhe: 'pausar ou trocar o público', tom: 'vermelho' as const, ir: `marketing/campanhas/${x.id}` })),
      ...(c.novos ? [{ id: 'm-novos', app: 'marketing' as const, texto: `${pl(c.novos, 'contato de anúncio espera', 'contatos de anúncio esperam')} resposta`, detalhe: 'quanto antes responder, maior a chance de venda', tom: 'ambar' as const, ir: 'marketing/leads' }] : []),
    ],
  })
}

// ---------------------------------------------------------------------
function acessos(b: Banco, L: Leitor): ResumoArea {
  const internos = L.lista('usuarios', b.membros.filter((m) => m.tipo === 'interno'))
  const ativos = internos.filter((m) => m.status === 'ativo')
  const pendentes = internos.filter((m) => m.status === 'pendente')
  const clientes = L.ve('membrosclientes') ? b.membros.filter((m) => m.tipo === 'cliente' && m.status === 'pendente') : []
  const mudancas = b.auditoria.filter((a) => a.categoria === 'acesso' && a.quando.slice(0, 10) >= dia(30))
  return fechar({
    app: 'acessos',
    frase: `${pl(ativos.length, 'pessoa da LN', 'pessoas da LN')} em ${pl(b.equipes.length, 'equipe', 'equipes')}. ${pendentes.length ? `${pl(pendentes.length, 'cadastro espera', 'cadastros esperam')} liberação.` : 'Ninguém esperando liberação.'}`,
    numeros: [
      { rotulo: 'Pessoas ativas', valor: String(ativos.length), detalhe: `${b.equipes.length} equipes` },
      { rotulo: 'Cadastros esperando', valor: String(pendentes.length), detalhe: L.ve('membrosclientes') ? `${clientes.length} de clientes` : undefined },
      { rotulo: 'Administradores', valor: String(ativos.filter((m) => m.admin).length), detalhe: 'o ideal é 1 ou 2' },
      { rotulo: 'Mudanças em 30 dias', valor: String(mudancas.length), detalhe: 'entradas, liberações e acessos' },
    ],
    graficos: [
      { titulo: 'Pessoas por equipe', tipo: 'barras', dados: b.equipes.map((e) => ({ chave: e.id, rotulo: e.nome, valor: ativos.filter((m) => m.equipes.includes(e.id)).length })).sort((x, y) => y.valor - x.valor) },
      { titulo: 'Entradas e mudanças por dia', tipo: 'colunas', dados: porDia(mudancas, (a) => a.quando, () => 1, 14) },
    ],
    atencao: pendentes.length ? [{ id: 's-pend', app: 'acessos', texto: `${pl(pendentes.length, 'pessoa espera', 'pessoas esperam')} liberação para entrar`, detalhe: `${L.nomes('usuarios') ? pendentes.map((m) => m.nome).join(', ') : 'cadastro novo da LN'}, na fila da equipe ${equipeDeAcesso(b)?.nome ?? 'de administradores'}`, tom: 'ambar', ir: 'acessos/solicitacoes', decisao: ['usuarios', 'criar'] }] : [],
  })
}

const MONTAR: Record<AppArea, (b: Banco, L: Leitor) => ResumoArea> = { vendas, marketing, atendimento, contratos, financeiro, ia, acessos }

export const resumirArea = (b: Banco, L: Leitor, app: AppArea) => MONTAR[app](b, L)

// ---------------------------------------------------------------------
// Geral da empresa: o caminho do cliente, do anúncio até a receita
// ---------------------------------------------------------------------
export interface Estacao { app: AppArea; nome: string; valor: string; detalhe: string; alerta?: string; tom?: 'vermelho' | 'ambar' }

export function resumirEmpresa(b: Banco, L: Leitor, areas: AppArea[]) {
  const lista = areas.map((a) => resumirArea(b, L, a))
  const c = contasDoMes(b)
  const ativas = c.contas.filter((x) => x.status === 'ativa').length
  const m = medir(noPeriodo(b, 30), b.config.marketing.impostoMeta)
  const abertas = b.oportunidades.filter((o) => !['ganha', 'perdida'].includes(o.etapa)).length
  const comContrato = new Set(b.contratos.filter((x) => x.tipo === 'mestre' && x.status === 'assinado').map((x) => x.contaId)).size
  const noAr = b.agentes.filter((a) => a.status === 'ativo').length
  const notas = b.chamados.filter((x) => x.origem === 'externo' && x.avaliacao)
  const nota = notas.length ? soma(notas, (x) => x.avaliacao ?? 0) / notas.length : null
  const atencao = lista.flatMap((a) => a.atencao).sort((x, y) => Number(!!y.decisao) - Number(!!x.decisao) || Number(y.tom === 'vermelho') - Number(x.tom === 'vermelho'))
  const decisoes = atencao.filter((a) => a.decisao).length
  const alertaDe = (app: AppArea): Pick<Estacao, 'alerta' | 'tom'> => { const a = lista.find((x) => x.app === app)?.atencao.sort((x, y) => Number(y.tom === 'vermelho') - Number(x.tom === 'vermelho'))[0]; return a ? { alerta: a.texto, tom: a.tom } : {} }
  const estacoes: Estacao[] = [
    { app: 'marketing', nome: 'Anúncios', valor: reais(m.gasto), detalhe: 'gastos em 30 dias' },
    { app: 'marketing', nome: 'Contatos', valor: numero(m.leads), detalhe: 'chegaram em 30 dias', ...alertaDe('marketing') },
    { app: 'vendas', nome: 'Negócios', valor: numero(abertas), detalhe: 'em aberto agora', ...alertaDe('vendas') },
    { app: 'contratos', nome: 'Contratos', valor: numero(comContrato), detalhe: comContrato === 1 ? 'cliente assinado' : 'clientes assinados', ...alertaDe('contratos') },
    { app: 'ia', nome: 'Agentes', valor: numero(noAr), detalhe: 'no ar trabalhando', ...alertaDe('ia') },
    { app: 'atendimento', nome: 'Atendimento', valor: nota ? nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—', detalhe: 'nota dos clientes, até 5', ...alertaDe('atendimento') },
    { app: 'financeiro', nome: 'Receita', valor: reais(c.receita), detalhe: 'entram por mês', ...alertaDe('financeiro') },
  ]
  const frase = `A LN tem ${pl(ativas, 'cliente ativo', 'clientes ativos')} e recebe ${reais(c.receita)} por mês. ${c.resultado >= 0 ? `Depois dos custos, sobram ${reais(c.resultado)}.` : `Os custos passam a receita em ${reais(-c.resultado)}.`} ${decisoes ? `${pl(decisoes, 'coisa espera', 'coisas esperam')} uma decisão.` : 'Nenhuma decisão pendente.'}`
  return { frase, estacoes, areas: lista, atencao }
}

