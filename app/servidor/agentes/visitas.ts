// A conversa de quem está do lado de fora: a página /conversar/<código>, que pode ir num link, num QR code ou dentro do site do cliente.
// O visitante não tem login. Ele recebe uma chave só daquela conversa, que fica guardada no navegador dele.
import type { Agente } from '../../src/types'
import type { Banda } from '../db'
import { Recusa, type Estado } from '../estado'
import type { Pedido } from '../http'
import { Freio, resumo, sorteio } from '../seguranca'
import type { Agentes } from './agentes'
import { semExemplo } from './conversa'

const t = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export class Visitas {
  private estado: Estado
  private db: Banda
  private agentes: Agentes
  private porEndereco = new Freio(60, 10 * 60_000)
  private porConversa = new Freio(80, 24 * 3_600_000)

  constructor(estado: Estado, db: Banda, agentes: Agentes) { this.estado = estado; this.db = db; this.agentes = agentes }

  private agente(codigo: unknown): Agente {
    const c = t(codigo, 40), a = c.length >= 8 && this.estado.pronto ? this.estado.banco.agentes.find((x) => x.codigoPublico === c) : undefined
    if (!a || a.externo || !['ativo', 'teste', 'pausado'].includes(a.status) || !this.agentes.versaoDe(a) || this.agentes.versaoDe(a)!.ferramentas.includes('lancar_financeiro')) throw new Recusa(404, 'Esta conversa não está disponível. Confira o endereço.')
    return a
  }
  private async conversa(chave: unknown): Promise<string> {
    const [v] = await this.db.consultar<{ conversa: string }>('select conversa from visitas where resumo = $1', [resumo(t(chave, 80))])
    if (!v || !this.estado.banco.conversas.some((c) => c.id === v.conversa)) throw new Recusa(410, 'Esta conversa terminou. Comece outra.')
    return v.conversa
  }

  abrir(p: Pedido) {
    const a = this.agente(p.corpo.codigo)
    return { empresa: semExemplo(this.estado.banco.contas.find((c) => c.id === a.contaId)?.nome ?? ''), agente: a.nome, apresentacao: this.agentes.apresentar(a) }
  }

  async enviar(p: Pedido) {
    if (!this.porEndereco.passa(p.ip)) throw new Recusa(429, 'Muitas mensagens em pouco tempo. Espere alguns minutos.')
    const texto = t(p.corpo.texto, 2000)
    if (!texto) throw new Recusa(400, 'Escreva uma mensagem.')
    let chave = t(p.corpo.chave, 80), id: string
    if (chave) id = await this.conversa(chave)
    else {
      const a = this.agente(p.corpo.codigo), pessoa = t(p.corpo.nome, 60)
      if (pessoa.length < 2) throw new Recusa(400, 'Diga o seu nome para começar.')
      id = (await this.agentes.abrir(a, { pessoa, telefone: t(p.corpo.telefone, 25), canal: 'site', autorizou: p.corpo.autorizou === true })).id
      chave = sorteio(24)
      await this.db.consultar('insert into visitas (resumo, conversa, agente) values ($1, $2, $3)', [resumo(chave), id, a.id])
    }
    if (!this.porConversa.passa(id)) throw new Recusa(429, 'Esta conversa chegou no limite de mensagens de hoje. Uma pessoa da equipe vai continuar por aqui.')
    await this.agentes.atender(id, texto)
    return { chave, ...this.ver(id) }
  }

  async falas(p: Pedido) { return this.ver(await this.conversa(p.corpo.chave)) }

  /** Só o que é da conversa. Nota interna e resumo para a equipe não saem daqui. */
  private ver(id: string) {
    const b = this.estado.banco, c = b.conversas.find((x) => x.id === id)!
    return {
      situacao: c.situacao, pensando: this.agentes.pensando.has(id),
      falas: b.falas.filter((f) => f.conversaId === id && (f.de === 'cliente' || f.de === 'agente' || f.de === 'pessoa')).sort((x, y) => x.quando.localeCompare(y.quando)).map((f) => ({ id: f.id, de: f.de, autor: f.de === 'pessoa' ? f.autor.split(' ')[0] : undefined, texto: f.texto, quando: f.quando })),
    }
  }
}
