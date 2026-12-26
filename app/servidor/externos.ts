// Agentes que rodam em outro sistema (os da uAIInvest, por exemplo) e avisam o CRM do que fizeram.
// O contrato está em docs/contrato-integracao.md. O agente nunca diz de qual empresa é: o CRM descobre pela chave,
// então um agente não consegue escrever na conta de outra empresa. O mesmo aviso duas vezes conta uma vez só.
import type { Agente, Banco, Conta, Conversa, Execucao, FerramentaId, Incidente, MotivoTransferencia, ResultadoExecucao } from '../src/types'
import { EMPRESA_PRINCIPAL } from '../src/data/base'
import { auditar } from '../src/lib/cadastros'
import { dia, novoId } from '../src/lib/datas'
import { nomeDaApi, PRECO_WHATS } from '../src/lib/modelosIA'
import { falasDe, gastoDe, mudarConversa, NOME_MOTIVO, novaFala, somarNoDia } from '../src/lib/operacao'
import { FERRAMENTAS } from '../src/data/modelosAgente'
import { custoDe, type Modelo } from './agentes/config'
import { semExemplo } from './agentes/conversa'
import type { Banda } from './db'
import { Recusa, type Estado } from './estado'
import type { Pedido, Servidor } from './http'
import { Freio, resumo } from './seguranca'

const erro = (m: string) => new Recusa(400, m)
const txt = (c: Record<string, unknown>, campo: string, max: number, precisa = true) => { const v = c[campo]; if (typeof v !== 'string' || !v.trim()) { if (precisa) throw erro(`Falta o campo ${campo}.`); return '' } return v.trim().slice(0, max) }
const num = (c: Record<string, unknown>, campo: string, max = 50_000_000) => { const v = Number(c[campo] ?? 0); if (!Number.isFinite(v) || v < 0 || v > max) throw erro(`O campo ${campo} não é um número válido.`); return v }
const um = <T extends string>(c: Record<string, unknown>, campo: string, l: readonly T[]): T => { if (!l.includes(c[campo] as T)) throw erro(`O campo ${campo} precisa ser um destes: ${l.join(', ')}.`); return c[campo] as T }
const MOTIVOS = Object.keys(NOME_MOTIVO) as MotivoTransferencia[]
const modeloDe = (nome: string): Modelo => (/haiku/i.test(nome) ? 'haiku' : 'sonnet') // modelo que não conhecemos conta pelo preço maior

export function rotasDosExternos(s: Servidor, estado: Estado, db: Banda) {
  const freio = new Freio(30, 10 * 60_000)

  async function quem(p: Pedido): Promise<Agente> {
    const chave = p.cabecalho('authorization').replace(/^Bearer\s+/i, '').trim()
    if (chave.startsWith('agt_') && estado.pronto) {
      const [x] = await db.consultar<{ nome: string }>(`select nome from segredos where nome like 'agente:%' and valor = $1`, [resumo(chave)])
      const a = x && estado.banco.agentes.find((y) => y.id === x.nome.slice(7))
      if (a) return a
    }
    if (!freio.passa(p.ip)) throw new Recusa(429, 'Tentativas demais com chave errada.')
    throw new Recusa(401, 'Chave errada ou trocada.')
  }
  const situacao = (b: Banco, id: string) => {
    const a = b.agentes.find((x) => x.id === id)!, parou = gastoDe(b, a).parou
    const motivo = a.status === 'pausado' ? (a.pausadoPor === 'cliente' ? 'pausado_cliente' : a.pausadoPor === 'limite' ? 'pausado_limite' : 'pausado_ln') : parou ? 'pausado_limite' : a.status === 'ativo' ? null : 'fora_do_ar'
    return { pode_responder: !motivo, motivo, versao: a.versao }
  }
  const codigo = (a: Agente, conversa: string) => `cv-x${resumo(`${a.id}/${conversa}`).slice(0, 18)}`
  const rota = (nome: string, f: (a: Agente, c: Record<string, unknown>) => Promise<unknown> | unknown) => s.rota('POST', `/api/agente/${nome}`, async (p) => f(await quem(p), p.corpo), { livre: true, limite: 200_000 })
  /** Grava preso à empresa do agente. Devolve null quando o mesmo aviso já tinha chegado. */
  const gravar = async <T,>(a: Agente, chave: string | null, f: (b: Banco) => { banco: Banco; resposta: T }) =>
    (await estado.gravar((b) => { const r = f(b); return { banco: { ...r.banco, agentes: r.banco.agentes.map((x) => (x.id === a.id ? { ...x, ultimoSinal: new Date().toISOString() } : x)) }, resposta: r.resposta } }, { portal: a.contaId === EMPRESA_PRINCIPAL ? undefined : a.contaId, pedido: chave ? `${a.id}:${chave}` : undefined })) ?? null

  rota('situacao', (a) => {
    const b = estado.banco, conta = b.contas.find((c) => c.id === a.contaId), empresa = semExemplo(conta?.nome ?? '')
    return { ...situacao(b, a.id), empresa, segmento: conta?.segmento ?? null, canal: a.canal, aviso: b.config.agentes.avisoIA.replace('{empresa}', empresa) }
  })

  rota('mensagem', async (a, c) => {
    const chave = txt(c, 'chave_unica', 120), externa = txt(c, 'conversa', 120), de = um(c, 'de', ['cliente', 'agente'] as const), texto = txt(c, 'texto', 6000), id = codigo(a, externa)
    const canal = c.canal === undefined ? 'whatsapp' as const : um(c, 'canal', ['whatsapp', 'site', 'crm'] as const)
    const r = await gravar(a, `msg:${chave}`, (b) => {
      const agora = new Date().toISOString(), velha = b.conversas.find((x) => x.id === id)
      if (de === 'agente' && velha && !['agente', 'encerrada'].includes(velha.situacao)) throw new Recusa(409, 'Uma pessoa assumiu esta conversa.')
      const nova: Conversa = velha ?? { id, contaId: a.contaId, agenteId: a.id, pessoa: txt(c, 'pessoa', 80, false) || 'Sem nome', telefone: txt(c, 'telefone', 30, false), canal, situacao: 'agente', iniciadaEm: agora, ultimaEm: agora, ultimaDoClienteEm: agora }
      const nb = velha ? b : { ...b, conversas: [nova, ...b.conversas] }, volta = velha?.situacao === 'encerrada'
      const m = { ...(volta ? { situacao: 'agente' as const, motivo: undefined, assumidaPor: undefined, transferidaEm: undefined } : {}), ...(de === 'cliente' ? { ultimaDoClienteEm: agora, ...(c.pediu_parar === true ? { pediuParar: agora } : {}) } : {}) }
      return { banco: mudarConversa(nb, id, m, [novaFala(nova, de, de === 'cliente' ? nova.pessoa : a.nome, texto)]), resposta: volta ? 'agente' : nova.situacao }
    })
    const agora = estado.banco.conversas.find((x) => x.id === id)
    return { quem_responde: agora?.situacao === 'agente' && situacao(estado.banco, a.id).pode_responder ? 'agente' : 'pessoa', repetida: r === null }
  })

  rota('historico', (a, c) => falasDe(estado.banco, codigo(a, txt(c, 'conversa', 120))).filter((f) => f.de !== 'nota' && f.de !== 'sistema').slice(-Math.min(50, num(c, 'quantas') || 20)).map((f) => ({ de: f.de, texto: f.texto, quando: f.quando })))

  rota('execucao', async (a, c) => {
    const chave = txt(c, 'chave_unica', 120), modelo = txt(c, 'modelo', 80), entrada = num(c, 'tokens_entrada'), cache = num(c, 'tokens_cache'), saida = num(c, 'tokens_saida'), mensagens = num(c, 'mensagens_whatsapp', 100)
    if (cache > entrada) throw erro('tokens_cache não pode ser maior que tokens_entrada: ele já faz parte do total.')
    const partes = Array.isArray(c.partes) ? (c.partes as Record<string, unknown>[]).slice(0, 30).map((x) => ({ modelo: modeloDe(txt(x, 'modelo', 80)), entrada: num(x, 'entrada'), cache: num(x, 'cache'), gravado: num(x, 'gravado'), saida: num(x, 'saida') })) : null
    const soma = (k: 'entrada' | 'cache' | 'saida') => partes!.reduce((t, x) => t + x[k], 0)
    if (partes && (soma('entrada') !== entrada || soma('cache') !== cache || soma('saida') !== saida)) throw erro('A soma das partes não bate com os totais.')
    const custo = custoDe(partes ?? [{ modelo: modeloDe(modelo), entrada, cache, gravado: 0, saida }]) + mensagens * PRECO_WHATS
    const e: Execucao = {
      id: novoId('exe'), chaveUnica: chave, contaId: a.contaId, agenteId: a.id, conversaId: typeof c.conversa === 'string' ? codigo(a, c.conversa) : undefined, quando: new Date().toISOString(), versao: num(c, 'versao', 100_000), modelo: modeloDe(modelo), modeloNome: nomeDaApi(modelo), tokensEntrada: entrada, tokensCache: cache, tokensSaida: saida,
      mensagensWhats: mensagens, custo, duracaoMs: num(c, 'duracao_ms'), resultado: um(c, 'resultado', ['respondida', 'transferida', 'recusada', 'erro'] as const satisfies ResultadoExecucao[]), ferramentas: Array.isArray(c.ferramentas) ? FERRAMENTAS.filter((f) => (c.ferramentas as unknown[]).includes(f.id)).map((f): FerramentaId => f.id) : [],
    }
    const r = await gravar(a, `exe:${chave}`, (b) => ({ banco: somarNoDia({ ...b, execucoes: [e, ...b.execucoes] }, e), resposta: true }))
    return { ...situacao(estado.banco, a.id), repetida: r === null }
  })

  rota('pessoa', async (a, c) => {
    const id = codigo(a, txt(c, 'conversa', 120)), motivo = um(c, 'motivo', MOTIVOS), resumoDela = txt(c, 'resumo', 500, false)
    await gravar(a, null, (b) => {
      const x = b.conversas.find((y) => y.id === id)
      if (!x) throw new Recusa(404, 'Essa conversa ainda não existe. Registre a mensagem antes.')
      if (x.situacao !== 'agente') return { banco: b, resposta: null }
      return { banco: mudarConversa(b, id, { situacao: 'esperando', motivo, transferidaEm: new Date().toISOString() }, [novaFala(x, 'sistema', 'Sistema', `Passou para uma pessoa: ${NOME_MOTIVO[motivo].toLowerCase()}`), ...(resumoDela ? [novaFala(x, 'sistema', 'Sistema', `Resumo para quem assumir: ${resumoDela}`)] : [])]), resposta: null }
    })
    return { quem_responde: 'pessoa' }
  })

  rota('erro', async (a, c) => {
    const tipo = um(c, 'tipo', ['erro', 'lentidao', 'fora_do_ar'] as const), descricao = txt(c, 'descricao', 300)
    const r = await gravar(a, `erro:${txt(c, 'chave_unica', 120)}`, (b) => {
      const igual = b.incidentes.find((i) => i.agenteId === a.id && !i.resolvido && i.tipo === tipo && i.descricao === descricao)
      if (igual) return { banco: { ...b, incidentes: b.incidentes.map((i) => (i.id === igual.id ? { ...i, vezes: (i.vezes ?? 1) + 1 } : i)) }, resposta: igual.id }
      const novo: Incidente = { id: novoId('in'), agenteId: a.id, contaId: a.contaId, quando: new Date().toISOString(), tipo, descricao, resolvido: false, vezes: 1 }
      return { banco: { ...b, incidentes: [novo, ...b.incidentes] }, resposta: novo.id }
    })
    return { incidente: r, repetida: r === null }
  })

  // Quem criou conta no aplicativo da empresa vira cliente aqui. `codigo` é o número da pessoa lá: a mesma pessoa não entra duas vezes
  rota('assinante', async (a, c) => {
    if (a.contaId !== EMPRESA_PRINCIPAL) throw new Recusa(403, 'Só os agentes da própria empresa avisam sobre assinantes.')
    const codigoDela = txt(c, 'codigo', 120), email = txt(c, 'email', 120, false).toLowerCase(), nome = txt(c, 'nome', 80, false) || email.split('@')[0] || 'Assinante sem nome', id = `as-${resumo(`${a.contaId}/${codigoDela}`).slice(0, 18)}`
    const r = await estado.gravar((b) => {
      if (b.contas.some((x) => x.id === id)) return { banco: b, resposta: { conta: id, repetido: true } }
      const nova: Conta = { id, nome, tipo: 'direto', status: 'ativa', desconto: 0, criadaEm: dia(0), codigoConvite: '', segmento: 'investimentos', ...(email ? { observacao: `Entrou pelo aplicativo com ${email}` } : { observacao: 'Entrou pelo aplicativo' }) }
      return { banco: auditar({ ...b, contas: [...b.contas, nova] }, a.nome, id, 'Assinante chegou pelo aplicativo', nome, 'dados'), resposta: { conta: id, repetido: false } }
    })
    return r ?? { conta: id, repetido: true }
  })

  rota('contato', async (a, c) => {
    const nome = txt(c, 'nome', 80), telefone = txt(c, 'telefone', 30), fim = telefone.replace(/\D/g, '').slice(-8)
    const r = await gravar(a, `ctt:${txt(c, 'chave_unica', 120)}`, (b) => {
      const tem = b.contatos.find((x) => x.contaId === a.contaId && x.telefone.replace(/\D/g, '').endsWith(fim))
      if (tem) return { banco: b, resposta: { contato: tem.id, repetido: true } }
      const id = novoId('ctt')
      return { banco: { ...b, contatos: [{ id, contaId: a.contaId, nome, telefone, origem: c.origem === 'site' ? 'site' : 'whatsapp', etapa: 'novo', criadoPor: a.nome, atualizadoEm: dia(0) }, ...b.contatos] }, resposta: { contato: id, repetido: false } }
    })
    return r ?? { repetido: true }
  })

  rota('venda', async (a, c) => {
    const valor = num(c, 'valor', 10_000_000), descricao = txt(c, 'descricao', 200), fim = txt(c, 'telefone', 30, false).replace(/\D/g, '').slice(-8)
    const r = await gravar(a, `venda:${txt(c, 'chave_unica', 120)}`, (b) => {
      const contatoId = (fim && b.contatos.find((x) => x.contaId === a.contaId && x.telefone.replace(/\D/g, '').endsWith(fim))?.id) || ''
      return { banco: auditar({ ...b, vendas: [{ id: novoId('v'), contaId: a.contaId, contatoId, descricao, valor, data: dia(0), registradaPor: a.nome }, ...b.vendas] }, a.nome, a.contaId, 'Venda registrada', `${descricao}, R$ ${valor.toFixed(2).replace('.', ',')}`), resposta: true }
    })
    return { repetida: r === null }
  })
}
