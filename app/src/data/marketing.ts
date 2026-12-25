// =====================================================================
// Dados de exemplo do Hub de Marketing.
// O formato é o mesmo que o Meta devolve pela API (uma linha por anúncio
// por dia), para a troca pelos números reais ser só mudar a origem.
// =====================================================================
import type { Anuncio, Campanha, ConfigMarketing, ConjuntoAnuncios, Contato, Criativo, DesempenhoAnuncio, LeadMkt, ProjetoMkt, PublicoMkt } from '../types'
import { aleatorio, dia, diasAte, hora } from '../lib/datas'

type Ritmo = Record<string, { parte: number; cpm: number; ctr: number; conv: number }>
type Virou = { campanhaId?: string; oportunidadeId: string; nome: string; email: string; cidade: string; minimo: number; mensagem: string }
export interface FonteMkt {
  projetos: ProjetoMkt[]; campanhas: Campanha[]; publicos: PublicoMkt[]; criativos: Criativo[]; conjuntos: ConjuntoAnuncios[]; anuncios: Anuncio[]
  ritmo: Ritmo; parou: Record<string, number>; viraram: Virou[]; responsavel: string
}

export const PROJETOS: ProjetoMkt[] = [
  { id: 'pj-agente', nome: 'Agente no WhatsApp', descricao: 'Recepção e atendimento automático para clínicas, lojas e escritórios.', link: 'https://ln.exemplo/whatsapp', cor: 'teal', ativo: true },
  {
    id: 'pj-uai', nome: 'uAIInvest', descricao: 'Inteligência de mercado para quem investe e opera na bolsa. Os leads vão para o CRM da própria uAIInvest.', link: 'https://uaiinvest.exemplo/relatorio', cor: 'azul', ativo: true, contaId: 'uai',
    atencao: 'Anúncio de produto financeiro: a plataforma precisa verificar quem paga e, quando for o caso, o registro no órgão regulador (Portaria Conjunta nº 3, de 2026). Não prometer ganho.',
  },
  { id: 'pj-crm', nome: 'CRM Start', descricao: 'CRM simples para pequenos negócios, com catálogo de agentes prontos.', link: 'https://ln.exemplo/crm', cor: 'roxo', ativo: true },
  { id: 'pj-marca', nome: 'Marca LN', descricao: 'Tornar a LN conhecida em Belo Horizonte.', link: 'https://ln.exemplo', cor: 'rosa', ativo: true },
]

export const CAMPANHAS: Campanha[] = [
  { id: 'cp-clinicas', nome: 'Agente no WhatsApp para clínicas', projetoId: 'pj-agente', objetivo: 'leads', destino: 'whatsapp', status: 'ativa', orcamentoDiario: 20, inicio: dia(24), custoLeadMax: 25, responsavelId: 'u-livia', criadaEm: dia(26), aprovadaPor: 'Pedro' },
  { id: 'cp-uai', nome: 'Relatório da semana grátis', projetoId: 'pj-uai', objetivo: 'leads', destino: 'site', status: 'ativa', orcamentoDiario: 12, inicio: dia(15), fim: dia(-14), custoLeadMax: 15, responsavelId: 'u-livia', criadaEm: dia(17), aprovadaPor: 'Pedro' },
  { id: 'cp-start', nome: 'CRM Start para pequenos negócios', projetoId: 'pj-crm', objetivo: 'leads', destino: 'site', status: 'pausada', orcamentoDiario: 10, inicio: dia(20), custoLeadMax: 20, responsavelId: 'u-livia', criadaEm: dia(22), aprovadaPor: 'Pedro', observacao: 'Pausada porque o contato saiu caro demais. Testar outro público antes de voltar.' },
  { id: 'cp-marca', nome: 'Conheça a LN', projetoId: 'pj-marca', objetivo: 'reconhecimento', destino: 'site', status: 'encerrada', orcamentoDiario: 6, inicio: dia(29), fim: dia(16), responsavelId: 'u-livia', criadaEm: dia(29), aprovadaPor: 'Pedro' },
  { id: 'cp-lojas', nome: 'Orçamento automático para lojas', projetoId: 'pj-agente', objetivo: 'leads', destino: 'whatsapp', status: 'aprovacao', orcamentoDiario: 25, inicio: dia(-3), fim: dia(-33), custoLeadMax: 25, responsavelId: 'u-livia', criadaEm: dia(1), observacao: 'Pedido do Leo: o agente de orçamento já tem um cliente testando.' },
  { id: 'cp-escolas', nome: 'Matrícula pelo WhatsApp para escolas', projetoId: 'pj-agente', objetivo: 'leads', destino: 'whatsapp', status: 'rascunho', orcamentoDiario: 20, inicio: dia(-10), criadaEm: dia(2) },
]

export const PUBLICOS: PublicoMkt[] = [
  { id: 'pb-clinicas', nome: 'Donos de clínica e consultório', tipo: 'interesse', local: 'Belo Horizonte + 40 km', idadeMin: 28, idadeMax: 60, interesses: ['Gestão de clínicas', 'Odontologia', 'Estética'], tamanho: 85000 },
  { id: 'pb-parecidos', nome: 'Parecidos com quem já é cliente', tipo: 'parecido', local: 'Minas Gerais', idadeMin: 25, idadeMax: 60, interesses: [], tamanho: 210000 },
  { id: 'pb-bolsa', nome: 'Interessados em bolsa e economia', tipo: 'interesse', local: 'Brasil', idadeMin: 21, idadeMax: 55, interesses: ['Bolsa de valores', 'Economia', 'Investimento'], tamanho: 4200000 },
  { id: 'pb-pequenos', nome: 'Pequenos negócios de BH', tipo: 'interesse', local: 'Belo Horizonte', idadeMin: 25, idadeMax: 60, interesses: ['Empreendedorismo', 'Pequenas empresas'], tamanho: 320000 },
  { id: 'pb-lojas', nome: 'Donos de loja e material de construção', tipo: 'interesse', local: 'Região metropolitana de BH', idadeMin: 28, idadeMax: 62, interesses: ['Varejo', 'Material de construção'], tamanho: 64000 },
  { id: 'pb-site', nome: 'Quem visitou o site ou chamou no WhatsApp', tipo: 'quente', local: 'Brasil', idadeMin: 18, idadeMax: 65, interesses: [], tamanho: 1800 },
]

export const CRIATIVOS: Criativo[] = [
  { id: 'cr-recepcao', nome: 'Recepção às 22h', projetoId: 'pj-agente', formato: 'video', titulo: 'Sua clínica responde no WhatsApp às 22h?', texto: 'O agente da LN tira dúvidas, confirma a consulta e chama a recepção quando precisa de gente.', botao: 'Falar no WhatsApp', arte: 'chat', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(27) },
  { id: 'cr-carrossel', nome: 'Três telas do agente', projetoId: 'pj-agente', formato: 'carrossel', titulo: 'Veja o agente marcando uma consulta', texto: 'Do “oi” até o horário confirmado, em três telas.', botao: 'Ver como funciona', arte: 'agenda', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(27) },
  { id: 'cr-recado', nome: 'Menos recado perdido', projetoId: 'pj-agente', formato: 'imagem', titulo: 'Quantos pacientes desistem de esperar resposta?', texto: 'Quem chama no WhatsApp quer resposta na hora. O agente atende todo mundo ao mesmo tempo.', botao: 'Falar no WhatsApp', arte: 'chat', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(26) },
  { id: 'cr-relatorio', nome: 'Relatório da semana', projetoId: 'pj-uai', formato: 'imagem', titulo: 'O que mexeu com a bolsa esta semana', texto: 'Um resumo em linguagem simples, toda segunda, no seu e-mail. Conteúdo informativo, não é recomendação de investimento.', botao: 'Cadastre-se', arte: 'grafico', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(18) },
  { id: 'cr-minuto', nome: 'O mercado em 60 segundos', projetoId: 'pj-uai', formato: 'story', titulo: 'O mercado em 60 segundos', texto: 'As três notícias que mais pesaram hoje. Conteúdo informativo.', botao: 'Saiba mais', arte: 'grafico', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(17) },
  { id: 'cr-planilha', nome: 'Adeus, planilha', projetoId: 'pj-crm', formato: 'imagem', titulo: 'Seus clientes ainda moram numa planilha?', texto: 'O CRM Start guarda contatos, conversas e vendas num lugar só, a partir de R$ 97 por mês.', botao: 'Conhecer o CRM', arte: 'planilha', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(22) },
  { id: 'cr-marca', nome: 'Conheça a LN', projetoId: 'pj-marca', formato: 'video', titulo: 'Automação e IA feitas em BH', texto: 'Agentes, sites e automações para empresas de todo tamanho.', botao: 'Conhecer', arte: 'marca', status: 'aprovado', responsavelId: 'u-livia', criadoEm: dia(30) },
  { id: 'cr-orcamento', nome: 'Orçamento em 1 minuto', projetoId: 'pj-agente', formato: 'video', titulo: 'O cliente pergunta o preço. O agente responde na hora.', texto: 'Ele consulta o estoque, monta o orçamento e manda no WhatsApp.', botao: 'Falar no WhatsApp', arte: 'loja', status: 'aprovacao', responsavelId: 'u-livia', criadoEm: dia(1) },
  { id: 'cr-relatorio-ler', nome: 'Como ler um relatório', projetoId: 'pj-uai', formato: 'carrossel', titulo: 'Como ler um relatório de mercado em 5 passos', texto: 'Guia rápido para quem está começando. Conteúdo informativo.', botao: 'Ler o guia', arte: 'grafico', status: 'producao', responsavelId: 'u-livia', criadoEm: dia(3) },
  { id: 'cr-matricula', nome: 'Matrícula pelo WhatsApp', projetoId: 'pj-agente', formato: 'imagem', titulo: 'Matrícula sem fila e sem telefone ocupado', texto: 'O agente explica valores, horários e documentos, e já agenda a visita.', botao: 'Falar no WhatsApp', arte: 'agenda', status: 'ideia', criadoEm: dia(2) },
]

export const CONJUNTOS: ConjuntoAnuncios[] = [
  { id: 'cj-cli-bh', campanhaId: 'cp-clinicas', nome: 'Donos de clínica em BH', publicoId: 'pb-clinicas' },
  { id: 'cj-cli-par', campanhaId: 'cp-clinicas', nome: 'Parecidos com clientes', publicoId: 'pb-parecidos' },
  { id: 'cj-uai-bolsa', campanhaId: 'cp-uai', nome: 'Interessados em bolsa', publicoId: 'pb-bolsa' },
  { id: 'cj-start', campanhaId: 'cp-start', nome: 'Pequenos negócios', publicoId: 'pb-pequenos' },
  { id: 'cj-marca', campanhaId: 'cp-marca', nome: 'BH aberto', publicoId: 'pb-pequenos' },
  { id: 'cj-lojas', campanhaId: 'cp-lojas', nome: 'Donos de loja', publicoId: 'pb-lojas' },
  { id: 'cj-escolas', campanhaId: 'cp-escolas', nome: 'Parecidos com clientes', publicoId: 'pb-parecidos' },
]

// parte = fatia da verba; cpm = custo por mil exibições; ctr = quem clica; conv = quem clica e vira contato
const RITMO: Ritmo = {
  'an-cli-video': { parte: 0.4, cpm: 20, ctr: 0.019, conv: 0.1 },
  'an-cli-carrossel': { parte: 0.2, cpm: 24, ctr: 0.011, conv: 0.07 },
  'an-cli-recado': { parte: 0.4, cpm: 26, ctr: 0.017, conv: 0.1 },
  'an-uai-relatorio': { parte: 0.7, cpm: 14, ctr: 0.015, conv: 0.11 },
  'an-uai-minuto': { parte: 0.3, cpm: 15, ctr: 0.01, conv: 0.08 },
  'an-start': { parte: 1, cpm: 30, ctr: 0.0075, conv: 0.09 },
  'an-marca': { parte: 1, cpm: 9, ctr: 0.004, conv: 0 },
}

export const ANUNCIOS: Anuncio[] = [
  { id: 'an-cli-video', campanhaId: 'cp-clinicas', conjuntoId: 'cj-cli-bh', criativoId: 'cr-recepcao', nome: 'Vídeo: recepção às 22h', status: 'ativo' },
  { id: 'an-cli-carrossel', campanhaId: 'cp-clinicas', conjuntoId: 'cj-cli-bh', criativoId: 'cr-carrossel', nome: 'Carrossel: três telas', status: 'ativo' },
  { id: 'an-cli-recado', campanhaId: 'cp-clinicas', conjuntoId: 'cj-cli-par', criativoId: 'cr-recado', nome: 'Imagem: menos recado perdido', status: 'ativo' },
  { id: 'an-uai-relatorio', campanhaId: 'cp-uai', conjuntoId: 'cj-uai-bolsa', criativoId: 'cr-relatorio', nome: 'Imagem: relatório da semana', status: 'ativo' },
  { id: 'an-uai-minuto', campanhaId: 'cp-uai', conjuntoId: 'cj-uai-bolsa', criativoId: 'cr-minuto', nome: 'Story: mercado em 60 segundos', status: 'ativo' },
  { id: 'an-start', campanhaId: 'cp-start', conjuntoId: 'cj-start', criativoId: 'cr-planilha', nome: 'Imagem: adeus, planilha', status: 'pausado' },
  { id: 'an-marca', campanhaId: 'cp-marca', conjuntoId: 'cj-marca', criativoId: 'cr-marca', nome: 'Vídeo: conheça a LN', status: 'pausado' },
  { id: 'an-lojas', campanhaId: 'cp-lojas', conjuntoId: 'cj-lojas', criativoId: 'cr-orcamento', nome: 'Vídeo: orçamento em 1 minuto', status: 'pausado' },
]

// Quando a campanha pausada parou de gastar
const PAROU: Record<string, number> = { 'cp-start': 7 }

function gerarDesempenho(f: FonteMkt): DesempenhoAnuncio[] {
  const rnd = aleatorio(7)
  const linhas: DesempenhoAnuncio[] = []
  for (const an of f.anuncios) {
    const r = f.ritmo[an.id]
    const cp = f.campanhas.find((c) => c.id === an.campanhaId)!
    if (!r || !['ativa', 'pausada', 'encerrada'].includes(cp.status)) continue
    const comeco = -(diasAte(cp.inicio) ?? 0)
    const fim = f.parou[cp.id] ?? Math.max(0, -(diasAte(cp.fim) ?? 0))
    let sobra = 0.35
    for (let i = comeco; i >= fim; i--) {
      const gasto = Math.round(cp.orcamentoDiario * r.parte * (0.86 + rnd() * 0.28) * 100) / 100
      const impressoes = Math.round((gasto / (r.cpm * (0.9 + rnd() * 0.2))) * 1000)
      const cliques = Math.round(impressoes * r.ctr * (0.8 + rnd() * 0.4))
      sobra += cliques * r.conv
      const leads = Math.floor(sobra)
      sobra -= leads
      linhas.push({ id: `ds-${an.id}-${i}`, data: dia(i), campanhaId: cp.id, conjuntoId: an.conjuntoId, anuncioId: an.id, gasto, impressoes, cliques, leads })
    }
  }
  return linhas
}

const NOMES = ['Aline', 'Bernardo', 'Camila', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Karina', 'Lucas', 'Mônica', 'Nelson', 'Olívia', 'Paulo', 'Renata', 'Sílvio', 'Tatiane', 'Vitor']
const SOBRENOMES = ['Moreira', 'Nogueira', 'Pacheco', 'Queiroz', 'Ribeiro', 'Siqueira', 'Tavares', 'Vasconcelos', 'Xavier', 'Barros', 'Cardoso', 'Drummond', 'Esteves', 'Fonseca', 'Guimarães']
const CIDADES = ['Belo Horizonte', 'Contagem', 'Betim', 'Nova Lima', 'Juiz de Fora', 'Uberlândia']
const MOTIVOS = ['Não respondeu depois de 3 tentativas', 'Só curiosidade', 'Fora da região', 'Número errado', 'Procurava emprego']
const PERGUNTAS = ['Oi, vi o anúncio. Quanto custa?', 'Funciona com o sistema que eu já uso?', 'Vocês atendem consultório pequeno?', 'Dá para testar antes?', 'Quanto tempo leva para começar?']

function semAcento(t: string) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function gerarLeads(f: FonteMkt, desempenho: DesempenhoAnuncio[]): LeadMkt[] {
  const rnd = aleatorio(19)
  const leads: LeadMkt[] = []
  const ordem = [...desempenho].sort((a, b) => a.data.localeCompare(b.data) || a.anuncioId.localeCompare(b.anuncioId))
  for (const l of ordem) {
    const cp = f.campanhas.find((c) => c.id === l.campanhaId)!
    const projeto = f.projetos.find((p) => p.id === cp.projetoId)!
    const atras = -(diasAte(l.data) ?? 0)
    for (let k = 0; k < l.leads; k++) {
      const n = leads.length
      const nome = `${NOMES[(n * 7) % NOMES.length]} ${SOBRENOMES[(n * 4 + 3) % SOBRENOMES.length]}`
      const base: LeadMkt = {
        id: `ld-${n + 1}`, nome, telefone: `(31) 90000-${String(1000 + n * 37).slice(-4)}`, email: `${semAcento(nome).replace(' ', '.')}@exemplo.com`, cidade: CIDADES[Math.floor(rnd() * CIDADES.length)],
        campanhaId: cp.id, anuncioId: l.anuncioId, canal: cp.destino, recebidoEm: hora(atras, 8 + Math.floor(rnd() * 12), Math.floor(rnd() * 60)), status: 'novo',
        mensagem: cp.destino === 'whatsapp' ? PERGUNTAS[Math.floor(rnd() * PERGUNTAS.length)] : undefined,
      }
      if (projeto.contaId) {
        // Leads da uAIInvest vão direto para o CRM dela
        leads.push({ ...base, status: 'encaminhado', contaDestino: projeto.contaId })
      } else if (atras <= 1) leads.push(base)
      else if (atras <= 5 || rnd() < 0.18) leads.push({ ...base, status: 'conversa', responsavelId: f.responsavel })
      else leads.push({ ...base, status: 'descartado', motivo: MOTIVOS[Math.floor(rnd() * MOTIVOS.length)], responsavelId: f.responsavel })
    }
  }
  return leads
}

// Contatos que viraram negócio no Hub de Vendas: [oportunidade, nome, e-mail, chegou há pelo menos N dias]
const VIRARAM: Virou[] = [
  { oportunidadeId: 'op-2', nome: 'Dra. Paula', email: 'paula@clinica.exemplo', cidade: 'Belo Horizonte', minimo: 21, mensagem: 'Oi! Queria um agente para a recepção da clínica.' },
  { oportunidadeId: 'op-8', nome: 'Renata Prado', email: 'renata@odontoserra.exemplo', cidade: 'Nova Lima', minimo: 9, mensagem: 'Vi o vídeo. Ele consegue confirmar consulta?' },
  { oportunidadeId: 'op-9', nome: 'Marcelo Dutra', email: 'marcelo@pilatesviva.exemplo', cidade: 'Contagem', minimo: 6, mensagem: 'Quanto fica para um estúdio pequeno?' },
  { oportunidadeId: 'op-3', nome: 'Sérgio', email: 'sergio@horizonte.exemplo', cidade: 'Belo Horizonte', minimo: 2, mensagem: 'Atende escritório de contabilidade também?' },
  { oportunidadeId: 'op-5', nome: 'Caio', email: 'caio@movimento.exemplo', cidade: 'Betim', minimo: 0, mensagem: 'Tenho uma academia e queria um site com agente.' },
]

const DA_LN: FonteMkt = { projetos: PROJETOS, campanhas: CAMPANHAS, publicos: PUBLICOS, criativos: CRIATIVOS, conjuntos: CONJUNTOS, anuncios: ANUNCIOS, ritmo: RITMO, parou: PAROU, viraram: VIRARAM, responsavel: 'u-livia' }

export function dadosMarketing(f: FonteMkt = DA_LN) {
  const desempenho = gerarDesempenho(f)
  const leads = gerarLeads(f, desempenho)
  const usados = new Set<string>()
  for (const v of f.viraram) {
    // O lead mais novo que já existia quando a oportunidade foi criada
    const alvo = [...leads].reverse().find((l) => l.campanhaId === (v.campanhaId ?? 'cp-clinicas') && !usados.has(l.id) && -(diasAte(l.recebidoEm) ?? 0) >= v.minimo)
    if (!alvo) continue
    usados.add(alvo.id)
    Object.assign(alvo, { nome: v.nome, email: v.email, cidade: v.cidade, mensagem: v.mensagem, status: 'encaminhado', oportunidadeId: v.oportunidadeId, motivo: undefined, responsavelId: f.responsavel })
  }
  return { projetos: f.projetos, campanhas: f.campanhas, conjuntos: f.conjuntos, anuncios: f.anuncios, desempenho, publicos: f.publicos, criativos: f.criativos, leadsmkt: leads.reverse() }
}

// Contatos que as campanhas da uAIInvest já deixaram no CRM dela
export function contatosDasCampanhas(leads: LeadMkt[]): Contato[] {
  return leads.filter((l) => l.contaDestino).map((l) => ({
    id: `ctt-${l.id}`, contaId: l.contaDestino!, nome: l.nome, telefone: l.telefone, origem: 'site' as const, etapa: 'novo' as const, criadoPor: 'Hub de Marketing', atualizadoEm: l.recebidoEm.slice(0, 10),
  }))
}

export const configMarketing = (): ConfigMarketing => ({
  tetoMensal: 1200,
  alertaPct: 0.8,
  custoLeadMax: 25,
  impostoMeta: 0.1215,
  encaminharSozinho: false,
  conectado: false,
  etapas: [
    { id: 'pagina', feita: false },
    { id: 'portfolio', feita: false },
    { id: 'conta', feita: false },
    { id: 'servidor', feita: false },
    { id: 'aplicativo', feita: false },
    { id: 'chave', feita: false },
  ],
})
