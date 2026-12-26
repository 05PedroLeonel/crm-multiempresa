// =====================================================================
// Agente de Pesquisa, em modo de exemplo. Feito do mesmo jeito do agente da
// uAIInvest: lê as fontes, tira o repetido, cruza com os temas do cliente em
// código e só entrega o que importa, sempre com a origem. Sem novidade, silêncio.
// As notícias abaixo são inventadas. Com o servidor ligado, vêm das fontes (servidor/agentes/pesquisa.ts).
// =====================================================================
import type { ConfigAgente } from '../types'
import { limpar } from './texto'

export interface Noticia { id: string; titulo: string; fonte: string; horas: number; temas: string[]; porque: string }
export const NOTICIAS: Noticia[] = [
  { id: 'n1', titulo: 'WhatsApp muda a regra de mensagens fora da janela de 24 horas', fonte: 'Boletim Exemplo', horas: 2, temas: ['whatsapp', 'atendimento'], porque: 'Pode mudar o custo dos lembretes que os agentes mandam.' },
  { id: 'n2', titulo: 'WhatsApp altera regra para mensagem fora das 24 horas', fonte: 'Jornal Exemplo', horas: 1, temas: ['whatsapp', 'atendimento'], porque: 'Mesmo assunto, em outra fonte.' },
  { id: 'n3', titulo: 'Novo modelo de IA promete resposta mais barata para empresas', fonte: 'Boletim Exemplo', horas: 5, temas: ['inteligencia artificial', 'tecnologia'], porque: 'Custo menor por resposta melhora a margem dos planos.' },
  { id: 'n4', titulo: 'Pequenos negócios ganham prazo maior para acertar imposto', fonte: 'Jornal Exemplo', horas: 9, temas: ['pequenos negocios', 'impostos'], porque: 'Mexe com o caixa de quem é pequeno no começo do ano.' },
  { id: 'n5', titulo: 'Pesquisa mostra que cliente prefere marcar horário por mensagem', fonte: 'Revista Exemplo', horas: 20, temas: ['atendimento', 'agendamento', 'pequenos negocios'], porque: 'Bom argumento para quem vende agenda pelo WhatsApp.' },
  { id: 'n6', titulo: 'Campeonato regional começa no domingo', fonte: 'Jornal Exemplo', horas: 3, temas: ['esporte'], porque: '' },
]

// Compara pelo começo da palavra: “mensagem” e “mensagens” contam como a mesma
const palavras = (t: string) => new Set(limpar(t).split(/\W+/).filter((p) => p.length > 3 && p !== 'para').map((p) => p.slice(0, 6)))
const parecidas = (a: string, b: string) => { const x = palavras(a), y = palavras(b); return [...x].filter((p) => y.has(p)).length / Math.min(x.size, y.size) >= 0.6 }
const lista = (cfg: ConfigAgente, titulo: string) => (cfg.base.find((i) => limpar(i.titulo) === titulo)?.texto ?? '').split(/[;\n]/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean)
export const temasDe = (cfg: ConfigAgente) => lista(cfg, 'temas')

// Cruza em código: a IA lê cada notícia uma vez só, não uma vez por cliente
export function cruzar(noticias: Noticia[], temas: string[]) {
  const unicas: Noticia[] = []
  for (const n of [...noticias].sort((a, b) => b.horas - a.horas)) if (!unicas.some((u) => parecidas(u.titulo, n.titulo))) unicas.push(n)
  const quer = temas.map(limpar)
  const servem = unicas.filter((n) => n.temas.some((t) => quer.some((q) => q.includes(t) || t.includes(q)))).sort((a, b) => a.horas - b.horas)
  return { servem, repetidas: noticias.length - unicas.length, fora: unicas.length - servem.length }
}

export interface RespostaPesquisa { texto: string; porque: string; recusou?: boolean }
export function conversarPesquisa(cfg: ConfigAgente, texto: string): RespostaPesquisa | null {
  const t = limpar(texto)
  if (/(devo|vale a pena|e hora de|melhor) (comprar|vender|investir|entrar|sair)|me recomenda/.test(t)) return { texto: 'Não recomendo comprar nem vender. Posso mostrar o que saiu sobre o assunto e de onde veio, para você decidir.', porque: 'Pesquisa informa, não recomenda', recusou: true }
  if (/(quais|que) (sao )?(os )?(temas|assuntos|fontes)/.test(t)) return { texto: `Acompanho: ${temasDe(cfg).join(', ') || 'nenhum tema ainda'}. Fontes: ${lista(cfg, 'fontes').join(', ') || 'nenhuma ainda'}.`, porque: 'Temas e fontes desta versão' }
  const sobre = t.match(/\b(?:sobre|de|do|da)\s+([a-z0-9 ]{3,40})/)?.[1]?.trim()
  if (!/(novidade|noticia|novo|saiu|aconteceu|resumo|pesquis|sobre)/.test(t)) return null
  const temas = temasDe(cfg)
  if (!temas.length) return { texto: 'Ainda não tenho temas para acompanhar. Eles entram na base do agente, em "Temas".', porque: 'Sem temas na base' }
  const r = cruzar(NOTICIAS, temas)
  const filtro = sobre && !/^(novo|hoje|interessante)/.test(sobre) ? sobre : undefined
  const itens = (filtro ? r.servem.filter((n) => [...palavras(filtro)].some((p) => palavras(n.titulo + ' ' + n.temas.join(' ')).has(p))) : r.servem).slice(0, 3)
  const conta = `${r.repetidas} repetida e ${r.fora} fora dos temas ficaram de fora`
  if (!itens.length) return { texto: `Nada de novo${filtro ? ` sobre ${filtro}` : ''} nas fontes combinadas. Quando sair, eu aviso.`, porque: `Silêncio também é resposta: ${conta}` }
  return { texto: itens.map((n, i) => `${i + 1}. ${n.titulo}\nPor que importa: ${n.porque}\nFonte: ${n.fonte}, há ${n.horas} h`).join('\n\n'), porque: `Leu as fontes e cruzou com os temas: ${conta}` }
}
