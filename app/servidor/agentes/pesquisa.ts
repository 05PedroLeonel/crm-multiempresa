// O ciclo do Agente de Pesquisa. Roda algumas vezes por dia e serve todas as empresas de uma vez.
//  1. lê as fontes que as empresas cadastraram na base ("Fontes"), cada endereço uma vez só
//  2. tira o que já leu e o que é a mesma notícia em outro lugar, sem IA
//  3. o modelo barato diz os temas, de dez em dez
//  4. o código cruza com os temas de cada empresa ("Temas" na base): isso não custa nada
//  5. o modelo melhor explica cada notícia uma vez só, até o limite do dia
//  6. o código confere, e cada empresa recebe só o que é do tema dela, com a fonte
// Sem novidade, silêncio. O que falhar fica para a próxima rodada.
import type { Achado, Agente, ConfigAgente } from '../../src/types'
import { dia } from '../../src/lib/datas'
import { limpar } from '../../src/lib/texto'
import type { Banda } from '../db'
import { Recusa, type Estado } from '../estado'
import { type Agentes, comIncidente } from './agentes'
import { FonteRuim, lerFonte, nomeDaFonte, type Noticia } from './fontes'
import { formato } from './ia'
import { deVerdade } from './mundo'
import { PROMPTS } from './prompts'
import { depois } from './travas'

const LOTE = 10, POR_DIA = 20, TENTATIVAS = 4, DIAS = 3, DIA = 86_400_000
type Fase = 'nova' | 'lida' | 'fora' | 'pronta' | 'recusada' | 'repetida' | 'parada'
interface Guardada extends Noticia { fase: Fase; achada: number; temas: string[]; leitura: string; confianca: Achado['confianca']; outras: string[]; tentativas: number }
const EXTRAIR = formato({ itens: { type: 'array', items: formato({ n: { type: 'integer' }, serve: { type: 'boolean' }, temas: { type: 'array', items: { type: 'string' } } }) } })
const ANALISAR = formato({ leitura: { type: 'string' }, confianca: { type: 'string', enum: ['alta', 'media', 'baixa'] } })

/** "Temas" e "Fontes" são dois assuntos da base do agente, separados por ponto e vírgula ou linha. */
export const daBase = (cfg: ConfigAgente, titulo: string) => (cfg.base.find((i) => limpar(i.titulo).trim() === titulo)?.texto ?? '').split(/[;\n]/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)
const raizes = (t: string) => new Set(limpar(t).split(/\W+/).filter((p) => p.length > 3).map((p) => p.slice(0, 6)))
/** Dois títulos falam da mesma coisa? Compara pelo começo das palavras. */
export const parecidos = (a: string, b: string) => { const x = raizes(a), y = raizes(b); return x.size > 0 && y.size > 0 && [...x].filter((p) => y.has(p)).length / Math.min(x.size, y.size) >= 0.6 }
export const interessa = (daNoticia: string[], daEmpresa: string[]) => { const tem = (x: string, y: string) => new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(y); const a = daNoticia.map(limpar), b = daEmpresa.map(limpar); return a.some((x) => b.some((y) => tem(x, y) || tem(y, x))) }

export interface Conta { lidas: number; novas: number; repetidas: number; explicadas: number; entregues: number; fontesComErro: string[] }

export class Pesquisa {
  private estado: Estado
  private db: Banda
  private agentes: Agentes
  private ler: (e: string) => Promise<Noticia[]>
  private rodando = false
  constructor(estado: Estado, db: Banda, agentes: Agentes, ler = lerFonte) { this.estado = estado; this.db = db; this.agentes = agentes; this.ler = ler }

  private quem() {
    return this.estado.banco.agentes.flatMap((a) => { const cfg = this.agentes.versaoDe(a); return cfg && a.status === 'ativo' && cfg.ferramentas.includes('pesquisar_fontes') && !this.agentes.porqueNaoResponde(a) ? [{ a, temas: daBase(cfg, 'temas'), fontes: daBase(cfg, 'fontes').filter((f) => f.startsWith('https://')) }] : [] }).filter((x) => x.temas.length && x.fontes.length)
  }
  private async guardar(n: Guardada) { await this.db.consultar('insert into noticias (id, fase, achada, dados) values ($1, $2, to_timestamp($3), $4::jsonb) on conflict (id) do update set fase = excluded.fase, dados = excluded.dados', [n.id, n.fase, n.achada / 1000, JSON.stringify(n)]) }
  private async naFase(fase: Fase) { return (await this.db.consultar<{ dados: Guardada }>('select dados from noticias where fase = $1 order by achada, id', [fase])).map((x) => x.dados) }
  private falhou = (n: Guardada) => this.guardar({ ...n, tentativas: n.tentativas + 1, fase: n.tentativas + 1 >= TENTATIVAS ? 'parada' : n.fase })

  /** De tempos em tempos: três vezes por dia, em horário comercial. */
  async naHora() {
    const h = new Date().getHours()
    if (!this.estado.pronto || this.rodando || h < 7 || h > 19 || !this.quem().length) return
    const [g] = await this.db.consultar<{ quando: Date }>(`select quando from guardados where chave = 'pesquisa-ultima'`)
    if (!g || Date.now() - +new Date(g.quando) > 5 * 3_600_000) await this.ciclo()
  }

  async ciclo(so?: Agente): Promise<Conta> {
    if (this.rodando) throw new Recusa(409, 'Uma pesquisa já está rodando. Espere terminar.')
    const quem = this.quem().filter((x) => !so || x.a.id === so.id)
    if (!quem.length) throw new Recusa(409, 'Falta cadastrar "Temas" e "Fontes" (endereços https de RSS) na base do agente, ou ele não está no ar.')
    this.rodando = true
    const conta: Conta = { lidas: 0, novas: 0, repetidas: 0, explicadas: 0, entregues: 0, fontesComErro: [] }
    try {
      await this.db.consultar(`insert into guardados (chave, dados) values ('pesquisa-ultima', '{}'::jsonb) on conflict (chave) do update set quando = now()`)
      await this.db.consultar(`delete from noticias where achada < now() - interval '30 days'`)
      await this.juntar(quem, conta)
      await this.entender()
      await this.explicar(quem, conta)
      await this.entregar(quem, conta)
      return conta
    } finally { this.rodando = false }
  }

  private async juntar(quem: ReturnType<Pesquisa['quem']>, conta: Conta) {
    const agora = Date.now(), recentes = (await this.db.consultar<{ dados: Guardada }>(`select dados from noticias where achada > now() - make_interval(days => $1)`, [DIAS])).map((x) => x.dados)
    for (const e of [...new Set(quem.flatMap((q) => q.fontes))].sort()) {
      let itens: Noticia[]
      try { itens = await this.ler(e) } catch (erro) { // uma fonte ruim não derruba as outras
        if (!(erro instanceof FonteRuim)) throw erro
        conta.fontesComErro.push(`${nomeDaFonte(e)}: ${erro.message}`)
        for (const q of quem) if (q.fontes.includes(e)) await deVerdade(this.estado, q.a.contaId).gravar((b) => ({ banco: comIncidente(b, q.a, `A fonte ${e} ${erro.message}`.slice(0, 300)), resposta: null }))
        continue
      }
      conta.lidas += itens.length
      for (const n of itens) {
        if ((n.quando && agora - +new Date(n.quando) > DIAS * DIA) || recentes.some((x) => x.id === n.id) || (await this.db.consultar('select 1 from noticias where id = $1', [n.id])).length) continue
        const igual = recentes.find((x) => x.fase !== 'repetida' && parecidos(x.titulo, n.titulo))
        const nova: Guardada = { ...n, fase: igual ? 'repetida' : 'nova', achada: agora, temas: [], leitura: '', confianca: 'media', outras: [], tentativas: 0 }
        await this.guardar(nova)
        recentes.push(nova)
        if (igual) { conta.repetidas++; igual.outras = [...igual.outras, n.endereco].slice(0, 3); await this.guardar(igual) } else conta.novas++
      }
    }
  }

  private async entender() {
    const novas = await this.naFase('nova')
    for (let i = 0; i < novas.length; i += LOTE) {
      const lote = novas.slice(i, i + LOTE), texto = lote.map((n, k) => `<noticia n="${k + 1}">\n${n.titulo}\n${n.resumo.slice(0, 600)}\n</noticia>`).join('\n\n')
      let achou = new Map<number, { serve: boolean; temas: string[] }>()
      try {
        const r = await this.agentes.perguntar('pesquisa', { modelo: 'haiku', fixo: PROMPTS.extrair_v1, variavel: `São ${lote.length} notícias.`, mensagens: [{ role: 'user', content: texto }], formato: EXTRAIR, maxTokens: 2000, pensar: false })
        achou = new Map((JSON.parse(r.texto) as { itens: { n: number; serve: boolean; temas: string[] }[] }).itens.map((x) => [x.n, x]))
      } catch (e) { if (this.agentes.porqueSemIA()) return; console.error('Pesquisa, temas:', (e as Error).message) }
      for (const [k, n] of lote.entries()) { const x = achou.get(k + 1); await (x ? this.guardar({ ...n, fase: x.serve && x.temas.length ? 'lida' : 'fora', temas: x.temas.slice(0, 5), tentativas: 0 }) : this.falhou(n)) }
    }
  }

  private async explicar(quem: ReturnType<Pesquisa['quem']>, conta: Conta) {
    const chave = `pesquisa-${dia(0)}`, [g] = await this.db.consultar<{ dados: { feitas: number } }>('select dados from guardados where chave = $1', [chave])
    let feitas = g?.dados.feitas ?? 0
    for (const n of await this.naFase('lida')) {
      if (feitas >= POR_DIA) break // o resto fica para amanhã
      if (!quem.some((q) => interessa(n.temas, q.temas))) continue
      const fonte = `${n.titulo}\n${n.resumo}`
      try {
        const r = await this.agentes.perguntar('pesquisa', { modelo: 'sonnet', fixo: PROMPTS.analisar_v1, variavel: `Fonte: ${nomeDaFonte(n.endereco)}.`, mensagens: [{ role: 'user', content: `<noticia>\n${fonte}\n</noticia>` }], formato: ANALISAR, maxTokens: 2000 })
        feitas++
        await this.db.consultar('insert into guardados (chave, dados) values ($1, $2::jsonb) on conflict (chave) do update set dados = excluded.dados', [chave, JSON.stringify({ feitas })])
        const x = JSON.parse(r.texto) as { leitura: string; confianca: Achado['confianca'] }, leitura = x.leitura.trim()
        // Número inventado ou conselho: não publica
        if (!leitura || depois(leitura, [fonte], { segmento: 'investimentos', chamouPessoa: true }).length) { await this.guardar({ ...n, fase: 'recusada' }); continue }
        await this.guardar({ ...n, fase: 'pronta', leitura, confianca: x.confianca, tentativas: 0 })
        conta.explicadas++
      } catch (e) { if (this.agentes.porqueSemIA()) return; console.error('Pesquisa, leitura:', (e as Error).message); await this.falhou(n) }
    }
  }

  private async entregar(quem: ReturnType<Pesquisa['quem']>, conta: Conta) {
    const prontas = (await this.naFase('pronta')).filter((n) => Date.now() - n.achada < DIAS * DIA)
    for (const q of quem) {
      const vao = prontas.filter((n) => interessa(n.temas, q.temas) && !this.estado.banco.achados.some((x) => x.id === `ac-${q.a.id}-${n.id}`))
      if (!vao.length) continue
      await deVerdade(this.estado, q.a.contaId).gravar((b) => ({ banco: { ...b, achados: [...vao.map((n): Achado => ({ id: `ac-${q.a.id}-${n.id}`, contaId: q.a.contaId, agenteId: q.a.id, titulo: n.titulo, leitura: n.leitura, temas: n.temas, fontes: [n.endereco, ...n.outras].map((e) => ({ nome: nomeDaFonte(e), endereco: e })), confianca: n.confianca, quando: new Date().toISOString() })), ...b.achados].slice(0, 5000), agentes: b.agentes.map((x) => (x.id === q.a.id ? { ...x, ultimoSinal: new Date().toISOString() } : x)) }, resposta: null }))
      conta.entregues += vao.length
    }
  }
}
