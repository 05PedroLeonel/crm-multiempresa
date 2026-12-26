// Abre o CRM neste computador e mostra no navegador.
//   node iniciar.mjs            os dois: LN e uAIInvest
//   node iniciar.mjs ln         só o da LN
//   node iniciar.mjs uai        só o da uAIInvest
//   node iniciar.mjs nova-senha ln seu@email.com "a senha nova"
// No Windows basta dar dois cliques em INICIAR.bat. No VS Code, aperte F5.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { get } from 'node:http'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = dirname(fileURLToPath(import.meta.url))
const CRMS = { ln: { nome: 'LN', porta: 3001 }, uai: { nome: 'uAIInvest', porta: 3002 } }
const servidor = (ed) => join(RAIZ, 'app', 'pronto', ed, 'servidor.mjs')
const sair = (texto) => { console.error('\n  ' + texto.join('\n  ') + '\n'); process.exit(1) }

if (Number(process.versions.node.split('.')[0]) < 22) sair([`Este computador tem o Node ${process.versions.node}, e o CRM precisa do 22 ou mais novo.`, 'Baixe a versão LTS em https://nodejs.org, instale e tente de novo.'])
const args = process.argv.slice(2), senha = args[0] === 'nova-senha'
const quais = (senha ? args.slice(1, 2) : args).filter((a) => CRMS[a]), lista = quais.length ? quais : senha ? [] : Object.keys(CRMS)
if (!lista.length || (!senha && args.some((a) => !CRMS[a]))) sair(['Não entendi. Use assim:', 'node iniciar.mjs', 'node iniciar.mjs ln', 'node iniciar.mjs uai', 'node iniciar.mjs nova-senha ln seu@email.com "a senha nova"'])
for (const ed of lista) if (!existsSync(servidor(ed))) sair(['A parte pronta do programa não está nesta pasta (app/pronto).', 'Se você baixou só o código, monte uma vez: abra o terminal na pasta app e rode', 'npm install', 'npm run montar'])
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'))

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const saude = (porta) => new Promise((ok) => {
  const r = get({ host: '127.0.0.1', port: porta, path: '/api/saude', timeout: 1500, agent: false }, (s) => { let t = ''; s.on('data', (d) => { t += d }).on('end', () => { try { ok(JSON.parse(t)) } catch { ok(null) } }).on('error', () => ok(null)) })
  r.on('timeout', () => r.destroy()).on('error', () => ok(null))
})
const livre = (porta) => new Promise((ok) => { const s = createServer(); s.once('error', () => ok(false)); s.listen(porta, '127.0.0.1', () => s.close(() => ok(true))) })
const endereco = (porta) => `http://localhost:${porta}`

/** Em que porta este CRM já está aberto, se estiver. */
async function aberto(ed) {
  const pasta = process.env.PASTA_DADOS || join(RAIZ, 'dados'), portas = [Number(process.env[`PORTA_${ed.toUpperCase()}`]) || CRMS[ed].porta]
  try { portas.unshift(JSON.parse(readFileSync(join(pasta, ed, 'aberto.json'), 'utf8')).porta) } catch { /* não está aberto */ }
  for (const p of portas) if ((await saude(p))?.crm === ed) return p
  return null
}
function navegador(url) {
  if (process.env.SEM_NAVEGADOR) return
  const [prog, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]
  try { spawn(prog, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref() } catch { /* a pessoa abre pelo endereço escrito na janela */ }
}

if (senha) {
  const p = spawn(process.execPath, [servidor(lista[0]), 'nova-senha', ...args.slice(2)], { cwd: RAIZ, stdio: 'inherit' })
  p.on('exit', (c) => process.exit(c ?? 1))
} else {
  const filhos = [], enderecos = {}
  // Ctrl+C e fechar a janela chegam também nos dois CRMs, que guardam tudo e saem sozinhos. Quem demorar é encerrado
  const encerrar = () => { for (const f of filhos) if (!f.saiu) f.kill() }
  const parar = () => setTimeout(() => { encerrar(); process.exit(0) }, 4000).unref()
  process.on('SIGINT', parar); process.on('SIGHUP', parar); process.on('SIGTERM', encerrar)
  console.log('\n  Abrindo. Na primeira vez leva alguns segundos.')
  for (const ed of lista) {
    const ja = await aberto(ed)
    if (ja) { enderecos[ed] = endereco(ja); continue }
    let porta = Number(process.env[`PORTA_${ed.toUpperCase()}`]) || CRMS[ed].porta
    for (let i = 0; i < 20 && !(await livre(porta)); i++) porta += 10 // outro programa usa esta porta: tenta a próxima
    const f = spawn(process.execPath, [servidor(ed)], { cwd: RAIZ, env: { ...process.env, [`PORTA_${ed.toUpperCase()}`]: String(porta) }, stdio: ['ignore', 'ignore', 'inherit'] })
    filhos.push(f)
    f.on('exit', (c) => { f.saiu = true; if (c) console.error(`\n  O CRM da ${CRMS[ed].nome} parou. O motivo está escrito acima.`); if (filhos.every((x) => x.saiu)) process.exit(c ?? 0) })
    for (let i = 0; i < 300 && !f.saiu && !enderecos[ed]; i++) { if ((await saude(porta))?.crm === ed) enderecos[ed] = endereco(porta); else await espera(200) }
  }
  const no = Object.keys(enderecos)
  if (no.length) {
    console.log('')
    for (const ed of no) console.log(`  CRM da ${CRMS[ed].nome}:`.padEnd(22) + enderecos[ed])
    console.log(filhos.length ? '\n  Deixe esta janela aberta enquanto usa o CRM. Para desligar, feche a janela ou aperte Ctrl+C.\n' : '\n  Já estava aberto em outra janela.\n')
    navegador(enderecos[no[0]])
  }
  if (!filhos.length) process.exit(no.length ? 0 : 1)
}
