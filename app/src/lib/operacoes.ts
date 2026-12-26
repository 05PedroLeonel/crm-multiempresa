// Ações em que o sistema mexe sozinho em outras tabelas ("proposta aceita cria o contrato e a implantação").
// Têm nome porque, com o servidor ligado, a tela não manda o resultado: manda o nome e os dados, e o servidor
// refaz a conta com as mesmas funções. Assim ninguém forja um contrato mexendo no navegador.
import type { Banco, Chamado, Conta, Contrato, EtapaOportunidade, Fala, LeadMkt, Membro, Proposta, SituacaoConversa, StatusProblema } from '../types'
import { gerarFaturas } from './cobranca'
import { andarProblema, mudarChamado } from './chamados'
import { aceitarProposta, contratarPlano, EFEITOS_ACEITE, EFEITOS_ASSINATURA, EFEITOS_CONTRATAR, entregarProjeto, mudarContrato, mudarEtapa, mudarProposta } from './vendas'
import { aprovarSugestao, auditar, colocarNoAr, EFEITOS_SUGESTAO, registrarResposta } from './operacao'
import type { RespostaMotor } from './motor'
import { encaminhar, receberLead, simularDia } from './marketing'
import { COMPORTAMENTO } from './acoes'
import { tabelaMeta } from './metadados'
import { dia, novoId } from './datas'
import { planoPorId } from '../data/base'
import { TITULO_MESTRE } from '../data/edicao'
import { podePortal } from './permissoes'
import { mexeNoCaixa, pode, quemE, type Quem } from './regras'
import { lancar, type DadosLancamento } from './caixa'
import { fecharAta, type DadosAta } from './gestao'
import { registrarRonda, rondar } from './sentinelas'
import { igual } from './igual'

type Efeitos = (keyof Banco)[]
type Pode<A = unknown> = (q: Quem, a: A) => boolean
interface Operacao<A> { efeitos: Efeitos | ((a: A, b: Banco) => Efeitos); fazer: (b: Banco, a: A, eu: Membro) => Banco; soExemplo?: boolean; pode?: Pode<A> }
const op = <A,>(efeitos: Operacao<A>['efeitos'], fazer: Operacao<A>['fazer'], soExemplo = false, quem?: Pode<A>): Operacao<A> => ({ efeitos, fazer, soExemplo, pode: quem })
const com = <T extends { id: string }>(l: T[], id: string, b: Banco, f: (x: T) => Banco) => { const x = l.find((y) => y.id === id); return x ? f(x) : b }
const viraProjeto = (b: Banco, a: { id: string; mudanca: Partial<Chamado> }) => a.mudanca.status === 'entregue' && b.chamados.some((c) => c.id === a.id && c.tipo === 'sob_medida' && c.status !== 'entregue')
const acaoDe = (tabela: string, acao: string) => COMPORTAMENTO[tabela]?.acoes.find((a) => a.id === acao && !a.soAbre)

export const OPERACOES = {
  usarArtigo: op<{ id: string }>(['artigos'], (b, { id }) => ({ ...b, artigos: b.artigos.map((x) => (x.id === id ? { ...x, usos: x.usos + 1 } : x)) }), false, (q) => q.eu.tipo === 'interno' && pode(q, 'artigos', 'ler')),
  gerarFaturas: op<{ competencia: string; vencimento: string }>(['contratos'], (b, a) => gerarFaturas(b, a.competencia, a.vencimento)),
  aceitarProposta: op<{ id: string }>(EFEITOS_ACEITE, (b, { id }, eu) => com(b.propostas, id, b, (p) => aceitarProposta(b, p, eu.nome))),
  colocarNoAr: op<{ id: string }>(['agentes', 'versoes'], (b, { id }) => com(b.implantacoes, id, b, (i) => colocarNoAr(b, i))),
  // Projeto sob medida entregue vira anexo de contrato, agente em rascunho e implantação. No ar, só depois que o cliente aprovar
  mudarChamado: op<{ id: string; mudanca: Partial<Chamado> }>((a, b) => (viraProjeto(b, a) ? ['contratos', 'agentes', 'versoes', 'testes', 'implantacoes'] : []), (b, a, eu) => com(b.chamados, a.id, b, (c) => { const nb = mudarChamado(b, c.id, a.mudanca); return viraProjeto(b, a) ? entregarProjeto(nb, c, eu.nome) : nb })),
  mudarEtapa: op<{ id: string; etapa: EtapaOportunidade }>(['contas', 'contratos'], (b, { id, etapa }) => com(b.oportunidades, id, b, (o) => mudarEtapa(b, o, etapa))),
  mudarProposta: op<{ id: string; status: Proposta['status'] }>(['oportunidades'], (b, { id, status }) => com(b.propostas, id, b, (p) => mudarProposta(b, p, status))),
  pedirAprovacao: op<{ id: string }>(['agentes'], (b, { id }) => com(b.implantacoes, id, b, (i) => ({
    ...b, implantacoes: b.implantacoes.map((x) => (x.id === i.id ? { ...x, etapa: 'homologar', homologacao: { situacao: 'pedida', quando: new Date().toISOString() } } : x)),
    agentes: b.agentes.map((a) => (a.id === i.agenteId && a.status === 'rascunho' ? { ...a, status: 'teste' } : a)),
  }))),
  andarProblema: op<{ id: string; status: StatusProblema }>(['chamados', 'mensagens'], (b, { id, status }) => com(b.problemas, id, b, (p) => andarProblema(b, p, status))),
  passarAuditor: op<{ conversas: string[] }>(['avaliacoes'], (b, { conversas }) => ({ ...b, avaliacoes: [...b.conversas.filter((c) => conversas.includes(c.id) && !b.avaliacoes.some((a) => a.conversaId === c.id)).map((c) => auditar(b, c)), ...b.avaliacoes] }), false, (q) => q.eu.tipo === 'interno' && pode(q, 'avaliacoes', 'editar')),
  aprovarSugestao: op<{ id: string; texto: string }>(EFEITOS_SUGESTAO, (b, { id, texto }, eu) => com(b.avaliacoes, id, b, (av) => aprovarSugestao(b, av, texto, eu.nome, eu.id))),
  criarConta: op<{ conta: Conta }>(['contratos'], (b, { conta }) => ({ ...b, contas: [...b.contas, conta], contratos: [...b.contratos, { id: novoId('ct'), contaId: conta.id, tipo: 'mestre', titulo: TITULO_MESTRE, status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }] })),
  contratarPlano: op<{ planoId: string; modeloId?: string }>(EFEITOS_CONTRATAR, (b, a, eu) => { const p = planoPorId(a.planoId); return p ? contratarPlano(b, eu, p, a.modeloId) : b }),
  quererAgente: op<{ modeloId: string }>(['oportunidades'], (b, { modeloId }, eu) => {
    const conta = b.contas.find((c) => c.id === eu.contaId), m = b.modelosagente.find((x) => x.id === modeloId)
    if (!conta || !m) return b
    return { ...b, oportunidades: [{ id: novoId('op'), titulo: m.nome, modeloId, contaId: conta.id, empresa: conta.nome.replace(/ \(exemplo\)$/, ''), contato: eu.nome, email: eu.email, etapa: 'lead', valorMensal: 0, origem: 'cadastro', equipeId: 'eq-comercial', criadaEm: dia(0) }, ...b.oportunidades] }
  }, false, (q) => q.eu.tipo === 'cliente' && podePortal(q.eu.papel, 'contratar')),
  mudarContrato: op<{ id: string; mudanca: Partial<Contrato> }>(EFEITOS_ASSINATURA, (b, { id, mudanca }) => com(b.contratos, id, b, (c) => mudarContrato(b, c, mudanca))),
  encaminharLead: op<{ id: string }>(['oportunidades', 'contatos'], (b, { id }, eu) => com(b.leadsmkt, id, b, (l) => encaminhar(b, l, eu, novoId))),
  lancarNoCaixa: op<DadosLancamento>(['caixa'], (b, a, eu) => lancar(b, a, eu), false, (q, a) => (q.eu.tipo === 'cliente' ? a.contaId === q.eu.contaId && podePortal(q.eu.papel, 'ver_caixa') : mexeNoCaixa(q, a.contaId))),
  // Ata fechada vira combinado com dono e prazo, e marca a próxima quando a reunião se repete
  fecharAta: op<DadosAta>(['reunioes', 'combinados'], (b, a, eu) => fecharAta(b, a, eu), false, (q, a) => q.eu.tipo === 'interno' && q.b.reunioes.some((r) => r.id === a.id && r.donoId === q.eu.id)),
  // Botões rápidos dos painéis (lib/acoes.ts)
  acaoPainel: op<{ tabela: string; acao: string; id: string }>((a) => acaoDe(a.tabela, a.acao)?.efeitos ?? [], (b, a, eu) => {
    const x = acaoDe(a.tabela, a.acao), r = tabelaMeta(a.tabela)?.linhas(b).find((y) => (y as { id: string }).id === a.id)
    return x && r && x.disponivel(r, eu) ? x.executar(b, r, eu) : b
  }),
  // Só existem na demonstração: com o servidor ligado, quem responde é a IA de verdade
  rondaExemplo: op<{ id: string }>(['rondas'], (b, { id }) => registrarRonda(b, rondar(b, id)), true, (q) => pode(q, 'sentinelas', 'editar')),
  simularMensagem: op<{ id: string; situacao: SituacaoConversa; fala: Fala; r: RespostaMotor | null }>(['falas', 'conversas', 'execucoes', 'agendamentos', 'contatos'], (b, a) => com(b.conversas, a.id, b, (c) => registrarResposta(b, c, a.situacao, a.fala, a.r)), true),
  simularDia: op<{ id: string }>(['desempenho', 'leadsmkt', 'oportunidades', 'contatos'], (b, { id }) => com(b.campanhas, id, b, (c) => simularDia(b, c, novoId)), true),
  receberLead: op<{ lead: LeadMkt }>(['oportunidades', 'contatos'], (b, { lead }) => receberLead(b, lead, novoId), true),
}
export type NomeOperacao = keyof typeof OPERACOES
export type DadosDe<K extends NomeOperacao> = (typeof OPERACOES)[K] extends Operacao<infer A> ? A : never
export const efeitosDe = (nome: NomeOperacao, dados: unknown, b: Banco): Efeitos => { const e = OPERACOES[nome].efeitos; return typeof e === 'function' ? (e as (a: unknown, b: Banco) => Efeitos)(dados, b) : e }
export const fazerOperacao = (nome: NomeOperacao, b: Banco, dados: unknown, eu: Membro): Banco => (OPERACOES[nome] as Operacao<unknown>).fazer(b, dados, eu)

// O que a automação mexe sozinha não passa pelo Painel de Acessos. Então toda operação precisa mexer também em alguma coisa
// que passa (a proposta, o contrato, o chamado) ou dizer quem pode. Sem isto, repetir uma ação já feita furaria a regra.
export function porqueNaoOpera(nome: NomeOperacao, antes: Banco, depois: Banco, dados: unknown, eu: Membro): string | null {
  const o = OPERACOES[nome] as Operacao<unknown>
  if (o.pode && !o.pode(quemE(antes, eu), dados)) return 'O seu acesso não permite isso.'
  if (o.pode) return antes === depois ? 'Não deu para salvar. Confira os dados.' : null
  const sozinho = new Set<keyof Banco>(efeitosDe(nome, dados, antes))
  return (Object.keys(depois) as (keyof Banco)[]).some((t) => !sozinho.has(t) && antes[t] !== depois[t] && !igual(antes[t], depois[t])) ? null : 'Isso não dá para fazer agora. Confira se alguém já fez.'
}
