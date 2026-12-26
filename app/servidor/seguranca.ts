// Senhas, códigos e segredos. Nada aqui guarda texto aberto: senha vira um resumo que não volta atrás,
// e chave de serviço (como a da Anthropic) fica cifrada no banco.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const resumo = (t: string) => createHash('sha256').update(t).digest('hex')
export const sorteio = (bytes = 32) => randomBytes(bytes).toString('base64url')
const mesmos = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)
export const iguais = (a: string, b: string) => mesmos(Buffer.from(a), Buffer.from(b))

// ---------- Senha ----------
const CUSTO: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 96 * 1024 * 1024 }
const derivar = (senha: string, sal: Buffer, o: ScryptOptions) => new Promise<Buffer>((ok, erro) => scrypt(senha.normalize('NFKC'), sal, 32, o, (e, r) => (e ? erro(e) : ok(r))))

export async function guardarSenha(senha: string): Promise<string> {
  const sal = randomBytes(16)
  return ['scrypt', CUSTO.N, CUSTO.r, CUSTO.p, sal.toString('base64'), (await derivar(senha, sal, CUSTO)).toString('base64')].join('$')
}
export async function confereSenha(senha: string, guardada: string): Promise<boolean> {
  const [tipo, N, r, p, sal, certo] = guardada.split('$')
  if (tipo !== 'scrypt') return false
  return mesmos(await derivar(senha, Buffer.from(sal, 'base64'), { N: +N, r: +r, p: +p, maxmem: CUSTO.maxmem }), Buffer.from(certo, 'base64'))
}
// Quem erra o e-mail espera o mesmo tempo de quem erra a senha: ninguém descobre quais e-mails existem
const NINGUEM = guardarSenha(sorteio())
export const gastarTempo = async (senha: string) => { await confereSenha(senha, await NINGUEM) }

const OBVIAS = ['123456', 'senha', 'password', 'qwerty', 'abc123', '111111', 'mudar123', 'admin']
export function porqueSenhaFraca(senha: unknown, email = ''): string | null {
  if (typeof senha !== 'string' || senha.length < 10) return 'A senha precisa ter pelo menos 10 caracteres. Uma frase curta funciona bem.'
  if (senha.length > 200) return 'A senha está grande demais.'
  const s = senha.toLowerCase(), dono = email.split('@')[0].toLowerCase()
  if (new Set(s).size < 5 || OBVIAS.some((o) => s.replace(o, '').length < 5)) return 'Essa senha é fácil de adivinhar. Escolha outra.'
  return dono.length > 3 && s.includes(dono) ? 'A senha não pode ter o seu e-mail dentro.' : null
}

// ---------- Verificação em duas etapas (aplicativo autenticador, padrão TOTP) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function novoSegredo2f() { return Array.from(randomBytes(32), (x) => B32[x & 31]).join('') }
function deB32(t: string): Buffer {
  let bits = 0, valor = 0
  const r: number[] = []
  for (const c of t) { valor = (valor << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; r.push((valor >> bits) & 255) } }
  return Buffer.from(r)
}
export function codigo2f(segredo: string, passo: number): string {
  const n = Buffer.alloc(8)
  n.writeBigUInt64BE(BigInt(passo))
  const h = createHmac('sha1', deB32(segredo)).update(n).digest(), i = h[19] & 15
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
export const passo2f = (agora = Date.now()) => Math.floor(agora / 30000)
/** Aceita o código de agora e o vizinho de cada lado (relógio adiantado ou atrasado). Devolve qual foi, para não valer duas vezes. */
export function confere2f(segredo: string, codigo: unknown, agora = Date.now()): number | null {
  const c = String(codigo ?? '').replace(/\D/g, '')
  if (c.length !== 6) return null
  for (const d of [0, -1, 1]) if (mesmos(Buffer.from(codigo2f(segredo, passo2f(agora) + d)), Buffer.from(c))) return passo2f(agora) + d
  return null
}

// ---------- Cofre: segredos cifrados e recados assinados ----------
export class Cofre {
  private chave: Buffer
  constructor(mestra: string) { this.chave = createHash('sha256').update(mestra).digest() }

  cifrar(texto: string): string {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.chave, iv)
    const dentro = Buffer.concat([c.update(texto, 'utf8'), c.final()])
    return [iv, c.getAuthTag(), dentro].map((x) => x.toString('base64')).join('.')
  }
  abrir(guardado: string): string | null {
    try {
      const [iv, marca, dentro] = guardado.split('.').map((x) => Buffer.from(x, 'base64'))
      const d = createDecipheriv('aes-256-gcm', this.chave, iv)
      d.setAuthTag(marca)
      return Buffer.concat([d.update(dentro), d.final()]).toString('utf8')
    } catch { return null }
  }
  /** Um recado que volta da tela e só vale se saiu daqui, por poucos minutos. */
  selar(dados: object, minutos: number) { return this.cifrar(JSON.stringify({ d: dados, ate: Date.now() + minutos * 60000 })) }
  ler<T>(selo: unknown): T | null {
    const t = typeof selo === 'string' ? this.abrir(selo) : null
    const x = t ? JSON.parse(t) as { d: T; ate: number } : null
    return x && x.ate > Date.now() ? x.d : null
  }
}
/** No computador a chave do cofre nasce sozinha, num arquivo ao lado do banco. Na nuvem ela vem do Secret Manager. */
export function abrirCofre(mestra: string | undefined, pasta: string): Cofre {
  if (mestra) return new Cofre(mestra)
  const arquivo = join(pasta, 'chave-do-cofre.txt')
  if (!existsSync(arquivo)) { mkdirSync(pasta, { recursive: true }); writeFileSync(arquivo, sorteio(32), { mode: 0o600 }) }
  return new Cofre(readFileSync(arquivo, 'utf8').trim())
}

// ---------- Freio: tentativas demais em pouco tempo ----------
export class Freio {
  private vezes = new Map<string, number[]>()
  private max: number
  private janela: number
  constructor(max: number, janelaMs: number) { this.max = max; this.janela = janelaMs }
  /** Conta uma tentativa. Devolve false quando passou do limite. */
  passa(chave: string, agora = Date.now()): boolean {
    if (this.vezes.size > 20000) this.vezes.clear()
    const l = (this.vezes.get(chave) ?? []).filter((t) => t > agora - this.janela)
    if (l.length >= this.max) { this.vezes.set(chave, l); return false }
    this.vezes.set(chave, [...l, agora])
    return true
  }
  esquecer(chave: string) { this.vezes.delete(chave) }
}
