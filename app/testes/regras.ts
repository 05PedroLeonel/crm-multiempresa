// Confere o Painel de Acessos: cada ação do sistema contra cada perfil de exemplo.
// Rodar: npm test. A publicação para se algum caso falhar.
import { bancoInicial } from '../src/data/seed'
import { ACESSO_VAZIO, TABELAS, type Privilegio, type TabelaId } from '../src/lib/acessos'
import { COMPORTAMENTO } from '../src/lib/acoes'
import * as ch from '../src/lib/chamados'
import { TABELAS_META } from '../src/lib/metadados'
import { encaminhar, receberLead, leadDeTeste } from '../src/lib/marketing'
import { dia, novoId } from '../src/lib/datas'
import { agoraEm, horariosLivres } from '../src/lib/agenda'
import { aprovarSugestao, colocarNoAr, criarDoModelo, mudarConversa, novaFala, novoRascunho, configDe, publicar, versaoNoAr, voltarPara } from '../src/lib/operacao'
import * as R from '../src/lib/regras'
import type { Agendamento, Banco, Chamado, Conversa, Fala, Implantacao, Membro } from '../src/types'

const B0 = bancoInicial()
// Os quatro perfis do portal na mesma empresa, para testar cada um
const extra = (id: string, nome: string, papel: Membro['papel']): Membro => ({ ...B0.membros.find((m) => m.id === 'm-cli-rec')!, id, nome, email: `${id}@clinica.exemplo`, papel })
const B: Banco = { ...B0, membros: [...B0.membros, extra('m-cli-ges', 'Gestor da clínica', 'gestor'), extra('m-cli-lei', 'Só leitura da clínica', 'leitura')] }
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
function caso(nome: string, quem: string[], f: (b: Banco, m: Membro) => Banco, efeitos: (keyof Banco)[] = [], perfis = LN, base: Banco = B) {
  if (perfis === LN && base === B) todosOsCasos.push({ nome, f, efeitos })
  for (const n of perfis) {
    const m = eu(n)
    const nao = R.conferir(base, f(base, m), m, efeitos)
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
caso('assinar contrato pela LN (marca o item da implantação)', JUR, (b) => muda(muda(b, 'contratos', 'ct-pou-a2', { status: 'assinado' }), 'implantacoes', 'im-5', { checklist: [] }), ['implantacoes', 'contas'])
caso('gerar fatura com implantação (marca como cobrada)', FIN, (b) => muda(poe(b, 'faturas', { ...B.faturas[0], id: 'x' }), 'contratos', 'ct-pou-a2', { implantacaoCobrada: true }), ['contratos'])
caso('registrar pedido LGPD', ['pedro', 'davi', 'julia', 'marina'], (b) => poe(b, 'lgpd', { ...B.lgpd[1], id: 'x' }))
caso('assumir pedido LGPD', JUR, (b, m) => muda(b, 'lgpd', 'lg-2', { responsavelId: m.id }))
caso('concluir pedido LGPD', JUR, (b) => muda(b, 'lgpd', 'lg-1', { status: 'concluida' }))
caso('pausar agente', N2, (b) => muda(b, 'agentes', 'ag-ana-site', { status: 'pausado' }))
caso('trocar chave do agente', IA, (b) => muda(b, 'agentes', 'ag-ana-site', { chave: 'x' }))
caso('registrar incidente', ['pedro', 'davi', 'julia', 'bruno', 'leo'], (b) => poe(b, 'incidentes', { ...B.incidentes[0], id: 'x' }))
caso('assumir incidente', N2, (b, m) => muda(b, 'incidentes', 'in-1', { responsavelId: m.id }))
caso('resolver incidente', N2, (b) => muda(b, 'incidentes', 'in-1', { resolvido: true, correcao: 'Horário corrigido na base' }))
caso('resolver incidente sem dizer o que corrigiu', [], (b) => muda(b, 'incidentes', 'in-1', { resolvido: true }))
caso('mudar o aviso que o cliente já leu', [], (b) => muda(b, 'incidentes', 'in-3', { aviso: { texto: 'outro', quando: '' } }))
caso('apagar incidente', [], (b) => ({ ...b, incidentes: [] }))
caso('marcar checklist da implantação', IA, (b) => muda(b, 'implantacoes', 'im-1', { checklist: [] }))
caso('assumir implantação', IA, (b, m) => muda(b, 'implantacoes', 'im-4', { responsavelId: m.id }))
caso('passar implantação para quem não implanta', [], (b) => muda(b, 'implantacoes', 'im-4', { responsavelId: 'u-carla' }))

// ---------- Modelos, versões e testes dos agentes ----------
const SUP = ['pedro', 'bruno', 'leo'] // quem edita agentes: Suporte Técnico e Técnico de IA
const mo = (id: string) => B.modelosagente.find((m) => m.id === id)!
const ag = (id: string) => B.agentes.find((a) => a.id === id)!
const vs = (agente: string, n: number) => B.versoes.find((v) => v.agenteId === agente && v.numero === n)!
caso('criar modelo de agente', IA, (b) => poe(b, 'modelosagente', { ...mo('mo-atendimento'), id: 'x', situacao: 'planejado' }))
caso('mudar modelo de agente', IA, (b) => muda(b, 'modelosagente', 'mo-leads', { resumo: 'x' }))
caso('apagar modelo de agente', [], (b) => tira(b, 'modelosagente', 'mo-leads'))
caso('começar a construir sem três empresas interessadas', [], (b) => muda(b, 'modelosagente', 'mo-retomada', { situacao: 'construindo' }))
caso('salvar rascunho do agente', SUP, (b) => poe(b, 'versoes', novoRascunho(b, ag('ag-pet-agenda'), configDe(versaoNoAr(b, ag('ag-pet-agenda'))!), 'x')))
caso('publicar versão que passou nos testes', SUP, (b) => publicar(b, ag('ag-ana-site'), vs('ag-ana-site', 3)))
caso('publicar versão que não passa nos testes', [], (b) => publicar({ ...b, versoes: b.versoes.map((v) => (v.id === vs('ag-ana-site', 3).id ? { ...v, base: [] } : v)) }, ag('ag-ana-site'), { ...vs('ag-ana-site', 3), base: [] }))
caso('voltar para a versão anterior', SUP, (b) => voltarPara(b, ag('ag-ana-site'), vs('ag-ana-site', 1), 'preço errado', 'x'))
caso('voltar sem dizer o motivo', [], (b) => voltarPara(b, ag('ag-ana-site'), vs('ag-ana-site', 1), '', 'x'))
caso('mudar a versão que está no ar', [], (b) => muda(b, 'versoes', vs('ag-ana-site', 2).id, { instrucoes: 'x' }))
caso('apagar versão que já foi ao ar', [], (b) => tira(b, 'versoes', vs('ag-ana-site', 1).id))
caso('criar teste para o agente', SUP, (b) => poe(b, 'testes', { ...B.testes[0], id: 'x' }))
caso('mudar o limite de gasto', SUP, (b) => muda(b, 'agentes', 'ag-ana-site', { limiteGasto: 30 }))
caso('deixar agente sem limite de gasto', [], (b) => muda(b, 'agentes', 'ag-ana-site', { limiteGasto: 0 }))
caso('apagar agente', [], (b) => tira(b, 'agentes', 'ag-ana-site'))
caso('ligar agente sem terminar a implantação', [], (b) => muda(b, 'agentes', 'ag-pousada-site', { status: 'ativo' }))
caso('trocar a versão no ar sem publicar', [], (b) => muda(b, 'agentes', 'ag-ana-site', { versao: 3 }))
caso('agente novo já nascendo no ar', [], (b) => { const n = criarDoModelo(b, { contaId: 'clinica', contratoId: 'ct-cli-a1', planoId: 'agente-whatsapp', modeloId: 'mo-atendimento', autor: 'x' }); return { ...b, agentes: [...b.agentes, { ...n.agente, status: 'ativo' }] } }, ['agentes'])

// ---------- Implantação ----------
const imp = (id: string) => B.implantacoes.find((i) => i.id === id)!
const decide = (situacao: 'aprovada' | 'ajustes') => (_: Banco, m: Membro) => ({ homologacao: { situacao, quando: 'x', por: m.nome } })
caso('aprovar o agente no lugar do cliente', [], (b, m) => muda(b, 'implantacoes', 'im-5', decide('aprovada')(b, m)))
caso('apagar implantação', [], (b) => tira(b, 'implantacoes', 'im-1'))
caso('colocar no ar sem o cliente aprovar', [], (b) => colocarNoAr(b, imp('im-5')), ['agentes', 'versoes'])
{
  // Contrato assinado e cliente aprovou: agora quem cuida da implantação coloca no ar
  const pronta: Implantacao = { ...imp('im-5'), checklist: imp('im-5').checklist.map((c) => ({ ...c, feito: true })), homologacao: { situacao: 'aprovada', quando: 'x', por: 'Sílvia Ramos' } }
  const b2: Banco = { ...muda(B, 'contratos', 'ct-pou-a2', { status: 'assinado' }), implantacoes: B.implantacoes.map((i) => (i.id === 'im-5' ? pronta : i)) }
  caso('colocar no ar depois que o cliente aprovou', IA, (b) => colocarNoAr(b, pronta), ['agentes', 'versoes'], LN, b2)
}

// ---------- Conversas ----------
const espera1 = B.conversas.find((c) => c.situacao === 'esperando' && c.contaId === 'clinica')!, doAgente = B.conversas.find((c) => c.situacao === 'agente' && c.contaId === 'clinica')!
const assumeCv = (b: Banco, m: Membro, c: Conversa) => mudarConversa(b, c.id, { situacao: 'pessoa', assumidaPor: m.id }, [novaFala(c, 'sistema', 'Sistema', 'assumiu')])
const respondeCv = (c: Conversa, x: Partial<Fala> = {}) => (b: Banco, m: Membro) => ({ ...assumeCv(b, m, c), falas: [...b.falas, { ...novaFala(c, 'pessoa', m.nome, 'oi'), ...x }] })
caso('assumir conversa', SUP, (b, m) => assumeCv(b, m, espera1))
caso('responder conversa que assumiu', SUP, respondeCv(espera1))
caso('responder sem assumir', [], (b, m) => ({ ...b, falas: [...b.falas, novaFala(doAgente, 'pessoa', m.nome, 'oi')] }))
caso('escrever como se fosse o agente', [], respondeCv(espera1, { de: 'agente' }))
caso('escrever em nome de outra pessoa', [], respondeCv(espera1, { autor: 'Outra Pessoa' }))
caso('assumir conversa em nome de outra pessoa', [], (b) => muda(b, 'conversas', espera1.id, { situacao: 'pessoa', assumidaPor: 'u-carla' }))
caso('guardar resposta pronta', SUP, (b) => poe(b, 'prontas', { id: 'x', contaId: 'clinica', titulo: 'x', texto: 'x' }))
caso('apagar conversa do cliente', [], (b) => tira(b, 'conversas', espera1.id))
const velha = B.conversas.find((c) => c.canal === 'whatsapp' && c.situacao === 'encerrada' && c.autorizou && !c.pediuParar && Date.now() - new Date(c.ultimaDoClienteEm).getTime() > 25 * 3600000)!
const aprovado = B.modelosmsg.find((m) => m.contaId === velha.contaId && m.situacao === 'aprovado')!
caso('responder livre depois de 24 horas', [], respondeCv(velha))
caso('mandar modelo aprovado depois de 24 horas', SUP, respondeCv(velha, { modeloMsgId: aprovado.id }))
const parou = B.conversas.find((c) => c.pediuParar)!
caso('mandar mensagem para quem pediu para parar', [], respondeCv(parou, { modeloMsgId: B.modelosmsg.find((m) => m.contaId === parou.contaId)?.id }))
caso('fazer a pessoa voltar a aceitar mensagem', [], (b) => muda(b, 'conversas', parou.id, { pediuParar: false }))

// ---------- Agenda ----------
const AGENDA = ['pedro', 'davi', 'julia', 'bruno', 'leo']
const agd = B.agendas.find((a) => a.contaId === 'clinica')!, agora = agoraEm(agd.fuso)
const livre = horariosLivres(agd, B.agendamentos, { servicoId: agd.servicos[0].id }, agora, 1)[0]
const ocupado = B.agendamentos.find((a) => a.contaId === 'clinica' && a.status === 'marcado' && a.inicio > agora)!
const horario = (x: Partial<Agendamento>): Agendamento => ({ id: 'x', contaId: 'clinica', servicoId: agd.servicos[0].id, profissionalId: livre.profissionalId, pessoa: 'Fulana', telefone: '', inicio: livre.inicio, fim: livre.fim, status: 'marcado', origem: 'pessoa', criadoEm: agora, remarcacoes: 0, ...x })
caso('marcar horário livre', AGENDA, (b) => poe(b, 'agendamentos', horario({})))
caso('marcar em cima de outro horário', [], (b) => poe(b, 'agendamentos', horario({ profissionalId: ocupado.profissionalId, inicio: ocupado.inicio, fim: ocupado.fim })))
caso('dois clientes no mesmo horário livre', [], (b) => poe(poe(b, 'agendamentos', horario({})), 'agendamentos', horario({ id: 'y', pessoa: 'Beltrana' })))
caso('marcar no feriado', [], (b) => poe(b, 'agendamentos', horario({ inicio: `${agd.feriados.find((f) => f.data > agora.slice(0, 10))!.data}T09:00`, fim: `${agd.feriados.find((f) => f.data > agora.slice(0, 10))!.data}T09:30` })))
caso('marcar no passado', [], (b) => poe(b, 'agendamentos', horario({ inicio: `${dia(1)}T09:00`, fim: `${dia(1)}T09:30` })))
caso('marcar fora do horário de quem atende', [], (b) => poe(b, 'agendamentos', horario({ inicio: `${livre.inicio.slice(0, 10)}T03:00`, fim: `${livre.inicio.slice(0, 10)}T03:30` })))
caso('cancelar horário', AGENDA, (b) => muda(b, 'agendamentos', ocupado.id, { status: 'cancelado' }))
caso('apagar horário', [], (b) => tira(b, 'agendamentos', ocupado.id))
caso('configurar a agenda do cliente', AGENDA, (b) => muda(b, 'agendas', agd.id, { politica: 'x' }))

// ---------- Execuções, auditor, fornecedores e regras dos agentes ----------
const erro = B.eventos.find((e) => e.situacao === 'parado')!
caso('mandar tentar de novo', SUP, (b) => muda(b, 'eventos', erro.id, { situacao: 'tentando', tentativas: 0 }))
caso('reescrever o que falhou', [], (b) => muda(b, 'eventos', erro.id, { detalhe: 'x' }))
caso('inventar erro na fila', [], (b) => poe(b, 'eventos', { ...erro, id: 'x' }))
const suj = B.avaliacoes.find((a) => a.situacao === 'nova' && a.sugestao)!
caso('aprovar sugestão do auditor', IA, (b) => aprovarSugestao(b, suj, 'Atendemos sim.', 'x'), ['versoes', 'testes'])
caso('incluir fornecedor', JUR, (b) => poe(b, 'fornecedores', { ...B.fornecedores[0], id: 'x' }))
const regra = (m: object) => (b: Banco) => ({ ...b, config: { ...b.config, agentes: { ...b.config.agentes, ...m } } })
caso('mudar por quanto tempo guardamos as conversas', JUR, regra({ guardaDias: 90 }))
caso('mudar o prazo de guarda de um cliente', JUR, (b) => muda(b, 'contas', 'clinica', { guardaDias: 90 }))
caso('mudar as regras gerais dos agentes', ['pedro'], regra({ avisoIA: 'x' }))
caso('mudar consumo na mão', [], (b) => muda(b, 'consumo', B.consumo[0].id, { respostas: 0 }))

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
const CLI = ['m-cli-adm', 'm-cli-ges', 'm-cli-rec', 'm-cli-lei', 'm-pousada']
const noPortal = (nome: string, quem: string[], f: (b: Banco, m: Membro) => Banco, efeitos: (keyof Banco)[] = []) => caso(`portal: ${nome}`, quem, f, efeitos, CLI)
noPortal('abrir chamado da própria empresa', ['m-cli-adm', 'm-cli-ges', 'm-pousada'], (b, m) => abre({ contaId: m.contaId, origem: 'externo', canal: 'portal', tipo: 'suporte', equipeId: 'eq-atendimento' })(b, m))
noPortal('abrir chamado em nome de outra empresa', [], (b, m) => abre({ contaId: 'uai', origem: 'externo', canal: 'portal', tipo: 'suporte', equipeId: 'eq-atendimento' })(b, m))
noPortal('responder chamado da clínica', ['m-cli-adm', 'm-cli-ges'], (b, m) => ch.responderComoSolicitante(b, chamado('ch-13'), m, 'segue'))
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
noPortal('cadastrar contato da clínica', ['m-cli-adm', 'm-cli-ges', 'm-cli-rec'], (b) => poe(b, 'contatos', { ...B.contatos[0], id: 'x', contaId: 'clinica' }))
noPortal('mudar valor do contrato', [], (b) => muda(b, 'contratos', 'ct-cli-a1', { valorMensal: 1 }))
noPortal('entrar na equipe da LN', [], (b, m) => poe(b, 'membros', { ...eu('carla'), id: 'x', contaId: m.contaId }))
noPortal('mudar as regras da LN', [], (b) => ({ ...b, config: { ...b.config } }))
const ATENDE = ['m-cli-adm', 'm-cli-ges', 'm-cli-rec'], CUIDA = ['m-cli-adm', 'm-cli-ges']
noPortal('assumir conversa da clínica', ATENDE, (b, m) => assumeCv(b, m, espera1))
noPortal('responder conversa que assumiu', ATENDE, respondeCv(espera1))
noPortal('responder sem assumir', [], (b, m) => ({ ...b, falas: [...b.falas, novaFala(doAgente, 'pessoa', m.nome, 'oi')] }))
noPortal('escrever como se fosse o agente', [], respondeCv(espera1, { de: 'agente' }))
noPortal('mandar mensagem livre depois de 24 horas', [], respondeCv(velha))
noPortal('guardar resposta pronta', ATENDE, (b) => poe(b, 'prontas', { id: 'x', contaId: 'clinica', titulo: 'x', texto: 'x' }))
noPortal('marcar horário na agenda', ATENDE, (b) => poe(b, 'agendamentos', horario({})))
noPortal('marcar em cima de outro horário', [], (b) => poe(b, 'agendamentos', horario({ profissionalId: ocupado.profissionalId, inicio: ocupado.inicio, fim: ocupado.fim })))
noPortal('apagar horário', [], (b) => tira(b, 'agendamentos', ocupado.id))
noPortal('configurar a agenda', CUIDA, (b) => muda(b, 'agendas', agd.id, { politica: 'x' }))
noPortal('tirar a agenda do ar', [], (b) => muda(b, 'agendas', agd.id, { foraDoAr: true }))
noPortal('pausar o próprio agente', CUIDA, (b) => muda(b, 'agentes', 'ag-clinica-whats', { status: 'pausado', pausadoPor: 'cliente' }))
noPortal('pausar agente de outra empresa', [], (b) => muda(b, 'agentes', 'ag-ana-site', { status: 'pausado', pausadoPor: 'cliente' }))
noPortal('mudar o limite de gasto', [], (b) => muda(b, 'agentes', 'ag-clinica-whats', { limiteGasto: 999 }))
noPortal('mudar a base do agente', [], (b) => muda(b, 'versoes', vs('ag-clinica-whats', 3).id, { base: [] }))
noPortal('mudar os testes do agente', [], (b) => tira(b, 'testes', B.testes.find((t) => t.contaId === 'clinica')!.id))
noPortal('aprovar o próprio agente', ['m-pousada'], (b, m) => muda(b, 'implantacoes', 'im-5', decide('aprovada')(b, m)))
noPortal('pedir ajustes no próprio agente', ['m-pousada'], (b, m) => muda(b, 'implantacoes', 'im-5', decide('ajustes')(b, m)))
noPortal('aprovar em nome de outra pessoa', [], (b) => muda(b, 'implantacoes', 'im-5', { homologacao: { situacao: 'aprovada', quando: 'x', por: 'Outra' } }))
noPortal('marcar o checklist da LN', [], (b) => muda(b, 'implantacoes', 'im-5', { checklist: [] }))
noPortal('registrar pedido de titular', ['m-cli-adm', 'm-pousada'], (b, m) => poe(b, 'lgpd', { id: 'x', contaId: m.contaId, titular: 'x', email: 'x', tipo: 'exclusao', status: 'aberta', abertaEm: dia(0), prazo: dia(-15) }))
noPortal('fechar pedido de titular sozinho', [], (b) => muda(b, 'lgpd', B.lgpd.find((l) => l.contaId === 'clinica')!.id, { status: 'concluida' }))
noPortal('escrever em outra empresa por automação', [], (b) => poe(b, 'oportunidades', { ...B.oportunidades[0], id: 'x', contaId: 'uai' }), ['oportunidades'])
{
  // Pausado pela LN ou pelo limite: o cliente não religa sozinho. Pausado por ele: religa.
  const pausa = (por: string) => muda(B, 'agentes', 'ag-clinica-whats', { status: 'pausado', pausadoPor: por }), liga = (b: Banco) => muda(b, 'agentes', 'ag-clinica-whats', { status: 'ativo', pausadoPor: undefined })
  caso('portal: religar o que a LN pausou', [], liga, [], CLI, pausa('ln'))
  caso('portal: religar o que parou no limite de gasto', [], liga, [], CLI, pausa('limite'))
  caso('portal: religar o que ele mesmo pausou', CUIDA, liga, [], CLI, pausa('cliente'))
}

// =====================================================================
// A tela e o guarda têm de concordar
// =====================================================================
for (const n of LN) {
  const m = eu(n)
  const q = R.quemE(B, m)
  const api = { pode: (t: TabelaId, p: Privilegio, r: never) => R.pode(q, t, p, r), podeAssumir: (t: TabelaId, r: never) => R.podeAssumir(q, t, r), podeMandarPara: (e: string, p: 'criar' | 'atribuir', t?: TabelaId) => R.podeMandarPara(q, e, p, t), semImpedimento: (f: (b: Banco) => string | null) => f(B) === null }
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

// ---------- Gestão e liderança ----------
const reuniao = (m: Membro, x: object = {}) => ({ id: novoId('re'), contaId: 'ln', tipo: 'geral', titulo: 'Planejamento', quando: `${dia(-3)}T10:00`, duracaoMin: 30, donoId: m.id, pessoas: [], situacao: 'marcada', pauta: [], fatos: [], decisoes: [], ...x })
caso('marcar a reunião que a pessoa conduz', TODOS, (b, m) => poe(b, 'reunioes', reuniao(m)))
caso('marcar reunião em nome da Carla', ['pedro', 'helena', 'carla'], (b, m) => poe(b, 'reunioes', reuniao(m, { donoId: 'u-carla' })))
caso('conversa a dois com mais gente', [], (b, m) => poe(b, 'reunioes', reuniao(m, { tipo: 'um_a_um', pessoas: ['u-joana', 'u-livia'] })))
caso('remarcar a reunião da diretoria', ['pedro', 'helena'], (b) => muda(b, 'reunioes', 're-2', { quando: `${dia(-2)}T11:00` }))
caso('remarcar o 1 a 1 do Pedro com o Leo', ['pedro'], (b) => muda(b, 'reunioes', 're-1', { quando: `${dia(-2)}T11:00` }))
caso('remarcar o 1 a 1 da Helena com a Bruna (nem administrador)', [], (b) => muda({ ...b, reunioes: b.reunioes.map((r) => ({ ...r })) }, 'reunioes', 're-11', { quando: `${dia(-2)}T11:00` }))
caso('pôr assunto próprio na pauta', ['pedro', 'leo'], (b, m) => muda(b, 'reunioes', 're-1', { pauta: [...b.reunioes.find((r) => r.id === 're-1')!.pauta, { id: 'pt-x', texto: 'Meu assunto', quem: m.id }] }))
caso('pôr assunto em nome de outra pessoa', [], (b) => muda(b, 'reunioes', 're-1', { pauta: [...b.reunioes.find((r) => r.id === 're-1')!.pauta, { id: 'pt-x', texto: 'Assunto falso', quem: 'u-carla' }] }))
caso('apagar reunião', [], (b) => tira(b, 'reunioes', 're-2'))
const trato = (m: Membro, x: object = {}) => ({ id: novoId('cb'), contaId: 'ln', texto: 'Ligar para o cliente', donoId: m.id, situacao: 'aberto', origem: 'pessoa', criadoPorId: m.id, criadoEm: new Date().toISOString(), ...x })
caso('criar combinado para si', TODOS, (b, m) => poe(b, 'combinados', trato(m)))
caso('criar combinado para a Júlia', ['pedro', 'helena', 'julia'], (b, m) => poe(b, 'combinados', trato(m, { donoId: 'u-julia' })))
caso('marcar como feito o combinado do Leo', ['pedro', 'helena', 'leo'], (b) => muda(b, 'combinados', 'cb-1', { situacao: 'feito' }))
caso('passar o combinado do Leo para outra pessoa', ['pedro', 'helena'], (b) => muda(b, 'combinados', 'cb-1', { donoId: 'u-carla' }))
caso('criar plano para a Carla', ['pedro', 'helena'], (b, m) => poe(b, 'desenvolvimento', { id: novoId('pd'), contaId: 'ln', pessoaId: 'u-carla', liderId: m.id, objetivo: 'Fechar o mês sozinha', porque: '', passos: [], ate: dia(-30), situacao: 'andando', criadoEm: dia(0) }))
caso('marcar passo do plano do Leo', ['pedro', 'helena', 'leo'], (b) => muda(b, 'desenvolvimento', 'pd-1', { passos: [] }))
caso('trocar o objetivo do plano do Leo', ['pedro', 'helena'], (b) => muda(b, 'desenvolvimento', 'pd-1', { objetivo: 'Outro' }))
caso('dizer quem cobre o fechamento das faturas', ['pedro', 'helena', 'carla'], (b) => muda(b, 'coberturas', 'co-2', { reservaId: 'u-marina', situacao: 'treinando' }))
caso('criar iniciativa própria', TODOS, (b, m) => poe(b, 'iniciativas', { id: novoId('iv'), contaId: 'ln', titulo: 'Teste', porque: '', medida: 'Vendas', alvo: '3', donoId: m.id, provarAte: dia(-30), situacao: 'ideia', criadaEm: dia(0) }))
caso('mudar a iniciativa da Helena', ['pedro', 'helena'], (b) => muda(b, 'iniciativas', 'iv-1', { agora: '2' }))
caso('encerrar iniciativa sem escrever o que aprendeu', [], (b) => muda(b, 'iniciativas', 'iv-1', { situacao: 'parada' }))
caso('desligar uma sentinela', ['pedro', 'helena', 'leo'], (b) => ({ ...b, config: { ...b.config, agentes: { ...b.config.agentes, sentinelas: { vendas: { ligada: false, ia: false } } } } }))
caso('mudar o ritmo dos 1 a 1', ['pedro', 'helena'], (b) => ({ ...b, config: { ...b.config, gestao: { umAUmDias: 7, carreiraDias: 30 } } }))
caso('escrever uma ronda de sentinela', [], (b) => ({ ...b, rondas: b.rondas.slice(1) }))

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
