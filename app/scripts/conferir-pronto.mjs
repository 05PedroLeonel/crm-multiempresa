// Liga cada CRM montado (pronto/ln e pronto/uai) numa pasta de dados descartável e confere se ele responde.
// Pega o que os testes não pegam: o pacote final, do jeito que vai rodar no computador e na nuvem.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const espera = (ms) => new Promise((r) => setTimeout(r, ms))
let porta = 3911, falhou = false
for (const ed of process.argv.slice(2).length ? process.argv.slice(2) : ['ln', 'uai']) {
  const dados = mkdtempSync(join(tmpdir(), 'crm-confere-')), base = `http://127.0.0.1:${++porta}`
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(ANTHROPIC|BANCO|PORT|CHAVE|CODIGO)/.test(n))), PORT: String(porta), PASTA_DADOS: dados }
  const p = spawn(process.execPath, [resolve(`pronto/${ed}/servidor.mjs`)], { cwd: dados, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let saida = ''; p.stdout.on('data', (d) => (saida += d)); p.stderr.on('data', (d) => (saida += d))
  let saude = null
  for (let i = 0; i < 100 && !saude && p.exitCode === null; i++) { saude = await fetch(`${base}/api/saude`).then((r) => r.json()).catch(() => null); if (!saude) await espera(200) }
  const tela = saude && (await fetch(base).then((r) => r.text())), conversa = saude && (await fetch(`${base}/conversar/teste`).then((r) => r.status))
  const ok = !!saude?.ok && /crm-servidor/.test(tela) && conversa < 500
  console.log(`${ok ? '✓' : '✗'} pronto/${ed}: ${ok ? `liga e responde (${saude.empresa ?? ed})` : `não ligou\n${saida.slice(-1500)}`}`)
  falhou ||= !ok
  p.kill(); await espera(400)
  rmSync(dados, { recursive: true, force: true })
}
process.exit(falhou ? 1 : 0)
