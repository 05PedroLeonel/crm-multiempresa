// Exemplos da Gestão: reuniões, combinados, pessoas e iniciativas, nas duas edições. Tudo inventado.
import type { Banco, Cobertura, Combinado, Equipe, Iniciativa, ItemPauta, PlanoPessoa, Reuniao } from '../types'
import { dia, isoLocal } from '../lib/datas'
import { UAI } from './edicao'

type DadosGestao = Pick<Banco, 'reunioes' | 'combinados' | 'desenvolvimento' | 'coberturas' | 'iniciativas'>
const CASA = 'ln' // código interno da empresa dona do CRM, igual nas duas edições

// Quem conversa com cada equipe. Começando limpo, ninguém: a pessoa escolhe em Painel de Acessos, Equipes
const LIDERES: Record<string, string> = UAI
  ? { 'eq-diretoria': 'u-pedro', 'eq-comercial': 'u-pedro', 'eq-marketing': 'u-pedro', 'eq-ia': 'u-pedro', 'eq-atendimento': 'u-diego', 'eq-juridico': 'u-pedro' }
  : { 'eq-diretoria': 'u-pedro', 'eq-ia': 'u-pedro', 'eq-n2': 'u-pedro', 'eq-atendimento': 'u-pedro', 'eq-comercial': 'u-helena', 'eq-marketing': 'u-helena', 'eq-financeiro': 'u-helena', 'eq-juridico': 'u-helena' }
export const comLideres = (l: Equipe[]) => l.map((e) => ({ ...e, liderId: LIDERES[e.id] }))

const em = (dias: number, h: string) => `${dia(-dias)}T${h}`
/** Daqui a algumas horas, em hora cheia. Tarde da noite, vira amanhã cedo. */
function logo(horas: number): string {
  const d = new Date()
  if (d.getHours() + horas > 21) return em(1, '09:00')
  d.setHours(d.getHours() + horas, 0, 0, 0)
  return `${isoLocal(d)}T${String(d.getHours()).padStart(2, '0')}:00`
}

export function gestaoInicial(): DadosGestao {
  // Os papéis são os mesmos nas duas empresas; mudam as pessoas e os clientes
  const [dono, socio, tec, atende, junior, vende, fin] = UAI ? ['u-pedro', 'u-diego', 'u-thiago', 'u-bianca', 'u-caio', 'u-luiza', 'u-otavio'] : ['u-pedro', 'u-helena', 'u-leo', 'u-davi', 'u-julia', 'u-bruna', 'u-carla']
  const suporte = UAI ? 'u-luiza' : 'u-bruno', cliente = UAI ? 'pregao' : 'clinica'
  let n = 0
  const p = (quem: string, texto: string): ItemPauta => ({ id: `pt-${++n}`, texto, quem })
  const r = (id: string, x: Partial<Reuniao> & Pick<Reuniao, 'tipo' | 'titulo' | 'quando' | 'donoId' | 'pessoas'>): Reuniao => ({ id, contaId: CASA, duracaoMin: 30, situacao: 'marcada', pauta: [], fatos: [], decisoes: [], ...x, ...(x.situacao === 'feita' ? { fechadaEm: new Date(`${x.quando}:00`).toISOString() } : {}) })
  const c = (id: string, donoId: string, texto: string, prazo: string | undefined, x: Partial<Combinado> = {}): Combinado => ({ id, contaId: CASA, donoId, texto, prazo, situacao: 'aberto', origem: 'pessoa', criadoPorId: dono, criadoEm: new Date(`${dia(9)}T10:00:00`).toISOString(), ...x })
  const nome = (id: string) => ({ 'u-leo': 'Leo', 'u-davi': 'Davi', 'u-julia': 'Júlia', 'u-bruna': 'Bruna', 'u-bruno': 'Bruno', 'u-helena': 'Helena', 'u-diego': 'Diego', 'u-thiago': 'Thiago', 'u-bianca': 'Bianca', 'u-caio': 'Caio', 'u-luiza': 'Luiza' })[id] ?? ''

  const reunioes: Reuniao[] = [
    r('re-1', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(tec)}`, quando: logo(2), donoId: dono, pessoas: [tec], repete: 'quinzenal', pauta: [
      p(tec, UAI ? 'Mostrar o teste novo do Copiloto' : 'Mostrar o teste novo do agente da clínica'), p(tec, `Preciso de meia hora por semana com ${nome(atende)} para ver as falhas`), p(dono, UAI ? 'Prazo da versão do aplicativo' : 'Prazo da implantação da pousada')] }),
    r('re-2', { tipo: 'diretoria', titulo: 'Reunião da diretoria', quando: em(1, '09:00'), duracaoMin: 60, donoId: dono, pessoas: [socio], repete: 'semanal', pauta: [p(socio, 'Meta de janeiro'), p(dono, UAI ? 'Verba de “O mercado em 60 segundos”' : 'Verba do “Orçamento automático para lojas”')] }),
    r('re-3', { tipo: 'cliente', titulo: UAI ? 'Parceria com a Comunidade Pregão BH' : 'Acompanhamento da Clínica Bem Viver', quando: em(1, '15:00'), donoId: dono, pessoas: [vende], clienteId: cliente, pauta: [p(vende, UAI ? 'Eles pedem desconto para o grupo inteiro' : 'A Dra. Paula quer saber das faltas')] }),
    r('re-4', { tipo: 'carreira', titulo: `Carreira de ${nome(atende)}`, quando: em(4, '10:00'), duracaoMin: 45, donoId: UAI ? socio : dono, pessoas: [atende], repete: 'mensal' }),
    r('re-5', { tipo: 'equipe', titulo: 'Atendimento da semana', quando: em(2, '09:30'), donoId: atende, pessoas: [junior, suporte], equipeId: 'eq-atendimento', repete: 'semanal' }),
    r('re-6', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(junior)}`, quando: em(-1, '16:00'), donoId: dono, pessoas: [junior], repete: 'quinzenal' }),
    r('re-7', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(tec)}`, quando: em(-14, '14:00'), donoId: dono, pessoas: [tec], situacao: 'feita', fatos: ['A triagem baixou o custo por conversa', 'Dois pedidos ficaram parados esperando informação do cliente'], decisoes: ['Todo agente novo entra com pelo menos quatro testes'], anotacoes: 'Está puxando muita coisa sozinho. Combinar o que passar adiante.' }),
    r('re-8', { tipo: 'diretoria', titulo: 'Reunião da diretoria', quando: em(-6, '09:00'), duracaoMin: 60, donoId: dono, pessoas: [socio], situacao: 'feita', fatos: ['O caixa fecha o mês positivo', 'Atendimento é a área com mais pedido fora do prazo'], decisoes: ['Só construir agente novo quando três empresas disserem que pagam', 'Aprovar verba de anúncio uma vez por semana'] }),
    r('re-9', { tipo: 'carreira', titulo: `Carreira de ${nome(atende)}`, quando: em(-40, '10:00'), duracaoMin: 45, donoId: UAI ? socio : dono, pessoas: [atende], situacao: 'feita', fatos: ['Quer cuidar de uma equipe em 2027'], decisoes: ['Passa a conduzir a reunião semanal do atendimento'] }),
    r('re-10', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(suporte)}`, quando: em(-37, '11:00'), donoId: dono, pessoas: [suporte], situacao: 'feita', fatos: ['Está aprendendo a mexer nos agentes'], decisoes: [] }),
    r('re-11', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(vende)}`, quando: em(-8, '11:00'), donoId: UAI ? dono : socio, pessoas: [vende], situacao: 'feita', fatos: ['Fechou dois negócios no mês'], decisoes: [], repete: 'quinzenal' }),
    r('re-12', { tipo: 'um_a_um', titulo: `1 a 1 com ${nome(socio)}`, quando: em(-11, '17:00'), donoId: dono, pessoas: [socio], situacao: 'feita', fatos: ['A proposta de parceria precisa de revisão'], decisoes: [] }),
  ]
  const combinados: Combinado[] = [
    c('cb-1', tec, UAI ? 'Subir os testes novos do Copiloto' : 'Terminar a base de conhecimento da pousada', dia(3), { reuniaoId: 're-7', adiado: 1 }),
    c('cb-2', dono, UAI ? 'Decidir o preço do plano para grupos' : 'Pedir o número de WhatsApp para testes na Meta', dia(-2), { reuniaoId: 're-7' }),
    c('cb-3', tec, 'Escrever quatro testes para cada agente novo', dia(5), { reuniaoId: 're-7', situacao: 'feito', feitoEm: new Date(`${dia(6)}T18:00:00`).toISOString() }),
    c('cb-4', socio, 'Levar a proposta de parceria revisada', dia(-1), { reuniaoId: 're-8' }),
    c('cb-5', dono, UAI ? 'Assinar o contrato da Comunidade Pregão BH' : 'Assinar o contrato da Pousada Serena', dia(0), { criadoPorId: socio, clienteId: UAI ? 'pregao' : 'pousada' }),
    c('cb-6', atende, 'Montar a pauta fixa da reunião do atendimento', dia(12), { reuniaoId: 're-9', situacao: 'feito', feitoEm: new Date(`${dia(13)}T12:00:00`).toISOString() }),
    c('cb-7', suporte, 'Publicar uma versão de agente acompanhado', dia(20), { reuniaoId: 're-10' }),
    c('cb-8', fin, 'Conferir a nota da Anthropic de dezembro', dia(0), { criadoPorId: UAI ? dono : socio }),
    c('cb-9', vende, UAI ? 'Mandar a proposta para o grupo de estudo' : 'Mandar a proposta da Loja Ponto Certo', dia(-1), { criadoPorId: UAI ? dono : socio, clienteId: UAI ? 'pregao' : 'loja' }),
    c('cb-10', dono, 'Escrever o que cada pessoa decide sozinha', dia(-6)),
  ]
  const plano = (id: string, pessoaId: string, liderId: string, objetivo: string, porque: string, ate: string, passos: [string, boolean][]): PlanoPessoa => ({ id, contaId: CASA, pessoaId, liderId, objetivo, porque, ate, situacao: 'andando', criadoEm: dia(30), passos: passos.map(([texto, feito], i) => ({ id: `${id}-${i}`, texto, feito })) })
  const cob = (id: string, oque: string, principalId: string, reservaId: string | undefined, situacao: Cobertura['situacao'], obs?: string): Cobertura => ({ id, contaId: CASA, oque, principalId, reservaId, situacao, obs, revistoEm: dia(12) })
  const ini = (id: string, x: Omit<Iniciativa, 'id' | 'contaId' | 'criadaEm'>): Iniciativa => ({ id, contaId: CASA, criadaEm: dia(25), ...x })
  return {
    reunioes, combinados,
    desenvolvimento: [
      plano('pd-1', tec, dono, 'Conduzir a reunião com o cliente sozinho', 'O cliente confia mais quando fala com quem constrói', dia(-45), [['Assistir a duas reuniões', true], ['Apresentar os testes para um cliente', true], ['Conduzir uma reunião com acompanhamento', false], ['Conduzir sozinho', false]]),
      plano('pd-2', atende, UAI ? socio : dono, 'Liderar a equipe de atendimento', 'Pediu para cuidar de gente em 2027', dia(-60), [['Conduzir a reunião da semana', true], ['Fazer o primeiro 1 a 1 da equipe', false], ['Escrever como a equipe decide prioridade', false]]),
      plano('pd-3', vende, UAI ? dono : socio, 'Vender por diagnóstico, não por preço', 'As propostas saem antes de entender o problema', dia(-30), [['Montar um roteiro de perguntas', true], ['Usar em três conversas', false]]),
    ],
    coberturas: [
      cob('co-1', 'Publicar versão de agente', tec, suporte, 'treinando', 'Falta acompanhar uma publicação inteira'),
      cob('co-2', 'Fechar as faturas do mês', fin, undefined, 'descoberto'),
      cob('co-3', 'Responder cliente fora do horário', atende, junior, 'coberto'),
      cob('co-4', 'Cuidar do servidor e das cópias', dono, tec, 'treinando'),
    ],
    iniciativas: [
      ini('iv-1', { titulo: UAI ? 'Plano para grupos de estudo' : 'Agente de orçamento para lojas', porque: UAI ? 'Um grupo traz vários assinantes de uma vez' : 'Três lojas pediram a mesma coisa em um mês', medida: UAI ? 'Grupos pagando' : 'Lojas que pagam', alvo: '3 até fevereiro', agora: '1', donoId: socio, provarAte: dia(-40), situacao: 'validando' }),
      ini('iv-2', { titulo: 'Revisar as conversas com o auditor toda semana', porque: 'As mesmas perguntas ficam sem resposta', medida: 'Conversas em que o agente não soube', alvo: 'menos de 10%', agora: '14%', donoId: tec, provarAte: dia(2), situacao: 'validando' }),
      ini('iv-3', { titulo: UAI ? 'Resumo de mercado em áudio' : 'Site pronto em sete dias', porque: 'Dá uma porta de entrada mais barata', medida: 'Pessoas que pedem', alvo: '5 em 30 dias', donoId: dono, provarAte: dia(-30), situacao: 'ideia' }),
      ini('iv-4', { titulo: 'Anúncio em vídeo de 60 segundos', porque: 'Testar um formato mais barato', medida: 'Custo por contato', alvo: 'até R$ 12', agora: 'R$ 21', donoId: UAI ? junior : 'u-livia', provarAte: dia(10), situacao: 'parada', aprendizado: 'O vídeo traz gente, mas quem chama no WhatsApp vem da imagem com o preço.' }),
    ],
  }
}
