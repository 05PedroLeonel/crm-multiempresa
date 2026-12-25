// Da proposta ao contrato e à implantação. Funções puras: a tela chama, e o teste automático percorre o caminho inteiro.
import type { Banco, Chamado, Contrato, EtapaOportunidade, Membro, Oportunidade, Plano, Proposta } from '../types'
import { gerarCodigoConvite, planoPorId } from '../data/seed'
import { TIPO_PADRAO, TITULO_MESTRE, UAI } from '../data/edicao'
import { dia, novoId } from './datas'
import { criarDoModelo } from './operacao'

export const ehAgente = (i: { planoId: string }) => !UAI && !i.planoId.startsWith('crm') // plano de CRM não tem agente, e o assinante da uAIInvest usa os agentes que já existem
export const totalProposta = (p: Pick<Proposta, 'itens' | 'desconto'>) => p.itens.reduce((s, i) => s + (planoPorId(i.planoId)?.preco_mensal ?? 0) * i.qtd, 0) * (1 - p.desconto)

// O que o sistema mexe sozinho quando o cliente aceita
export const EFEITOS_ACEITE: (keyof Banco)[] = ['contas', 'contratos', 'agentes', 'versoes', 'testes', 'implantacoes', 'oportunidades']
export function aceitarProposta(b: Banco, p: Proposta, autor: string): Banco {
  const op = b.oportunidades.find((o) => o.id === p.oportunidadeId)
  if (!op || p.status === 'aceita') return b
  const contaId = op.contaId ?? novoId('conta')
  let nb: Banco = { ...b }
  if (!op.contaId) nb = {
    ...nb,
    contas: [...nb.contas, { id: contaId, nome: op.empresa, tipo: TIPO_PADRAO, status: 'negociacao', desconto: p.desconto, criadaEm: dia(0), donoId: op.donoId, codigoConvite: gerarCodigoConvite(op.empresa) }],
    contratos: [...nb.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: TITULO_MESTRE, status: 'enviado', inicio: dia(0), valorMensal: 0, desconto: p.desconto }],
  }
  // Um anexo por item. Cada agente nasce copiado do modelo, em rascunho, com testes e implantação própria.
  // Implantação e piloto entram uma vez só, no primeiro agente.
  const itens = p.itens.flatMap((i) => Array.from({ length: i.qtd }, () => i))
  const primeiro = Math.max(0, itens.findIndex(ehAgente))
  const novos = itens.map((i, k) => {
    const m = b.modelosagente.find((x) => x.id === i.modeloId), plano = planoPorId(i.planoId)
    const contrato: Contrato = { id: novoId('ct') + k, contaId, tipo: 'anexo', planoId: i.planoId, titulo: `Anexo: ${m?.nome ?? plano?.nome}`, status: 'enviado', inicio: dia(0), valorMensal: plano?.preco_mensal ?? 0, desconto: p.desconto, implantacao: k === primeiro ? p.implantacao || undefined : undefined }
    const piloto = k === primeiro && p.piloto ? { meta: p.piloto.meta, alvo: p.piloto.alvo, medida: p.piloto.medida, inicio: dia(0), fim: dia(-p.piloto.dias) } : undefined
    return { contrato, agente: ehAgente(i) ? criarDoModelo(nb, { contaId, contratoId: contrato.id, planoId: i.planoId, modeloId: i.modeloId, autor, piloto }) : null }
  })
  const ag = novos.flatMap((n) => (n.agente ? [n.agente] : []))
  // Se a implantação já tinha sido aberta para esta conta, o agente entra nela em vez de abrir outra
  const solta = nb.implantacoes.find((i) => i.contaId === contaId && !i.agenteId && i.etapa !== 'publicado')
  const [um, ...resto] = ag.map((x) => x.implantacao)
  const implantacoes = solta && um
    ? [...nb.implantacoes.map((i) => (i.id === solta.id ? { ...i, agenteId: um.agenteId, acompanhamento: um.acompanhamento, piloto: um.piloto, checklist: [...i.checklist, ...um.checklist.filter((c) => !i.checklist.some((x) => x.item === c.item))] } : i)), ...resto]
    : [...nb.implantacoes, ...(um ? [um, ...resto] : [])]
  return {
    ...nb,
    contratos: [...nb.contratos, ...novos.map((n) => n.contrato)],
    agentes: [...nb.agentes, ...ag.map((x) => x.agente)], versoes: [...nb.versoes, ...ag.map((x) => x.versao)], testes: [...nb.testes, ...ag.flatMap((x) => x.testes)],
    implantacoes,
    propostas: nb.propostas.map((x) => (x.id === p.id ? { ...x, status: 'aceita' } : x)),
    oportunidades: nb.oportunidades.map((o) => (o.id === op.id ? { ...o, etapa: 'ganha', contaId, valorMensal: totalProposta(p) } : o)),
  }
}

// Contratar pelo portal: nasce o anexo para assinar e, se for agente, o rascunho com a implantação
export const EFEITOS_CONTRATAR: (keyof Banco)[] = ['versoes', 'testes', 'implantacoes']
export function contratarPlano(b: Banco, eu: Membro, p: Plano, modeloId?: string): Banco {
  const conta = b.contas.find((c) => c.id === eu.contaId)!, contratoId = novoId('ct')
  const m = b.modelosagente.find((x) => x.id === modeloId)
  const novo = p.grupo !== 'CRM' || p.id === 'copiloto' ? criarDoModelo(b, { contaId: conta.id, contratoId, planoId: p.id, modeloId, autor: 'Sistema' }) : null
  return {
    ...b,
    contratos: [...b.contratos, { id: contratoId, contaId: conta.id, tipo: 'anexo', planoId: p.id, titulo: `Anexo: ${m?.nome ?? p.nome}`, status: 'enviado', inicio: dia(0), valorMensal: p.preco_mensal, desconto: conta.desconto, implantacao: m?.implantacao }],
    ...(novo ? { agentes: [...b.agentes, novo.agente], versoes: [...b.versoes, novo.versao], testes: [...b.testes, ...novo.testes], implantacoes: [...b.implantacoes, novo.implantacao] } : {}),
  }
}

// Mudar o contrato. Com as duas assinaturas ele vale: a conta ativa e a implantação marca o item sozinha.
// O agente só entra no ar quando a implantação termina.
export const EFEITOS_ASSINATURA: (keyof Banco)[] = ['implantacoes', 'contas']
export function mudarContrato(b: Banco, c: Contrato, m: Partial<Contrato>): Banco {
  const atual = { ...c, ...m }
  const assinado = (atual.assinaturas?.length ?? 0) >= 2 && atual.status !== 'encerrado'
  const final: Contrato = assinado ? { ...atual, status: 'assinado' } : atual
  return {
    ...b,
    contratos: b.contratos.map((x) => (x.id === c.id ? final : x)),
    implantacoes: assinado ? b.implantacoes.map((i) => (b.agentes.some((a) => a.id === i.agenteId && a.contratoId === c.id) ? { ...i, checklist: i.checklist.map((x) => (x.item === 'Contrato e anexo assinados' ? { ...x, feito: true } : x)) } : i)) : b.implantacoes,
    contas: assinado && c.tipo === 'mestre' ? b.contas.map((x) => (x.id === c.contaId && x.status === 'negociacao' ? { ...x, status: 'ativa' } : x)) : b.contas,
  }
}

// Ganhou e ainda não tem conta: cria a conta do cliente na hora
export function mudarEtapa(b: Banco, op: Oportunidade, etapa: EtapaOportunidade): Banco {
  if (etapa !== 'ganha' || op.contaId) return { ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, etapa } : o)) }
  const contaId = novoId('conta')
  return {
    ...b,
    contas: [...b.contas, { id: contaId, nome: op.empresa, tipo: TIPO_PADRAO, status: 'negociacao', desconto: 0, criadaEm: dia(0), donoId: op.donoId, codigoConvite: gerarCodigoConvite(op.empresa) }],
    contratos: [...b.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: TITULO_MESTRE, status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }],
    oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, etapa, contaId } : o)),
  }
}

// A oportunidade acompanha a proposta: enviada anda para "proposta", recusada vira perdida
export function mudarProposta(b: Banco, p: Proposta, status: Proposta['status']): Banco {
  const etapa = (o: Oportunidade): EtapaOportunidade => (status === 'recusada' ? 'perdida' : status === 'enviada' && ['lead', 'qualificacao'].includes(o.etapa) ? 'proposta' : o.etapa)
  return { ...b, propostas: b.propostas.map((x) => (x.id === p.id ? { ...x, status } : x)), oportunidades: b.oportunidades.map((o) => (o.id === p.oportunidadeId && etapa(o) !== o.etapa ? { ...o, etapa: etapa(o) } : o)) }
}

export function entregarProjeto(b: Banco, c: Chamado, autor: string): Banco {
  const contratoId = novoId('ct')
  const novo = criarDoModelo(b, { contaId: c.contaId, contratoId, planoId: 'sob-medida', nome: c.titulo.slice(0, 48), autor })
  return {
    ...b,
    contratos: [...b.contratos, { id: contratoId, contaId: c.contaId, tipo: 'anexo', planoId: 'sob-medida', titulo: `Anexo: ${c.titulo}`, status: 'assinado', inicio: dia(0), valorMensal: c.valorMensal ?? 497, desconto: b.contas.find((x) => x.id === c.contaId)?.desconto ?? 0, implantacao: c.valorProjeto || undefined }],
    agentes: [...b.agentes, novo.agente], versoes: [...b.versoes, novo.versao], testes: [...b.testes, ...novo.testes], implantacoes: [...b.implantacoes, novo.implantacao],
  }
}
