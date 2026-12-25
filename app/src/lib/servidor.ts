// A conversa da tela com o servidor.
//  • A tela mostra a mudança na hora e manda para o servidor. Se ele recusar, a tela volta atrás e diz o motivo.
//  • De tempos em tempos pergunta "o que mudou desde a versão tal?" e recebe só a diferença, já recortada para a pessoa.
//  • Cada pedido tem um código: se a internet cair no meio e a tela repetir, o servidor não faz duas vezes.
import type { Banco } from '../types'
import { aplicar, calcular, receber, type Envio, type Mudanca } from './diferencas'
import { comSemente, novoId } from './datas'

export class Recusado extends Error {
  status: number
  extra: Record<string, unknown>
  constructor(status: number, motivo: string, extra: Record<string, unknown> = {}) { super(motivo); this.status = status; this.extra = extra }
}
export class SemServidor extends Error {}

export async function pedir<T = Record<string, unknown>>(caminho: string, corpo?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(caminho, corpo === undefined ? { headers: { 'X-CRM': '1' } } : { method: 'POST', headers: { 'X-CRM': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  } catch { throw new SemServidor('Sem ligação com o servidor.') }
  const j = await r.json().catch(() => null) as ({ motivo?: string } & Record<string, unknown>) | null
  if (r.ok && j) return j as T
  if (!j || (r.status >= 500 && !j.motivo)) throw new SemServidor('O servidor não respondeu direito.')
  throw new Recusado(r.status, j.motivo ?? 'O servidor recusou.', j)
}

export interface Novidades { versao: number; desde?: number; envios?: Envio[]; tudo?: Banco; eu?: string }
interface Pendente { id: string; caminho: string; corpo: object; mudancas: Mudanca[] }
export interface Foto { situacao: 'carregando' | 'fora' | 'dentro' | 'falta2f'; banco: Banco; eu: string | null; bloqueio: string | null; ligado: boolean; salvando: boolean }

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

export class Sincronia {
  foto: Foto
  private vazio: Banco
  private confirmado: Banco
  private versao = -1
  private pendentes: Pendente[] = []
  private vez: Promise<unknown> = Promise.resolve()
  private ouvintes = new Set<() => void>()
  private limpar?: ReturnType<typeof setTimeout>

  constructor(vazio: Banco) {
    this.vazio = this.confirmado = vazio
    this.foto = { situacao: 'carregando', banco: vazio, eu: null, bloqueio: null, ligado: true, salvando: false }
  }

  ouvir = (f: () => void) => { this.ouvintes.add(f); return () => { this.ouvintes.delete(f) } }
  private mudar(m: Partial<Foto>) {
    if ((Object.keys(m) as (keyof Foto)[]).every((k) => m[k] === this.foto[k])) return
    this.foto = { ...this.foto, ...m }
    for (const f of this.ouvintes) f()
  }
  private naVez<T>(f: () => Promise<T>): Promise<T> { const r = this.vez.then(f); this.vez = r.catch(() => {}); return r }

  bloquear(motivo: string | null) {
    clearTimeout(this.limpar)
    this.mudar({ bloqueio: motivo })
    if (motivo) this.limpar = setTimeout(() => this.mudar({ bloqueio: null }), 9000)
  }

  /** Busca tudo de novo: ao abrir a página e logo depois de entrar. */
  abrir = () => this.naVez(async () => {
    for (;;) {
      try {
        this.pendentes = []
        this.chegou(await pedir<Novidades>('/api/estado'))
        return this.mudar({ situacao: 'dentro', ligado: true })
      } catch (e) {
        if (e instanceof Recusado) { this.fora(); if (e.extra.falta2f) this.mudar({ situacao: 'falta2f' }); return }
        this.mudar({ ligado: false })
        await esperar(2000)
      }
    }
  })
  fora() { this.pendentes = []; this.confirmado = this.vazio; this.versao = -1; this.mudar({ situacao: 'fora', banco: this.vazio, eu: null, salvando: false, ligado: true }) }

  /** Pergunta o que mudou. Se já houver um pedido na fila, ele mesmo traz a resposta. */
  bater = () => {
    if (this.foto.situacao !== 'dentro' || this.pendentes.length) return Promise.resolve()
    return this.naVez(async () => {
      if (this.foto.situacao !== 'dentro' || this.pendentes.length) return
      try { this.chegou(await pedir<Novidades>(`/api/novidades?desde=${this.versao}`)); this.mudar({ ligado: true }) }
      catch (e) { if (e instanceof Recusado && e.status === 401) this.fora(); else this.mudar({ ligado: false }) }
    })
  }

  private chegou(n: Novidades) {
    if (n.tudo) this.confirmado = n.tudo
    else if (n.desde !== this.versao) return // resposta velha: a próxima traz a diferença inteira
    else if (n.envios?.length) this.confirmado = receber(this.confirmado, n.envios)
    this.versao = n.versao
    if (n.eu) this.mudar({ eu: n.eu })
    this.refazer()
  }
  private refazer() {
    const banco = this.pendentes.reduce((b, p) => { const r = aplicar(b, p.mudancas); return 'banco' in r ? r.banco : b }, this.confirmado)
    this.mudar({ banco, salvando: this.pendentes.length > 0 })
  }

  mandar(caminho: string, mudanca: (b: Banco) => Banco, corpo: object) {
    const id = novoId('p'), antes = this.foto.banco
    const mudancas = calcular(antes, comSemente(id, () => mudanca(antes)))
    this.pendentes.push({ id, caminho, mudancas, corpo: { id, ...corpo, ...(caminho === '/api/alterar' ? { mudancas } : {}) } })
    this.bloquear(null)
    this.refazer()
    void this.naVez(() => this.esvaziar(id))
  }

  private async esvaziar(id: string) {
    for (;;) {
      const p = this.pendentes.find((x) => x.id === id)
      if (!p) return // saiu do sistema no meio
      const tirar = () => { this.pendentes = this.pendentes.filter((x) => x !== p) }
      try {
        const r = await pedir<Novidades>(p.caminho, { ...p.corpo, desde: this.versao })
        tirar()
        this.mudar({ ligado: true })
        return this.chegou(r)
      } catch (e) {
        if (e instanceof Recusado) {
          tirar()
          if (e.status === 401) return this.fora()
          this.bloquear(e.message)
          if (e.extra.versao !== undefined) this.chegou(e.extra as unknown as Novidades)
          return this.refazer()
        }
        this.mudar({ ligado: false })
        await esperar(2000)
      }
    }
  }
}
