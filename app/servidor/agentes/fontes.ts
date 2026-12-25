// Ler notícia de um endereço que o cliente cadastrou, sem abrir porta para dentro da nossa rede.
// Só https. O endereço é resolvido, conferido, e a ligação é feita para aquele número: não dá para trocar no meio do caminho.
// Redirecionamento passa pela mesma conferência. Arquivo grande ou com DTD é recusado.
import { createHash } from 'node:crypto'
import { lookup } from 'node:dns'
import { get } from 'node:https'
import { BlockList, isIP } from 'node:net'

const LIMITE = 2_000_000
export class FonteRuim extends Error {}
export interface Noticia { id: string; titulo: string; resumo: string; endereco: string; quando: string | null }

const internos = { 4: new BlockList(), 6: new BlockList() } // separadas: a regra do IPv4 escrito como IPv6 pegaria todo IPv4
for (const [rede, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) internos[4].addSubnet(rede, bits, 'ipv4')
for (const [rede, bits] of [['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['100::', 64], ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) internos[6].addSubnet(rede, bits, 'ipv6')
export const publico = (ip: string) => { const v = isIP(ip); return v === 4 ? !internos[4].check(ip, 'ipv4') : v === 6 && !internos[6].check(ip, 'ipv6') }

function baixar(endereco: string, saltos = 3): Promise<string> {
  let u: URL
  try { u = new URL(endereco) } catch { throw new FonteRuim('não é um endereço válido') }
  if (u.protocol !== 'https:' || (u.port && u.port !== '443') || u.username || isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new FonteRuim('só vale endereço https comum')
  return new Promise((ok, erro) => {
    const ruim = (m: string) => erro(new FonteRuim(m))
    const r = get(u, {
      timeout: 10_000, headers: { 'User-Agent': 'CRM-Pesquisa/1.0 (leitor de RSS)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      lookup: (host, _, feito) => lookup(host, { all: true }, (e, l) => {
        if (e || !l.length) return (feito as (e: Error) => void)(new FonteRuim('endereço não encontrado'))
        if (!l.every((x) => publico(x.address))) return (feito as (e: Error) => void)(new FonteRuim('endereço de rede interna'))
        ;(feito as unknown as (e: null, l: { address: string; family: number }[]) => void)(null, l)
      }),
    }, (res) => {
      const c = res.statusCode ?? 0
      if ([301, 302, 303, 307, 308].includes(c)) { res.resume(); if (!saltos) return ruim('redireciona demais'); return ok(Promise.resolve().then(() => baixar(new URL(res.headers.location ?? '', u).href, saltos - 1))) }
      if (c !== 200) { res.resume(); return ruim(`respondeu ${c}`) }
      const partes: Buffer[] = []
      let total = 0
      res.on('data', (p: Buffer) => { total += p.length; if (total > LIMITE) { r.destroy(); ruim('arquivo grande demais') } else partes.push(p) })
      res.on('end', () => {
        const b = Buffer.concat(partes), tipo = `${res.headers['content-type'] ?? ''} ${b.subarray(0, 200).toString('latin1')}`
        ok(new TextDecoder(/iso-8859-1|windows-1252|latin-?1/i.test(tipo) ? 'windows-1252' : 'utf-8').decode(b))
      })
      res.on('error', () => ruim('parou no meio'))
    })
    r.on('timeout', () => { r.destroy(); ruim('demorou demais') })
    r.on('error', (e) => ruim(e instanceof FonteRuim ? e.message : 'não respondeu'))
  })
}

const NOMES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const desfazer = (t: string) => t.replace(/&(#x?[\da-f]+|\w+);/gi, (tudo, x: string) => { if (x[0] !== '#') return NOMES[x.toLowerCase()] ?? tudo; const n = /^#x/i.test(x) ? parseInt(x.slice(2), 16) : Number(x.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '' })
const limpo = (t: string) => desfazer(desfazer(t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** RSS ou Atom, sem montar a árvore inteira: só interessam título, resumo, endereço e data de cada item. */
export function entender(xml: string): Noticia[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml.slice(0, 20_000))) throw new FonteRuim('arquivo com DTD')
  if (!/<(rss|feed|rdf:RDF)\b/i.test(xml.slice(0, 4000))) throw new FonteRuim('não é um RSS')
  const itens: Noticia[] = []
  for (const [, , dentro] of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const campo = (...l: string[]) => { for (const n of l) { const m = dentro.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i')); if (m) return m[1] } return '' }
    const atom = [...dentro.matchAll(/<link\b([^>]*)\/?>/gi)].map((m) => m[1]).find((x) => /href=/.test(x) && !/rel=["'](?!alternate)/.test(x))
    const link = (limpo(campo('link')) || desfazer(atom?.match(/href=["']([^"']+)/)?.[1] ?? '')).trim(), titulo = limpo(campo('title')).slice(0, 300)
    if (!titulo || !link.startsWith('https://')) continue
    const d = Date.parse(limpo(campo('pubDate', 'published', 'updated', 'dc:date')))
    itens.push({ id: codigo(link), titulo, resumo: limpo(campo('description', 'summary', 'content', 'content:encoded')).slice(0, 1500), endereco: link, quando: Number.isNaN(d) ? null : new Date(d).toISOString() })
  }
  return itens
}
/** O mesmo endereço, com ou sem os rabichos de propaganda, é a mesma notícia. */
export function codigo(link: string): string {
  const u = new URL(link), resto = [...u.searchParams].filter(([k]) => !/^(utm_|fbclid|gclid|ref$)/.test(k)).sort()
  return createHash('sha256').update(`${u.hostname}${u.pathname.replace(/\/$/, '')}?${new URLSearchParams(resto)}`).digest('hex').slice(0, 24)
}
export const nomeDaFonte = (endereco: string) => { try { return new URL(endereco).hostname.replace(/^www\./, '') } catch { return endereco } }
export const lerFonte = async (endereco: string) => entender(await baixar(endereco))
