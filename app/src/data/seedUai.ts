// =====================================================================
// Dados de exemplo do CRM da uAIInvest: o mesmo sistema da LN, com o banco,
// a equipe, os assinantes e os agentes dela. Pessoas, e-mails, preços e
// números são inventados. Aqui "LN" é mesmo a LN, que fornece o CRM.
// =====================================================================
import type { Agente, Banco, Chamado, Conta, Contrato, Conversa, Fala, Membro, Plano, Problema } from '../types'
import { dia, hora, mes } from '../lib/datas'
import type { FonteMkt } from './marketing'

const EU = 'ln' // código interno da empresa dona do CRM, igual nas duas edições
const haMin = (n: number) => new Date(Date.now() - n * 60000).toISOString()

const plano = (id: string, grupo: string, nome: string, inclui: string, preco: number): Plano => ({
  id, grupo, nome, inclui, preco_mensal: preco, respostas_incluidas: 0, whatsapp: false, modelos: [], tokens_medios_por_resposta: null, custo_ia_por_resposta: 0, custo_whatsapp_por_resposta: 0,
  custo_consumo_franquia_cheia: 0, rateio_plataforma: 0, impostos_e_taxas: preco * 0.12, custo_total_mes: preco * 0.12, margem_mes: preco * 0.88, margem_pct: preco ? 88 : 0,
})
export const PLANOS_UAI: Plano[] = [
  plano('convidado', 'Grátis', 'Convidado', 'Copiloto e Financeiro durante o teste, sem cobrança', 0),
  plano('copiloto', 'Assinaturas', 'Copiloto de Mercado', 'Notícias do que a pessoa acompanha e chat para tirar dúvida', 39),
  plano('financas', 'Assinaturas', 'Agente Financeiro', 'Organiza renda, gastos e reservas', 19),
  plano('completo', 'Assinaturas', 'Copiloto + Financeiro', 'Os três agentes na mesma conta', 49),
]

const ASSINANTES: [id: string, nome: string, planoId: string, entrou: number][] = [
  ['marina', 'Marina Torres', 'copiloto', 34], ['eduardo', 'Eduardo Pires', 'completo', 31], ['sofia', 'Sofia Nakamura', 'copiloto', 27], ['claudia', 'Cláudia Bastos', 'completo', 19],
  ['henrique', 'Henrique Vale', 'copiloto', 16], ['tatiana', 'Tatiana Moura', 'financas', 12], ['renan', 'Renan Duarte', 'convidado', 21], ['lucas', 'Lucas Freitas', 'convidado', 6],
]

// ---------------------------------------------------------------------
export const MKT_UAI: FonteMkt = {
  responsavel: 'u-caio',
  projetos: [
    { id: 'pj-copiloto', nome: 'Copiloto de Mercado', descricao: 'Notícia explicada para quem opera e investe.', link: 'https://uaiinvest.exemplo/relatorio', cor: 'azul', ativo: true, atencao: 'Anúncio de produto financeiro: a plataforma pode pedir verificação de quem anuncia. Nunca prometer ganho.' },
    { id: 'pj-financas', nome: 'Agente Financeiro', descricao: 'Organiza renda, gastos e reservas por mensagem.', link: 'https://uaiinvest.exemplo/financas', cor: 'verde', ativo: true },
  ],
  campanhas: [
    { id: 'cp-relatorio', nome: 'Relatório da semana grátis', projetoId: 'pj-copiloto', objetivo: 'leads', destino: 'site', status: 'ativa', orcamentoDiario: 15, inicio: dia(21), custoLeadMax: 15, responsavelId: 'u-caio', criadaEm: dia(23), aprovadaPor: 'Pedro' },
    { id: 'cp-financas', nome: 'Seu mês organizado por mensagem', projetoId: 'pj-financas', objetivo: 'leads', destino: 'whatsapp', status: 'pausada', orcamentoDiario: 10, inicio: dia(18), custoLeadMax: 15, responsavelId: 'u-caio', criadaEm: dia(20), aprovadaPor: 'Pedro', observacao: 'Pausada até o texto passar pelo Jurídico de novo.' },
    { id: 'cp-minuto', nome: 'O mercado em 60 segundos', projetoId: 'pj-copiloto', objetivo: 'trafego', destino: 'site', status: 'aprovacao', orcamentoDiario: 20, inicio: dia(-4), fim: dia(-34), custoLeadMax: 15, responsavelId: 'u-caio', criadaEm: dia(1) },
  ],
  publicos: [
    { id: 'pb-bolsa', nome: 'Interessados em bolsa e economia', tipo: 'interesse', local: 'Brasil', idadeMin: 21, idadeMax: 55, interesses: ['Bolsa de valores', 'Economia', 'Investimento'], tamanho: 4200000 },
    { id: 'pb-orcamento', nome: 'Quem procura organizar o orçamento', tipo: 'interesse', local: 'Brasil', idadeMin: 22, idadeMax: 50, interesses: ['Finanças pessoais', 'Planejamento'], tamanho: 6100000 },
    { id: 'pb-site', nome: 'Quem visitou o site', tipo: 'quente', local: 'Brasil', idadeMin: 18, idadeMax: 65, interesses: [], tamanho: 1400 },
  ],
  criativos: [
    { id: 'cr-relatorio', nome: 'Relatório da semana', projetoId: 'pj-copiloto', formato: 'imagem', titulo: 'O que mexeu com a bolsa esta semana', texto: 'Um resumo em linguagem simples, toda segunda, no seu e-mail. Conteúdo informativo, não é recomendação de investimento.', botao: 'Cadastre-se', arte: 'grafico', status: 'aprovado', responsavelId: 'u-caio', criadoEm: dia(24) },
    { id: 'cr-guia', nome: 'Como ler uma notícia', projetoId: 'pj-copiloto', formato: 'carrossel', titulo: 'Como ler uma notícia de mercado em 5 passos', texto: 'Guia rápido para quem está começando. Conteúdo informativo.', botao: 'Ler o guia', arte: 'grafico', status: 'aprovado', responsavelId: 'u-caio', criadoEm: dia(22) },
    { id: 'cr-financas', nome: 'Gastei 45 no mercado', projetoId: 'pj-financas', formato: 'video', titulo: '“Gastei 45 no mercado.” Pronto, anotado.', texto: 'Conte o gasto por mensagem e veja o mês organizado. Quem decide é você.', botao: 'Falar no WhatsApp', arte: 'chat', status: 'aprovado', responsavelId: 'u-caio', criadoEm: dia(21) },
    { id: 'cr-minuto', nome: 'O mercado em 60 segundos', projetoId: 'pj-copiloto', formato: 'story', titulo: 'O mercado em 60 segundos', texto: 'As três notícias que mais pesaram hoje. Conteúdo informativo.', botao: 'Saiba mais', arte: 'grafico', status: 'aprovacao', responsavelId: 'u-caio', criadoEm: dia(2) },
  ],
  conjuntos: [
    { id: 'cj-bolsa', campanhaId: 'cp-relatorio', nome: 'Interessados em bolsa', publicoId: 'pb-bolsa' }, { id: 'cj-orcamento', campanhaId: 'cp-financas', nome: 'Organizar o orçamento', publicoId: 'pb-orcamento' }, { id: 'cj-minuto', campanhaId: 'cp-minuto', nome: 'Visitou o site', publicoId: 'pb-site' },
  ],
  anuncios: [
    { id: 'an-relatorio', campanhaId: 'cp-relatorio', conjuntoId: 'cj-bolsa', criativoId: 'cr-relatorio', nome: 'Imagem: relatório da semana', status: 'ativo' },
    { id: 'an-guia', campanhaId: 'cp-relatorio', conjuntoId: 'cj-bolsa', criativoId: 'cr-guia', nome: 'Carrossel: como ler uma notícia', status: 'ativo' },
    { id: 'an-financas', campanhaId: 'cp-financas', conjuntoId: 'cj-orcamento', criativoId: 'cr-financas', nome: 'Vídeo: gastei 45 no mercado', status: 'pausado' },
    { id: 'an-minuto', campanhaId: 'cp-minuto', conjuntoId: 'cj-minuto', criativoId: 'cr-minuto', nome: 'Story: mercado em 60 segundos', status: 'em_analise' },
  ],
  ritmo: { 'an-relatorio': { parte: 0.65, cpm: 14, ctr: 0.015, conv: 0.11 }, 'an-guia': { parte: 0.35, cpm: 16, ctr: 0.012, conv: 0.08 }, 'an-financas': { parte: 1, cpm: 17, ctr: 0.012, conv: 0.09 } },
  parou: { 'cp-financas': 5 },
  viraram: [
    { campanhaId: 'cp-relatorio', oportunidadeId: 'op-1', nome: 'Paulo Reis', email: 'paulo@exemplo.com', cidade: 'Belo Horizonte', minimo: 4, mensagem: 'Gostei do relatório. Como funciona o plano?' },
    { campanhaId: 'cp-relatorio', oportunidadeId: 'op-5', nome: 'Cláudia Bastos', email: 'claudia@assinante.exemplo', cidade: 'Nova Lima', minimo: 19, mensagem: 'Quero o Copiloto e o Financeiro juntos.' },
  ],
}

// ---------------------------------------------------------------------
type SemNumero<T> = Omit<T, 'numero'>
export interface Ajuda {
  interno: (id: string, nome: string, email: string, cargo: string, equipes: string[], extra?: Partial<Membro>) => Membro
  cliente: (id: string, contaId: string, nome: string, email: string, papel: Membro['papel'], extra?: Partial<Membro>) => Membro
  numerar: (c: SemNumero<Chamado>[], p: SemNumero<Problema>[]) => Pick<Banco, 'chamados' | 'problemas'>
}

export const agentesUai = (): Agente[] => {
  const a = (id: string, nome: string, canal: Agente['canal'], chave: string, limiteGasto: number, sinal: number): Agente => ({ id, contaId: EU, contratoId: '', planoId: '', nome, canal, status: 'ativo', chave: `agt_live_${chave}`, versao: 3, modelo: 'sonnet', limiteGasto, externo: true, horario: '24h', ultimoSinal: haMin(sinal) })
  return [a('ag-pesquisa', 'Agente de Pesquisa', 'crm', '9f2c4e7c21', 200, 3), a('ag-atendimento', 'Agente de Atendimento', 'crm+whatsapp', '3b8d0119ae', 200, 1), a('ag-financeiro', 'Agente Financeiro', 'crm+whatsapp', '77aa21b04d', 200, 95)]
}

type Linha = [de: Fala['de'], texto: string, autor?: string]
function conversas(): Pick<Banco, 'conversas' | 'falas'> {
  const cs: Conversa[] = [], falas: Fala[] = []
  const nomes: Record<string, string> = Object.fromEntries(agentesUai().map((a) => [a.id, a.nome]))
  const c = (id: string, agenteId: string, pessoa: string, situacao: Conversa['situacao'], comecou: number, linhas: Linha[], extra: Partial<Conversa> = {}) => {
    let doCliente = haMin(comecou)
    linhas.forEach(([de, texto, autor], i) => {
      const quando = haMin(comecou - i)
      if (de === 'cliente') doCliente = quando
      falas.push({ id: `fl-${id}-${i}`, conversaId: id, contaId: EU, de, autor: autor ?? (de === 'cliente' ? pessoa : de === 'agente' ? nomes[agenteId] : 'Sistema'), texto, quando })
    })
    const ultima = haMin(comecou - linhas.length + 1)
    cs.push({ id, contaId: EU, agenteId, pessoa, telefone: '(31) 90000-0000', canal: 'whatsapp', situacao, iniciadaEm: haMin(comecou), ultimaEm: ultima, ultimaDoClienteEm: doCliente, transferidaEm: extra.motivo ? ultima : undefined, ...extra })
  }
  const OI = 'Oi! Sou o assistente virtual da uAIInvest. Se preferir falar com uma pessoa, é só pedir.'
  const D = 1440
  c('cv-1', 'ag-atendimento', 'Marina Torres', 'esperando', 21, [['cliente', 'Oi, preciso trocar o cartão da assinatura'], ['agente', `${OI} Cartão e cobrança são com a nossa equipe. Já chamei alguém.`], ['sistema', 'Passou para uma pessoa: o agente não soube']], { motivo: 'nao_soube' })
  c('cv-2', 'ag-atendimento', 'Henrique Vale', 'esperando', 64, [['cliente', 'Devo vender minhas ações do banco?'], ['agente', `${OI} Não recomendo compra nem venda. Posso explicar o que saiu sobre o setor e as reações possíveis.`], ['cliente', 'Então quero falar com alguém'], ['agente', 'Claro. Já chamei alguém da equipe, que continua por aqui.'], ['sistema', 'Passou para uma pessoa: pediu uma pessoa']], { motivo: 'pediu_pessoa' })
  c('cv-3', 'ag-atendimento', 'Sofia Nakamura', 'pessoa', 130, [['cliente', 'Dá para receber o resumo mais tarde?'], ['agente', `${OI} Essa informação eu não tenho. Vou chamar uma pessoa da equipe.`], ['sistema', 'Passou para uma pessoa: o agente não soube'], ['pessoa', 'Oi Sofia, aqui é a Bianca. Mudei o seu resumo para as 9h, pode ser?', 'Bianca Rios'], ['cliente', 'Perfeito']], { motivo: 'nao_soube', assumidaPor: 'u-bianca' })
  c('cv-4', 'ag-atendimento', 'Eduardo Pires', 'encerrada', D + 90, [['cliente', 'O que é dividend yield?'], ['agente', `${OI} É quanto a empresa pagou em dividendos comparado ao preço da ação. Se ela pagou R$ 2 no ano e a ação custa R$ 40, o dividend yield é de 5%.`], ['cliente', 'Agora entendi, valeu'], ['agente', 'Por nada! Qualquer coisa, é só chamar.']], { nota: 5 })
  c('cv-7', 'ag-atendimento', 'Lucas Freitas', 'encerrada', D + 300, [['cliente', 'Vocês têm versão para tablet?'], ['agente', `${OI} Essa informação eu não tenho. Vou chamar uma pessoa da equipe.`], ['sistema', 'Passou para uma pessoa: o agente não soube'], ['pessoa', 'Oi Lucas! Funciona no navegador do tablet, com a mesma conta.', 'Bianca Rios'], ['cliente', 'Boa, obrigado']], { motivo: 'nao_soube', assumidaPor: 'u-bianca', nota: 4 })
  c('cv-5', 'ag-financeiro', 'Tatiana Moura', 'agente', 40, [['cliente', 'gastei 45 no mercado'], ['agente', `${OI} R$ 45,00 em Mercado. Foi hoje, ontem ou em que dia? Qual a forma: Pix, débito, crédito, dinheiro ou boleto?`], ['cliente', 'hoje, no pix'], ['agente', 'Anotado: gasto de R$ 45,00 em Mercado, no Pix.']])
  c('cv-6', 'ag-financeiro', 'Cláudia Bastos', 'encerrada', 2 * D + 40, [['cliente', 'quanto eu gastei com transporte?'], ['agente', `${OI} Transporte neste mês: R$ 212,40.`]], { nota: 4 })
  return { conversas: cs, falas }
}

export function bancoUai(h: Ajuda): Omit<Banco, 'versao' | 'equipes' | 'consumo' | 'faturas' | 'execucoes' | 'avaliacoes' | 'exibicoes' | 'paineis' | 'config' | 'projetos' | 'campanhas' | 'conjuntos' | 'anuncios' | 'desempenho' | 'publicos' | 'criativos' | 'leadsmkt' | 'reunioes' | 'combinados' | 'desenvolvimento' | 'coberturas' | 'iniciativas' | 'rondas'> {
  const contas: Conta[] = [
    { id: EU, nome: 'uAIInvest', tipo: 'principal', status: 'ativa', segmento: 'investimentos', desconto: 0, criadaEm: dia(40), codigoConvite: '' },
    ...ASSINANTES.map(([id, nome, , entrou], i): Conta => ({ id, nome: `${nome} (exemplo)`, tipo: 'direto', status: 'ativa', segmento: 'investimentos', desconto: 0, criadaEm: dia(entrou), donoId: i % 2 ? 'u-luiza' : 'u-diego', codigoConvite: `${nome.slice(0, 3).toUpperCase()}-${1000 + i * 137}` })),
    { id: 'pregao', nome: 'Comunidade Pregão BH (exemplo)', tipo: 'parceiro', status: 'negociacao', segmento: 'investimentos', desconto: 0.2, criadaEm: dia(5), donoId: 'u-luiza', codigoConvite: 'CPB-4417', observacao: 'Grupo de estudo que quer levar o Copiloto para os membros.' },
  ]
  const contratos: Contrato[] = [
    ...ASSINANTES.flatMap(([id, nome, planoId, entrou]): Contrato[] => {
      const p = PLANOS_UAI.find((x) => x.id === planoId)!
      return [
        { id: `ct-${id}-m`, contaId: id, tipo: 'mestre', titulo: 'Termos de uso e privacidade', status: 'assinado', inicio: dia(entrou), valorMensal: 0, desconto: 0, fim: dia(entrou - 365), renovacaoAutomatica: true, assinaturas: [{ nome, papel: 'Cliente', quando: hora(entrou, 14) }, { nome: 'Pedro', papel: 'uAIInvest', quando: hora(entrou, 14) }] },
        { id: `ct-${id}-a`, contaId: id, tipo: 'anexo', planoId, titulo: `Assinatura: ${p.nome}`, status: 'assinado', inicio: dia(entrou), valorMensal: p.preco_mensal, desconto: 0 },
      ]
    }),
    { id: 'ct-pregao-m', contaId: 'pregao', tipo: 'mestre', titulo: 'Contrato de parceria', status: 'enviado', inicio: dia(3), valorMensal: 0, desconto: 0.2, fim: dia(-362), renovacaoAutomatica: false },
  ]
  const externo = { origem: 'externo', tipo: 'suporte' } as const
  const interno = { contaId: EU, tipo: 'interno', origem: 'interno', canal: 'interno', nivel: 1 } as const
  const N1 = ['eq-atendimento']
  return {
    contas, contratos, caixa: [], achados: [],
    membros: [
      h.interno('u-pedro', 'Pedro', 'pedro@uai.exemplo', 'CEO', ['eq-diretoria'], { admin: true }),
      h.interno('u-diego', 'Diego Prates', 'diego@uai.exemplo', 'Produto e assinaturas', ['eq-comercial']),
      h.interno('u-luiza', 'Luiza Campos', 'luiza@uai.exemplo', 'Vendas e parcerias', ['eq-comercial']),
      h.interno('u-caio', 'Caio Lemos', 'caio@uai.exemplo', 'Marketing', ['eq-marketing']),
      h.interno('u-bianca', 'Bianca Rios', 'bianca@uai.exemplo', 'Atendimento', ['eq-atendimento', 'eq-central']),
      h.interno('u-thiago', 'Thiago Nery', 'thiago@uai.exemplo', 'Tecnologia e agentes', ['eq-ia', 'eq-n2']),
      h.interno('u-otavio', 'Otávio Meira', 'otavio@uai.exemplo', 'Jurídico e financeiro', ['eq-juridico', 'eq-financeiro']),
      h.interno('u-iris', 'Íris Salles', 'iris@uai.exemplo', 'Conteúdo', [], { status: 'pendente', areaPedida: 'Marketing', criadoEm: hora(0, 9) }),
      ...ASSINANTES.map(([id, nome, , entrou]) => h.cliente(`m-${id}`, id, nome, `${id}@assinante.exemplo`, 'admin_cliente', { criadoEm: dia(entrou) })),
      h.cliente('m-pregao', 'pregao', 'Rui Machado', 'rui@pregao.exemplo', 'admin_cliente', { criadoEm: dia(5) }),
    ],
    oportunidades: [
      { id: 'op-1', titulo: 'Copiloto de Mercado', empresa: 'Paulo Reis', contato: 'Paulo Reis', email: 'paulo@exemplo.com', etapa: 'qualificacao', valorMensal: 39, planoId: 'copiloto', origem: 'anuncio', campanhaId: 'cp-relatorio', donoId: 'u-diego', criadaEm: dia(4) },
      { id: 'op-2', titulo: 'Parceria: 30 assinaturas para o grupo', contaId: 'pregao', empresa: 'Comunidade Pregão BH', contato: 'Rui Machado', email: 'rui@pregao.exemplo', etapa: 'proposta', valorMensal: 936, planoId: 'copiloto', origem: 'indicacao', donoId: 'u-luiza', criadaEm: dia(5) },
      { id: 'op-3', titulo: 'Convidado quer assinar depois do teste', contaId: 'renan', empresa: 'Renan Duarte', contato: 'Renan Duarte', email: 'renan@assinante.exemplo', etapa: 'negociacao', valorMensal: 49, planoId: 'completo', origem: 'manual', donoId: 'u-diego', criadaEm: dia(2) },
      { id: 'op-4', titulo: 'Agente Financeiro para casal', empresa: 'Fernanda Luz', contato: 'Fernanda Luz', email: 'fernanda@exemplo.com', etapa: 'lead', valorMensal: 19, planoId: 'financas', origem: 'site', equipeId: 'eq-comercial', criadaEm: dia(0) },
      { id: 'op-5', titulo: 'Copiloto + Financeiro', contaId: 'claudia', empresa: 'Cláudia Bastos', contato: 'Cláudia Bastos', email: 'claudia@assinante.exemplo', etapa: 'ganha', valorMensal: 49, planoId: 'completo', origem: 'anuncio', campanhaId: 'cp-relatorio', donoId: 'u-luiza', criadaEm: dia(20) },
      { id: 'op-6', titulo: 'Escritório de investimentos pediu demonstração', empresa: 'Assessoria Horizonte', contato: 'Sérgio', email: 'sergio@horizonte.exemplo', etapa: 'perdida', valorMensal: 390, planoId: 'copiloto', origem: 'indicacao', donoId: 'u-luiza', criadaEm: dia(17) },
    ],
    agentes: agentesUai(),
    ...conversas(),
    ...h.numerar([
      { ...externo, id: 'ch-1', contaId: 'marina', titulo: 'Trocar o cartão da assinatura', descricao: 'O cartão venceu e quero colocar outro.', canal: 'whatsapp', categoria: 'Cobrança', nivel: 1, solicitanteId: 'm-marina', status: 'triagem', prioridade: 'alta', equipeId: 'eq-atendimento', criadoEm: hora(0, 8), prazo: dia(-1) },
      { ...externo, id: 'ch-2', contaId: 'sofia', titulo: 'Mudar o horário do resumo', descricao: 'Queria receber às 9h, e não às 7h.', canal: 'whatsapp', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-sofia', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-atendimento', responsavelId: 'u-bianca', criadoEm: hora(1, 9), primeiraRespostaEm: hora(1, 10), prazo: dia(-2) },
      { ...externo, id: 'ch-3', contaId: 'eduardo', titulo: 'Letra pequena no celular (exemplo)', descricao: 'Queria aumentar a letra do resumo no meu aparelho.', canal: 'portal', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-eduardo', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-thiago', criadoEm: hora(1, 14), primeiraRespostaEm: hora(1, 15), prazo: dia(-1) },
      { ...externo, id: 'ch-4', contaId: 'tatiana', titulo: 'Gasto na categoria errada (exemplo)', descricao: 'O mercado entrou como restaurante.', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-tatiana', status: 'aguardando', prioridade: 'media', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-thiago', criadoEm: hora(2, 11), primeiraRespostaEm: hora(2, 12), pausadoEm: hora(1, 9), prazo: dia(-2) },
      { ...externo, id: 'ch-5', contaId: 'claudia', titulo: 'Como troco o que eu acompanho?', descricao: 'Quero tirar câmbio e colocar energia.', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-claudia', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-atendimento', responsavelId: 'u-bianca', criadoEm: hora(6, 10), primeiraRespostaEm: hora(6, 11), resolvidoEm: hora(6, 13), avaliacao: 5, prazo: dia(3) },
      { ...externo, id: 'ch-6', contaId: 'henrique', titulo: 'Cancelar a renovação', descricao: 'Vou parar por dois meses.', canal: 'email', categoria: 'Cobrança', nivel: 1, solicitanteId: 'm-henrique', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: hora(0, 10), prazo: dia(-3) },
      { ...interno, id: 'ch-i1', titulo: 'Cadastro novo: Íris Salles', descricao: 'Se cadastrou como colaboradora da uAIInvest. Cargo: Conteúdo. Disse que trabalha em: Marketing.', categoria: 'Acesso a sistema', nivel: 2, solicitanteId: 'u-iris', membroId: 'u-iris', status: 'triagem', prioridade: 'alta', equipeId: 'eq-n2', criadoEm: hora(0, 9), prazo: dia(-1) },
      { ...interno, id: 'ch-i2', titulo: 'Conferir o texto da campanha do Financeiro', descricao: 'Pode dizer “organize sua vida financeira”? Não quero passar promessa.', categoria: 'Revisar contrato', solicitanteId: 'u-caio', status: 'triagem', prioridade: 'media', equipeId: 'eq-juridico', criadoEm: hora(1, 11), prazo: dia(-2) },
      { ...interno, id: 'ch-i3', titulo: 'Arte do relatório da semana', descricao: 'Preciso da capa nova para segunda.', categoria: 'Arte ou texto', solicitanteId: 'u-diego', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-marketing', responsavelId: 'u-caio', criadoEm: hora(2, 9), primeiraRespostaEm: hora(2, 10), prazo: dia(-1) },
      { ...interno, id: 'ch-i4', titulo: 'Fonte nova para o Pesquisa', descricao: 'Incluir mais um portal de economia na lista de fontes.', categoria: 'Ajuste em agente', solicitanteId: 'u-pedro', status: 'triagem', prioridade: 'media', equipeId: 'eq-ia', criadoEm: hora(0, 8), prazo: dia(-1) },
      { ...interno, id: 'ch-i5', titulo: 'Parceria com o Pregão BH: cláusula de saída', descricao: 'O Rui pediu para poder sair com 30 dias de aviso.', categoria: 'Revisar contrato', solicitanteId: 'u-luiza', status: 'triagem', prioridade: 'media', equipeId: 'eq-juridico', criadoEm: hora(0, 11), prazo: dia(-3) },
      { ...interno, id: 'ch-i6', titulo: 'Proposta para um grupo de 30 pessoas', descricao: 'Chegou pelo atendimento: querem desconto por quantidade.', categoria: 'Pedido de proposta', solicitanteId: 'u-bianca', status: 'entregue', prioridade: 'media', equipeId: 'eq-comercial', responsavelId: 'u-luiza', criadoEm: hora(5, 9), primeiraRespostaEm: hora(5, 10), resolvidoEm: hora(5, 15), avaliacao: 5, prazo: dia(3) },
    ], [
      { id: 'pb-1', titulo: 'Letra pequena em alguns celulares (exemplo)', descricao: 'Mais de uma pessoa pediu para aumentar a letra do resumo.', causa: 'A tela não segue o tamanho de letra do aparelho.', contorno: 'Aumentar o zoom do navegador.', status: 'aguardando', prioridade: 'alta', equipeId: 'eq-n2', responsavelId: 'u-thiago', criadoPorId: 'u-thiago', criadoEm: hora(1, 15) },
    ]),
    contatos: [
      { id: 'ctt-1', contaId: 'pregao', nome: 'Rui Machado', telefone: '(31) 90000-1010', origem: 'manual', etapa: 'proposta', criadoPor: 'Luiza Campos', atualizadoEm: dia(3) },
    ],
    vendas: [],
    auditoria: [
      { id: 'au-5', quando: hora(0, 9), quem: 'Íris Salles', contaId: EU, acao: 'Pediu acesso como colaborador', detalhe: 'iris@uai.exemplo · área: Marketing', categoria: 'acesso' },
      { id: 'au-4', quando: hora(1, 15), quem: 'Caio Lemos', contaId: EU, acao: 'Campanha enviada para aprovação', detalhe: 'O mercado em 60 segundos · R$ 20,00 por dia', categoria: 'dados' },
      { id: 'au-3', quando: hora(3, 10), quem: 'Luiza Campos', contaId: 'pregao', acao: 'Proposta enviada', detalhe: 'PRO-0001 · Comunidade Pregão BH', categoria: 'dados' },
      { id: 'au-6', quando: hora(6, 13), quem: 'Bianca Rios', contaId: 'claudia', acao: 'Chamado resolvido', detalhe: 'Como troco o que eu acompanho?', categoria: 'dados' },
      { id: 'au-2', quando: hora(10, 9), quem: 'Pedro', contaId: EU, acao: 'Equipes criadas', detalhe: 'Diretoria, Comercial, Marketing, Atendimento, Técnico de IA, Financeiro, Jurídico', categoria: 'acesso' },
      ...ASSINANTES.map(([id, nome, planoId, entrou]) => ({ id: `au-${id}`, quando: hora(entrou, 14), quem: nome, contaId: id, acao: 'Aceitou os termos e assinou', detalhe: PLANOS_UAI.find((p) => p.id === planoId)!.nome, categoria: 'dados' as const })),
      { id: 'au-1', quando: hora(20, 9), quem: 'Sistema', contaId: EU, acao: 'Banco criado', detalhe: 'Maquete iniciada com dados de exemplo.', categoria: 'dados' },
    ],
    atividades: [
      { id: 'at-1', tipo: 'reuniao', titulo: 'Fechar os detalhes com o Rui', contaId: 'pregao', oportunidadeId: 'op-2', donoId: 'u-luiza', quando: dia(-1), concluida: false },
      { id: 'at-2', tipo: 'ligacao', titulo: 'Ligar para o Renan sobre o plano', contaId: 'renan', oportunidadeId: 'op-3', donoId: 'u-diego', quando: dia(0), concluida: false },
      { id: 'at-3', tipo: 'tarefa', titulo: 'Convidar 5 pessoas para o teste fechado', donoId: 'u-diego', quando: dia(-2), concluida: false },
    ],
    propostas: [{ id: 'pr-1', numero: 'PRO-0001', oportunidadeId: 'op-2', empresa: 'Comunidade Pregão BH', itens: [{ planoId: 'copiloto', qtd: 30 }], desconto: 0.2, validade: dia(-10), status: 'enviada', donoId: 'u-luiza', criadaEm: dia(3) }],
    metas: [{ id: 'mt-1', donoId: 'u-luiza', mes: mes(0), valor: 1000 }, { id: 'mt-2', donoId: 'u-diego', mes: mes(0), valor: 400 }],
    artigos: [
      { id: 'kb-1', titulo: 'O que o Copiloto faz e o que não faz', categoria: 'Produto', publico: true, autorId: 'u-diego', atualizadoEm: dia(4), usos: 18, conteudo: 'Ele explica notícia, conceito e reação possível do mercado. Ele não recomenda compra nem venda, não opera e não acessa corretora.' },
      { id: 'kb-2', titulo: 'Trocar o que a pessoa acompanha', categoria: 'Produto', publico: true, autorId: 'u-bianca', atualizadoEm: dia(6), usos: 12, conteudo: 'Em Perfil, a pessoa marca ativos, setores e mercados. O Pesquisa passa a usar na próxima rodada.' },
      { id: 'kb-3', titulo: 'Trocar cartão ou conferir cobrança', categoria: 'Cobrança', publico: false, autorId: 'u-otavio', atualizadoEm: dia(9), usos: 4, conteudo: 'Confira a cobrança em Financeiro → Faturas e abra ocorrência para o Financeiro. A pessoa troca o cartão na página de pagamento. Nunca peça o número do cartão.' },
      { id: 'kb-4', titulo: 'Pedido para apagar os dados', categoria: 'Jurídico', publico: false, autorId: 'u-otavio', atualizadoEm: dia(12), usos: 2, conteudo: 'Registre em Contratos e Jurídico → LGPD. O prazo de resposta é de 15 dias. Dado do Agente Financeiro é sensível: só o jurídico confirma.' },
    ],
    mensagens: [
      { id: 'ms-1', chamadoId: 'ch-2', autor: 'Bianca Rios', tipo: 'resposta', texto: 'Oi Sofia! Já mudei para as 9h. Me avisa amanhã se ficou bom?', quando: hora(1, 10) },
      { id: 'ms-2', chamadoId: 'ch-3', autor: 'Thiago Nery', tipo: 'nota', texto: 'Consegui ver aqui. Liguei no problema da letra pequena.', quando: hora(1, 15) },
      { id: 'ms-3', chamadoId: 'ch-4', autor: 'Thiago Nery', tipo: 'resposta', texto: 'Oi Tatiana, qual é a categoria certa? Já deixo salva para as próximas.', quando: hora(1, 9) },
    ],
    lgpd: [{ id: 'lg-1', contaId: 'henrique', titular: 'Henrique Vale', email: 'henrique@assinante.exemplo', tipo: 'portabilidade', status: 'aberta', abertaEm: dia(2), prazo: dia(-13) }],
    custos: [
      { id: 'cu-1', descricao: 'Servidor e banco (exemplo)', categoria: 'infra', valorMensal: 160, desde: dia(40) },
      { id: 'cu-2', descricao: 'Cotações e notícias (exemplo)', categoria: 'ferramenta', valorMensal: 60, desde: dia(40) },
      { id: 'cu-3', descricao: 'Domínio e e-mail (exemplo)', categoria: 'ferramenta', valorMensal: 40, desde: dia(40) },
    ],
    implantacoes: [],
    incidentes: [
      { id: 'in-1', agenteId: 'ag-atendimento', contaId: EU, quando: hora(1, 14), tipo: 'lentidao', descricao: 'Demorou mais de 10 segundos para responder (exemplo).', resolvido: false, responsavelId: 'u-thiago' },
      { id: 'in-2', agenteId: 'ag-pesquisa', contaId: EU, quando: hora(4, 9), tipo: 'erro', descricao: 'Uma das fontes de notícia mudou de endereço (exemplo).', resolvido: true, correcao: 'Endereço trocado, e agora a fonte que falha abre incidente sozinha.', resolvidoEm: hora(4, 11), responsavelId: 'u-thiago' },
    ],
    modelosagente: [], versoes: [], testes: [],
    eventos: [
      { id: 'ev-1', chaveUnica: 'resumo:sofia', contaId: EU, agenteId: 'ag-pesquisa', tipo: 'enviar_mensagem', detalhe: 'Resumo da manhã para Sofia Nakamura', erro: 'Pessoa sem horário escolhido', criadoEm: haMin(1600), tentativas: 5, situacao: 'parado', repetidos: 0 },
    ],
    modelosmsg: [{ id: 'mm-1', contaId: EU, nome: 'Resumo do Pesquisa', categoria: 'utilidade', texto: 'Oi {nome}, há novidades sobre o que você acompanha na {empresa}. Quer ver?', situacao: 'aprovado' }],
    prontas: [
      { id: 'rp-1', contaId: EU, titulo: 'Não recomendamos', texto: 'A uAIInvest explica o mercado, mas não recomenda compra nem venda. Quem decide é você.' },
      { id: 'rp-2', contaId: EU, titulo: 'Já volto', texto: 'Vou conferir com a equipe e já te respondo.' },
    ],
    agendas: [], agendamentos: [], esperas: [],
    fornecedores: [
      { id: 'fo-1', nome: 'LN', paraQue: 'Fornece este CRM', dados: 'Cadastro, chamados e faturas dos assinantes', onde: 'São Paulo', situacao: 'previsto' },
      { id: 'fo-2', nome: 'Empresa de IA (exemplo)', paraQue: 'Ler a mensagem e escrever a resposta', dados: 'Texto da conversa', onde: 'Estados Unidos', situacao: 'em_uso' },
      { id: 'fo-3', nome: 'Servidor na nuvem (exemplo)', paraQue: 'Rodar os agentes e o aplicativo', dados: 'Conta, perfil e lançamentos', onde: 'Brasil', situacao: 'em_uso' },
      { id: 'fo-4', nome: 'WhatsApp (Meta)', paraQue: 'Receber e entregar as mensagens', dados: 'Telefone e mensagens', onde: 'Estados Unidos e outros países', situacao: 'previsto' },
    ],
  }
}
