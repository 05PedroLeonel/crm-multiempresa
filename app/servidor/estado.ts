// O estado do CRM: tudo na memória para responder rápido, e cada mudança gravada no banco antes de valer.
// Uma gravação por vez, na ordem em que chegaram. Se outro servidor gravou no meio, recarrega antes.
import type { Banco } from '../src/types'
import { envios, type Envio, type Linha, type Lista } from '../src/lib/diferencas'
import type { Banda, Tx } from './db'

/** Uma recusa com motivo para a pessoa ler. */
export class Recusa extends Error {
  status: number
  extra: Record<string, unknown>
  constructor(status: number, motivo: string, extra: Record<string, unknown> = {}) { super(motivo); this.status = status; this.extra = extra }
}

type Ouvinte = (banco: Banco, versao: number) => void
export const contaDoRegistro = (b: Banco, t: string, r: Record<string, unknown>) =>
  t === 'contas' ? String(r.id) : t === 'mensagens' ? b.chamados.find((c) => c.id === r.chamadoId)?.contaId ?? null : typeof r.contaId === 'string' ? r.contaId : null

export class Estado {
  private db: Banda & { tranca: boolean }
  private vazio: Banco
  private atual: Banco | null = null
  private limites = new Map<string, [number, number]>()
  private fila: Promise<unknown> = Promise.resolve()
  private ouvintes = new Set<Ouvinte>()
  private historico = new Map<number, Banco>() // as últimas versões, para mandar só a diferença. Dividem quase tudo entre si, então ocupam pouco
  private feitos = new Map<string, number>() // pedidos que já valeram: repetir não faz de novo
  versao = 0

  constructor(db: Banda & { tranca: boolean }, vazio: Banco) { this.db = db; this.vazio = vazio }

  get pronto() { return this.atual !== null }
  get banco(): Banco { if (!this.atual) throw new Recusa(503, 'O sistema ainda não foi iniciado.'); return this.atual }
  ouvir(f: Ouvinte) { this.ouvintes.add(f); return () => { this.ouvintes.delete(f) } }

  async carregar(tx: Tx = this.db) {
    const [c] = await tx.consultar<{ versao: string | number; config: Banco['config'] }>('select versao, config from controle where id = 1')
    if (!c) { this.atual = null; return }
    const b = { ...this.vazio, config: { ...this.vazio.config, ...c.config } } as Banco & Record<string, unknown>
    for (const t of Object.keys(b)) if (Array.isArray(b[t])) b[t] = []
    this.limites.clear()
    for (const r of await tx.consultar<{ t: Lista; ordem: number; dados: Linha }>('select t, ordem, dados from registros order by t, ordem, id')) {
      const l = b[r.t] as unknown as Linha[] | undefined
      if (!Array.isArray(l)) continue // tabela que não existe mais
      l.push(r.dados)
      const x = this.limites.get(r.t)
      this.limites.set(r.t, x ? [Math.min(x[0], r.ordem), Math.max(x[1], r.ordem)] : [r.ordem, r.ordem])
    }
    this.trocou(b, Number(c.versao))
  }
  private trocou(b: Banco, versao: number) {
    this.atual = b
    this.versao = versao
    this.historico.set(versao, b)
    if (this.historico.size > 400) this.historico.delete(this.historico.keys().next().value!)
  }

  /** O que mudou desde a versão que a tela tem. `cortar` diz o que aquela pessoa podia e pode ver. */
  novidades(desde: number, cortar: (b: Banco) => Banco | null): { versao: number; desde?: number; envios?: Envio[]; tudo?: Banco } {
    const versao = this.versao
    if (desde === versao) return { versao, desde, envios: [] }
    const velho = this.historico.get(desde), antes = velho && cortar(velho), agora = cortar(this.banco)
    if (!agora) throw new Recusa(401, 'Entre de novo.')
    return antes ? { versao, desde, envios: envios(antes, agora) } : { versao, tudo: agora }
  }

  /** Primeira vez, ou volta de uma cópia: troca tudo de uma vez. */
  async trocarTudo(novo: Banco) {
    return this.naFila(async () => {
      let versao = 0
      await this.db.transacao(async (tx) => {
        const [c] = await tx.consultar<{ versao: string }>('select versao from controle where id = 1 for update')
        await tx.consultar('delete from registros')
        this.limites.clear()
        await this.escrever(tx, novo, envios({ ...this.vazio, ...Object.fromEntries(Object.keys(novo).filter((k) => Array.isArray(novo[k as keyof Banco])).map((k) => [k, []])) } as Banco, novo).filter((e) => e.t !== 'config'))
        versao = Number(c?.versao ?? 0) + 1
        await tx.consultar('insert into controle (id, versao, config) values (1, $1, $2::jsonb) on conflict (id) do update set versao = excluded.versao, config = excluded.config', [versao, JSON.stringify(novo.config)])
      })
      this.historico.clear()
      this.trocou(novo, versao)
      this.avisar()
    })
  }

  /**
   * Faz uma mudança. `fazer` recebe o estado de agora e devolve o novo; se jogar uma Recusa, nada é gravado.
   * `portal` = a empresa de quem está no portal do cliente: liga a segunda tranca do banco.
   * `pedido` = código do pedido. O mesmo código duas vezes (internet que caiu no meio) vale uma vez só.
   */
  gravar<T>(fazer: (b: Banco) => { banco: Banco; resposta: T }, o: { portal?: string; pedido?: string } = {}): Promise<T | undefined> {
    const { portal, pedido } = o
    return this.naFila(async () => {
      if (pedido && this.feitos.has(pedido)) return undefined
      let depois!: Banco, resposta: T | undefined
      try {
        await this.db.transacao(async (tx) => {
          const [c] = await tx.consultar<{ versao: string }>('select versao from controle where id = 1 for update')
          if (Number(c?.versao) !== this.versao) await this.carregar(tx)
          const antes = depois = this.banco
          if (pedido && !(await tx.consultar('insert into pedidos (id) values ($1) on conflict do nothing returning id', [pedido])).length) return
          const r = fazer(antes)
          depois = r.banco; resposta = r.resposta
          if (depois === antes) return
          const lista = envios(antes, depois)
          if (portal && this.db.tranca) { await tx.consultar('set local role crm_portal'); await tx.consultar(`select set_config('app.conta', $1, true)`, [portal]) }
          await this.escrever(tx, depois, lista.filter((e) => e.t !== 'config'))
          if (portal && this.db.tranca) await tx.consultar('reset role')
          await tx.consultar('update controle set versao = versao + 1, config = $1::jsonb where id = 1', [JSON.stringify(depois.config)])
        })
      } catch (e) {
        if (!(e instanceof Recusa)) await this.carregar().catch(() => {}) // na dúvida, vale o que está no banco
        throw e
      }
      if (pedido) { this.feitos.set(pedido, Date.now()); if (this.feitos.size > 5000) this.feitos.delete(this.feitos.keys().next().value!) }
      if (depois !== this.atual) { this.trocou(depois, this.versao + 1); this.avisar() }
      return resposta
    })
  }

  /** Outro servidor pode ter gravado: confere de tempos em tempos. */
  async conferir() {
    if (!this.atual) return
    const [c] = await this.db.consultar<{ versao: string }>('select versao from controle where id = 1')
    if (c && Number(c.versao) !== this.versao) await this.naFila(async () => { await this.carregar(); this.avisar() })
  }

  private naFila<T>(f: () => Promise<T>): Promise<T> {
    const r = this.fila.then(f)
    this.fila = r.catch(() => {})
    return r
  }
  private avisar() { for (const f of this.ouvintes) f(this.atual!, this.versao) }

  private async escrever(tx: Tx, b: Banco, lista: Envio[]) {
    const sai = lista.filter((e) => !e.r), entra = lista.filter((e) => e.r)
    if (sai.length) await tx.consultar(`delete from registros r using jsonb_to_recordset($1::jsonb) as x(t text, id text) where r.t = x.t and r.id = x.id`, [JSON.stringify(sai.map(({ t, id }) => ({ t, id })))])
    if (!entra.length) return
    // Quem entra no começo da lista ganha uma posição antes da primeira
    const novos = new Map<string, number>()
    for (const t of new Set(entra.map((e) => e.t))) {
      const [min, max] = this.limites.get(t) ?? [0, 0]
      const doInicio = entra.filter((e) => e.t === t && !e.fim)
      doInicio.forEach((e, i) => novos.set(`${t}/${e.id}`, min - doInicio.length + i))
      const doFim = entra.filter((e) => e.t === t && e.fim)
      doFim.forEach((e, i) => novos.set(`${t}/${e.id}`, max + 1 + i))
      this.limites.set(t, [min - doInicio.length, max + doFim.length])
    }
    for (let i = 0; i < entra.length; i += 1000) {
      await tx.consultar(`insert into registros (t, id, conta, ordem, dados) select x.t, x.id, x.conta, x.ordem, x.dados from jsonb_to_recordset($1::jsonb) as x(t text, id text, conta text, ordem float8, dados jsonb)
        on conflict (t, id) do update set conta = excluded.conta, dados = excluded.dados, mudou = now()`,
      [JSON.stringify(entra.slice(i, i + 1000).map((e) => ({ t: e.t, id: e.id, conta: contaDoRegistro(b, e.t, e.r!), ordem: novos.get(`${e.t}/${e.id}`), dados: e.r })))])
    }
  }
}
