// Modo privado: para mostrar a tela com alguém do lado. Os nomes viram "Cliente 1", os valores somem e os textos das conversas também.
// Troca os dados antes de chegarem às telas, então vale para todas de uma vez. Enquanto está ligado, nada é gravado.
import type { Banco } from '../types'
import { EMPRESA_PRINCIPAL } from '../data/seed'

let ligado = false
export const privado = () => ligado
export const ligarPrivado = (v: boolean) => { ligado = v }
export const VALOR_ESCONDIDO = 'R$ ••••'

const guardados = new WeakMap<Banco, Banco>()
/** A mesma pessoa tem sempre o mesmo apelido, para a conversa na tela fazer sentido. */
export function esconder(b: Banco): Banco {
  const pronto = guardados.get(b)
  if (pronto) return pronto
  const troca = new Map<string, string>()
  const apelido = (nome: string | undefined, tipo: string, n: number) => { const x = nome?.trim(); if (x && !troca.has(x)) troca.set(x, `${tipo} ${n}`); return x ? troca.get(x)! : '' }
  const contas = b.contas.map((c, i) => (c.id === EMPRESA_PRINCIPAL ? c : { ...c, nome: apelido(c.nome, 'Cliente', i), documento: undefined, observacao: undefined, codigoConvite: '••••' }))
  for (const c of b.contas) troca.set(c.nome.replace(/ \(exemplo\)$/, ''), troca.get(c.nome.trim()) ?? c.nome)
  let n = 0
  const pessoa = (nome?: string) => (nome ? troca.get(nome.trim()) ?? apelido(nome, 'Pessoa', ++n) : '')
  const membros = b.membros.map((m) => (m.tipo === 'interno' ? { ...m, email: '••••', telefone: undefined } : { ...m, nome: pessoa(m.nome), email: '••••', telefone: undefined }))
  const empresas = [...troca].sort((x, y) => y[0].length - x[0].length)
  // Título de chamado, contrato e reunião costuma citar o cliente pelo nome
  const semNome = (t: string) => empresas.reduce((s, [de, para]) => (de.length > 3 && s.includes(de) ? s.split(de).join(para) : s), t).replace(/[\w.+-]+@[\w.-]+/g, '••••').replace(/\(?\d{2}\)?\s?9?\d{4}-\d{4}/g, '••••')
  const TEXTO = '••••••••'
  const r: Banco = {
    ...b, contas, membros,
    contatos: b.contatos.map((c) => ({ ...c, nome: pessoa(c.nome), telefone: '••••' })), vendas: b.vendas.map((v) => ({ ...v, descricao: TEXTO })),
    oportunidades: b.oportunidades.map((o) => ({ ...o, empresa: troca.get(o.empresa.trim()) ?? apelido(o.empresa, 'Empresa', ++n), contato: pessoa(o.contato), email: '••••', titulo: semNome(o.titulo) })),
    propostas: b.propostas.map((p) => ({ ...p, empresa: troca.get(p.empresa.trim()) ?? apelido(p.empresa, 'Empresa', ++n) })),
    conversas: b.conversas.map((c) => ({ ...c, pessoa: pessoa(c.pessoa), telefone: '••••' })), falas: b.falas.map((f) => ({ ...f, autor: f.de === 'cliente' ? pessoa(f.autor) : f.autor, texto: TEXTO })),
    chamados: b.chamados.map((c) => ({ ...c, titulo: semNome(c.titulo), descricao: TEXTO })), mensagens: b.mensagens.map((m) => ({ ...m, texto: TEXTO })), problemas: b.problemas.map((p) => ({ ...p, titulo: semNome(p.titulo), descricao: TEXTO })),
    contratos: b.contratos.map((c) => ({ ...c, titulo: semNome(c.titulo), assinaturas: c.assinaturas?.map((a) => ({ ...a, nome: '••••', papel: semNome(a.papel) })) })),
    agendamentos: b.agendamentos.map((a) => ({ ...a, pessoa: pessoa(a.pessoa), telefone: '••••' })), esperas: b.esperas.map((a) => ({ ...a, pessoa: pessoa(a.pessoa), telefone: '••••' })),
    leadsmkt: b.leadsmkt.map((l) => ({ ...l, nome: pessoa(l.nome), telefone: '••••', email: '••••', mensagem: TEXTO })), lgpd: b.lgpd.map((l) => ({ ...l, titular: pessoa(l.titular), email: '••••' })),
    implantacoes: b.implantacoes.map((i) => ({ ...i, titulo: semNome(i.titulo) })), incidentes: b.incidentes.map((i) => ({ ...i, descricao: semNome(i.descricao) })), atividades: b.atividades.map((a) => ({ ...a, titulo: semNome(a.titulo), notas: undefined })),
    reunioes: b.reunioes.map((x) => ({ ...x, titulo: semNome(x.titulo), pauta: x.pauta.map((p) => ({ ...p, texto: TEXTO })), fatos: x.fatos.map(() => TEXTO), decisoes: x.decisoes.map(() => TEXTO), anotacoes: undefined })),
    combinados: b.combinados.map((c) => ({ ...c, texto: semNome(c.texto) })), desenvolvimento: b.desenvolvimento.map((p) => ({ ...p, objetivo: TEXTO, porque: '', passos: p.passos.map((s) => ({ ...s, texto: TEXTO })) })),
    rondas: b.rondas.map((x) => ({ ...x, resumo: undefined, passos: undefined, pontos: x.pontos.map((p) => ({ ...p, detalhe: '' })) })),
    auditoria: b.auditoria.map((a) => ({ ...a, detalhe: semNome(a.detalhe), quem: troca.get(a.quem.trim()) ?? a.quem })), caixa: b.caixa.map((x) => ({ ...x, descricao: '' })),
    execucoes: b.execucoes, eventos: b.eventos,
  }
  guardados.set(b, r)
  return r
}
