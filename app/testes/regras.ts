// Confere o Painel de Acessos: cada ação do sistema contra cada perfil de exemplo.
// Rodar: npm test. A publicação para se algum caso falhar.
import { bancoInicial } from '../src/data/seed'
import { ACESSO_VAZIO, TABELAS, type Privilegio, type TabelaId } from '../src/lib/acessos'
import { COMPORTAMENTO } from '../src/lib/acoes'
import * as ch from '../src/lib/chamados'
import { TABELAS_META } from '../src/lib/metadados'
import { encaminhar, receberLead, leadDeTeste } from '../src/lib/marketing'
import { novoId } from '../src/lib/datas'
import * as R from '../src/lib/regras'
import type { Banco, Chamado, Membro } from '../src/types'

const B = bancoInicial()
const LN = ['pedro', 'helena', 'livia', 'bruna', 'rafael', 'davi', 'julia', 'bruno', 'leo', 'carla', 'marina']
const eu = (n: string): Membro => B.membros.find((m) => m.id === (n.startsWith('m-') ? n : `u-${n}`))!
type Lista = { id: string }[]
const muda = (b: Banco, l: keyof Banco, id: string, m: object): Banco => {
  if (!(b[l] as Lista).some((x) => x.id === id)) throw new Error(`não existe ${String(l)} ${id}`)
  return { ...b, [l]: (b[l] as Lista).map((x) => (x.id === id ? { ...x, ...m } : x)) }
}
const poe = (b: Banco, l: keyof Banco, x: object): Banco => ({ ...b, [l]: [x, ...(b[l] as Lista)] })
const tira = (b: Banco, l: keyof Banco, id: string): Banco => ({ ...b, [l]: (b[l] as Lista).filter((x) => x.id !== id) })
const chamado = (id: string) => B.chamados.find((c) => c.id === id)!
const camp = (s: string) => B.campanhas.find((c) => c.status === s)!

let feitos = 0
const falhas: string[] = []
const certo = (ok: boolean, texto: string) => { feitos++; if (!ok) falhas.push(texto) }

// Cada caso: o que a pessoa tenta fazer e quem consegue. Todos os outros têm de ser barrados.
const todosOsCasos: { nome: string; f: (b: Banco, m: Membro) => Banco; efeitos: (keyof Banco)[] }[] = []
function caso(nome: string, quem: string[], f: (b: Banco, m: Membro) => Banco, efeitos: (keyof Banco)[] = [], perfis = LN) {
  if (perfis === LN) todosOsCasos.push({ nome, f, efeitos })
  for (const n of perfis) {
    const m = eu(n)
    const nao = R.conferir(B, f(B, m), m, efeitos)
    certo((nao === null) === quem.includes(n), `${nome}: ${n} ${quem.includes(n) ? `deveria poder, mas: ${nao}` : 'deveria ser barrado e passou'}`)
  }
}
const TODOS = LN
const N1 = ['pedro', 'davi', 'julia'], N2 = ['pedro', 'bruno', 'leo'], CENTRAL = ['pedro', 'davi'], VENDAS = ['pedro', 'bruna', 'rafael'], MKT = ['pedro', 'livia'], JUR = ['pedro', 'marina'], FIN = ['pedro', 'carla'], IA = ['pedro', 'leo']

// ---------- Chamados e ocorrências ----------
const assume = (id: string) => (b: Banco, m: Membro) => ch.mudarChamado(b, id, ch.assumir(chamado(id), m))
caso('assumir na fila do N1', N1, assume('ch-10'))
caso('assumir na fila do Suporte Técnico', N2, assume('ch-12'))
caso('assumir na Central interna', CENTRAL, assume('ch-i10'))
caso('assumir na fila do Técnico de IA', IA, assume('ch-4'))
caso('assumir no Jurídico', JUR, assume('ch-i4'))
caso('assumir no Financeiro', FIN, assume('ch-i5'))
caso('assumir no Comercial', VENDAS, assume('ch-i6'))
caso('assumir no Marketing', MKT, assume('ch-i7'))
caso('resolver do N1', N1, (b) => ch.mudarChamado(b, 'ch-5', ch.resolver(chamado('ch-5'))))
caso('resolver do Suporte Técnico', N2, (b) => ch.mudarChamado(b, 'ch-8', ch.resolver(chamado('ch-8'))))
caso('aguardar solicitante no N1', N1, (b) => ch.mudarChamado(b, 'ch-5', ch.aguardarSolicitante(chamado('ch-5'))))
caso('retomar no N1', N1, (b) => ch.mudarChamado(b, 'ch-11', ch.retomar(chamado('ch-11'))))
caso('escalar do N1 para o N2', N1, (b) => ch.mudarChamado(b, 'ch-10', ch.passarPara(b, chamado('ch-10'), 'eq-n2')))
caso('devolver do N2 para o N1', N2, (b) => ch.mudarChamado(b, 'ch-8', ch.passarPara(b, chamado('ch-8'), 'eq-atendimento')))
caso('N1 passar para o Marketing (fora da lista)', ['pedro'], (b) => ch.mudarChamado(b, 'ch-10', ch.passarPara(b, chamado('ch-10'), 'eq-marketing')))
caso('Jurídico passar para o Comercial', JUR, (b) => ch.mudarChamado(b, 'ch-i4', ch.passarPara(b, chamado('ch-i4'), 'eq-comercial')))
caso('Jurídico passar para o Suporte Técnico (fora da lista)', ['pedro'], (b) => ch.mudarChamado(b, 'ch-i4', ch.passarPara(b, chamado('ch-i4'), 'eq-n2')))
caso('passar para colega da mesma equipe', N1, (b) => ch.mudarChamado(b, 'ch-5', ch.trocarResponsavel(chamado('ch-5'), 'u-davi')))
caso('passar para quem não é da equipe da fila', [], (b) => ch.mudarChamado(b, 'ch-5', ch.trocarResponsavel(chamado('ch-5'), 'u-bruno')))
const abre = (d: Partial<Chamado>) => (b: Banco, m: Membro) => poe(b, 'chamados', ch.novoChamado(b, { contaId: 'ln', titulo: 't', descricao: '', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Outro', prioridade: 'media', equipeId: 'eq-juridico', solicitanteId: m.id, ...d }))
caso('abrir ocorrência para o Jurídico', TODOS.filter((n) => n !== 'bruno'), abre({}))
caso('abrir ocorrência para o Suporte Técnico (liberado a todos)', TODOS, abre({ equipeId: 'eq-n2' }))
caso('abrir ocorrência para a Central interna (liberado a todos)', TODOS, abre({ equipeId: 'eq-central' }))
caso('abrir ocorrência para o Marketing', ['pedro', 'helena', 'livia', 'bruna', 'rafael', 'leo'], abre({ equipeId: 'eq-marketing' }))
caso('abrir ocorrência já com a Lívia', ['pedro', 'helena', 'livia'], abre({ equipeId: 'eq-marketing', responsavelId: 'u-livia' }))
const doCliente = { contaId: 'clinica', tipo: 'suporte', origem: 'externo', canal: 'telefone', solicitanteId: 'm-cli-adm' } as const
caso('abrir chamado de cliente na fila do N1', TODOS.filter((n) => n !== 'livia'), abre({ ...doCliente, equipeId: 'eq-atendimento' }))
caso('abrir chamado de cliente já com a Júlia', ['pedro', 'helena', 'davi', 'julia'], abre({ ...doCliente, equipeId: 'eq-atendimento', responsavelId: 'u-julia' }))
const diz = (id: string, tipo: 'resposta' | 'nota' | 'cliente') => (b: Banco, m: Membro) => ({ ...b, mensagens: [...b.mensagens, { id: 'x', chamadoId: id, autor: m.nome, tipo, texto: 'oi', quando: new Date().toISOString() }] })
caso('responder chamado do N1', N1, diz('ch-5', 'resposta'))
caso('nota interna no Suporte Técnico', N2, diz('ch-8', 'nota'))
caso('quem pediu responder a própria ocorrência', ['pedro', 'davi', 'carla'], (b, m) => ch.responderComoSolicitante(b, chamado('ch-i11'), m, 'só as pagas'))
caso('dar nota ao atendimento', ['rafael'], (b) => ch.mudarChamado(b, 'ch-i3', { avaliacao: 4 }))
caso('apagar conversa', [], (b) => tira(b, 'mensagens', 'ms-1'))

// ---------- Problemas ----------
const pb = (id: string) => B.problemas.find((p) => p.id === id)!
caso('registrar problema na fila do Suporte Técnico', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b, m) => poe(b, 'problemas', { ...pb('pb-1'), id: 'x', criadoPorId: m.id, responsavelId: undefined }))
caso('resolver problema do Suporte Técnico', N2, (b) => ch.andarProblema(b, pb('pb-1'), 'resolvido'), ['chamados', 'mensagens'])
caso('mudar problema do N1', N1, (b) => muda(b, 'problemas', 'pb-4', { causa: 'x' }))
caso('passar problema do N1 para o Suporte Técnico', N1, (b) => muda(b, 'problemas', 'pb-4', ch.passarProblema(b, pb('pb-4'), 'eq-n2')))
caso('passar problema para equipe fora da lista', ['pedro'], (b) => muda(b, 'problemas', 'pb-4', ch.passarProblema(b, pb('pb-4'), 'eq-marketing')))
caso('assumir problema do Suporte Técnico', N2, (b, m) => muda(b, 'problemas', 'pb-2', { responsavelId: m.id }))

// ---------- Acessos ----------
const equipes = (id: string, l: string[], m: object = {}) => (b: Banco) => muda(b, 'membros', id, { equipes: l, ...m })
caso('entregar acesso ao Financeiro', N2, equipes('u-bruna', ['eq-comercial', 'eq-financeiro']))
caso('colocar gente na Diretoria (protegida)', ['pedro'], equipes('u-bruna', ['eq-comercial', 'eq-diretoria']))
caso('colocar gente no Suporte Técnico (dá poder)', ['pedro'], equipes('u-bruna', ['eq-comercial', 'eq-n2']))
caso('tirar alguém da Diretoria', ['pedro'], equipes('u-helena', []))
caso('mudar o próprio acesso', [], (b, m) => muda(b, 'membros', m.id, { equipes: [...m.equipes, 'eq-financeiro'] }))
caso('virar administrador sozinho', [], (b, m) => muda(b, 'membros', m.id, { admin: !m.admin }))
caso('tornar outra pessoa administradora', ['pedro'], (b) => muda(b, 'membros', 'u-joana', { admin: true }))
caso('liberar cadastro novo no Comercial', N2, equipes('u-joana', ['eq-comercial'], { status: 'ativo' }))
caso('liberar cadastro novo na Diretoria', ['pedro'], equipes('u-joana', ['eq-diretoria'], { status: 'ativo' }))
caso('recusar cadastro novo', N2, (b) => muda(b, 'membros', 'u-joana', { status: 'bloqueado' }))
caso('bloquear colaborador', N2, (b) => muda(b, 'membros', 'u-rafael', { status: 'bloqueado' }))
caso('bloquear administrador', [], (b) => muda(b, 'membros', 'u-pedro', { status: 'bloqueado' }))
caso('bloquear gente da Diretoria', ['pedro'], (b) => muda(b, 'membros', 'u-helena', { status: 'bloqueado' }))
const individual = (t: TabelaId, p: Privilegio, n: 1 | 2 | 3) => (b: Banco) => muda(b, 'membros', 'u-bruna', { acessos: { ...ACESSO_VAZIO, tabelas: { [t]: { [p]: n } } } })
caso('acesso individual que alguma equipe comum já dá', N2, individual('faturas', 'ler', 3))
caso('acesso individual para entregar acesso', ['pedro'], individual('usuarios', 'atribuir', 3))
caso('acesso individual ao geral da empresa', ['pedro'], individual('iniciogeral', 'ler', 3))
caso('mudar o que uma equipe acessa', ['pedro'], (b) => muda(b, 'equipes', 'eq-comercial', { acessos: ACESSO_VAZIO }))
caso('mudar para quem a equipe manda', ['pedro'], (b) => muda(b, 'equipes', 'eq-comercial', { enviaPara: [] }))
caso('criar equipe', ['pedro'], (b) => poe(b, 'equipes', { ...B.equipes[1], id: 'x', acessos: ACESSO_VAZIO }))
caso('apagar equipe', ['pedro'], (b) => tira(b, 'equipes', 'eq-central'))
caso('mudar regra de segurança', ['pedro'], (b) => ({ ...b, config: { ...b.config, politicas: { ...b.config.politicas, doisFatores: false } } }))
caso('mudar prazos', ['pedro'], (b) => ({ ...b, config: { ...b.config, sla: { ...b.config.sla, alta: { resposta: 1, solucao: 8 } } } }))
caso('apagar usuário', [], (b) => tira(b, 'membros', 'u-rafael'))

// ---------- Vendas ----------
const op = (id: string) => B.oportunidades.find((o) => o.id === id)!
caso('criar oportunidade', VENDAS, (b, m) => poe(b, 'oportunidades', { ...op('op-1'), id: 'x', donoId: m.id }))
caso('mudar oportunidade de outra pessoa', ['pedro', 'rafael'], (b) => muda(b, 'oportunidades', 'op-4', { etapa: 'proposta' }))
caso('apagar oportunidade', ['pedro', 'bruna'], (b) => tira(b, 'oportunidades', 'op-6'))
caso('assumir lead sem dono', VENDAS, (b, m) => muda(b, 'oportunidades', 'op-5', { donoId: m.id }))
caso('passar oportunidade para colega', VENDAS, (b) => muda(b, 'oportunidades', 'op-4', { donoId: 'u-bruna' }))
caso('passar oportunidade para quem não vende', [], (b) => muda(b, 'oportunidades', 'op-4', { donoId: 'u-davi' }))
caso('ganhar oportunidade (cria conta e contrato)', ['pedro', 'rafael'], (b) => poe(poe(muda(b, 'oportunidades', 'op-4', { etapa: 'ganha', contaId: 'x' }), 'contas', { ...B.contas[2], id: 'x' }), 'contratos', { ...B.contratos[0], id: 'x' }), ['contas', 'contratos'])
caso('criar contrato na mão', [], (b) => poe(b, 'contratos', { ...B.contratos[0], id: 'x' }), [], LN.filter((n) => n !== 'pedro'))
caso('criar conta', VENDAS, (b, m) => poe(b, 'contas', { ...B.contas[2], id: 'x', donoId: m.id }))
caso('passar conta para colega', VENDAS, (b) => muda(b, 'contas', 'clinica', { donoId: 'u-rafael' }))
caso('registrar proposta', VENDAS, (b, m) => poe(b, 'propostas', { ...B.propostas[0], id: 'x', donoId: m.id }))
caso('mudar desconto da conta', VENDAS, (b) => muda(b, 'contas', 'clinica', { desconto: 0.2 }))
caso('mudar valor de contrato', ['pedro'], (b) => muda(b, 'contratos', 'ct-cli-a1', { valorMensal: 1 }))
caso('definir meta', ['pedro', 'helena'], (b) => muda(b, 'metas', 'mt-1', { valor: 1 }))
caso('criar atividade para si', VENDAS, (b, m) => poe(b, 'atividades', { ...B.atividades[0], id: 'x', donoId: m.id }))
caso('concluir atividade do Rafael', ['pedro', 'rafael'], (b) => muda(b, 'atividades', 'at-1', { concluida: true }))
caso('apagar atividade do Rafael', ['pedro', 'rafael'], (b) => tira(b, 'atividades', 'at-1'))
caso('criar proposta numa oportunidade do Rafael', ['pedro', 'rafael'], (b, m) => muda(poe(b, 'propostas', { ...B.propostas[0], id: 'x', oportunidadeId: 'op-4', donoId: m.id }), 'oportunidades', 'op-4', { valorMensal: 9 }))
caso('enviar proposta do Rafael', ['pedro', 'rafael'], (b) => muda(b, 'propostas', 'pr-4', { status: 'enviada' }), ['oportunidades'])

// ---------- Marketing ----------
const noAr = camp('ativa'), espera = camp('aprovacao')
caso('criar campanha', MKT, (b, m) => poe(b, 'campanhas', { ...noAr, id: 'x', status: 'rascunho', responsavelId: m.id }))
caso('aprovar verba', ['pedro', 'helena'], (b) => muda(b, 'campanhas', espera.id, { status: 'pronta', aprovadaPor: 'x' }))
caso('devolver campanha para ajuste', ['pedro', 'helena', 'livia'], (b) => muda(b, 'campanhas', espera.id, { status: 'rascunho' }))
caso('subir verba de campanha no ar', ['pedro', 'helena'], (b) => muda(b, 'campanhas', noAr.id, { orcamentoDiario: noAr.orcamentoDiario * 1.2 }))
caso('baixar verba de campanha no ar', MKT, (b) => muda(b, 'campanhas', noAr.id, { orcamentoDiario: 1 }))
caso('pausar campanha', MKT, (b) => muda(b, 'campanhas', noAr.id, { status: 'pausada' }))
caso('mudar o nome da campanha junto com a aprovação', ['pedro'], (b) => muda(b, 'campanhas', espera.id, { status: 'pronta', nome: 'x' }))
caso('apagar campanha', MKT, (b) => tira(b, 'campanhas', noAr.id))
caso('tirar o responsável da campanha', MKT, (b) => muda(b, 'campanhas', B.campanhas.find((c) => c.responsavelId === 'u-livia')!.id, { responsavelId: undefined }))
caso('apagar criativo', MKT, (b) => tira(b, 'criativos', B.criativos[0].id))
caso('assumir criativo sem dono', MKT, (b, m) => muda(b, 'criativos', B.criativos.find((c) => !c.responsavelId)!.id, { responsavelId: m.id }))
caso('assumir conversa com lead', MKT, (b, m) => muda(b, 'leadsmkt', B.leadsmkt.find((l) => l.status === 'novo' && !l.responsavelId)!.id, { responsavelId: m.id, status: 'conversa' }))
caso('criar criativo', MKT, (b, m) => poe(b, 'criativos', { ...B.criativos[0], id: 'x', responsavelId: m.id }))
caso('aprovar criativo', MKT, (b) => muda(b, 'criativos', B.criativos.find((c) => c.status === 'aprovacao')!.id, { status: 'aprovado' }))
const lead = B.leadsmkt.find((l) => l.status === 'novo')!
caso('mandar lead para Vendas', MKT, (b, m) => encaminhar(b, lead, m, novoId), ['oportunidades', 'contatos'])
caso('registrar contato de anúncio', MKT, (b) => receberLead(b, leadDeTeste(b, novoId)!, novoId), ['oportunidades', 'contatos'])
const mk = (m: object) => (b: Banco) => ({ ...b, config: { ...b.config, marketing: { ...b.config.marketing, ...m } } })
caso('mudar teto da verba', ['pedro', 'helena'], mk({ tetoMensal: 1 }))
caso('mudar conexão com o Meta', MKT, mk({ conectado: true }))
caso('ligar encaminhamento automático', MKT, mk({ encaminharSozinho: !B.config.marketing.encaminharSozinho }))
caso('inventar resultado de anúncio', [], (b) => poe(b, 'desempenho', { ...B.desempenho[0], id: 'x' }))

// ---------- Financeiro, Jurídico e IA ----------
caso('gerar fatura', FIN, (b) => poe(b, 'faturas', { ...B.faturas[0], id: 'x' }))
caso('dar baixa em fatura', FIN, (b) => muda(b, 'faturas', 'fat-ana-0', { status: 'paga' }))
caso('cadastrar custo', FIN, (b) => poe(b, 'custos', { ...B.custos[0], id: 'x' }))
caso('remover custo', FIN, (b) => tira(b, 'custos', 'cu-1'))
caso('assinar contrato pela LN (liga o agente)', JUR, (b) => muda(muda(b, 'contratos', 'ct-pou-a2', { status: 'assinado' }), 'contas', 'pousada', { status: 'ativa' }), ['agentes', 'contas'])
caso('registrar pedido LGPD', ['pedro', 'davi', 'julia', 'marina'], (b) => poe(b, 'lgpd', { ...B.lgpd[1], id: 'x' }))
caso('assumir pedido LGPD', JUR, (b, m) => muda(b, 'lgpd', 'lg-2', { responsavelId: m.id }))
caso('concluir pedido LGPD', JUR, (b) => muda(b, 'lgpd', 'lg-1', { status: 'concluida' }))
caso('pausar agente', N2, (b) => muda(b, 'agentes', 'ag-ana-site', { status: 'pausado' }))
caso('trocar chave do agente', IA, (b) => muda(b, 'agentes', 'ag-ana-site', { chave: 'x' }))
caso('registrar incidente', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b) => poe(b, 'incidentes', { ...B.incidentes[0], id: 'x' }))
caso('assumir incidente', N2, (b, m) => muda(b, 'incidentes', 'in-1', { responsavelId: m.id }))
caso('resolver incidente', N2, (b) => muda(b, 'incidentes', 'in-1', { resolvido: true }))
caso('marcar checklist da implantação', IA, (b) => muda(b, 'implantacoes', 'im-1', { checklist: [] }))
caso('assumir implantação', IA, (b, m) => muda(b, 'implantacoes', 'im-4', { responsavelId: m.id }))
caso('passar implantação para quem não implanta', [], (b) => muda(b, 'implantacoes', 'im-4', { responsavelId: 'u-carla' }))

// ---------- Clientes, conteúdo, painéis ----------
caso('aprovar usuário de cliente', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b) => muda(b, 'membros', 'm-cli-novo', { status: 'ativo' }))
caso('convidar usuário de cliente', ['pedro', 'bruna', 'rafael', 'davi', 'julia'], (b) => poe(b, 'membros', { ...eu('m-cli-rec'), id: 'x' }))
caso('escrever artigo', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b) => poe(b, 'artigos', { ...B.artigos[0], id: 'x' }))
caso('mudar artigo', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b) => muda(b, 'artigos', 'kb-1', { titulo: 'x' }))
caso('apagar artigo', ['pedro'], (b) => tira(b, 'artigos', 'kb-1'))
caso('mexer nos contatos de um cliente', [], (b) => muda(b, 'contatos', 'ctt-cli-0', { nome: 'x' }))
const pn = B.paineis[0]
caso('criar painel só para si', TODOS, (b, m) => poe(b, 'paineis', { ...pn, id: 'x', sistema: false, donoId: m.id }))
caso('publicar painel para todos', IA, (b) => poe(b, 'paineis', { ...pn, id: 'x' }))
caso('criar painel para uma equipe', IA, (b, m) => poe(b, 'paineis', { ...pn, id: 'x', sistema: false, donoId: m.id, equipeId: 'eq-atendimento' }))
caso('mudar painel do sistema', IA, (b) => muda(b, 'paineis', 'pn-at-fila', { nome: 'x' }))
caso('apagar exibição do sistema', IA, (b) => tira(b, 'exibicoes', 'ex-pa-fila'))
caso('criar exibição em nome de outra pessoa', IA, (b) => poe(b, 'exibicoes', { ...B.exibicoes[0], id: 'x', sistema: false, donoId: 'u-joana' }))

// ---------- Portal do cliente ----------
const CLI = ['m-cli-adm', 'm-cli-rec', 'm-pousada']
const noPortal = (nome: string, quem: string[], f: (b: Banco, m: Membro) => Banco) => caso(`portal: ${nome}`, quem, f, [], CLI)
noPortal('abrir chamado da própria empresa', ['m-cli-adm', 'm-pousada'], (b, m) => abre({ contaId: m.contaId, origem: 'externo', canal: 'portal', tipo: 'suporte', equipeId: 'eq-atendimento' })(b, m))
noPortal('abrir chamado em nome de outra empresa', [], (b, m) => abre({ contaId: 'uai', origem: 'externo', canal: 'portal', tipo: 'suporte', equipeId: 'eq-atendimento' })(b, m))
noPortal('responder chamado da clínica', ['m-cli-adm'], (b, m) => ch.responderComoSolicitante(b, chamado('ch-13'), m, 'segue'))
noPortal('abrir chamado direto na fila do suporte técnico', [], (b, m) => abre({ contaId: m.contaId, origem: 'externo', canal: 'portal', tipo: 'suporte', equipeId: 'eq-n2' })(b, m))
noPortal('dar nota no próprio atendimento', ['m-pousada'], (b) => ch.mudarChamado(b, 'ch-9', { avaliacao: 3 }))
noPortal('fechar o chamado sozinho', [], (b) => ch.mudarChamado(b, 'ch-13', { status: 'entregue' }))
noPortal('escrever como se fosse a LN', [], (b) => ({ ...b, mensagens: [...b.mensagens, { id: 'x', chamadoId: 'ch-13', autor: 'x', tipo: 'resposta', texto: 'x', quando: '' }] }))
noPortal('mudar o próprio perfil', [], (b, m) => muda(b, 'membros', m.id, { papel: m.papel === 'admin_cliente' ? 'gestor' : 'admin_cliente' }))
noPortal('virar administrador da LN', [], (b, m) => muda(b, 'membros', m.id, { admin: true }))
noPortal('contratar um plano', ['m-cli-adm', 'm-pousada'], (b, m) => poe(b, 'contratos', { ...B.contratos[0], id: 'x', contaId: m.contaId, tipo: 'anexo', status: 'enviado' }))
noPortal('assinar o contrato pela LN', [], (b, m) => poe(b, 'contratos', { ...B.contratos[0], id: 'x', contaId: m.contaId, tipo: 'anexo', status: 'assinado' }))
noPortal('mudar a prioridade do chamado', [], (b) => ch.mudarChamado(b, 'ch-13', { prioridade: 'baixa' }))
noPortal('ler e mudar a pousada', ['m-pousada'], (b) => ch.mudarChamado(b, 'ch-11', { status: 'desenvolvimento' }))
noPortal('aprovar colega', ['m-cli-adm'], (b) => muda(b, 'membros', 'm-cli-novo', { status: 'ativo' }))
noPortal('cadastrar contato da clínica', ['m-cli-adm', 'm-cli-rec'], (b) => poe(b, 'contatos', { ...B.contatos[0], id: 'x', contaId: 'clinica' }))
noPortal('mudar valor do contrato', [], (b) => muda(b, 'contratos', 'ct-cli-a1', { valorMensal: 1 }))
noPortal('entrar na equipe da LN', [], (b, m) => poe(b, 'membros', { ...eu('carla'), id: 'x', contaId: m.contaId }))
noPortal('mudar as regras da LN', [], (b) => ({ ...b, config: { ...b.config } }))

// =====================================================================
// A tela e o guarda têm de concordar
// =====================================================================
for (const n of LN) {
  const m = eu(n)
  const q = R.quemE(B, m)
  const api = { pode: (t: TabelaId, p: Privilegio, r: never) => R.pode(q, t, p, r), podeAssumir: (t: TabelaId, r: never) => R.podeAssumir(q, t, r), podeMandarPara: (e: string, p: 'criar' | 'atribuir', t?: TabelaId) => R.podeMandarPara(q, e, p, t) }
  // 1) Botão que aparece no painel nunca é barrado depois
  for (const t of TABELAS_META) {
    for (const r of t.linhas(B)) for (const a of COMPORTAMENTO[t.id]?.acoes ?? []) {
      if (!a.disponivel(r, m) || !(a.permitido ? a.permitido(api as never, r) : R.pode(q, a.tabela, a.privilegio, r))) continue
      const nao = R.conferir(B, a.executar(B, r, m), m, a.efeitos)
      certo(nao === null, `${n}: o botão ${a.id} em ${t.id} ${r.id} aparece, mas é barrado: ${nao}`)
    }
  }
  // 2) As listas de "passar para" batem com o guarda, para os dois lados
  for (const c of B.chamados.filter(ch.emAberto)) {
    const filas = R.equipesParaPassar(q, c).map((e) => e.id)
    for (const e of B.equipes.filter((e) => e.fila && e.id !== c.equipeId)) {
      const passou = R.conferir(B, ch.mudarChamado(B, c.id, ch.passarPara(B, c, e.id)), m) === null
      certo(passou === filas.includes(e.id), `${n}: passar ${c.id} para ${e.id}: tela ${filas.includes(e.id)}, guarda ${passou}`)
    }
    const pessoas = R.pessoasPara(q, 'chamados', c).map((x) => x.id)
    for (const x of B.membros.filter((x) => x.tipo === 'interno' && x.status === 'ativo' && x.id !== c.responsavelId)) {
      const passou = R.conferir(B, ch.mudarChamado(B, c.id, ch.trocarResponsavel(c, x.id)), m) === null
      certo(passou === pessoas.includes(x.id), `${n}: atribuir ${c.id} a ${x.id}: tela ${pessoas.includes(x.id)}, guarda ${passou}`)
    }
  }
  // 3) Central de ajuda e novo chamado só oferecem o que passa
  for (const e of B.equipes.filter((e) => e.fila)) {
    const ajuda = R.equipesParaAjuda(q).includes(e)
    if (e.fila!.atende !== 'clientes') certo((R.conferir(B, abre({ equipeId: e.id })(B, m), m) === null) === ajuda, `${n}: pedir ajuda a ${e.id}: tela ${ajuda}`)
    const cli = R.equipesParaCliente(q).includes(e)
    if (e.fila!.atende !== 'interno') certo((R.conferir(B, abre({ ...doCliente, equipeId: e.id })(B, m), m) === null) === cli, `${n}: abrir chamado de cliente em ${e.id}: tela ${cli}`)
  }
}

// =====================================================================
// Quem enxerga qual fila (o seletor de equipe do painel)
// =====================================================================
const filasDe = (n: string, app: 'atendimento' | 'ia' | 'vendas') => R.equipesDoApp(R.quemE(B, eu(n)), app).map((e) => e.id).sort().join(' ')
const espera_ = (n: string, app: 'atendimento' | 'ia' | 'vendas', l: string[]) => certo(filasDe(n, app) === [...l].sort().join(' '), `${n} em ${app}: vê [${filasDe(n, app)}], esperado [${l.join(' ')}]`)
const TRES = ['eq-atendimento', 'eq-n2', 'eq-central']
espera_('pedro', 'atendimento', TRES); espera_('helena', 'atendimento', TRES)
espera_('davi', 'atendimento', ['eq-atendimento', 'eq-central']); espera_('julia', 'atendimento', ['eq-atendimento'])
espera_('bruno', 'atendimento', ['eq-n2']); espera_('leo', 'atendimento', ['eq-n2']); espera_('leo', 'ia', ['eq-ia'])
espera_('bruno', 'ia', []); espera_('bruna', 'atendimento', []); espera_('bruna', 'vendas', ['eq-comercial']); espera_('carla', 'vendas', [])
const vejo = (n: string, id: string) => { const q = R.quemE(B, eu(n)); return R.pode(q, 'chamados', 'ler', chamado(id)) }
certo(!vejo('julia', 'ch-8') && !vejo('davi', 'ch-8'), 'atendimento normal não abre a fila do suporte técnico')
certo(!vejo('bruno', 'ch-10') && !vejo('bruno', 'ch-i10'), 'suporte técnico não abre a fila do atendimento normal nem da central')
const vejoPb = (n: string, id: string, b: Banco = B) => R.pode(R.quemE(b, eu(n)), 'problemas', 'ler', b.problemas.find((p) => p.id === id)! as never)
certo(['pb-1', 'pb-2', 'pb-3'].every((p) => !vejoPb('julia', p) && !vejoPb('davi', p)), 'atendimento normal não abre os problemas do suporte técnico')
certo(!vejoPb('bruno', 'pb-4') && vejoPb('bruno', 'pb-1') && vejoPb('julia', 'pb-4') && vejoPb('helena', 'pb-1'), 'cada equipe vê os próprios problemas e a Diretoria vê todos')
certo(vejoPb('julia', 'pb-2', muda(B, 'problemas', 'pb-2', { criadoPorId: 'u-julia' })), 'quem registrou o problema acompanha')
certo(vejoPb('julia', 'pb-1', muda(B, 'chamados', 'ch-10', { problemaId: 'pb-1' })), 'quem tem ocorrência ligada acompanha o problema de outra equipe')
certo(vejoPb('davi', 'pb-4', muda(B, 'problemas', 'pb-4', ch.passarProblema(B, pb('pb-4'), 'eq-n2'))), 'quem passou o problema adiante acompanha')
certo(!vejo('julia', 'ch-i2'), 'Júlia não abre a Central só porque trabalha com o Davi no N1')
certo(!vejo('bruno', 'ch-i9'), 'Bruno não abre a fila de IA só porque trabalha com o Leo no N2')
const acompanha = (n: string, id: string) => R.porqueAcompanha(R.quemE(B, eu(n)), chamado(id))
certo(acompanha('julia', 'ch-8') === 'passou', 'o N1 acompanha o que escalou')
certo(acompanha('bruna', 'ch-5') === 'conta', 'a dona da conta acompanha o chamado do cliente dela')
certo(acompanha('carla', 'ch-i11') === 'pediu', 'quem pediu acompanha')
certo(acompanha('livia', 'ch-5') === null && acompanha('marina', 'ch-8') === null, 'quem não tem nada a ver não acompanha')

// =====================================================================
// Nenhuma célula de enfeite no Painel de Acessos: cada privilégio, sozinho, tem de liberar alguma coisa
// =====================================================================
{
  const CAMPOS_TODOS = Object.fromEntries(['contas.desconto', 'oportunidades.valor', 'contratos.valor', 'faturas.valor', 'agentes.chave'].map((c) => [c, 3]))
  const tabelasCom = (t: TabelaId, ps: Partial<Record<Privilegio, 3>>) => ({ apps: [], tabelas: { [t]: ps }, campos: CAMPOS_TODOS }) as Membro['acessos']
  const passa = (acessos: Membro['acessos']) => {
    const m: Membro = { ...eu('rafael'), id: 'u-teste', equipes: [], acessos }
    const b = { ...B, membros: [...B.membros, m] }
    return todosOsCasos.filter((c) => { try { return R.conferir(b, c.f(b, m), m, c.efeitos) === null } catch { return false } }).map((c) => c.nome)
  }
  for (const t of TABELAS) for (const p of t.privilegios.filter((x) => x !== 'ler')) {
    const so = passa(tabelasCom(t.id, { ler: 3 }))
    const com = passa(tabelasCom(t.id, { ler: 3, [p]: 3 })).filter((n) => !so.includes(n))
    certo(com.length > 0, `${t.nome} → ${p}: marcar no Painel de Acessos não libera nada`)
  }
}

// Problema resolvido fecha as ocorrências ligadas e avisa
{
  const d = ch.andarProblema(B, pb('pb-1'), 'resolvido')
  certo(ch.ligadosA(d, 'pb-1').every((c) => c.status === 'entregue') && d.mensagens.length === B.mensagens.length + 2, 'resolver o problema fecha as duas ocorrências e avisa')
}
// Pausa: o prazo anda junto com o tempo parado
{
  const c = { ...chamado('ch-11') }
  const agora = Date.now()
  const antes = ch.sla(c, B.config, agora).limSol, depois = ch.sla(c, B.config, agora + 3600000).limSol
  certo(depois - antes === 3600000, 'esperando o solicitante, o prazo anda junto com o relógio')
  const r = { ...c, ...ch.retomar(c) }
  certo(r.status === 'desenvolvimento' && !r.pausadoEm && (r.pausaMs ?? 0) > 0 && ch.sla(r, B.config, agora).limSol === ch.sla(r, B.config, agora + 3600000).limSol, 'retomando, o prazo volta a correr com o desconto da pausa')
}
// Cada ocorrência aberta do Atendimento aparece em uma coluna só do Painel do Agente
{
  const abertas = B.chamados.filter((c) => ch.emAberto(c) && TRES.includes(c.equipeId!))
  for (const c of abertas) {
    const col = [!ch.COM_SOLICITANTE.includes(c.status) && !c.responsavelId, !ch.COM_SOLICITANTE.includes(c.status) && !!c.responsavelId, ch.COM_SOLICITANTE.includes(c.status)].filter(Boolean).length
    certo(col === 1, `${c.id} aparece em ${col} colunas`)
  }
}
// Os números não se repetem
certo(new Set([...B.chamados, ...B.problemas].map((x) => x.numero.slice(3))).size === B.chamados.length + B.problemas.length, 'números de chamados e problemas são únicos')
// Nenhuma equipe tem na matriz um privilégio que não existe mais no catálogo
for (const e of B.equipes) for (const [t, ps] of Object.entries(e.acessos.tabelas)) for (const p of Object.keys(ps ?? {})) certo(!!TABELAS.find((x) => x.id === t)?.privilegios.includes(p as Privilegio), `${e.nome}: ${t}.${p} não existe no Painel de Acessos`)
for (const e of B.equipes) for (const d of e.enviaPara) certo(!!B.equipes.find((x) => x.id === d)?.fila, `${e.nome} manda para ${d}, que não tem fila`)

if (falhas.length) { console.error(`${falhas.length} de ${feitos} conferências falharam:\n- ${falhas.join('\n- ')}`); process.exit(1) }
console.log(`${feitos} conferências do Painel de Acessos, todas certas.`)
