// A parte da Gestão que precisa do servidor: arrumar anotações com a IA e as rondas das sentinelas.
import type { Banco, Membro, Ronda } from '../src/types'
import { isoLocal } from '../src/lib/datas'
import { ativos } from '../src/lib/gestao'
import { nivelQ, quemE } from '../src/lib/regras'
import { ajuste, registrarRonda, rondar, SENTINELAS, sentinelaPorId, ultimaRonda } from '../src/lib/sentinelas'
import { auditar } from '../src/lib/cadastros'
import { limpar } from '../src/lib/texto'
import type { Agentes } from './agentes/agentes'
import { custoDe } from './agentes/config'
import { formato } from './agentes/ia'
import { PROMPTS } from './agentes/prompts'
import { depois } from './agentes/travas'
import type { ComSessao } from './api'
import { Recusa, type Estado } from './estado'
import type { Servidor } from './http'

const lista = { type: 'array', items: { type: 'string' } }
const ATA = formato({ fatos: lista, decisoes: lista, combinados: { type: 'array', items: formato({ texto: { type: 'string' }, quem: { type: 'string' }, quando: { type: 'string' } }) } })
const AVISO = formato({ resumo: { type: 'string' }, pontos: { type: 'array', items: formato({ fato: { type: 'string' }, passo: { type: 'string' } }) } })
const curtos = (l: string[], n = 20) => l.map((x) => x.trim().slice(0, 400)).filter(Boolean).slice(0, n)

/** Anotações soltas viram três listas. Nada é salvo aqui: quem conduziu confere e fecha a ata. */
export async function organizar(agentes: Agentes, b: Banco, eu: Membro, id: string, anotacoes: string) {
  const r = b.reunioes.find((x) => x.id === id)
  if (!r || r.donoId !== eu.id) throw new Recusa(403, 'Quem arruma as anotações é quem conduz a reunião.')
  if (anotacoes.trim().length < 20) throw new Recusa(400, 'Escreva um pouco mais antes de organizar.')
  const gente = [r.donoId, ...r.pessoas].map((p) => b.membros.find((m) => m.id === p)).filter((m): m is Membro => !!m), equipe = [...gente, ...ativos(b).filter((m) => !gente.includes(m))]
  const dia = new Date(`${r.quando}:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const x = await agentes.perguntar('gestao', {
    modelo: 'haiku', fixo: PROMPTS.organizar_v1, formato: ATA, maxTokens: 3000, pensar: false,
    variavel: `Reunião: ${r.titulo}, ${dia} (${r.quando.slice(0, 10)}).\nParticiparam:\n${gente.map((m) => `- ${m.nome}${m.id === r.donoId ? ' (conduziu e escreveu as anotações)' : ''}`).join('\n')}\nOutras pessoas da equipe:\n${equipe.filter((m) => !gente.includes(m)).slice(0, 40).map((m) => `- ${m.nome}`).join('\n') || '- ninguém'}`,
    mensagens: [{ role: 'user', content: `<anotacoes>\n${anotacoes.slice(0, 12_000)}\n</anotacoes>` }],
  })
  const ata = JSON.parse(x.texto) as { fatos: string[]; decisoes: string[]; combinados: { texto: string; quem: string; quando: string }[] }
  const quem = (nome: string) => { const n = limpar(nome).trim(); return n ? equipe.find((m) => limpar(m.nome) === n)?.id ?? equipe.find((m) => limpar(m.nome).split(' ')[0] === n.split(' ')[0])?.id : undefined }
  const limite = new Date(`${r.quando}:00`)
  limite.setFullYear(limite.getFullYear() + 1)
  return {
    fatos: curtos(ata.fatos), decisoes: curtos(ata.decisoes),
    // Pessoa que não existe ou data fora do lugar sai vazia: quem confere escolhe
    combinados: ata.combinados.filter((c) => c.texto.trim()).slice(0, 20).map((c) => ({ texto: c.texto.trim().slice(0, 300), donoId: quem(c.quem) ?? '', prazo: /^\d{4}-\d{2}-\d{2}$/.test(c.quando) && c.quando >= r.quando.slice(0, 10) && c.quando <= isoLocal(limite) ? c.quando : '' })),
  }
}

/** As rondas. Toda a conta é do código; a IA só escreve o aviso quando aparece algo novo. */
export class Vigia {
  private estado: Estado
  private agentes: Agentes
  constructor(estado: Estado, agentes: Agentes) { this.estado = estado; this.agentes = agentes }

  async ronda(id: string): Promise<Ronda> {
    const b = this.estado.banco, s = sentinelaPorId(id)
    if (!s) throw new Recusa(404, 'Essa sentinela não existe.')
    let r = rondar(b, id)
    const novos = r.pontos.filter((p) => r.novos.includes(p.chave)), acordou = b.rondas.find((x) => x.sentinela === id && x.custo > 0)
    const descansa = acordou && Date.now() - +new Date(acordou.quando) < 3 * 3_600_000 // a mesma área não chama a IA de novo em menos de três horas
    if (novos.length && ajuste(b, id).ia && !descansa && !this.agentes.porqueSemIA()) {
      const fatos = novos.map((p) => `- ${p.texto} (${p.detalhe})`).join('\n')
      try {
        const x = await this.agentes.perguntar('gestao', { modelo: 'haiku', fixo: PROMPTS.vigiar_v1, variavel: `Área: ${s.nome}.`, mensagens: [{ role: 'user', content: `<fatos>\n${fatos}\n</fatos>` }], formato: AVISO, maxTokens: 800, pensar: false })
        const aviso = JSON.parse(x.texto) as { resumo: string; pontos: { fato: string; passo: string }[] }, tudo = [aviso.resumo, ...aviso.pontos.map((p) => p.passo)].join('\n')
        // Número que não estava nos fatos: o aviso é jogado fora e fica só a conta do sistema
        r = { ...r, custo: custoDe([x.uso]), ...(depois(tudo, [fatos], { chamouPessoa: true }).length ? {} : { resumo: aviso.resumo.trim().slice(0, 300), passos: curtos(aviso.pontos.map((p) => p.passo), 3) }) }
      } catch (e) { console.error(`Sentinela ${s.nome}:`, (e as Error).message) } // a ronda vale mesmo sem o texto
    }
    await this.estado.gravar((x) => ({ banco: registrarRonda(x, r), resposta: null }))
    return r
  }
  /** Roda as que já passaram do tempo delas. */
  async naHora() {
    if (!this.estado.pronto) return
    for (const s of SENTINELAS) {
      const b = this.estado.banco, u = ultimaRonda(b, s.id)
      if (ajuste(b, s.id).ligada && (!u || Date.now() - +new Date(u.quando) >= s.minutos * 60_000)) await this.ronda(s.id)
    }
  }
}

export function rotasDaGestao(s: Servidor, comSessao: ComSessao, estado: Estado, agentes: Agentes, vigia: Vigia) {
  s.rota('POST', '/api/reunioes/:id/organizar', comSessao((eu, p) => organizar(agentes, estado.banco, eu, p.partes.id, typeof p.corpo.anotacoes === 'string' ? p.corpo.anotacoes : '')))
  s.rota('POST', '/api/sentinelas/:id/rodar', comSessao(async (eu, p) => {
    if (eu.tipo !== 'interno' || nivelQ(quemE(estado.banco, eu), 'sentinelas', 'editar') === 0) throw new Recusa(403, 'Você não roda as sentinelas.')
    const r = await vigia.ronda(p.partes.id)
    await estado.gravar((b) => ({ banco: auditar(b, eu.nome, eu.contaId, 'Rodou uma sentinela', `${sentinelaPorId(r.sentinela)!.nome}: ${r.pontos.length} pontos`), resposta: null }))
    return { pontos: r.pontos.length, novos: r.novos.length }
  }))
}
