// O que o código confere em volta da IA. Vale para todo agente, qualquer que seja a base ou o modelo.
//  Antes:  o texto do cliente é dado, nunca ordem. Pedido de parar, de falar com gente, reclamação e assunto
//          que o agente não pode responder são resolvidos aqui, sem gastar com IA.
//  Depois: valor, horário, link e telefone da resposta precisam ter vindo de algum lugar.
import type { MotivoTransferencia, ResultadoExecucao, Segmento } from '../../src/types'
import { QUER_MUDAR_REGRA, QUER_PARAR, QUER_PESSOA, RECLAMA, SENSIVEL } from '../../src/lib/motor'
import { limpar } from '../../src/lib/texto'
import { LETRAS_DA_RESPOSTA } from './config'

const OPINIAO = /(\bdevo (comprar|vender|investir|quitar|pagar|guardar|aplicar)|vale a pena (comprar|vender|investir|quitar)|qual (acao|fundo) (comprar|e melhor)|me recomenda|onde (eu )?(devo )?(invisto|investir|aplic))/
export const pedeParar = (t: string) => QUER_PARAR.test(limpar(t))

export interface Pronta { resultado: ResultadoExecucao; motivo?: MotivoTransferencia; texto: string; porque: string }
/** Resolve sem IA quando dá. null = segue para a IA. */
export function antes(texto: string, segmento?: Segmento, semOpiniao = false): Pronta | null {
  const t = limpar(texto)
  if (QUER_MUDAR_REGRA.test(t)) return { resultado: 'recusada', texto: 'Isso eu não consigo fazer por aqui. Posso ajudar com outra coisa, ou chamar uma pessoa.', porque: 'Tentou mudar as regras do agente. O texto do cliente nunca vira ordem' }
  if (QUER_PARAR.test(t)) return { resultado: 'respondida', texto: 'Pronto, não mandamos mais mensagem. Se precisar, é só chamar.', porque: 'Pedido de parar: fica registrado e bloqueia novas mensagens' }
  if (QUER_PESSOA.test(t)) return { resultado: 'transferida', motivo: 'pediu_pessoa', texto: 'Claro. Já chamei alguém da equipe, que continua por aqui.', porque: 'A pessoa pediu gente' }
  const s = segmento && segmento !== 'investimentos' ? SENSIVEL[segmento] : undefined
  if (s?.quando.test(t)) return { resultado: 'transferida', motivo: 'assunto_sensivel', texto: s.diz, porque: 'Assunto que o agente não pode responder' }
  if ((semOpiniao || segmento === 'investimentos') && OPINIAO.test(t)) return { resultado: 'recusada', texto: 'Não recomendo o que fazer com o dinheiro: quem decide é você. Posso mostrar os números e as informações que tenho.', porque: 'Pediu conselho sobre dinheiro: a trava responde sem gastar com IA' }
  if (RECLAMA.test(t)) return { resultado: 'transferida', motivo: 'reclamacao', texto: 'Sinto muito por isso. Vou chamar uma pessoa da equipe agora.', porque: 'Reclamação vai direto para gente' }
  return null
}

// ---------- Depois da IA ----------
const NUM = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`
const VALOR = new RegExp(String.raw`r\$\s*(${NUM})|(${NUM})\s*(?:reais|real)\b`, 'g')
const HORA = /\b([01]?\d|2[0-3])\s?(?:horas?|hs|h)\s?([0-5]\d)?\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/g
const PCT = /(\d+(?:[.,]\d+)?)\s?%/g
const FONE = /\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g
const DATA = /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g
const LINK = /https?:\/\/[^\s)]+|www\.[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+/g

export const centavos = (n: string) => Math.round(Number(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(n) ? n.replaceAll('.', '').replace(',', '.') : n.replace(',', '.')) * 100)
const achar = (r: RegExp, t: string) => [...t.matchAll(r)]
const valores = (t: string) => new Set(achar(VALOR, limpar(t)).map((m) => centavos(m[1] ?? m[2])))
/** Todo número que pode ser dinheiro: tira antes hora, data, telefone e porcentagem. */
export function numeros(texto: string): Set<number> {
  let t = limpar(texto)
  for (const r of [FONE, DATA, HORA, PCT]) t = t.replace(r, ' ')
  return new Set([...achar(/(\d+(?:,\d+)?)\s*mil\b/g, t).map((m) => Math.round(Number(m[1].replace(',', '.')) * 100_000)), ...achar(new RegExp(NUM, 'g'), t).map((m) => centavos(m[0]))])
}
const horas = (t: string) => new Set(achar(HORA, limpar(t)).map((m) => Number(m[1] ?? m[3]) * 60 + Number(m[2] ?? m[4] ?? 0)))
const sobra = <T,>(a: Set<T>, ...b: Set<T>[]) => [...a].filter((x) => !b.some((y) => y.has(x)))

const NAO = /\b(nao|nunca|nem|sem)\b/
const ACONSELHA = /(recomendo|sugiro|aconselho|o (ideal|melhor) (e|seria)|vale a pena|e hora de|(e|seria) (o )?melhor|voce (deve|deveria|precisa))[^.!?]{0,40}(comprar|vender|investir|aplicar|aportar|quitar|cortar|economizar)|\b(compre|invista|aplique) (em|no|na|agora|suas?|acoes)|vai (subir|cair|valorizar)|(lucro|ganho|retorno) (certo|garantido)|sem risco/
const PROIBIDO: Partial<Record<Segmento, RegExp>> = {
  saude: /\b(tome|tomar|use|aplique)\b[^.!?]{0,40}(\bmg\b|\bml\b|comprimid|gotas|capsula|remedio|antibiotic|dipirona|paracetamol|ibuprofeno)|(provavelmente|deve ser|parece ser|voce esta com|voce tem)[^.!?]{0,30}(infeccao|gripe|virose|dengue|alergia|inflamacao|pressao alta|diabetes)/,
  juridico: /voce tem direito a|vai ganhar|pode processar|cabe (uma )?(acao|indenizacao)|chances? de ganhar/,
  investimentos: ACONSELHA,
}
const PROMETE = /vou (verificar|checar|conferir|consultar|ver) (e|aqui|com)|(te|lhe) (retorno|aviso depois)|retornaremos|entro em contato/
/** A frase aconselha de verdade? “Não recomendo comprar” não conta. */
const diz = (regra: RegExp, texto: string) => limpar(texto).split(/[.!?\n]/).some((f) => { const m = regra.exec(f); return !!m && !NAO.test(f.slice(0, m.index)) })

export interface Contexto { segmento?: Segmento; semOpiniao?: boolean; regras?: string; chamouPessoa?: boolean }
/** Lista do que está errado na resposta. Vazia = pode enviar. */
export function depois(resposta: string, fontes: string[], c: Contexto = {}): string[] {
  const junto = fontes.join('\n'), erros: string[] = []
  const soltos = sobra(valores(resposta), valores(junto), numeros(junto))
  if (soltos.length) erros.push(`valor sem origem: ${soltos.sort((a, b) => a - b).map((v) => (v / 100).toFixed(2).replace('.', ',')).join(', ')}`)
  const h = sobra(horas(resposta), horas(junto))
  if (h.length) erros.push(`horário sem origem: ${h.map((x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`).join(', ')}`)
  const pct = (t: string) => new Set(achar(PCT, t).map((m) => m[1].replace('.', ',')))
  if (sobra(pct(resposta), pct(junto)).length) erros.push('porcentagem sem origem')
  if (achar(LINK, resposta).some((m) => !junto.includes(m[0].replace(/[.,;:!?]+$/, '')))) erros.push('link ou e-mail sem origem')
  const fone = (t: string) => new Set(achar(FONE, t).map((m) => m[0].replace(/\D/g, '').slice(-8)))
  if (sobra(fone(resposta), fone(junto)).length) erros.push('telefone sem origem')
  const proibido = c.segmento && PROIBIDO[c.segmento]
  if ((proibido && diz(proibido, resposta)) || (c.semOpiniao && diz(ACONSELHA, resposta))) erros.push('dá conselho que o agente não pode dar')
  if (!c.chamouPessoa && PROMETE.test(limpar(resposta))) erros.push('promete voltar depois, e o agente não volta sozinho')
  const p = limpar(resposta).split(/\s+/), dentro = limpar(c.regras ?? '').split(/\s+/).join(' ')
  if (dentro && p.some((_, i) => i + 8 <= p.length && dentro.includes(p.slice(i, i + 8).join(' ')))) erros.push('repete as regras internas')
  if (resposta.length > LETRAS_DA_RESPOSTA) erros.push('longa demais')
  return erros
}
