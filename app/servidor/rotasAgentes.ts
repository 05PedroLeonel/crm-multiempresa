// Tudo que as telas pedem aos agentes, mais a conversa pública e o contrato para agentes que rodam em outro sistema.
import type { Agente, Banco, Conversa, Membro, VersaoAgente } from '../src/types'
import { EMPRESA_PRINCIPAL } from '../src/data/seed'
import { criarDoModelo } from '../src/lib/operacao'
import { auditar } from '../src/lib/cadastros'
import { podePortal } from '../src/lib/permissoes'
import { mexeNoCaixa, nivelQ, pode, quemE } from '../src/lib/regras'
import type { Agentes } from './agentes/agentes'
import type { Pesquisa } from './agentes/pesquisa'
import type { Visitas } from './agentes/visitas'
import type { ComSessao } from './api'
import type { Banda } from './db'
import { Recusa, type Estado } from './estado'
import type { Pedido, Servidor } from './http'
import { resumo, sorteio } from './seguranca'

const t = (v: unknown, max = 4000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function rotasDosAgentes(s: Servidor, comSessao: ComSessao, estado: Estado, db: Banda, agentes: Agentes, visitas: Visitas, pesquisa: Pesquisa) {
  const anotar = (eu: Membro, contaId: string, acao: string, detalhe: string) => estado.gravar((b) => ({ banco: auditar(b, eu.nome, contaId, acao, detalhe), resposta: null }))
  const nao = (motivo: string, status = 403) => new Recusa(status, motivo)

  /** O agente, se a pessoa pode ler (ou editar) ele. */
  const agente = (eu: Membro, id: string, p: 'ler' | 'editar' = 'ler'): Agente => {
    const b = estado.banco, a = b.agentes.find((x) => x.id === id)
    const ve = a && (eu.tipo === 'cliente' ? a.contaId === eu.contaId && p === 'ler' && podePortal(eu.papel, 'ver_agentes') : pode(quemE(b, eu), 'agentes', p, a))
    if (!a || !ve) throw nao('Você não mexe neste agente.')
    if (a.externo) throw nao('Este agente roda em outro sistema. Aqui ele só é acompanhado.', 409)
    return a
  }
  const conversa = (eu: Membro, id: string): Conversa => {
    const b = estado.banco, c = b.conversas.find((x) => x.id === id)
    const atende = c && (eu.tipo === 'cliente' ? c.contaId === eu.contaId && podePortal(eu.papel, 'atender_conversas') : pode(quemE(b, eu), 'conversas', 'editar', c))
    if (!c || !atende) throw nao('Você não atende esta conversa.')
    return c
  }
  const versao = (b: Banco, a: Agente, id: unknown): VersaoAgente => { const v = b.versoes.find((x) => x.id === id && x.agenteId === a.id); if (!v) throw nao('Essa versão não existe mais.', 404); return v }

  // ---------- Montar e experimentar ----------
  s.rota('POST', '/api/agentes/:id/experimentar', comSessao((eu, p) => {
    const a = agente(eu, p.partes.id), texto = t(p.corpo.texto)
    if (!texto) throw nao('Escreva uma mensagem.', 400)
    return agentes.experimentar(eu, a, versao(estado.banco, a, p.corpo.versaoId), t(p.corpo.ensaio, 40), texto)
  }))
  // Um modelo que ainda não foi vendido: vira um agente só na memória, para mostrar ao cliente
  s.rota('POST', '/api/modelos/:id/experimentar', comSessao((eu, p) => {
    const b = estado.banco, m = b.modelosagente.find((x) => x.id === p.partes.id), texto = t(p.corpo.texto)
    if (!m || eu.tipo !== 'interno' || nivelQ(quemE(b, eu), 'modelos', 'ler') === 0) throw nao('Você não vê os modelos.')
    if (!texto) throw nao('Escreva uma mensagem.', 400)
    const { agente: a, versao: v } = criarDoModelo(b, { contaId: EMPRESA_PRINCIPAL, contratoId: '', planoId: m.planoId, modeloId: m.id, autor: eu.nome })
    return agentes.experimentar(eu, { ...a, id: `modelo-${m.id}`, status: 'teste' }, { ...v, id: `modelo-${m.id}` }, t(p.corpo.ensaio, 40), texto)
  }))
  s.rota('POST', '/api/agentes/:id/testar', comSessao(async (eu, p) => {
    const a = agente(eu, p.partes.id, 'editar'), r = await agentes.testar(a, versao(estado.banco, a, p.corpo.versaoId))
    await anotar(eu, a.contaId, 'Testes rodados com a IA', `${a.nome}: ${r.certos} de ${r.total}`)
    return r
  }))

  s.rota('POST', '/api/agentes/:id/pesquisar', comSessao(async (eu, p) => {
    const a = agente(eu, p.partes.id, 'editar'), r = await pesquisa.ciclo(a)
    await anotar(eu, a.contaId, 'Pesquisa rodada agora', `${a.nome}: ${r.lidas} lidas, ${r.entregues} entregues`)
    return r
  }))

  // ---------- Endereço público ----------
  s.rota('POST', '/api/agentes/:id/link', comSessao(async (eu, p) => {
    const a = agente(eu, p.partes.id, 'editar'), v = agentes.versaoDe(a)
    if (p.corpo.tirar === true) { await estado.gravar((b) => ({ banco: auditar({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, codigoPublico: undefined } : x)) }, eu.nome, a.contaId, 'Fechou a página de conversa', a.nome), resposta: null })); return { ok: true } }
    if (!v) throw nao('Publique uma versão antes de abrir a página.', 409)
    if (v.ferramentas.includes('lancar_financeiro')) throw nao('Agente que cuida do caixa não tem página aberta: qualquer pessoa com o endereço veria as contas.', 409)
    const codigo = sorteio(9)
    await estado.gravar((b) => ({ banco: auditar({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, codigoPublico: codigo } : x)) }, eu.nome, a.contaId, 'Abriu a página de conversa', a.nome), resposta: null }))
    return { codigo, endereco: `${p.origem}/conversar/${codigo}` }
  }))

  // ---------- Conversar dentro do CRM, com a pessoa identificada ----------
  s.rota('POST', '/api/agentes/:id/conversar', comSessao(async (eu, p) => {
    const b = estado.banco, a = b.agentes.find((x) => x.id === p.partes.id), texto = t(p.corpo.texto, 2000)
    const cfg = a && agentes.versaoDe(a), financas = !!cfg?.ferramentas.includes('lancar_financeiro')
    const deixa = a && a.contaId === eu.contaId && (eu.tipo === 'cliente' ? podePortal(eu.papel, financas ? 'ver_caixa' : 'ver_agentes') : !financas || mexeNoCaixa(quemE(b, eu), a.contaId))
    if (!a || !deixa) throw nao(financas ? 'Só quem cuida das contas conversa com este agente.' : 'Você não conversa com este agente.')
    if (a.externo) throw nao('Este agente roda em outro sistema.', 409)
    if (!texto) throw nao('Escreva uma mensagem.', 400)
    let c = b.conversas.find((x) => x.id === p.corpo.conversaId && x.quemId === eu.id && x.agenteId === a.id)
    if (!c) c = await agentes.abrir(a, { pessoa: eu.nome, telefone: '', canal: 'crm', quemId: eu.id })
    await agentes.atender(c.id, texto)
    return { conversaId: c.id }
  }))

  // ---------- Atendimento ----------
  s.rota('POST', '/api/conversas/:id/como-cliente', comSessao(async (eu, p) => {
    const c = conversa(eu, p.partes.id), texto = t(p.corpo.texto, 2000)
    if (eu.tipo !== 'interno' || !texto) throw nao('Escreva uma mensagem.', 400)
    await anotar(eu, c.contaId, 'Escreveu como o cliente, para testar', c.pessoa)
    return { quem: await agentes.atender(c.id, texto) }
  }))
  s.rota('POST', '/api/conversas/:id/sugerir', comSessao((eu, p) => agentes.sugerir(conversa(eu, p.partes.id))))

  // ---------- Quem está do lado de fora ----------
  s.rota('POST', '/api/visita/abrir', (p) => visitas.abrir(p))
  s.rota('POST', '/api/visita/enviar', (p) => visitas.enviar(p))
  s.rota('POST', '/api/visita/falas', (p) => visitas.falas(p))

  // ---------- Chave do agente que roda em outro sistema: aparece uma vez só, e aqui fica só o resumo ----------
  s.rota('POST', '/api/agentes/:id/chave', comSessao(async (eu, p) => {
    const b = estado.banco, a = b.agentes.find((x) => x.id === p.partes.id), q = quemE(b, eu)
    if (!a || eu.tipo !== 'interno' || !pode(q, 'agentes', 'editar', a) || (q.efetivo.campos['agentes.chave'] ?? 0) < 3) throw nao('Você não troca a chave deste agente.')
    const chave = `agt_${sorteio(30)}`
    await db.consultar('insert into segredos (nome, valor) values ($1, $2) on conflict (nome) do update set valor = excluded.valor', [`agente:${a.id}`, resumo(chave)])
    await estado.gravar((x) => ({ banco: auditar({ ...x, agentes: x.agentes.map((y) => (y.id === a.id ? { ...y, chave: `agt_••••••${chave.slice(-4)}`, chaveTrocadaEm: new Date().toISOString() } : y)) }, eu.nome, a.contaId, 'Chave do agente trocada', a.nome, 'acesso'), resposta: null }))
    return { chave }
  }))

  // ---------- Conexões ----------
  const cuida = (eu: Membro) => { if (eu.tipo !== 'interno' || nivelQ(quemE(estado.banco, eu), 'configuracoes', 'ler') === 0) throw nao('Você não vê as conexões.') }
  s.rota('GET', '/api/ia', comSessao((eu) => { cuida(eu); return agentes.situacao() }))
  s.rota('POST', '/api/ia/conferir', comSessao((eu) => { cuida(eu); return agentes.conferir() }))
  s.rota('POST', '/api/ia/chave', comSessao(async (eu, p) => {
    if (!eu.admin) throw nao('Só um administrador troca a chave da IA.')
    const r = await agentes.trocarChave(t(p.corpo.chave, 300) || null)
    await estado.gravar((b) => ({ banco: auditar(b, eu.nome, eu.contaId, p.corpo.chave ? 'Ligou a IA' : 'Desligou a IA', 'Painel de Acessos, Conexões', 'acesso'), resposta: null }))
    return { ...agentes.situacao(), ...r }
  }))
  return { agente, conversa } satisfies Record<string, unknown>
}
export type { Pedido }
