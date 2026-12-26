// Como alguém entra no sistema pela primeira vez. Usado pela tela (modo de exemplo) e pelo servidor.
import type { Banco, Membro, TipoConta } from '../types'
import { EMPRESA_PRINCIPAL, dia, gerarCodigoConvite } from '../data/base'
import { TITULO_MESTRE } from '../data/edicao'
import { ACESSO_VAZIO } from './acessos'
import { novoChamado } from './chamados'
import { ASSUNTO_ACESSO, equipeDeAcesso } from './areas'
import { novoId } from './datas'

export interface DadosCadastroInterno { nome: string; email: string; cargo: string; area: string }
export interface DadosCadastroCliente { nome: string; email: string; telefone: string; empresa: string; tipo: Extract<TipoConta, 'cliente' | 'direto'>; interesse: string }
export interface DadosConvite { nome: string; email: string; codigo: string }
export type Cadastro = { ok: true; banco: Banco; membro: Membro; contaId: string; acao: string; detalhe: string } | { ok: false; motivo: string }

export const normalizar = (email: string) => email.trim().toLowerCase()
export const auditar = (b: Banco, quem: string, contaId: string, acao: string, detalhe: string, categoria: 'acesso' | 'dados' = 'dados'): Banco =>
  ({ ...b, auditoria: [{ id: novoId('au'), quando: new Date().toISOString(), quem, contaId, acao, detalhe, categoria }, ...b.auditoria] })

const existe = (b: Banco, email: string) => b.membros.some((x) => normalizar(x.email) === normalizar(email))
const JA_TEM: Cadastro = { ok: false, motivo: 'Já existe um cadastro com esse e-mail. Use "Entrar".' }

export function porqueNaoEntra(b: Banco, m: Membro | undefined): string | null {
  if (!m) return 'Não encontramos esse e-mail. Se é seu primeiro acesso, crie seu cadastro.'
  if (m.status === 'pendente') return m.tipo === 'interno' ? `Seu cadastro está na fila de ${equipeDeAcesso(b)?.nome ?? 'liberação da LN'}. Assim que escolherem as suas equipes, você entra.` : 'Seu acesso está esperando a aprovação do administrador da sua empresa.'
  return m.status === 'bloqueado' ? 'Este acesso está bloqueado. Fale com o administrador.' : null
}

export function cadastrarInterno(b: Banco, d: DadosCadastroInterno): Cadastro {
  if (existe(b, d.email)) return JA_TEM
  const m: Membro = { id: novoId('u'), contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome: d.nome.trim(), email: normalizar(d.email), cargo: d.cargo.trim(), areaPedida: d.area, status: b.config.politicas.aprovacaoInterna ? 'pendente' : 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString() }
  // O cadastro já vira uma ocorrência na fila de quem entrega acesso
  const quem = equipeDeAcesso(b)
  const pedido = quem && novoChamado(b, {
    contaId: EMPRESA_PRINCIPAL, tipo: 'interno', origem: 'interno', canal: 'interno', categoria: ASSUNTO_ACESSO, prioridade: 'alta', equipeId: quem.id, solicitanteId: m.id, membroId: m.id,
    titulo: `Cadastro novo: ${m.nome}`, descricao: `Se cadastrou como colaborador da LN.${m.cargo ? ` Cargo: ${m.cargo}.` : ''} Disse que trabalha em: ${d.area}.`,
  })
  return { ok: true, membro: m, contaId: EMPRESA_PRINCIPAL, banco: { ...b, membros: [...b.membros, m], chamados: pedido ? [pedido, ...b.chamados] : b.chamados }, acao: 'Pediu acesso como colaborador', detalhe: `${m.email} · área: ${d.area}` }
}

export function cadastrarCliente(b: Banco, d: DadosCadastroCliente): Cadastro {
  if (existe(b, d.email)) return JA_TEM
  const contaId = novoId('conta'), nomeConta = d.tipo === 'direto' ? d.nome.trim() : d.empresa.trim(), agora = new Date().toISOString()
  const m: Membro = { id: novoId('m'), contaId, tipo: 'cliente', nome: d.nome.trim(), email: normalizar(d.email), telefone: d.telefone, papel: 'admin_cliente', status: 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: agora, ultimoAcesso: agora }
  return {
    ok: true, membro: m, contaId, acao: 'Criou a conta pelo portal', detalhe: `${nomeConta} (${d.tipo === 'direto' ? 'pessoa' : 'empresa'})`,
    banco: {
      ...b,
      contas: [...b.contas, { id: contaId, nome: nomeConta, tipo: d.tipo, status: 'negociacao', desconto: 0, criadaEm: dia(0), codigoConvite: gerarCodigoConvite(nomeConta) }],
      membros: [...b.membros, m],
      contratos: [...b.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: TITULO_MESTRE, status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }],
      // Todo cadastro de cliente vira um lead no Hub de Vendas da LN
      oportunidades: [{ id: novoId('op'), titulo: d.interesse || 'Novo cadastro pelo portal', contaId, empresa: nomeConta, contato: m.nome, email: m.email, etapa: 'lead', valorMensal: 0, origem: 'cadastro', equipeId: 'eq-comercial', criadaEm: dia(0) }, ...b.oportunidades],
    },
  }
}

export function entrarComConvite(b: Banco, d: DadosConvite): Cadastro {
  const conta = b.contas.find((c) => c.codigoConvite && c.codigoConvite.toUpperCase() === d.codigo.trim().toUpperCase())
  if (!conta) return { ok: false, motivo: 'Código de convite não encontrado. Confira com quem te convidou.' }
  if (existe(b, d.email)) return JA_TEM
  const m: Membro = { id: novoId('m'), contaId: conta.id, tipo: 'cliente', nome: d.nome.trim(), email: normalizar(d.email), papel: 'operador', status: 'pendente', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString() }
  return { ok: true, membro: m, contaId: conta.id, banco: { ...b, membros: [...b.membros, m] }, acao: 'Pediu para entrar na empresa', detalhe: `${m.email} com código de convite` }
}
