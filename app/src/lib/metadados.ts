// =====================================================================
// Catálogo de tabelas e campos (os "metadados" do CRM, como no Dataverse).
// É daqui que a área Desenvolvimento tira as tabelas, os campos e os tipos
// para montar exibições (filtros salvos) e os painéis.
// =====================================================================
import type { Banco } from '../types'
import { APPS, type AppId, type CampoId, type TabelaId } from './acessos'
import { appDaFila } from './areas'
import { emAberto, ligadosA, passouDoPrazo, prazoDe, sla, NOME_STATUS_PROBLEMA } from './chamados'
import { receitaConta, somaConsumo, ETAPAS_OPORTUNIDADE, NOME_STATUS_CHAMADO, NOME_TIPO } from './formato'
import { PLANOS, planoPorId, EMPRESA_PRINCIPAL } from '../data/seed'
import { escondida } from '../data/edicao'
import { atrasada, falasDe, esperaMin, gastoDe, interessados, janela, NOME_MOTIVO, NOME_STATUS_AGENTE, rascunhoDe, tempoCurto } from './operacao'
import { MODELOS_IA } from './modelosIA'
import { nomeProfissional, nomeServico, quandoFalado } from './agenda'
import { DIFICULDADE, SITUACAO_MODELO } from '../data/modelosAgente'
import { caminho, medir, DESTINOS, NOME_FORMATO, NOME_STATUS_CAMPANHA, NOME_STATUS_CRIATIVO, NOME_STATUS_LEAD, OBJETIVOS } from './marketing'

export type TipoCampo = 'texto' | 'numero' | 'moeda' | 'data' | 'opcao' | 'booleano' | 'referencia'
export type TabelaRef = 'contas' | 'usuarios' | 'equipes' | 'agentes' | 'planos' | 'oportunidades' | 'pessoas' | 'modelosagente' | 'campanhas' | 'projetos' | 'anuncios' | 'criativos' | 'publicos' | 'problemas'

export interface Opcao { valor: string; nome: string }

export interface CampoMeta {
  id: string
  nome: string
  tipo: TipoCampo
  opcoes?: Opcao[]
  ref?: TabelaRef
  sensivel?: CampoId
  calculado?: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ler: (r: any, b: Banco) => unknown
}

export interface TabelaMeta {
  id: string
  nome: string // singular
  plural: string
  descricao: string
  acesso: TabelaId // tabela do Painel de Acessos que controla quem lê
  app: AppId
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  linhas: (b: Banco) => any[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  titulo: (r: any, b: Banco) => string
  // Só nas tabelas que têm fila: diz se o registro é daquela equipe (usado pelo seletor de equipe dos painéis)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  daEquipe?: (r: any, b: Banco, equipeId: string) => boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  alerta?: (r: any, b: Banco) => string | null // etiqueta vermelha no cartão da fila
  campos: CampoMeta[]
}

const op = (m: Record<string, string>): Opcao[] => Object.entries(m).map(([valor, nome]) => ({ valor, nome }))
const DIA = 86400000
const diasEntre = (iso?: string) => (iso ? Math.round((new Date((iso.length === 10 ? iso + 'T12:00:00' : iso)).getTime() - Date.now()) / DIA) : null)

const STATUS_CONTA = op({ ativa: 'Ativa', negociacao: 'Em negociação', pausada: 'Pausada' })
const TIPO_CONTA = op(NOME_TIPO)
const ETAPA_OP = ETAPAS_OPORTUNIDADE.map((e) => ({ valor: e.id, nome: e.nome }))
const ORIGEM_OP = op({ anuncio: 'Anúncio no Meta', cadastro: 'Cadastro no portal', indicacao: 'Indicação', site: 'Site', manual: 'Manual' })
const STATUS_CONTRATO = op({ rascunho: 'Rascunho', enviado: 'Enviado', assinado: 'Assinado', encerrado: 'Encerrado' })
const STATUS_FATURA = op({ aberta: 'Aberta', paga: 'Paga', vencida: 'Vencida' })
const STATUS_CHAMADO = op(NOME_STATUS_CHAMADO)
const STATUS_PROBLEMA = op(NOME_STATUS_PROBLEMA)
const APP_FILA = APPS.filter((a) => a.id !== 'acessos').map((a) => ({ valor: a.id, nome: a.nome }))
const PRIORIDADE = op({ alta: 'Alta', media: 'Média', baixa: 'Baixa' })
const CANAL_CHAMADO = op({ portal: 'Portal', whatsapp: 'WhatsApp', email: 'E-mail', telefone: 'Telefone', interno: 'Interno' })
const SITUACAO_SLA = op({ ok: 'No prazo', risco: 'Perto de vencer', estourado: 'Estourado', cumprido: 'Cumprido', perdido: 'Cumprido com atraso' })
const STATUS_AGENTE = op(NOME_STATUS_AGENTE)
const CANAL_AGENTE = op({ whatsapp: 'WhatsApp', crm: 'CRM', site: 'Site', 'crm+whatsapp': 'CRM + WhatsApp' })
const ETAPA_IMPL = op({ configurar: 'Configurar', testar: 'Testar', homologar: 'Cliente homologa', publicado: 'No ar' })
const TIPO_INCIDENTE = op({ erro: 'Erro', lentidao: 'Lentidão', fora_do_ar: 'Fora do ar', resposta_ruim: 'Resposta ruim' })
const SITUACAO_CONVERSA = op({ agente: 'Com o agente', esperando: 'Esperando uma pessoa', pessoa: 'Com uma pessoa', encerrada: 'Encerrada' })
const MOTIVO_CONVERSA = op(NOME_MOTIVO)
const SITUACAO_EVENTO = op({ tentando: 'Tentando de novo', parado: 'Parado', resolvido: 'Resolvido', descartado: 'Descartado' })
const TIPO_EVENTO = op({ mensagem_recebida: 'Mensagem recebida', enviar_mensagem: 'Enviar mensagem', consultar_agenda: 'Consultar agenda', lembrete: 'Lembrete', cobranca: 'Cobrança' })
const RESULTADO_EXEC = op({ respondida: 'Respondida', transferida: 'Passou para pessoa', recusada: 'Recusada', erro: 'Erro' })
const STATUS_AGENDAMENTO = op({ reservado: 'Segurado', marcado: 'Marcado', confirmado: 'Confirmado', atendido: 'Atendido', faltou: 'Faltou', cancelado: 'Cancelado' })
const SITUACAO_AVAL = op({ nova: 'Para revisar', aprovada: 'Aprovada', descartada: 'Descartada' })
const TIPO_LGPD = op({ acesso: 'Acesso aos dados', correcao: 'Correção', exclusao: 'Exclusão', portabilidade: 'Portabilidade' })
const STATUS_LGPD = op({ aberta: 'Aberto', em_analise: 'Em análise', concluida: 'Concluído', negada: 'Negado' })
const CATEGORIA_CUSTO = op({ infra: 'Infraestrutura', ferramenta: 'Ferramentas', pessoal: 'Pessoal', outros: 'Outros' })
const TIPO_ATIVIDADE = op({ tarefa: 'Tarefa', ligacao: 'Ligação', reuniao: 'Reunião', email: 'E-mail' })
const STATUS_PROPOSTA = op({ rascunho: 'Rascunho', enviada: 'Enviada', aceita: 'Aceita', recusada: 'Recusada' })
const STATUS_MEMBRO = op({ ativo: 'Ativo', pendente: 'Esperando liberação', bloqueado: 'Bloqueado' })
const PAPEL_CLIENTE = op({ admin_cliente: 'Administrador da empresa', gestor: 'Gestor', operador: 'Operador', leitura: 'Só leitura' })

const ref = (id: string, nome: string, r: TabelaRef, ler: CampoMeta['ler']): CampoMeta => ({ id, nome, tipo: 'referencia', ref: r, ler })
const conta = (): CampoMeta => ref('contaId', 'Conta', 'contas', (r) => r.contaId)
const criadoEm = (campo: string, nome = 'Criado em'): CampoMeta => ({ id: campo, nome, tipo: 'data', ler: (r) => r[campo] })

// Tabelas com responsável: o registro é da equipe da fila dele ou, sem fila, da equipe de quem cuida. Sem ninguém, aparece para todas.
const daEquipeDe = (campo: 'donoId' | 'responsavelId'): TabelaMeta['daEquipe'] => (r, b, e) => (r.equipeId ? r.equipeId === e : !r[campo] || !!b.membros.find((m) => m.id === r[campo])?.equipes.includes(e))

const TODAS: TabelaMeta[] = [
  {
    id: 'contas', nome: 'Conta', plural: 'Contas', app: 'vendas', acesso: 'contas', descricao: 'Empresas e pessoas que são clientes ou parceiras',
    linhas: (b) => b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL), titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: TIPO_CONTA.filter((o) => o.valor !== 'principal'), ler: (r) => r.tipo },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_CONTA, ler: (r) => r.status },
      { id: 'desconto', nome: 'Desconto (%)', tipo: 'numero', sensivel: 'contas.desconto', ler: (r) => Math.round(r.desconto * 100) },
      ref('donoId', 'Responsável na LN', 'usuarios', (r) => r.donoId),
      { id: 'codigoConvite', nome: 'Código de convite', tipo: 'texto', ler: (r) => r.codigoConvite },
      { id: 'documento', nome: 'CPF/CNPJ', tipo: 'texto', ler: (r) => r.documento },
      criadoEm('criadaEm', 'Criada em'),
      { id: 'receita', nome: 'Receita mensal', tipo: 'moeda', calculado: true, sensivel: 'faturas.valor', ler: (r, b) => receitaConta(b, r.id) },
      { id: 'agentes', nome: 'Agentes contratados', tipo: 'numero', calculado: true, ler: (r, b) => b.agentes.filter((a) => a.contaId === r.id).length },
      { id: 'usuarios', nome: 'Usuários no portal', tipo: 'numero', calculado: true, ler: (r, b) => b.membros.filter((m) => m.contaId === r.id && m.status === 'ativo').length },
      { id: 'chamadosAbertos', nome: 'Chamados abertos', tipo: 'numero', calculado: true, ler: (r, b) => b.chamados.filter((c) => c.contaId === r.id && emAberto(c)).length },
      { id: 'faturaVencida', nome: 'Tem fatura vencida', tipo: 'booleano', calculado: true, ler: (r, b) => b.faturas.some((f) => f.contaId === r.id && f.status === 'vencida') },
    ],
  },
  {
    id: 'oportunidades', nome: 'Oportunidade', plural: 'Oportunidades', app: 'vendas', acesso: 'oportunidades', descricao: 'Negócios no funil de vendas',
    linhas: (b) => b.oportunidades, titulo: (r) => r.titulo,
    daEquipe: daEquipeDe('donoId'),
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'empresa', nome: 'Empresa', tipo: 'texto', ler: (r) => r.empresa },
      { id: 'contato', nome: 'Contato', tipo: 'texto', ler: (r) => r.contato },
      { id: 'email', nome: 'E-mail do contato', tipo: 'texto', ler: (r) => r.email },
      { id: 'etapa', nome: 'Etapa', tipo: 'opcao', opcoes: ETAPA_OP, ler: (r) => r.etapa },
      { id: 'valorMensal', nome: 'Valor mensal', tipo: 'moeda', sensivel: 'oportunidades.valor', ler: (r) => r.valorMensal },
      { id: 'valorPonderado', nome: 'Valor ponderado (× chance)', tipo: 'moeda', calculado: true, sensivel: 'oportunidades.valor', ler: (r) => r.valorMensal * (ETAPAS_OPORTUNIDADE.find((e) => e.id === r.etapa)?.chance ?? 0) },
      { id: 'chance', nome: 'Chance de fechar (%)', tipo: 'numero', calculado: true, ler: (r) => Math.round((ETAPAS_OPORTUNIDADE.find((e) => e.id === r.etapa)?.chance ?? 0) * 100) },
      ref('planoId', 'Plano de interesse', 'planos', (r) => r.planoId),
      ref('modeloId', 'Agente que a empresa quer', 'modelosagente', (r) => r.modeloId),
      { id: 'origem', nome: 'Origem', tipo: 'opcao', opcoes: ORIGEM_OP, ler: (r) => r.origem },
      ref('campanhaId', 'Campanha de origem', 'campanhas', (r) => r.campanhaId),
      ref('donoId', 'Responsável', 'usuarios', (r) => r.donoId),
      ref('equipeId', 'Fila da equipe', 'equipes', (r) => r.equipeId),
      conta(),
      criadoEm('criadaEm', 'Criada em'),
      { id: 'aberta', nome: 'Em aberto', tipo: 'booleano', calculado: true, ler: (r) => !['ganha', 'perdida'].includes(r.etapa) },
    ],
  },
  {
    id: 'propostas', nome: 'Proposta', plural: 'Propostas', app: 'vendas', acesso: 'propostas', descricao: 'Propostas comerciais',
    linhas: (b) => b.propostas, titulo: (r) => `${r.numero} · ${r.empresa}`,
    daEquipe: daEquipeDe('donoId'),
    campos: [
      { id: 'numero', nome: 'Número', tipo: 'texto', ler: (r) => r.numero },
      { id: 'empresa', nome: 'Empresa', tipo: 'texto', ler: (r) => r.empresa },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_PROPOSTA, ler: (r) => r.status },
      { id: 'total', nome: 'Total mensal', tipo: 'moeda', calculado: true, sensivel: 'oportunidades.valor', ler: (r) => r.itens.reduce((s: number, i: { planoId: string; qtd: number }) => s + (planoPorId(i.planoId)?.preco_mensal ?? 0) * i.qtd, 0) * (1 - r.desconto) },
      { id: 'desconto', nome: 'Desconto (%)', tipo: 'numero', ler: (r) => Math.round(r.desconto * 100) },
      { id: 'itens', nome: 'Quantidade de itens', tipo: 'numero', calculado: true, ler: (r) => r.itens.reduce((s: number, i: { qtd: number }) => s + i.qtd, 0) },
      { id: 'validade', nome: 'Validade', tipo: 'data', ler: (r) => r.validade },
      ref('oportunidadeId', 'Oportunidade', 'oportunidades', (r) => r.oportunidadeId),
      ref('donoId', 'Responsável', 'usuarios', (r) => r.donoId),
      criadoEm('criadaEm', 'Criada em'),
    ],
  },
  {
    id: 'atividades', nome: 'Atividade', plural: 'Atividades', app: 'vendas', acesso: 'atividades', descricao: 'Ligações, reuniões, e-mails e tarefas',
    linhas: (b) => b.atividades, titulo: (r) => r.titulo,
    daEquipe: daEquipeDe('donoId'),
    campos: [
      { id: 'titulo', nome: 'Assunto', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: TIPO_ATIVIDADE, ler: (r) => r.tipo },
      { id: 'quando', nome: 'Data', tipo: 'data', ler: (r) => r.quando },
      { id: 'concluida', nome: 'Concluída', tipo: 'booleano', ler: (r) => r.concluida },
      { id: 'atrasada', nome: 'Atrasada', tipo: 'booleano', calculado: true, ler: (r) => !r.concluida && (diasEntre(r.quando) ?? 0) < 0 },
      ref('donoId', 'Responsável', 'usuarios', (r) => r.donoId),
      ref('oportunidadeId', 'Oportunidade', 'oportunidades', (r) => r.oportunidadeId),
      conta(),
      { id: 'notas', nome: 'Anotações', tipo: 'texto', ler: (r) => r.notas },
    ],
  },
  {
    id: 'metas', nome: 'Meta', plural: 'Metas', app: 'vendas', acesso: 'metas', descricao: 'Metas mensais por vendedor',
    linhas: (b) => b.metas, titulo: (r, b) => `${b.membros.find((m) => m.id === r.donoId)?.nome} · ${r.mes}`,
    daEquipe: daEquipeDe('donoId'),
    campos: [
      ref('donoId', 'Vendedor', 'usuarios', (r) => r.donoId),
      { id: 'mes', nome: 'Mês (AAAA-MM)', tipo: 'texto', ler: (r) => r.mes },
      { id: 'valor', nome: 'Meta', tipo: 'moeda', sensivel: 'oportunidades.valor', ler: (r) => r.valor },
    ],
  },
  {
    id: 'campanhas', nome: 'Campanha', plural: 'Campanhas', app: 'marketing', acesso: 'campanhas', descricao: 'Campanhas de anúncio, com o resultado de cada uma',
    linhas: (b) => b.campanhas, titulo: (r) => r.nome,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      ref('projetoId', 'O que divulga', 'projetos', (r) => r.projetoId),
      { id: 'objetivo', nome: 'Objetivo', tipo: 'opcao', opcoes: Object.entries(OBJETIVOS).map(([valor, o]) => ({ valor, nome: o.nome })), ler: (r) => r.objetivo },
      { id: 'destino', nome: 'Para onde leva', tipo: 'opcao', opcoes: Object.entries(DESTINOS).map(([valor, o]) => ({ valor, nome: o.nome })), ler: (r) => r.destino },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: op(NOME_STATUS_CAMPANHA), ler: (r) => r.status },
      { id: 'orcamentoDiario', nome: 'Verba por dia', tipo: 'moeda', sensivel: 'campanhas.gasto', ler: (r) => r.orcamentoDiario },
      { id: 'inicio', nome: 'Início', tipo: 'data', ler: (r) => r.inicio },
      { id: 'fim', nome: 'Fim', tipo: 'data', ler: (r) => r.fim },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      { id: 'gasto', nome: 'Gasto total', tipo: 'moeda', calculado: true, sensivel: 'campanhas.gasto', ler: (r, b) => medir(b.desempenho.filter((l) => l.campanhaId === r.id), 0).gasto },
      { id: 'contatos', nome: 'Contatos recebidos', tipo: 'numero', calculado: true, ler: (r, b) => b.leadsmkt.filter((l) => l.campanhaId === r.id).length },
      { id: 'custoLead', nome: 'Custo por contato', tipo: 'moeda', calculado: true, sensivel: 'campanhas.gasto', ler: (r, b) => medir(b.desempenho.filter((l) => l.campanhaId === r.id), 0).cpl },
      { id: 'acimaDoLimite', nome: 'Custo por contato acima do limite', tipo: 'booleano', calculado: true, sensivel: 'campanhas.gasto', ler: (r, b) => { const c = medir(b.desempenho.filter((l) => l.campanhaId === r.id), 0).cpl; return c !== null && c > (r.custoLeadMax ?? b.config.marketing.custoLeadMax) } },
      { id: 'vendas', nome: 'Vendas fechadas', tipo: 'numero', calculado: true, ler: (r, b) => caminho(b, b.leadsmkt.filter((l) => l.campanhaId === r.id)).vendas },
      criadoEm('criadaEm', 'Criada em'),
    ],
  },
  {
    id: 'desempenho', nome: 'Resultado do dia', plural: 'Resultado diário dos anúncios', app: 'marketing', acesso: 'campanhas', descricao: 'Gasto, exibições, cliques e contatos por anúncio e por dia',
    linhas: (b) => b.desempenho, titulo: (r, b) => `${b.anuncios.find((a) => a.id === r.anuncioId)?.nome} · ${r.data}`,
    campos: [
      { id: 'data', nome: 'Dia', tipo: 'data', ler: (r) => r.data },
      ref('campanhaId', 'Campanha', 'campanhas', (r) => r.campanhaId),
      ref('anuncioId', 'Anúncio', 'anuncios', (r) => r.anuncioId),
      ref('projetoId', 'O que divulga', 'projetos', (r, b) => b.campanhas.find((c) => c.id === r.campanhaId)?.projetoId),
      { id: 'gasto', nome: 'Gasto', tipo: 'moeda', sensivel: 'campanhas.gasto', ler: (r) => r.gasto },
      { id: 'impressoes', nome: 'Exibições', tipo: 'numero', ler: (r) => r.impressoes },
      { id: 'cliques', nome: 'Cliques', tipo: 'numero', ler: (r) => r.cliques },
      { id: 'leads', nome: 'Contatos', tipo: 'numero', ler: (r) => r.leads },
    ],
  },
  {
    id: 'criativos', nome: 'Criativo', plural: 'Criativos', app: 'marketing', acesso: 'criativos', descricao: 'Imagens, vídeos e textos dos anúncios',
    linhas: (b) => b.criativos, titulo: (r) => r.nome,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'titulo', nome: 'Título do anúncio', tipo: 'texto', ler: (r) => r.titulo },
      ref('projetoId', 'O que divulga', 'projetos', (r) => r.projetoId),
      { id: 'formato', nome: 'Formato', tipo: 'opcao', opcoes: op(NOME_FORMATO), ler: (r) => r.formato },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: op(NOME_STATUS_CRIATIVO), ler: (r) => r.status },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      criadoEm('criadoEm', 'Criado em'),
      { id: 'usos', nome: 'Anúncios que usam', tipo: 'numero', calculado: true, ler: (r, b) => b.anuncios.filter((a) => a.criativoId === r.id).length },
    ],
  },
  {
    id: 'leadsmkt', nome: 'Lead', plural: 'Leads dos anúncios', app: 'marketing', acesso: 'leadsmkt', descricao: 'Contatos que chegaram pelas campanhas',
    linhas: (b) => b.leadsmkt, titulo: (r) => r.nome,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'telefone', nome: 'Telefone', tipo: 'texto', sensivel: 'leadsmkt.contato', ler: (r) => r.telefone },
      { id: 'email', nome: 'E-mail', tipo: 'texto', sensivel: 'leadsmkt.contato', ler: (r) => r.email },
      { id: 'cidade', nome: 'Cidade', tipo: 'texto', ler: (r) => r.cidade },
      ref('campanhaId', 'Campanha', 'campanhas', (r) => r.campanhaId),
      ref('anuncioId', 'Anúncio', 'anuncios', (r) => r.anuncioId),
      { id: 'canal', nome: 'Chegou por', tipo: 'opcao', opcoes: Object.entries(DESTINOS).map(([valor, o]) => ({ valor, nome: o.nome })), ler: (r) => r.canal },
      { id: 'recebidoEm', nome: 'Chegou em', tipo: 'data', ler: (r) => r.recebidoEm },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: op(NOME_STATUS_LEAD), ler: (r) => r.status },
      { id: 'motivo', nome: 'Motivo do descarte', tipo: 'texto', ler: (r) => r.motivo },
      { id: 'mensagem', nome: 'Mensagem', tipo: 'texto', ler: (r) => r.mensagem },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      ref('oportunidadeId', 'Oportunidade', 'oportunidades', (r) => r.oportunidadeId),
    ],
  },
  {
    id: 'chamados', nome: 'Chamado', plural: 'Chamados e ocorrências', app: 'atendimento', acesso: 'chamados', descricao: 'Pedidos de clientes (chamados) e pedidos entre as áreas da LN (ocorrências)',
    linhas: (b) => b.chamados, titulo: (r) => r.titulo,
    daEquipe: (r, _b, e) => r.equipeId === e,
    alerta: (r, b) => (emAberto(r) && passouDoPrazo(r, b.config) ? 'Prazo estourado' : null),
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'numero', nome: 'Número', tipo: 'texto', ler: (r) => r.numero },
      { id: 'quem', nome: 'Cliente ou solicitante', tipo: 'texto', calculado: true, ler: (r, b) => (r.origem === 'interno' ? b.membros.find((m) => m.id === r.solicitanteId)?.nome : b.contas.find((c) => c.id === r.contaId)?.nome) },
      { id: 'prazoAtual', nome: 'Próximo prazo', tipo: 'texto', calculado: true, ler: (r, b) => prazoDe(r, b.config).texto },
      { id: 'vence', nome: 'Vence em', tipo: 'data', calculado: true, ler: (r, b) => prazoDe(r, b.config).vence },
      { id: 'appFila', nome: 'Aplicativo da fila', tipo: 'opcao', opcoes: APP_FILA, calculado: true, ler: (r, b) => appDaFila(b, r.equipeId) },
      { id: 'descricao', nome: 'Descrição', tipo: 'texto', ler: (r) => r.descricao },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: op({ suporte: 'Suporte', sob_medida: 'Sob medida', interno: 'Interno' }), ler: (r) => r.tipo },
      { id: 'origem', nome: 'Origem', tipo: 'opcao', opcoes: op({ externo: 'Chamado de cliente', interno: 'Ocorrência interna' }), ler: (r) => r.origem },
      { id: 'canal', nome: 'Canal', tipo: 'opcao', opcoes: CANAL_CHAMADO, ler: (r) => r.canal },
      { id: 'categoria', nome: 'Categoria', tipo: 'texto', ler: (r) => r.categoria },
      { id: 'nivel', nome: 'Nível', tipo: 'opcao', opcoes: op({ '1': 'N1', '2': 'N2' }), ler: (r) => String(r.nivel) },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_CHAMADO, ler: (r) => r.status },
      { id: 'prioridade', nome: 'Prioridade', tipo: 'opcao', opcoes: PRIORIDADE, ler: (r) => r.prioridade },
      ref('equipeId', 'Fila', 'equipes', (r) => r.equipeId),
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      ref('solicitanteId', 'Solicitante', 'pessoas', (r) => r.solicitanteId),
      conta(),
      criadoEm('criadoEm', 'Aberto em'),
      { id: 'prazo', nome: 'Prazo combinado', tipo: 'data', ler: (r) => r.prazo },
      { id: 'primeiraRespostaEm', nome: 'Primeira resposta em', tipo: 'data', ler: (r) => r.primeiraRespostaEm },
      { id: 'resolvidoEm', nome: 'Resolvido em', tipo: 'data', ler: (r) => r.resolvidoEm },
      { id: 'avaliacao', nome: 'Avaliação (1 a 5)', tipo: 'numero', ler: (r) => r.avaliacao },
      { id: 'aberto', nome: 'Em aberto', tipo: 'booleano', calculado: true, ler: (r) => emAberto(r) },
      ref('problemaId', 'Problema', 'problemas', (r) => r.problemaId),
      { id: 'slaResposta', nome: 'Prazo de resposta', tipo: 'opcao', opcoes: SITUACAO_SLA, calculado: true, ler: (r, b) => sla(r, b.config).resposta },
      { id: 'slaSolucao', nome: 'Prazo de solução', tipo: 'opcao', opcoes: SITUACAO_SLA, calculado: true, ler: (r, b) => sla(r, b.config).solucao },
      { id: 'idadeDias', nome: 'Dias em aberto', tipo: 'numero', calculado: true, ler: (r) => Math.max(0, -(diasEntre(r.criadoEm) ?? 0)) },
      { id: 'mensagens', nome: 'Mensagens na conversa', tipo: 'numero', calculado: true, ler: (r, b) => b.mensagens.filter((m) => m.chamadoId === r.id).length },
      { id: 'valorProjeto', nome: 'Valor do projeto', tipo: 'moeda', sensivel: 'contratos.valor', ler: (r) => r.valorProjeto },
      { id: 'valorMensal', nome: 'Mensalidade do projeto', tipo: 'moeda', sensivel: 'contratos.valor', ler: (r) => r.valorMensal },
    ],
  },
  {
    id: 'problemas', nome: 'Problema', plural: 'Problemas', app: 'atendimento', acesso: 'problemas', descricao: 'Várias ocorrências com a mesma causa: resolve uma vez, resolve todas',
    linhas: (b) => b.problemas, titulo: (r) => r.titulo,
    // O problema interessa à equipe que cuida dele e às que têm ocorrência ligada nele
    daEquipe: (r, b, e) => r.equipeId === e || ligadosA(b, r.id).some((c) => c.equipeId === e),
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'numero', nome: 'Número', tipo: 'texto', ler: (r) => r.numero },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_PROBLEMA, ler: (r) => r.status },
      { id: 'prioridade', nome: 'Prioridade', tipo: 'opcao', opcoes: PRIORIDADE, ler: (r) => r.prioridade },
      { id: 'ligados', nome: 'Ocorrências ligadas', tipo: 'numero', calculado: true, ler: (r, b) => ligadosA(b, r.id).length },
      { id: 'clientes', nome: 'Clientes afetados', tipo: 'numero', calculado: true, ler: (r, b) => new Set(ligadosA(b, r.id).filter((c) => c.origem === 'externo').map((c) => c.contaId)).size },
      ref('equipeId', 'Fila', 'equipes', (r) => r.equipeId),
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      ref('criadoPorId', 'Identificado por', 'usuarios', (r) => r.criadoPorId),
      { id: 'appFila', nome: 'Aplicativo da fila', tipo: 'opcao', opcoes: APP_FILA, calculado: true, ler: (r, b) => appDaFila(b, r.equipeId) },
      { id: 'causa', nome: 'Causa', tipo: 'texto', ler: (r) => r.causa },
      { id: 'contorno', nome: 'O que fazer enquanto isso', tipo: 'texto', ler: (r) => r.contorno },
      { id: 'descricao', nome: 'Descrição', tipo: 'texto', ler: (r) => r.descricao },
      criadoEm('criadoEm', 'Identificado em'),
      { id: 'resolvidoEm', nome: 'Resolvido em', tipo: 'data', ler: (r) => r.resolvidoEm },
      { id: 'aberto', nome: 'Em aberto', tipo: 'booleano', calculado: true, ler: (r) => r.status !== 'resolvido' },
    ],
  },
  {
    id: 'artigos', nome: 'Artigo', plural: 'Artigos de ajuda', app: 'atendimento', acesso: 'artigos', descricao: 'Base de conhecimento e respostas prontas',
    linhas: (b) => b.artigos, titulo: (r) => r.titulo,
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'categoria', nome: 'Categoria', tipo: 'texto', ler: (r) => r.categoria },
      { id: 'publico', nome: 'Visível para clientes', tipo: 'booleano', ler: (r) => r.publico },
      { id: 'usos', nome: 'Vezes usado', tipo: 'numero', ler: (r) => r.usos },
      ref('autorId', 'Autor', 'usuarios', (r) => r.autorId),
      criadoEm('atualizadoEm', 'Atualizado em'),
    ],
  },
  {
    id: 'membrosclientes', nome: 'Usuário de cliente', plural: 'Usuários dos clientes', app: 'atendimento', acesso: 'membrosclientes', descricao: 'Pessoas que entram no portal de cada cliente',
    linhas: (b) => b.membros.filter((m) => m.tipo === 'cliente'), titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'email', nome: 'E-mail', tipo: 'texto', sensivel: 'membrosclientes.email', ler: (r) => r.email },
      { id: 'papel', nome: 'Perfil', tipo: 'opcao', opcoes: PAPEL_CLIENTE, ler: (r) => r.papel },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_MEMBRO, ler: (r) => r.status },
      conta(),
      criadoEm('criadoEm', 'Cadastrado em'),
      { id: 'ultimoAcesso', nome: 'Último acesso', tipo: 'data', ler: (r) => r.ultimoAcesso },
    ],
  },
  {
    id: 'contratos', nome: 'Contrato', plural: 'Contratos', app: 'contratos', acesso: 'contratos', descricao: 'Contrato-mestre e anexos de plano',
    linhas: (b) => b.contratos, titulo: (r, b) => `${b.contas.find((c) => c.id === r.contaId)?.nome ?? ''}: ${r.titulo.replace(/ \(serviço.*\)$/, '')}`,
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: op({ mestre: 'Contrato-mestre', anexo: 'Anexo' }), ler: (r) => r.tipo },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_CONTRATO, ler: (r) => r.status },
      conta(),
      ref('planoId', 'Plano', 'planos', (r) => r.planoId),
      { id: 'inicio', nome: 'Início', tipo: 'data', ler: (r) => r.inicio },
      { id: 'fim', nome: 'Fim', tipo: 'data', ler: (r) => r.fim },
      { id: 'diasParaVencer', nome: 'Dias para vencer', tipo: 'numero', calculado: true, ler: (r) => diasEntre(r.fim) },
      { id: 'renovacaoAutomatica', nome: 'Renova sozinho', tipo: 'booleano', ler: (r) => !!r.renovacaoAutomatica },
      { id: 'valorMensal', nome: 'Valor mensal (cheio)', tipo: 'moeda', sensivel: 'contratos.valor', ler: (r) => r.valorMensal },
      { id: 'valorFinal', nome: 'Valor mensal com desconto', tipo: 'moeda', calculado: true, sensivel: 'contratos.valor', ler: (r) => r.valorMensal * (1 - r.desconto) },
      { id: 'desconto', nome: 'Desconto (%)', tipo: 'numero', ler: (r) => Math.round(r.desconto * 100) },
      { id: 'assinaturas', nome: 'Assinaturas', tipo: 'numero', calculado: true, ler: (r) => r.assinaturas?.length ?? 0 },
    ],
  },
  {
    id: 'lgpd', nome: 'Pedido de titular', plural: 'Pedidos de titulares (LGPD)', app: 'contratos', acesso: 'lgpd', descricao: 'Acesso, correção, portabilidade e exclusão de dados',
    linhas: (b) => b.lgpd, titulo: (r) => `${TIPO_LGPD.find((o) => o.valor === r.tipo)?.nome}: ${r.titular}`,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'titular', nome: 'Titular', tipo: 'texto', ler: (r) => r.titular },
      { id: 'email', nome: 'E-mail do titular', tipo: 'texto', ler: (r) => r.email },
      { id: 'tipo', nome: 'Pedido', tipo: 'opcao', opcoes: TIPO_LGPD, ler: (r) => r.tipo },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_LGPD, ler: (r) => r.status },
      conta(),
      { id: 'abertaEm', nome: 'Aberto em', tipo: 'data', ler: (r) => r.abertaEm },
      { id: 'prazo', nome: 'Prazo', tipo: 'data', ler: (r) => r.prazo },
      { id: 'diasPrazo', nome: 'Dias até o prazo', tipo: 'numero', calculado: true, ler: (r) => diasEntre(r.prazo) },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
    ],
  },
  {
    id: 'faturas', nome: 'Fatura', plural: 'Faturas', app: 'financeiro', acesso: 'faturas', descricao: 'Cobrança mensal das contas',
    linhas: (b) => b.faturas, titulo: (r, b) => `${b.contas.find((c) => c.id === r.contaId)?.nome} · ${r.competencia}`,
    campos: [
      conta(),
      { id: 'competencia', nome: 'Mês de referência', tipo: 'texto', ler: (r) => r.competencia },
      { id: 'valor', nome: 'Valor', tipo: 'moeda', sensivel: 'faturas.valor', ler: (r) => r.valor },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_FATURA, ler: (r) => r.status },
      { id: 'vencimento', nome: 'Vencimento', tipo: 'data', ler: (r) => r.vencimento },
      { id: 'diasAtraso', nome: 'Dias de atraso', tipo: 'numero', calculado: true, ler: (r) => (r.status === 'paga' ? 0 : Math.max(0, -(diasEntre(r.vencimento) ?? 0))) },
      { id: 'itens', nome: 'Itens', tipo: 'texto', ler: (r) => r.itens.map((i: { nome: string }) => i.nome).join(', ') },
      { id: 'tipoConta', nome: 'Tipo da conta', tipo: 'opcao', opcoes: TIPO_CONTA, calculado: true, ler: (r, b) => b.contas.find((c) => c.id === r.contaId)?.tipo },
    ],
  },
  {
    id: 'custos', nome: 'Custo fixo', plural: 'Custos fixos', app: 'financeiro', acesso: 'custos', descricao: 'Despesas mensais da LN',
    linhas: (b) => b.custos, titulo: (r) => r.descricao,
    campos: [
      { id: 'descricao', nome: 'Descrição', tipo: 'texto', ler: (r) => r.descricao },
      { id: 'categoria', nome: 'Categoria', tipo: 'opcao', opcoes: CATEGORIA_CUSTO, ler: (r) => r.categoria },
      { id: 'valorMensal', nome: 'Valor mensal', tipo: 'moeda', ler: (r) => r.valorMensal },
      { id: 'desde', nome: 'Desde', tipo: 'data', ler: (r) => r.desde },
    ],
  },
  {
    id: 'consumo', nome: 'Registro de consumo', plural: 'Consumo de IA', app: 'ia', acesso: 'consumo', descricao: 'Respostas, tokens e custo por agente e por dia',
    linhas: (b) => b.consumo, titulo: (r, b) => `${b.agentes.find((a) => a.id === r.agenteId)?.nome} · ${r.data}`,
    campos: [
      { id: 'data', nome: 'Dia', tipo: 'data', ler: (r) => r.data },
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId),
      conta(),
      { id: 'respostas', nome: 'Respostas', tipo: 'numero', ler: (r) => r.respostas },
      { id: 'tokensEntrada', nome: 'Tokens de entrada', tipo: 'numero', ler: (r) => r.tokensEntrada },
      { id: 'tokensCache', nome: 'Tokens em cache', tipo: 'numero', ler: (r) => r.tokensCache },
      { id: 'tokensSaida', nome: 'Tokens de saída', tipo: 'numero', ler: (r) => r.tokensSaida },
      { id: 'custoIA', nome: 'Custo de IA', tipo: 'moeda', sensivel: 'consumo.custo', ler: (r) => r.custoIA },
      { id: 'custoWhats', nome: 'Custo de WhatsApp', tipo: 'moeda', sensivel: 'consumo.custo', ler: (r) => r.custoWhats },
      { id: 'custoTotal', nome: 'Custo total', tipo: 'moeda', calculado: true, sensivel: 'consumo.custo', ler: (r) => r.custoIA + r.custoWhats },
      { id: 'conversas', nome: 'Conversas', tipo: 'numero', ler: (r) => r.conversas },
      { id: 'resolvidas', nome: 'Resolvidas sem pessoa', tipo: 'numero', ler: (r) => r.resolvidas },
      { id: 'transferidas', nome: 'Passaram para pessoa', tipo: 'numero', calculado: true, ler: (r) => r.conversas - r.resolvidas },
      { id: 'erros', nome: 'Erros', tipo: 'numero', ler: (r) => r.erros },
    ],
  },
  {
    id: 'agentes', nome: 'Agente', plural: 'Agentes', app: 'ia', acesso: 'agentes', descricao: 'Agentes rodando nos clientes',
    linhas: (b) => b.agentes, titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      conta(),
      ref('planoId', 'Plano', 'planos', (r) => r.planoId),
      { id: 'canal', nome: 'Canal', tipo: 'opcao', opcoes: CANAL_AGENTE, ler: (r) => r.canal },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_AGENTE, ler: (r) => r.status },
      ref('modeloId', 'Copiado do modelo', 'modelosagente', (r) => r.modeloId),
      { id: 'modelo', nome: 'Modelo de IA', tipo: 'opcao', opcoes: MODELOS_IA.map((m) => ({ valor: m.id, nome: m.nome })), ler: (r) => r.modelo },
      { id: 'versao', nome: 'Versão no ar', tipo: 'numero', ler: (r) => r.versao },
      { id: 'temRascunho', nome: 'Tem versão esperando publicar', tipo: 'booleano', calculado: true, ler: (r, b) => r.versao > 0 && !!rascunhoDe(b, r) },
      { id: 'externo', nome: 'Roda em outro sistema', tipo: 'booleano', ler: (r) => !!r.externo },
      { id: 'usoLimite', nome: 'Uso do limite de gasto (%)', tipo: 'numero', calculado: true, ler: (r, b) => Math.round(gastoDe(b, r).pct) },
      { id: 'chave', nome: 'Chave', tipo: 'texto', sensivel: 'agentes.chave', ler: (r) => r.chave },
      { id: 'respostas30', nome: 'Respostas (30 dias)', tipo: 'numero', calculado: true, ler: (r, b) => somaConsumo(b.consumo.filter((c) => c.agenteId === r.id)).respostas },
      { id: 'usoFranquia', nome: 'Uso da franquia (%)', tipo: 'numero', calculado: true, ler: (r, b) => { const f = planoPorId(r.planoId)?.respostas_incluidas ?? 0; return f ? Math.round((somaConsumo(b.consumo.filter((c) => c.agenteId === r.id)).respostas / f) * 100) : 0 } },
      { id: 'incidentesAbertos', nome: 'Incidentes abertos', tipo: 'numero', calculado: true, ler: (r, b) => b.incidentes.filter((i) => i.agenteId === r.id && !i.resolvido).length },
    ],
  },
  {
    id: 'implantacoes', nome: 'Implantação', plural: 'Implantações', app: 'ia', acesso: 'implantacoes', descricao: 'Projetos de colocar agentes no ar',
    linhas: (b) => b.implantacoes, titulo: (r) => r.titulo,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'titulo', nome: 'Título', tipo: 'texto', ler: (r) => r.titulo },
      conta(),
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId),
      { id: 'etapa', nome: 'Etapa', tipo: 'opcao', opcoes: ETAPA_IMPL, ler: (r) => r.etapa },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      { id: 'progresso', nome: 'Checklist concluído (%)', tipo: 'numero', calculado: true, ler: (r) => (r.checklist.length ? Math.round((r.checklist.filter((c: { feito: boolean }) => c.feito).length / r.checklist.length) * 100) : 0) },
      { id: 'prazo', nome: 'Prazo', tipo: 'data', ler: (r) => r.prazo },
      { id: 'atrasada', nome: 'Atrasada', tipo: 'booleano', calculado: true, ler: (r) => atrasada(r) },
      { id: 'homologacao', nome: 'Aprovação do cliente', tipo: 'opcao', opcoes: op({ pedida: 'Esperando o cliente', aprovada: 'Aprovada', ajustes: 'Pediu ajustes' }), ler: (r) => r.homologacao?.situacao },
      { id: 'emPiloto', nome: 'Em piloto', tipo: 'booleano', calculado: true, ler: (r) => !!r.piloto && !r.piloto.resultado },
      criadoEm('criadaEm', 'Aberta em'),
    ],
  },
  {
    id: 'modelosagente', nome: 'Modelo de agente', plural: 'Modelos de agente', app: 'ia', acesso: 'modelos', descricao: 'O catálogo de agentes que é copiado em cada venda',
    linhas: (b) => b.modelosagente, titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'paraQuem', nome: 'Para quem', tipo: 'texto', ler: (r) => r.paraQuem },
      { id: 'situacao', nome: 'Situação', tipo: 'opcao', opcoes: op(SITUACAO_MODELO), ler: (r) => r.situacao },
      { id: 'dificuldade', nome: 'Dificuldade', tipo: 'opcao', opcoes: op(DIFICULDADE), ler: (r) => r.dificuldade },
      { id: 'interno', nome: 'Trabalha para a LN', tipo: 'booleano', ler: (r) => r.interno },
      { id: 'interessados', nome: 'Empresas interessadas', tipo: 'numero', calculado: true, ler: (r, b) => interessados(b, r.id).length },
      { id: 'emUso', nome: 'Agentes copiados dele', tipo: 'numero', calculado: true, ler: (r, b) => b.agentes.filter((a) => a.modeloId === r.id).length },
      { id: 'implantacao', nome: 'Implantação (valor único)', tipo: 'moeda', ler: (r) => r.implantacao },
    ],
  },
  {
    id: 'conversas', nome: 'Conversa', plural: 'Conversas dos agentes', app: 'ia', acesso: 'conversas', descricao: 'O que os clientes dos clientes escreveram para os agentes',
    linhas: (b) => b.conversas, titulo: (r) => r.pessoa,
    alerta: (r) => (r.situacao === 'esperando' && esperaMin(r) > 30 ? `Esperando há ${tempoCurto(esperaMin(r))}` : null),
    campos: [
      { id: 'pessoa', nome: 'Pessoa', tipo: 'texto', ler: (r) => r.pessoa },
      { id: 'telefone', nome: 'Telefone', tipo: 'texto', sensivel: 'dadosclientes.telefone', ler: (r) => r.telefone },
      conta(),
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId),
      { id: 'situacao', nome: 'Situação', tipo: 'opcao', opcoes: SITUACAO_CONVERSA, ler: (r) => r.situacao },
      { id: 'motivo', nome: 'Por que saiu do agente', tipo: 'opcao', opcoes: MOTIVO_CONVERSA, ler: (r) => r.motivo },
      ref('assumidaPor', 'Com quem está', 'pessoas', (r) => r.assumidaPor),
      { id: 'canal', nome: 'Canal', tipo: 'opcao', opcoes: op({ whatsapp: 'WhatsApp', site: 'Site', crm: 'CRM' }), ler: (r) => r.canal },
      { id: 'nota', nome: 'Nota da pessoa (1 a 5)', tipo: 'numero', ler: (r) => r.nota },
      { id: 'mensagens', nome: 'Mensagens', tipo: 'numero', calculado: true, ler: (r, b) => falasDe(b, r.id).length },
      { id: 'espera', nome: 'Minutos esperando', tipo: 'numero', calculado: true, ler: (r) => esperaMin(r) },
      { id: 'janela', nome: 'Dá para responder livre (24 h)', tipo: 'booleano', calculado: true, ler: (r) => janela(r).aberta },
      criadoEm('iniciadaEm', 'Começou em'), criadoEm('ultimaEm', 'Última mensagem'),
    ],
  },
  {
    id: 'avaliacoes', nome: 'Avaliação do auditor', plural: 'Avaliações do auditor', app: 'ia', acesso: 'avaliacoes', descricao: 'Nota e sugestão do auditor para cada conversa encerrada',
    linhas: (b) => b.avaliacoes, titulo: (r) => r.sugestao?.titulo ?? r.achados[0],
    campos: [
      { id: 'achado', nome: 'O que achou', tipo: 'texto', ler: (r) => r.achados.join('. ') },
      { id: 'nota', nome: 'Nota (1 a 5)', tipo: 'numero', ler: (r) => r.nota },
      { id: 'situacao', nome: 'Situação', tipo: 'opcao', opcoes: SITUACAO_AVAL, ler: (r) => r.situacao },
      { id: 'temSugestao', nome: 'Tem sugestão para a base', tipo: 'booleano', calculado: true, ler: (r) => !!r.sugestao },
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId), conta(), criadoEm('criadaEm', 'Avaliada em'),
      { id: 'revisadaPor', nome: 'Revisada por', tipo: 'texto', ler: (r) => r.revisadaPor },
    ],
  },
  {
    id: 'eventos', nome: 'Erro da fila', plural: 'Fila de erros', app: 'ia', acesso: 'execucoes', descricao: 'O que falhou, quantas vezes tentou e o que parou',
    linhas: (b) => b.eventos, titulo: (r) => r.detalhe,
    campos: [
      { id: 'detalhe', nome: 'O que era', tipo: 'texto', ler: (r) => r.detalhe },
      { id: 'erro', nome: 'Erro', tipo: 'texto', ler: (r) => r.erro },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: TIPO_EVENTO, ler: (r) => r.tipo },
      { id: 'situacao', nome: 'Situação', tipo: 'opcao', opcoes: SITUACAO_EVENTO, ler: (r) => r.situacao },
      { id: 'tentativas', nome: 'Tentativas', tipo: 'numero', ler: (r) => r.tentativas },
      { id: 'repetidos', nome: 'Avisos repetidos ignorados', tipo: 'numero', ler: (r) => r.repetidos },
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId), conta(), criadoEm('criadoEm', 'Quando'),
    ],
  },
  {
    id: 'execucoes', nome: 'Execução', plural: 'Execuções dos agentes', app: 'ia', acesso: 'execucoes', descricao: 'Cada resposta que um agente deu, com versão, custo e tempo',
    linhas: (b) => b.execucoes, titulo: (r, b) => `${b.agentes.find((a) => a.id === r.agenteId)?.nome} · v${r.versao}`,
    campos: [
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId), conta(), criadoEm('quando', 'Quando'),
      { id: 'resultado', nome: 'Resultado', tipo: 'opcao', opcoes: RESULTADO_EXEC, ler: (r) => r.resultado },
      { id: 'versao', nome: 'Versão', tipo: 'numero', ler: (r) => r.versao },
      { id: 'modelo', nome: 'Modelo de IA', tipo: 'opcao', opcoes: MODELOS_IA.map((m) => ({ valor: m.id, nome: m.nome })), ler: (r) => r.modelo },
      { id: 'custo', nome: 'Custo', tipo: 'moeda', sensivel: 'consumo.custo', ler: (r) => r.custo },
      { id: 'segundos', nome: 'Tempo (segundos)', tipo: 'numero', ler: (r) => Math.round(r.duracaoMs / 100) / 10 },
      { id: 'mensagensWhats', nome: 'Mensagens cobradas no WhatsApp', tipo: 'numero', ler: (r) => r.mensagensWhats },
    ],
  },
  {
    id: 'agendamentos', nome: 'Horário marcado', plural: 'Horários marcados', app: 'ia', acesso: 'agendas', descricao: 'Marcações das agendas dos clientes',
    linhas: (b) => b.agendamentos.filter((a) => a.status !== 'reservado'), titulo: (r, b) => { const ag = b.agendas.find((a) => a.contaId === r.contaId); return ag ? `${nomeServico(ag, r.servicoId)}: ${r.pessoa}` : r.pessoa },
    campos: [
      { id: 'pessoa', nome: 'Pessoa', tipo: 'texto', ler: (r) => r.pessoa },
      { id: 'inicio', nome: 'Dia', tipo: 'data', ler: (r) => r.inicio },
      { id: 'quando', nome: 'Dia e hora', tipo: 'texto', calculado: true, ler: (r) => quandoFalado(r.inicio) },
      { id: 'servico', nome: 'Serviço', tipo: 'texto', calculado: true, ler: (r, b) => { const ag = b.agendas.find((a) => a.contaId === r.contaId); return ag && nomeServico(ag, r.servicoId) } },
      { id: 'profissional', nome: 'Com quem', tipo: 'texto', calculado: true, ler: (r, b) => { const ag = b.agendas.find((a) => a.contaId === r.contaId); return ag && nomeProfissional(ag, r.profissionalId) } },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_AGENDAMENTO, ler: (r) => r.status },
      { id: 'origem', nome: 'Quem marcou', tipo: 'opcao', opcoes: op({ agente: 'Agente', pessoa: 'Pessoa' }), ler: (r) => r.origem },
      { id: 'telefone', nome: 'Telefone', tipo: 'texto', sensivel: 'dadosclientes.telefone', ler: (r) => r.telefone },
      conta(),
    ],
  },
  {
    id: 'incidentes', nome: 'Incidente', plural: 'Incidentes', app: 'ia', acesso: 'incidentes', descricao: 'Erros e falhas dos agentes',
    linhas: (b) => b.incidentes, titulo: (r) => r.descricao,
    daEquipe: daEquipeDe('responsavelId'),
    campos: [
      { id: 'descricao', nome: 'Descrição', tipo: 'texto', ler: (r) => r.descricao },
      { id: 'tipo', nome: 'Tipo', tipo: 'opcao', opcoes: TIPO_INCIDENTE, ler: (r) => r.tipo },
      { id: 'resolvido', nome: 'Resolvido', tipo: 'booleano', ler: (r) => r.resolvido },
      { id: 'vezes', nome: 'Vezes', tipo: 'numero', ler: (r) => r.vezes ?? 1 },
      { id: 'avisado', nome: 'Cliente avisado', tipo: 'booleano', ler: (r) => !!r.aviso },
      { id: 'correcao', nome: 'Correção', tipo: 'texto', ler: (r) => r.correcao },
      ref('responsavelId', 'Responsável', 'usuarios', (r) => r.responsavelId),
      ref('agenteId', 'Agente', 'agentes', (r) => r.agenteId),
      conta(),
      { id: 'quando', nome: 'Quando', tipo: 'data', ler: (r) => r.quando },
    ],
  },
  {
    id: 'planos', nome: 'Plano', plural: 'Planos', app: 'ia', acesso: 'planos', descricao: 'Catálogo de planos e preços',
    linhas: () => PLANOS, titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'grupo', nome: 'Grupo', tipo: 'texto', ler: (r) => r.grupo },
      { id: 'preco_mensal', nome: 'Preço mensal', tipo: 'moeda', ler: (r) => r.preco_mensal },
      { id: 'respostas_incluidas', nome: 'Respostas incluídas', tipo: 'numero', ler: (r) => r.respostas_incluidas },
      { id: 'whatsapp', nome: 'Tem WhatsApp', tipo: 'booleano', ler: (r) => r.whatsapp },
      { id: 'custo_total_mes', nome: 'Custo total por mês', tipo: 'moeda', sensivel: 'planos.custo', ler: (r) => r.custo_total_mes },
      { id: 'margem_mes', nome: 'Margem por mês', tipo: 'moeda', sensivel: 'planos.custo', ler: (r) => r.margem_mes },
      { id: 'margem_pct', nome: 'Margem (%)', tipo: 'numero', sensivel: 'planos.custo', ler: (r) => Math.round(r.margem_pct * 100) },
    ],
  },
  {
    id: 'usuarios', nome: 'Usuário', plural: 'Usuários da LN', app: 'acessos', acesso: 'usuarios', descricao: 'Pessoas da empresa',
    linhas: (b) => b.membros.filter((m) => m.tipo === 'interno'), titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'email', nome: 'E-mail', tipo: 'texto', sensivel: 'usuarios.email', ler: (r) => r.email },
      { id: 'cargo', nome: 'Cargo', tipo: 'texto', ler: (r) => r.cargo },
      { id: 'status', nome: 'Situação', tipo: 'opcao', opcoes: STATUS_MEMBRO, ler: (r) => r.status },
      { id: 'admin', nome: 'Administrador', tipo: 'booleano', ler: (r) => !!r.admin },
      { id: 'equipes', nome: 'Quantidade de equipes', tipo: 'numero', calculado: true, ler: (r) => r.equipes.length },
      { id: 'temIndividual', nome: 'Tem acesso individual', tipo: 'booleano', calculado: true, ler: (r) => r.acessos.apps.length + Object.keys(r.acessos.tabelas).length > 0 },
      criadoEm('criadoEm', 'Cadastrado em'),
      { id: 'ultimoAcesso', nome: 'Último acesso', tipo: 'data', ler: (r) => r.ultimoAcesso },
    ],
  },
  {
    id: 'equipes', nome: 'Equipe', plural: 'Equipes', app: 'acessos', acesso: 'equipes', descricao: 'Equipes e seus acessos',
    linhas: (b) => b.equipes, titulo: (r) => r.nome,
    campos: [
      { id: 'nome', nome: 'Nome', tipo: 'texto', ler: (r) => r.nome },
      { id: 'appFila', nome: 'Aplicativo da fila', tipo: 'opcao', opcoes: APP_FILA, ler: (r) => r.fila?.app },
      { id: 'protegida', nome: 'Protegida', tipo: 'booleano', ler: (r) => !!r.protegida },
      { id: 'membros', nome: 'Membros', tipo: 'numero', calculado: true, ler: (r, b) => b.membros.filter((m) => m.equipes.includes(r.id)).length },
      { id: 'apps', nome: 'Aplicativos liberados', tipo: 'numero', calculado: true, ler: (r) => r.acessos.apps.length },
      criadoEm('criadaEm', 'Criada em'),
    ],
  },
  {
    id: 'auditoria', nome: 'Registro de auditoria', plural: 'Auditoria', app: 'acessos', acesso: 'auditoria', descricao: 'Quem fez o quê e quando',
    linhas: (b) => b.auditoria, titulo: (r) => r.acao,
    campos: [
      { id: 'quando', nome: 'Quando', tipo: 'data', ler: (r) => r.quando },
      { id: 'quem', nome: 'Quem', tipo: 'texto', ler: (r) => r.quem },
      { id: 'acao', nome: 'Ação', tipo: 'texto', ler: (r) => r.acao },
      { id: 'detalhe', nome: 'Detalhe', tipo: 'texto', ler: (r) => r.detalhe },
      { id: 'categoria', nome: 'Categoria', tipo: 'opcao', opcoes: op({ acesso: 'Acesso', dados: 'Dados' }), ler: (r) => r.categoria ?? 'dados' },
      conta(),
    ],
  },
]

export const TABELAS_META: TabelaMeta[] = TODAS.filter((t) => !escondida(t.acesso)).map((t) => ({ ...t, campos: t.campos.filter((c) => c.ref !== 'modelosagente' || !escondida('modelos')) }))

export const tabelaMeta = (id: string) => TABELAS_META.find((t) => t.id === id)
export const campoMeta = (t: TabelaMeta | undefined, id: string) => t?.campos.find((c) => c.id === id)

// Nome de um registro referenciado (conta, pessoa, equipe…)
export function opcoesRef(b: Banco, ref: TabelaRef): Opcao[] {
  switch (ref) {
    case 'contas': return b.contas.map((c) => ({ valor: c.id, nome: c.id === EMPRESA_PRINCIPAL ? `${c.nome} (interno)` : c.nome }))
    case 'usuarios': return b.membros.filter((m) => m.tipo === 'interno').map((m) => ({ valor: m.id, nome: m.nome }))
    case 'pessoas': return b.membros.map((m) => ({ valor: m.id, nome: m.nome }))
    case 'equipes': return b.equipes.map((e) => ({ valor: e.id, nome: e.nome }))
    case 'agentes': return b.agentes.map((a) => ({ valor: a.id, nome: `${a.nome} (${b.contas.find((c) => c.id === a.contaId)?.nome ?? ''})` }))
    case 'planos': return PLANOS.map((p) => ({ valor: p.id, nome: p.nome }))
    case 'modelosagente': return b.modelosagente.map((m) => ({ valor: m.id, nome: m.nome }))
    case 'campanhas': return b.campanhas.map((c) => ({ valor: c.id, nome: c.nome }))
    case 'projetos': return b.projetos.map((c) => ({ valor: c.id, nome: c.nome }))
    case 'anuncios': return b.anuncios.map((c) => ({ valor: c.id, nome: c.nome }))
    case 'criativos': return b.criativos.map((c) => ({ valor: c.id, nome: c.nome }))
    case 'publicos': return b.publicos.map((c) => ({ valor: c.id, nome: c.nome }))
    case 'problemas': return b.problemas.map((p) => ({ valor: p.id, nome: `${p.numero} ${p.titulo}` }))
    case 'oportunidades': return b.oportunidades.map((o) => ({ valor: o.id, nome: `${o.empresa} — ${o.titulo}` }))
  }
}

export function opcoesCampo(b: Banco, c: CampoMeta): Opcao[] {
  if (c.opcoes) return c.opcoes
  if (c.ref) return opcoesRef(b, c.ref)
  if (c.tipo === 'booleano') return [{ valor: 'true', nome: 'Sim' }, { valor: 'false', nome: 'Não' }]
  return []
}

export const NOME_TIPO_CAMPO: Record<TipoCampo, string> = {
  texto: 'Texto', numero: 'Número', moeda: 'Moeda (R$)', data: 'Data', opcao: 'Opções', booleano: 'Sim/Não', referencia: 'Ligação com outra tabela',
}
