// No computador, o banco mora numa pasta. Dois programas abertos na mesma pasta estragariam os dados,
// então quem chega primeiro deixa um aviso e o segundo não abre.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { join } from 'node:path'

interface Aviso { pid: number; porta: number; desde: number }
const vivo = (pid: number) => { try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' } }
const responde = (porta: number) => new Promise<boolean>((ok) => {
  const r = get({ host: '127.0.0.1', port: porta, path: '/api/saude', timeout: 2000, agent: false }, (s) => { s.resume(); ok(s.statusCode === 200) })
  r.on('timeout', () => r.destroy()).on('error', () => ok(false))
})

export class JaAberto extends Error {}

export async function umaJanelaSo(pasta: string, porta: number): Promise<() => void> {
  const arquivo = join(pasta, 'aberto.json')
  let outro: Aviso | null = null
  try { outro = JSON.parse(readFileSync(arquivo, 'utf8')) as Aviso } catch { /* ninguém deixou aviso */ }
  // Queda de energia deixa o aviso para trás. Só vale se o programa ainda existe e responde (ou acabou de abrir)
  if (outro && outro.pid !== process.pid && vivo(outro.pid) && (Date.now() - outro.desde < 20_000 || await responde(outro.porta))) throw new JaAberto('já está aberto em outra janela')
  mkdirSync(pasta, { recursive: true })
  writeFileSync(arquivo, JSON.stringify({ pid: process.pid, porta, desde: Date.now() } satisfies Aviso))
  return () => { try { if ((JSON.parse(readFileSync(arquivo, 'utf8')) as Aviso).pid === process.pid) rmSync(arquivo) } catch { /* já saiu */ } }
}
