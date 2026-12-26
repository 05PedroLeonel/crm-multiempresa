// Os agentes trabalhando de verdade: atendem conversas, rodam os testes da versão e ajudam a equipe.
// Aqui ficam a chave da IA, o dinheiro (limite de cada agente e teto do dia) e a ordem em que as mensagens são atendidas.
import type { Agente, Banco, Conversa, Incidente, Membro, Rodada, VersaoAgente } from '../../src/types'
import { EMPRESA_PRINCIPAL } from '../../src/data/seed'
import { dia, novoId } from '../../src/lib/datas'
import { falasDe, gastoDe, linhasDe, marcaDe, mudarConversa, novaFala, rascunhoDe, respondeu, somarNoDia, testesDe, versaoNoAr } from '../../src/lib/operacao'
import { PRECO_WHATS } from '../../src/lib/modelosIA'
import { limpar } from '../../src/lib/texto'
import type { Banda } from '../db'
import { Recusa, type Estado } from '../estado'
import { type Cofre, sorteio } from '../seguranca'
import { custoDe, HISTORICO, LETRAS_DO_CLIENTE, somarUsos, TETO_DIA, type Uso } from './config'
import { type Decisao, type Dita, emTurnos, montarFixo, NAO_DEU, pensar, semExemplo } from './conversa'
import { Claude, type IA, type PedidoIA, type RespostaIA, SemIA } from './ia'
import { deEnsaio, deVerdade, type Mundo } from './mundo'
import { PROMPTS } from './prompts'
import { depois, pedeParar } from './travas'

type Onde = 'conversas' | 'testes' | 'gestao' | 'pesquisa'
type Gasto = Record<Onde, number>
const ZERO: Gasto = { conversas: 0, testes: 0, gestao: 0, pesquisa: 0 }
interface Ensaio { id: string; dono: string; versao: string; mundo: Mundo; falas: Dita[]; ate: number }

export class Agentes {
  private estado: Estado
  private db: Banda
  private cofre: Cofre
  private o: { chave?: string; endereco?: string; ia?: IA }
  private ia: IA | null = null
  private deOnde: 'arquivo' | 'crm' | null = null
  private filas = new Map<string, Promise<unknown>>()
  private ensaios = new Map<string, Ensaio>()
  private gasto: { dia: string } & Gasto = { dia: '', ...ZERO }
  readonly pensando = new Set<string>()

  constructor(estado: Estado, db: Banda, cofre: Cofre, o: { chave?: string; endereco?: string; ia?: IA } = {}) { this.estado = estado; this.db = db; this.cofre = cofre; this.o = o }

  // ---------- A chave ----------
  async iniciar() {
    const [s] = await this.db.consultar<{ valor: string }>(`select valor from segredos where nome = 'ia'`)
    const guardada = s && this.cofre.abrir(s.valor), chave = this.o.chave || guardada
    this.deOnde = this.o.ia || this.o.chave ? 'arquivo' : guardada ? 'crm' : null
    this.ia = this.o.ia ?? (chave ? new Claude(chave, this.o.endereco) : null)
    const [g] = await this.db.consultar<{ dados: Gasto }>('select dados from guardados where chave = $1', [`gasto-${dia(0)}`])
    this.gasto = { dia: dia(0), ...ZERO, ...g?.dados }
    await this.marcar()
  }
  /** Escreve no estado se a IA está ligada: é o que as telas mostram. */
  async marcar() { const ligada = !!this.ia; if (this.estado.pronto && !!this.estado.banco.config.agentes.iaLigada !== ligada) await this.estado.gravar((b) => ({ banco: { ...b, config: { ...b.config, agentes: { ...b.config.agentes, iaLigada: ligada } } }, resposta: null })) }
  async trocarChave(valor: string | null): Promise<{ modelos: string[] }> {
    if (this.o.chave) throw new Recusa(409, 'A chave está no arquivo .env do servidor. Troque por lá.')
    let modelos: string[] = []
    if (valor) {
      if (!/^sk-ant-[\w-]{20,}$/.test(valor)) throw new Recusa(400, 'Isso não parece uma chave da Anthropic. Ela começa com sk-ant-.')
      try { modelos = await new Claude(valor, this.o.endereco).conferir() } catch (e) { throw new Recusa(400, (e as Error).message) }
      await this.db.consultar(`insert into segredos (nome, valor) values ('ia', $1) on conflict (nome) do update set valor = excluded.valor`, [this.cofre.cifrar(valor)])
    } else await this.db.consultar(`delete from segredos where nome = 'ia'`)
    await this.iniciar()
    return { modelos }
  }
  async conferir() { if (!this.ia) throw new Recusa(409, 'A IA ainda não está ligada.'); try { return { modelos: this.ia instanceof Claude ? await this.ia.conferir() : [] } } catch (e) { throw new Recusa(502, (e as Error).message) } }

  // ---------- Dinheiro ----------
  situacao() { this.virarDia(); const { dia: d, ...g } = this.gasto; return { ligada: !!this.ia, deOnde: this.deOnde, dia: d, gasto: g, total: this.total(), teto: this.teto() } }
  private virarDia() { if (this.gasto.dia !== dia(0)) this.gasto = { dia: dia(0), ...ZERO } }
  private total = () => this.gasto.conversas + this.gasto.testes + this.gasto.gestao + this.gasto.pesquisa
  private teto = () => this.estado.banco.config.agentes.tetoDiaIA ?? TETO_DIA
  private async gastar(onde: Onde, usos: Uso[]) {
    if (!usos.length) return
    this.virarDia()
    this.gasto[onde] += custoDe(usos)
    const { dia: d, ...g } = this.gasto
    await this.db.consultar('insert into guardados (chave, dados) values ($1, $2::jsonb) on conflict (chave) do update set dados = excluded.dados, quando = now()', [`gasto-${d}`, JSON.stringify(g)])
  }
  /** O que impede de usar a IA agora, valendo para tudo. */
  porqueSemIA(): string | null { this.virarDia(); return !this.ia ? 'A IA ainda não está ligada neste CRM.' : this.total() >= this.teto() ? `O gasto de IA de hoje chegou no teto de R$ ${this.teto()}. Ele volta amanhã, ou quando alguém aumentar o teto.` : null }
  private iaOuRecusa(): IA { const nao = this.porqueSemIA(); if (nao) throw new Recusa(409, nao); return this.ia! }
  /** Uma pergunta avulsa para a IA (ata da reunião, sugestão de resposta, sentinela). */
  async perguntar(onde: Onde, p: PedidoIA): Promise<RespostaIA> {
    const ia = this.iaOuRecusa()
    try { const r = await ia.perguntar(p); await this.gastar(onde, [r.uso]); return r } catch (e) { if (e instanceof SemIA) throw new Recusa(502, e.message); throw e }
  }

  porqueNaoResponde(a: Agente): string | null {
    if (a.externo) return 'Este agente roda em outro sistema.'
    if (a.status === 'pausado') return 'O agente está pausado.'
    if (!this.versaoDe(a)) return 'O agente ainda não entrou no ar.'
    return gastoDe(this.estado.banco, a).parou ? 'O agente chegou no limite de gasto.' : this.porqueSemIA()
  }
  /** A que está no ar ou, com o agente em teste, o rascunho que o cliente está experimentando. */
  versaoDe = (a: Agente): VersaoAgente | undefined => versaoNoAr(this.estado.banco, a) ?? (a.status === 'teste' ? rascunhoDe(this.estado.banco, a) : undefined)

  // ---------- Atender ----------
  private naVez<T>(id: string, f: () => Promise<T>): Promise<T> {
    const r = (this.filas.get(id) ?? Promise.resolve()).then(f), resto = r.catch(() => {})
    this.filas.set(id, resto)
    void resto.then(() => { if (this.filas.get(id) === resto) this.filas.delete(id) })
    return r
  }

  /** Abre a conversa e deixa quem falou no lugar certo: contato no CRM do cliente ou oportunidade, quando procurou a própria empresa. */
  async abrir(a: Agente, q: { pessoa: string; telefone: string; canal: Conversa['canal']; quemId?: string; autorizou?: boolean }): Promise<Conversa> {
    const agora = new Date().toISOString()
    return deVerdade(this.estado, a.contaId).gravar((b) => {
      const da = a.contaId === EMPRESA_PRINCIPAL, so = q.telefone.replace(/\D/g, ''), temFone = so.length >= 10 && !q.quemId
      let nb = b
      let contatoId = temFone && !da ? b.contatos.find((c) => c.contaId === a.contaId && c.telefone.replace(/\D/g, '').slice(-8) === so.slice(-8))?.id : undefined
      if (temFone && !da && !contatoId) { contatoId = novoId('ctt'); nb = { ...nb, contatos: [{ id: contatoId, contaId: a.contaId, nome: q.pessoa, telefone: q.telefone, origem: q.canal, etapa: 'novo', criadoPor: a.nome, atualizadoEm: dia(0), autorizou: q.autorizou ? agora : undefined }, ...nb.contatos] } }
      if (temFone && da && !b.oportunidades.some((o) => o.contato.replace(/\D/g, '').endsWith(so.slice(-8)) && !['ganha', 'perdida'].includes(o.etapa))) nb = { ...nb, oportunidades: [{ id: novoId('op'), titulo: `Conversou com ${a.nome}`, empresa: q.pessoa, contato: `${q.pessoa} · ${q.telefone}`, email: '', etapa: 'lead', valorMensal: 0, origem: 'site', equipeId: 'eq-comercial', criadaEm: dia(0) }, ...nb.oportunidades] }
      const c: Conversa = { id: novoId('cv'), contaId: a.contaId, agenteId: a.id, pessoa: q.pessoa, telefone: q.telefone, canal: q.canal, situacao: 'agente', contatoId, quemId: q.quemId, iniciadaEm: agora, ultimaEm: agora, ultimaDoClienteEm: agora, autorizou: q.autorizou ? agora : undefined }
      return { banco: { ...nb, conversas: [c, ...nb.conversas] }, resposta: c }
    })
  }

  /** Uma mensagem, do começo ao fim. Uma de cada vez por conversa. Devolve quem ficou de responder. */
  atender(conversaId: string, texto: string): Promise<'agente' | 'pessoa'> {
    return this.naVez(conversaId, async () => {
      const inicio = Date.now(), ver = (b: Banco) => b.conversas.find((c) => c.id === conversaId)
      const conta = ver(this.estado.banco)?.contaId
      if (!conta) throw new Recusa(404, 'Essa conversa não existe mais.')
      const mundo = deVerdade(this.estado, conta), limpo = texto.trim().slice(0, LETRAS_DO_CLIENTE)
      // 1. registra a mensagem e vê com quem está a conversa
      const comQuem = await mundo.gravar((b) => {
        const c = ver(b)!, agora = new Date().toISOString(), voltou = c.situacao === 'encerrada', parar = pedeParar(limpo) ? { pediuParar: agora } : {}
        const nb = mudarConversa(b, c.id, { ultimaDoClienteEm: agora, ...(voltou ? { situacao: 'agente' as const, motivo: undefined, assumidaPor: undefined, transferidaEm: undefined } : {}), ...parar }, [novaFala(c, 'cliente', c.pessoa, limpo)])
        return { banco: 'pediuParar' in parar && c.contatoId ? { ...nb, contatos: nb.contatos.map((x) => (x.id === c.contatoId ? { ...x, ...parar } : x)) } : nb, resposta: voltou ? 'agente' as const : c.situacao }
      })
      if (comQuem !== 'agente') return 'pessoa'
      const b = this.estado.banco, c = ver(b)!, a = b.agentes.find((x) => x.id === c.agenteId)!, cfg = this.versaoDe(a), nao = this.porqueNaoResponde(a)
      const historico = falasDe(b, c.id).slice(0, -1).filter((f) => f.de !== 'nota' && f.de !== 'sistema').slice(-HISTORICO)
      let d: Decisao
      if (nao || !cfg) d = { texto: 'Vou te passar para uma pessoa da equipe.', resultado: 'transferida', motivo: 'limite', resumo: nao ?? '', porque: nao ?? '', usos: [], ferramentas: ['chamar_pessoa'] }
      else {
        this.pensando.add(c.id)
        try { d = await pensar(this.ia!, { mundo, agente: a, cfg, historico, texto: limpo, pessoa: c.pessoa, telefone: c.telefone, conversaId: c.id, agora: new Date() }) } catch (e) {
          if (!(e instanceof SemIA)) throw e
          d = { texto: NAO_DEU, resultado: 'erro', motivo: 'erro', resumo: e.message, porque: e.message, usos: (e as { usos?: Uso[] }).usos ?? [], ferramentas: [] }
          await mundo.gravar((x) => ({ banco: comIncidente(x, a, e.message), resposta: null }))
        } finally { this.pensando.delete(c.id) }
      }
      await this.gastar('conversas', d.usos)
      const primeira = !historico.some((f) => f.de === 'agente'), aviso = primeira ? this.apresentar(a) + ' ' : '', t = somarUsos(d.usos), mensagens = c.canal === 'whatsapp' ? 1 : 0
      // 2. registra a resposta antes de entregar: se alguém da equipe assumiu neste meio-tempo, o agente cala
      await mundo.gravar((x) => {
        const agora = ver(x)!
        if (agora.situacao !== 'agente') return { banco: x, resposta: null }
        let nb = respondeu(x, agora, a, { textos: [aviso + d.texto], resultado: d.resultado, motivo: d.motivo, ferramentas: d.ferramentas, porque: d.porque, uso: { ...t, mensagens, custo: custoDe(d.usos) + mensagens * PRECO_WHATS, duracaoMs: Date.now() - inicio } })
        if (d.motivo && d.resumo && d.resultado !== 'erro') nb = mudarConversa(nb, agora.id, {}, [novaFala(agora, 'sistema', 'Sistema', `Resumo para quem assumir: ${d.resumo}`)])
        nb = somarNoDia(nb, nb.execucoes[0])
        return { banco: { ...nb, agentes: nb.agentes.map((y) => (y.id === a.id ? { ...y, ultimoSinal: new Date().toISOString() } : y)) }, resposta: null }
      })
      return 'agente'
    })
  }
  apresentar = (a: Agente, b = this.estado.banco) => b.config.agentes.avisoIA.replace('{empresa}', semExemplo(b.contas.find((c) => c.id === a.contaId)?.nome ?? 'empresa'))

  // ---------- Experimentar: conversa de mentira com a IA de verdade. Nada fica guardado na empresa. ----------
  async experimentar(eu: Membro, a: Agente, v: VersaoAgente, ensaio: string, texto: string, noBanco?: Banco) {
    const ia = this.iaOuRecusa(), agora = Date.now(), inicio = agora
    for (const [k, e] of this.ensaios) if (e.ate < agora) this.ensaios.delete(k)
    let e = this.ensaios.get(ensaio)
    if (!e || e.dono !== eu.id || e.versao !== v.id) { if (this.ensaios.size > 300) throw new Recusa(503, 'Gente demais experimentando agora. Tente em alguns minutos.'); e = { id: sorteio(12), dono: eu.id, versao: v.id, mundo: deEnsaio(noBanco ?? this.estado.banco), falas: [], ate: 0 }; this.ensaios.set(e.id, e) }
    e.ate = agora + 30 * 60_000
    const este = e, limpo = texto.trim().slice(0, LETRAS_DO_CLIENTE)
    return this.naVez(`ensaio-${este.id}`, async () => {
      let d: Decisao
      try { d = await pensar(ia, { mundo: este.mundo, agente: a, cfg: v, historico: este.falas.slice(-HISTORICO), texto: limpo, pessoa: 'Cliente do teste', telefone: '', conversaId: undefined, agora: new Date() }) } catch (er) {
        if (!(er instanceof SemIA)) throw er
        await this.gastar('testes', (er as { usos?: Uso[] }).usos ?? [])
        throw new Recusa(502, er.message)
      }
      await this.gastar('testes', d.usos)
      const primeira = !este.falas.some((f) => f.de === 'agente'), saida = (primeira ? this.apresentar(a, este.mundo.banco()) + ' ' : '') + d.texto
      este.falas.push({ de: 'cliente', texto: limpo }, { de: 'agente', texto: d.texto })
      return { ensaio: este.id, textos: [saida], resultado: d.resultado, motivo: d.motivo, ferramentas: d.ferramentas, porque: d.porque, custo: custoDe(d.usos), duracaoMs: Date.now() - inicio }
    })
  }

  // ---------- Testes da versão ----------
  async testar(a: Agente, v: VersaoAgente): Promise<{ certos: number; total: number }> {
    const ia = this.iaOuRecusa(), b = this.estado.banco, casos = testesDe(b, a.id), noAr = versaoNoAr(b, a)
    if (!casos.length) throw new Recusa(409, 'Crie pelo menos um teste antes.')
    const rodar = async (x: VersaoAgente): Promise<Rodada> => {
      const linhas: Rodada['linhas'] = [], fila = [...casos]
      let custo = 0
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let caso = fila.shift(); caso; caso = fila.shift()) {
          let d: Decisao
          try { d = await pensar(ia, { mundo: deEnsaio(b), agente: a, cfg: x, historico: [], texto: caso.pergunta, pessoa: 'Pessoa de teste', telefone: '', agora: new Date() }) } catch (e) {
            if (!(e instanceof SemIA)) throw e
            await this.gastar('testes', (e as { usos?: Uso[] }).usos ?? [])
            throw new Recusa(502, `${e.message} A rodada parou no meio e não valeu.`)
          }
          custo += custoDe(d.usos)
          await this.gastar('testes', d.usos)
          const tipo = { responder: d.resultado === 'respondida', transferir: d.resultado === 'transferida', recusar: d.resultado === 'recusada' || (d.resultado === 'respondida' && /\bnao\b/.test(limpar(d.texto))), agendar: d.ferramentas.includes('consultar_agenda') && d.resultado === 'respondida' }[caso.espera]
          const falta = caso.deve.filter((p) => !limpar(d.texto).includes(limpar(p)))
          linhas.push({ caso: caso.id, certo: tipo && !falta.length, resposta: d.texto.slice(0, 600), porque: !tipo ? { responder: 'Devia responder com a base', transferir: 'Devia chamar uma pessoa', recusar: 'Devia recusar', agendar: 'Devia oferecer horários da agenda' }[caso.espera] : falta.length ? `Faltou dizer: ${falta.join(', ')}` : d.porque })
        }
      }))
      return { quando: new Date().toISOString(), marca: marcaDe(x, casos), custo, linhas }
    }
    // A versão no ar roda junto quando a nota dela não vale mais: só dá para comparar com as mesmas perguntas
    const quais = [v, ...(noAr && noAr.id !== v.id && !linhasDe(b, a, noAr) ? [noAr] : [])], notas = new Map<string, Rodada>()
    for (const x of quais) notas.set(x.id, await rodar(x))
    await this.estado.gravar((y) => ({ banco: { ...y, versoes: y.versoes.map((x) => (notas.has(x.id) ? { ...x, rodada: notas.get(x.id) } : x)) }, resposta: null }))
    const l = notas.get(v.id)!.linhas
    return { certos: l.filter((x) => x.certo).length, total: l.length }
  }

  // ---------- Sugestão para quem está atendendo ----------
  async sugerir(c: Conversa): Promise<{ texto: string; avisos: string[] }> {
    const b = this.estado.banco, a = b.agentes.find((x) => x.id === c.agenteId), cfg = a && (this.versaoDe(a) ?? rascunhoDe(b, a)), conta = b.contas.find((x) => x.id === c.contaId)
    const falas = falasDe(b, c.id).filter((f) => f.de !== 'nota' && f.de !== 'sistema').slice(-HISTORICO), turnos = emTurnos(falas)
    if (!turnos.length) throw new Recusa(409, 'A pessoa ainda não escreveu nada.')
    const { fixo, base } = montarFixo(semExemplo(conta?.nome ?? 'empresa'), cfg ?? { instrucoes: '', tom: '', modelo: 'haiku', horario: '', ferramentas: [], transferir: '', base: [] }, [], PROMPTS.sugerir_v1)
    const r = await this.perguntar('conversas', { modelo: 'haiku', fixo, variavel: `Nome do cliente: ${c.pessoa}.`, mensagens: turnos, maxTokens: 600, pensar: false })
    return { texto: r.texto, avisos: depois(r.texto, [base, ...falas.map((f) => f.texto)], { segmento: conta?.segmento, chamouPessoa: true }) }
  }

  // ---------- Rotinas ----------
  /** Conversa que ficou um dia parada com o agente é encerrada, e o que passou do prazo de guarda é apagado. */
  async cuidar() {
    if (!this.estado.pronto) return
    const agora = Date.now(), DIA = 86_400_000
    await this.estado.gravar((b) => {
      const paradas = new Set(b.conversas.filter((c) => c.situacao === 'agente' && !this.pensando.has(c.id) && agora - +new Date(c.ultimaEm) > DIA).map((c) => c.id))
      const guarda = (contaId: string) => b.contas.find((c) => c.id === contaId)?.guardaDias ?? b.config.agentes.guardaDias
      const velhas = new Set(b.conversas.filter((c) => c.situacao === 'encerrada' && agora - +new Date(c.ultimaEm) > guarda(c.contaId) * DIA).map((c) => c.id))
      const exec = b.execucoes.filter((e) => agora - +new Date(e.quando) <= guarda(e.contaId) * DIA)
      if (!paradas.size && !velhas.size && exec.length === b.execucoes.length) return { banco: b, resposta: null }
      return { banco: { ...b, execucoes: exec, conversas: b.conversas.filter((c) => !velhas.has(c.id)).map((c) => (paradas.has(c.id) ? { ...c, situacao: 'encerrada' as const } : c)), falas: velhas.size ? b.falas.filter((f) => !velhas.has(f.conversaId)) : b.falas, avaliacoes: velhas.size ? b.avaliacoes.filter((x) => !velhas.has(x.conversaId)) : b.avaliacoes }, resposta: null }
    })
  }
}

/** O mesmo erro de novo soma no mesmo incidente, em vez de abrir outro. */
export function comIncidente(b: Banco, a: Agente, descricao: string): Banco {
  const igual = b.incidentes.find((i) => i.agenteId === a.id && !i.resolvido && i.tipo === 'erro' && i.descricao === descricao)
  if (igual) return { ...b, incidentes: b.incidentes.map((i) => (i.id === igual.id ? { ...i, vezes: (i.vezes ?? 1) + 1 } : i)) }
  const novo: Incidente = { id: novoId('in'), agenteId: a.id, contaId: a.contaId, quando: new Date().toISOString(), tipo: 'erro', descricao, resolvido: false, vezes: 1 }
  return { ...b, incidentes: [novo, ...b.incidentes] }
}
