// =====================================================================
// Contas do Hub de Marketing: medidas dos anúncios, caminho do lead até a
// venda, verba do mês e o conselho de cada campanha (regras simples).
// =====================================================================
import type { Anuncio, Banco, Campanha, DesempenhoAnuncio, LeadMkt, Membro, ObjetivoCampanha, DestinoCampanha, StatusCampanha, StatusCriativo, Criativo, PublicoMkt } from '../types'
import { dia, diasAte, isoLocal } from './datas'
import { data as fData, numero, reais } from './formato'

export const OBJETIVOS: Record<ObjetivoCampanha, { nome: string; noMeta: string; explica: string }> = {
  leads: { nome: 'Receber contatos', noMeta: 'Cadastros', explica: 'A pessoa chama no WhatsApp ou deixa o contato' },
  trafego: { nome: 'Levar para o site', noMeta: 'Tráfego', explica: 'Mais visitas numa página' },
  vendas: { nome: 'Vender', noMeta: 'Vendas', explica: 'O Meta procura quem costuma comprar' },
  engajamento: { nome: 'Conversas e interação', noMeta: 'Engajamento', explica: 'Mensagens, curtidas, comentários' },
  reconhecimento: { nome: 'Ficar conhecido', noMeta: 'Reconhecimento', explica: 'Mostrar para o máximo de gente' },
}
export const DESTINOS: Record<DestinoCampanha, { nome: string; explica: string }> = {
  whatsapp: { nome: 'WhatsApp', explica: 'O agente já responde na hora. O caminho mais simples.' },
  site: { nome: 'Página do site', explica: 'O formulário da nossa página cai direto no CRM.' },
  formulario: { nome: 'Formulário do Meta', explica: 'Preenche sem sair do Instagram. Precisa da análise do Meta para o CRM receber sozinho.' },
}
export const NOME_STATUS_CAMPANHA: Record<StatusCampanha, string> = { rascunho: 'Rascunho', aprovacao: 'Esperando aprovação', pronta: 'Pronta para publicar', ativa: 'No ar', pausada: 'Pausada', encerrada: 'Encerrada' }
export const COR_STATUS_CAMPANHA: Record<StatusCampanha, 'cinza' | 'ambar' | 'azul' | 'verde' | 'coral'> = { rascunho: 'cinza', aprovacao: 'ambar', pronta: 'azul', ativa: 'verde', pausada: 'coral', encerrada: 'cinza' }
export const NOME_STATUS_CRIATIVO: Record<StatusCriativo, string> = { ideia: 'Ideia', producao: 'Em produção', aprovacao: 'Para aprovar', aprovado: 'Aprovado', reprovado: 'Refazer' }
export const COR_STATUS_CRIATIVO: Record<StatusCriativo, 'cinza' | 'azul' | 'ambar' | 'verde' | 'vermelho'> = { ideia: 'cinza', producao: 'azul', aprovacao: 'ambar', aprovado: 'verde', reprovado: 'vermelho' }
export const NOME_FORMATO: Record<Criativo['formato'], string> = { imagem: 'Imagem', video: 'Vídeo', carrossel: 'Carrossel', story: 'Story' }
export const NOME_STATUS_LEAD: Record<LeadMkt['status'], string> = { novo: 'Novo', conversa: 'Em conversa', encaminhado: 'Encaminhado', descartado: 'Descartado' }
export const COR_STATUS_LEAD: Record<LeadMkt['status'], 'azul' | 'ambar' | 'verde' | 'cinza'> = { novo: 'azul', conversa: 'ambar', encaminhado: 'verde', descartado: 'cinza' }
export const NOME_TIPO_PUBLICO: Record<PublicoMkt['tipo'], { nome: string; explica: string }> = {
  interesse: { nome: 'Por interesse', explica: 'O Meta procura pelo que a pessoa curte e pesquisa' },
  parecido: { nome: 'Parecido', explica: 'Gente parecida com quem já é cliente' },
  quente: { nome: 'Já conhece', explica: 'Quem visitou o site ou já falou com a gente' },
}

// ---------- Medidas ----------
export interface Medidas {
  gasto: number // sem imposto, como aparece no Meta
  imposto: number
  total: number // o que sai do caixa
  impressoes: number
  cliques: number
  leads: number
  ctr: number // % que clica
  cpc: number // custo por clique
  cpm: number // custo por mil exibições
  cpl: number | null // custo por contato
}

export function medir(linhas: DesempenhoAnuncio[], impostoPct: number): Medidas {
  const s = linhas.reduce((a, l) => ({ gasto: a.gasto + l.gasto, impressoes: a.impressoes + l.impressoes, cliques: a.cliques + l.cliques, leads: a.leads + l.leads }), { gasto: 0, impressoes: 0, cliques: 0, leads: 0 })
  return {
    ...s,
    imposto: s.gasto * impostoPct,
    total: s.gasto * (1 + impostoPct),
    ctr: s.impressoes ? s.cliques / s.impressoes : 0,
    cpc: s.cliques ? s.gasto / s.cliques : 0,
    cpm: s.impressoes ? (s.gasto / s.impressoes) * 1000 : 0,
    cpl: s.leads ? s.gasto / s.leads : null,
  }
}

export const noPeriodo = (b: Banco, dias: number) => { const de = dia(dias - 1); return b.desempenho.filter((l) => l.data >= de) }
export const noIntervalo = (b: Banco, de: string, ate: string) => b.desempenho.filter((l) => l.data >= de && l.data <= ate)
export const leadsNoPeriodo = (b: Banco, dias: number) => { const de = dia(dias - 1); return b.leadsmkt.filter((l) => isoLocal(new Date(l.recebidoEm)) >= de) }

// ---------- Do contato até a venda (o que o Meta não sabe) ----------
export interface Caminho { contatos: number; novos: number; conversa: number; descartados: number; encaminhados: number; oportunidades: number; vendas: number; receita: number }

export function caminho(b: Banco, leads: LeadMkt[]): Caminho {
  const ops = leads.map((l) => b.oportunidades.find((o) => o.id === l.oportunidadeId)).filter((o): o is NonNullable<typeof o> => !!o)
  const ganhas = ops.filter((o) => o.etapa === 'ganha')
  return {
    contatos: leads.length,
    novos: leads.filter((l) => l.status === 'novo').length,
    conversa: leads.filter((l) => l.status === 'conversa').length,
    descartados: leads.filter((l) => l.status === 'descartado').length,
    encaminhados: leads.filter((l) => l.status === 'encaminhado').length,
    oportunidades: ops.length,
    vendas: ganhas.length,
    receita: ganhas.reduce((s, o) => s + o.valorMensal, 0),
  }
}

// ---------- Análise de uma campanha, em palavras ----------
export interface Analise {
  m: Medidas
  c: Caminho
  alvo: number
  frase: string
  conselho: { tom: 'bom' | 'atencao' | 'ruim' | 'neutro'; titulo: string; porque: string; acao?: 'pausar' | 'aumentar' | 'criativo' | 'publico' }
  melhor?: { anuncio: Anuncio; m: Medidas }
  pior?: { anuncio: Anuncio; m: Medidas }
}

export function analisar(b: Banco, cp: Campanha, dias = 30): Analise {
  const imposto = b.config.marketing.impostoMeta
  const linhas = noPeriodo(b, dias).filter((l) => l.campanhaId === cp.id)
  const leads = leadsNoPeriodo(b, dias).filter((l) => l.campanhaId === cp.id)
  const m = medir(linhas, imposto)
  const c = caminho(b, leads)
  const alvo = cp.custoLeadMax ?? b.config.marketing.custoLeadMax
  const projeto = b.projetos.find((p) => p.id === cp.projetoId)
  const porAnuncio = b.anuncios.filter((a) => a.campanhaId === cp.id).map((a) => ({ anuncio: a, m: medir(linhas.filter((l) => l.anuncioId === a.id), imposto) })).filter((x) => x.m.gasto > 0)
  const comLead = porAnuncio.filter((x) => x.m.cpl !== null).sort((x, y) => x.m.cpl! - y.m.cpl!)
  const melhor = comLead[0]
  const pior = porAnuncio.length > 1 ? [...porAnuncio].sort((x, y) => (y.m.cpl ?? Infinity) - (x.m.cpl ?? Infinity))[0] : undefined

  let frase: string
  if (m.gasto === 0) frase = cp.status === 'aprovacao' ? 'Ainda não gastou nada: espera a verba ser aprovada.' : cp.status === 'rascunho' ? 'Ainda é rascunho.' : 'Sem números neste período.'
  else if (cp.objetivo === 'reconhecimento') frase = `Gastou ${reais(m.gasto)} e apareceu ${numero(m.impressoes)} vezes. Cada mil exibições custou ${reais(m.cpm)}.`
  else frase = `Gastou ${reais(m.gasto)} e trouxe ${m.leads} contato${m.leads === 1 ? '' : 's'}${m.cpl !== null ? `, a ${reais(m.cpl)} cada (o limite é ${reais(alvo)})` : ''}.${projeto?.contaId ? ' Eles vão direto para o CRM da ' + projeto.nome + '.' : c.oportunidades ? ` ${c.oportunidades} viraram negócio e ${c.vendas} ${c.vendas === 1 ? 'fechou' : 'fecharam'}.` : ''}`

  let conselho: Analise['conselho'] = { tom: 'neutro', titulo: 'Sem conselho por enquanto', porque: 'Faltam números para comparar.' }
  if (cp.status === 'encerrada') conselho = { tom: 'neutro', titulo: 'Campanha encerrada', porque: 'Serve de referência para a próxima.' }
  else if (cp.status === 'aprovacao') conselho = { tom: 'atencao', titulo: 'Decidir a verba', porque: 'A campanha está montada e só falta alguém da diretoria aprovar o gasto.' }
  else if (m.gasto > 0 && cp.objetivo !== 'reconhecimento') {
    if (m.leads === 0 && m.gasto > alvo * 2) conselho = { tom: 'ruim', titulo: 'Pausar e trocar o público', porque: `Já gastou mais que o dobro do limite por contato e ninguém chamou.`, acao: 'pausar' }
    else if (m.cpl !== null && m.cpl > alvo * 1.5) conselho = { tom: 'ruim', titulo: cp.status === 'pausada' ? 'Trocar o público antes de voltar' : 'Pausar e trocar o público', porque: `Cada contato está custando ${reais(m.cpl)}, bem acima do limite de ${reais(alvo)}.`, acao: cp.status === 'ativa' ? 'pausar' : 'publico' }
    else if (m.cpl !== null && m.cpl > alvo) conselho = { tom: 'atencao', titulo: 'Trocar o anúncio mais fraco', porque: pior ? `“${pior.anuncio.nome}” puxa o custo para cima.` : 'O custo por contato passou do limite.', acao: 'criativo' }
    else if (m.cpl !== null && m.cpl <= alvo * 0.7 && m.leads >= 8) conselho = { tom: 'bom', titulo: 'Dá para aumentar a verba aos poucos', porque: `Cada contato custa ${reais(m.cpl)}, com folga do limite. Suba até 20% por vez para o Meta não recomeçar o aprendizado.`, acao: cp.status === 'ativa' ? 'aumentar' : undefined }
    else if (m.cpl !== null) conselho = { tom: 'bom', titulo: 'Manter como está', porque: 'O custo por contato está dentro do limite.' }
    if (conselho.tom === 'bom' && pior && melhor && pior.anuncio.id !== melhor.anuncio.id && (pior.m.cpl ?? Infinity) > (melhor.m.cpl ?? 0) * 2.2) conselho = { ...conselho, porque: `${conselho.porque} Vale trocar “${pior.anuncio.nome}”, que custa mais que o dobro do melhor anúncio.` }
  }
  return { m, c, alvo, frase, conselho, melhor, pior: pior && melhor && pior.anuncio.id !== melhor.anuncio.id ? pior : undefined }
}

// ---------- Verba do mês ----------
export function verbaDoMes(b: Banco) {
  const cfg = b.config.marketing
  const agora = new Date()
  const mesAtual = isoLocal(agora).slice(0, 7)
  const m = medir(b.desempenho.filter((l) => l.data.slice(0, 7) === mesAtual), cfg.impostoMeta)
  const ultimoDia = new Date(agora.getFullYear(), agora.getMonth() + 1, 0).getDate()
  const restantes = ultimoDia - agora.getDate()
  const ativas = b.campanhas.filter((c) => c.status === 'ativa')
  const ritmo = ativas.reduce((s, c) => s + c.orcamentoDiario, 0)
  // Campanha que acaba antes do fim do mês só conta os dias dela
  const aGastar = ativas.reduce((s, c) => s + c.orcamentoDiario * Math.max(0, Math.min(restantes, c.fim ? diasAte(c.fim) ?? 0 : restantes)), 0)
  const previsto = m.gasto + aGastar
  return { m, teto: cfg.tetoMensal, pct: cfg.tetoMensal ? m.gasto / cfg.tetoMensal : 0, ritmo, restantes, previsto, previstoComImposto: previsto * (1 + cfg.impostoMeta), estoura: previsto > cfg.tetoMensal, mes: mesAtual }
}

// ---------- Quanto custa e o que esperar de uma campanha nova ----------
export function estimar(b: Banco, d: { orcamentoDiario: number; dias: number; projetoId: string; objetivo: ObjetivoCampanha }) {
  const midia = d.orcamentoDiario * d.dias
  const imposto = midia * b.config.marketing.impostoMeta
  const doProjeto = b.campanhas.filter((c) => c.projetoId === d.projetoId).map((c) => c.id)
  let base = medir(b.desempenho.filter((l) => doProjeto.includes(l.campanhaId)), 0)
  let origem = 'histórico deste projeto'
  if (!base.cpl || base.leads < 5) {
    const semMarca = b.campanhas.filter((c) => c.objetivo !== 'reconhecimento').map((c) => c.id)
    base = medir(b.desempenho.filter((l) => semMarca.includes(l.campanhaId)), 0)
    origem = 'histórico de todas as campanhas'
  }
  const contatos = d.objetivo !== 'reconhecimento' && base.cpl ? { min: Math.floor(midia / (base.cpl * 1.4)), max: Math.ceil(midia / (base.cpl * 0.8)) } : null
  return { midia, imposto, total: midia + imposto, contatos, origem }
}

// ---------- Lead vira negócio ----------
export function encaminhar(b: Banco, lead: LeadMkt, quem: Membro | null, novoId: (p: string) => string): Banco {
  const cp = b.campanhas.find((c) => c.id === lead.campanhaId)
  const projeto = b.projetos.find((p) => p.id === cp?.projetoId)
  const marcar = (m: Partial<LeadMkt>): LeadMkt[] => b.leadsmkt.map((l) => (l.id === lead.id ? { ...l, status: 'encaminhado', responsavelId: l.responsavelId ?? quem?.id, ...m } : l))
  if (projeto?.contaId) {
    return {
      ...b,
      leadsmkt: marcar({ contaDestino: projeto.contaId }),
      contatos: [{ id: novoId('ctt'), contaId: projeto.contaId, nome: lead.nome, telefone: lead.telefone, origem: lead.canal === 'whatsapp' ? 'whatsapp' : 'site', etapa: 'novo', criadoPor: 'Hub de Marketing', atualizadoEm: dia(0) }, ...b.contatos],
    }
  }
  const id = novoId('op')
  return {
    ...b,
    leadsmkt: marcar({ oportunidadeId: id }),
    oportunidades: [{ id, titulo: `${projeto?.nome ?? 'Interesse'} (anúncio)`, empresa: lead.nome, contato: lead.nome, email: lead.email, etapa: 'lead', valorMensal: 0, origem: 'anuncio', campanhaId: lead.campanhaId, equipeId: 'eq-comercial', criadaEm: dia(0) }, ...b.oportunidades],
  }
}

export function leadDeTeste(b: Banco, novoId: (p: string) => string, daCampanha?: Campanha, doAnuncio?: Anuncio): LeadMkt | null {
  const cp = daCampanha ?? b.campanhas.find((c) => c.status === 'ativa' && !b.projetos.find((p) => p.id === c.projetoId)?.contaId) ?? b.campanhas.find((c) => c.status === 'ativa')
  const an = doAnuncio ?? b.anuncios.find((a) => a.campanhaId === cp?.id)
  if (!cp || !an) return null
  const n = b.leadsmkt.length
  const nomes = ['Amanda Torres', 'Rodrigo Leal', 'Patrícia Nery', 'Gustavo Prates', 'Lorena Diniz', 'Caetano Braga']
  const nome = nomes[n % nomes.length]
  return { id: novoId('ld'), nome, telefone: `(31) 90000-${String(5000 + n).slice(-4)}`, email: `${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(' ', '.')}@exemplo.com`, cidade: 'Belo Horizonte', campanhaId: cp.id, anuncioId: an.id, canal: cp.destino, recebidoEm: new Date().toISOString(), status: 'novo', mensagem: 'Oi, vi o anúncio e queria saber mais.' }
}

// Coloca o lead no CRM e, se a regra estiver ligada, já manda para Vendas
export function receberLead(b: Banco, lead: LeadMkt, novoId: (p: string) => string): Banco {
  const nb = { ...b, leadsmkt: [lead, ...b.leadsmkt] }
  const projeto = b.projetos.find((p) => p.id === b.campanhas.find((c) => c.id === lead.campanhaId)?.projetoId)
  return b.config.marketing.encaminharSozinho || projeto?.contaId ? encaminhar(nb, lead, null, novoId) : nb
}

// Um dia de resultado inventado, para ver a campanha nova funcionando antes de ligar o Meta
export function simularDia(b: Banco, cp: Campanha, novoId: (p: string) => string): Banco {
  const anuncios = b.anuncios.filter((a) => a.campanhaId === cp.id)
  const hoje = dia(0)
  let nb = b
  anuncios.forEach((an, i) => {
    const gasto = Math.round((cp.orcamentoDiario / anuncios.length) * (0.9 + Math.random() * 0.15) * 100) / 100
    const impressoes = Math.round((gasto / 22) * 1000)
    const cliques = Math.max(1, Math.round(impressoes * 0.017))
    const quantos = cp.objetivo === 'reconhecimento' ? 0 : i === 0 ? 2 : Math.round(Math.random())
    nb = { ...nb, desempenho: [...nb.desempenho, { id: novoId('ds'), data: hoje, campanhaId: cp.id, conjuntoId: an.conjuntoId, anuncioId: an.id, gasto, impressoes, cliques, leads: quantos }] }
    for (let k = 0; k < quantos; k++) {
      const lead = leadDeTeste(nb, novoId, cp, an)
      if (lead) nb = receberLead(nb, lead, novoId)
    }
  })
  return nb
}

// ---------- Enquanto o Meta não está ligado: a ficha pronta para criar à mão ----------
export function fichaParaMeta(b: Banco, cp: Campanha): string {
  const pj = b.projetos.find((p) => p.id === cp.projetoId)
  const linhas = [
    `CAMPANHA: ${cp.nome}`,
    `Objetivo no Meta: ${OBJETIVOS[cp.objetivo].noMeta}`,
    `Orçamento diário: ${reais(cp.orcamentoDiario)}`,
    `Período: ${fData(cp.inicio)}${cp.fim ? ` até ${fData(cp.fim)}` : ', sem data para acabar'}`,
    `Destino: ${DESTINOS[cp.destino].nome}${cp.destino === 'site' && pj?.link ? ` (${pj.link}?utm_source=meta&utm_campaign=${cp.id})` : ''}`,
  ]
  for (const cj of b.conjuntos.filter((x) => x.campanhaId === cp.id)) {
    const pb = b.publicos.find((x) => x.id === cj.publicoId)
    linhas.push('', `CONJUNTO: ${cj.nome}`, `Público: ${pb?.nome ?? '—'} · ${pb?.local ?? ''} · ${pb?.idadeMin}–${pb?.idadeMax} anos${pb?.interesses.length ? ` · ${pb.interesses.join(', ')}` : ''}`)
    for (const an of b.anuncios.filter((x) => x.conjuntoId === cj.id)) {
      const cr = b.criativos.find((x) => x.id === an.criativoId)
      if (cr) linhas.push('', `ANÚNCIO: ${an.nome} (${NOME_FORMATO[cr.formato]})`, `Título: ${cr.titulo}`, `Texto: ${cr.texto}`, `Botão: ${cr.botao}`)
    }
  }
  return linhas.join('\n')
}

// ---------- Endereços do Meta (abrem em outra aba, com o login da própria pessoa) ----------
export const LINKS_META = {
  gerenciador: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns',
  suite: 'https://business.facebook.com/latest/home',
  biblioteca: (busca: string) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=${encodeURIComponent(busca)}&search_type=keyword_unordered`,
}
