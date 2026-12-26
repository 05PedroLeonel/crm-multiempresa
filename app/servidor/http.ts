// O mínimo de servidor web, sem biblioteca: rotas, corpo em JSON, cookies, arquivos da tela e cabeçalhos de proteção.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { Recusa } from './estado'

const comprimir = promisify(gzip)

export interface Pedido {
  metodo: string
  caminho: string
  partes: Record<string, string> // o que casou com :nome na rota
  busca: URLSearchParams
  corpo: Record<string, unknown>
  cookies: Record<string, string>
  cabecalho: (nome: string) => string
  ip: string
  seguro: boolean // chegou por https
  origem: string // endereço que a pessoa usou, para montar links
}
export class Resposta {
  corpo: unknown
  status = 200
  cabecalhos: Record<string, string | string[]> = {}
  constructor(corpo: unknown, cabecalhos: Record<string, string | string[]> = {}, status = 200) { this.corpo = corpo; this.cabecalhos = cabecalhos; this.status = status }
}
type Acao = (p: Pedido) => unknown
interface Rota { metodo: string; molde: string[]; acao: Acao; livre: boolean; limite: number }

const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' }
const PROTECAO: Record<string, string> = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

export class Servidor {
  private rotas: Rota[] = []
  private local: boolean
  private pasta: string
  private pagina: (html: string) => string
  constructor(o: { local: boolean; pasta: string; pagina: (html: string) => string }) { this.local = o.local; this.pasta = o.pasta; this.pagina = o.pagina }

  /** `livre` = não vem da nossa tela (agente externo, teste de saúde), então não pede o cabeçalho X-CRM. */
  rota(metodo: 'GET' | 'POST', caminho: string, acao: Acao, o: { livre?: boolean; limite?: number } = {}) { this.rotas.push({ metodo, molde: caminho.split('/'), acao, livre: !!o.livre, limite: o.limite ?? 1_000_000 }) }

  abrir(porta: number, endereco: string) {
    const s = createServer((req, res) => { this.atender(req, res).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end() }) })
    s.requestTimeout = 120_000
    return new Promise<typeof s>((ok, erro) => { s.once('error', erro); s.listen(porta, endereco, () => ok(s)) })
  }

  private async atender(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://x'), caminho = url.pathname, metodo = req.method ?? 'GET'
    const cab = (n: string) => String(req.headers[n.toLowerCase()] ?? '')
    const seguro = !this.local && cab('x-forwarded-proto').split(',')[0] === 'https'
    for (const [k, v] of Object.entries(PROTECAO)) res.setHeader(k, v)
    if (seguro) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    // No computador, só responde a quem abriu por localhost: outra página não consegue se passar por este endereço
    if (this.local && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(cab('host'))) return this.mandar(req, res, 403, { motivo: 'Abra por localhost.' })

    if (!caminho.startsWith('/api/')) return metodo === 'GET' || metodo === 'HEAD' ? this.arquivo(req, res, caminho) : this.mandar(req, res, 405, { motivo: 'Aqui não.' })
    const pedacos = caminho.split('/')
    let partes: Record<string, string> = {}
    const rota = this.rotas.find((r) => {
      if (r.metodo !== metodo || r.molde.length !== pedacos.length) return false
      partes = {}
      return r.molde.every((m, i) => { if (!m.startsWith(':')) return m === pedacos[i]; try { partes[m.slice(1)] = decodeURIComponent(pedacos[i]) } catch { return false } return true })
    })
    if (!rota) return this.mandar(req, res, 404, { motivo: 'Esse endereço não existe.' })
    // Pedido de outro site: sem o cabeçalho próprio, ou com a origem de fora, não passa
    if (!rota.livre && (cab('x-crm') !== '1' || !['', 'same-origin', 'none'].includes(cab('sec-fetch-site')))) return this.mandar(req, res, 403, { motivo: 'Pedido de fora do sistema.' })
    try {
      const corpo = metodo === 'POST' ? await lerCorpo(req, rota.limite) : {}
      const r = await rota.acao({
        metodo, caminho, partes, busca: url.searchParams, corpo, cookies: lerCookies(cab('cookie')), cabecalho: cab, seguro,
        // Atrás do Google, quem acessou é o último endereço que ele mesmo anotou
        ip: this.local ? 'local' : cab('x-forwarded-for').split(',').map((x) => x.trim()).filter(Boolean).at(-1) ?? req.socket.remoteAddress ?? '?',
        origem: `${seguro ? 'https' : 'http'}://${cab('host')}`,
      })
      const x = r instanceof Resposta ? r : new Resposta(r ?? { ok: true })
      for (const [k, v] of Object.entries(x.cabecalhos)) res.setHeader(k, v)
      return this.mandar(req, res, x.status, x.corpo)
    } catch (e) {
      if (e instanceof Recusa) return this.mandar(req, res, e.status, { ok: false, motivo: e.message, ...e.extra })
      console.error(`${metodo} ${caminho}:`, e)
      return this.mandar(req, res, 500, { ok: false, motivo: 'Algo falhou no servidor. Nada foi salvo. Tente de novo.' })
    }
  }

  private async mandar(req: IncomingMessage, res: ServerResponse, status: number, corpo: unknown) {
    const pronto = Buffer.isBuffer(corpo) || typeof corpo === 'string'
    if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', pronto ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8')
    if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
    let dados = Buffer.isBuffer(corpo) ? corpo : Buffer.from(pronto ? corpo as string : JSON.stringify(corpo))
    if (dados.length > 1500 && /\bgzip\b/.test(String(req.headers['accept-encoding'])) && !/woff2|png|jpeg/.test(String(res.getHeader('Content-Type')))) { dados = await comprimir(dados); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding') }
    res.writeHead(status, { 'Content-Length': dados.length })
    res.end(req.method === 'HEAD' ? undefined : dados)
  }

  private async arquivo(req: IncomingMessage, res: ServerResponse, caminho: string) {
    let pedido: string
    try { pedido = normalize(decodeURIComponent(caminho)) } catch { return this.mandar(req, res, 400, 'Endereço inválido.') }
    const nome = caminho === '/' ? 'index.html' : caminho === '/favicon.ico' ? 'favicon.svg' : caminho.startsWith('/conversar/') ? 'conversar.html' : pedido.replace(/^[/\\]+/, '')
    const alvo = join(this.pasta, nome)
    if (!alvo.startsWith(this.pasta + sep) || !TIPOS[extname(alvo)] || !(await stat(alvo).then((s) => s.isFile(), () => false))) return this.mandar(req, res, 404, 'Página não encontrada.')
    let dados: Buffer | string = await readFile(alvo)
    // A página de conversa pode aparecer dentro do site do cliente. O CRM, nunca
    if (nome === 'conversar.html') { res.removeHeader('X-Frame-Options'); res.setHeader('Content-Security-Policy', PROTECAO['Content-Security-Policy'].replace("frame-ancestors 'none'", 'frame-ancestors *')) }
    res.setHeader('Content-Type', TIPOS[extname(alvo)])
    // Os arquivos da montagem têm o conteúdo no nome: podem ficar guardados no navegador para sempre
    res.setHeader('Cache-Control', nome.startsWith('assets') ? 'public, max-age=31536000, immutable' : 'no-cache')
    if (nome === 'conversar.html') dados = dados.toString('utf8').replace(/(href|src)="\.\//g, '$1="/')
    else if (extname(alvo) === '.html') dados = this.pagina(dados.toString('utf8'))
    return this.mandar(req, res, 200, dados)
  }
}

function lerCookies(t: string): Record<string, string> {
  return Object.fromEntries(t.split(';').map((x) => x.trim().split('=')).filter((x) => x.length === 2).map(([k, v]) => [k, v]))
}
async function lerCorpo(req: IncomingMessage, limite: number): Promise<Record<string, unknown>> {
  const partes: Buffer[] = []
  let total = 0
  for await (const p of req as AsyncIterable<Buffer>) { total += p.length; if (total > limite) throw new Recusa(413, 'Isso é grande demais para mandar de uma vez.'); partes.push(p) }
  if (!total) return {}
  try {
    const j = JSON.parse(Buffer.concat(partes).toString('utf8')) as unknown
    if (j && typeof j === 'object' && !Array.isArray(j)) return j as Record<string, unknown>
  } catch { /* cai na recusa */ }
  throw new Recusa(400, 'Pedido que não dá para entender.')
}
