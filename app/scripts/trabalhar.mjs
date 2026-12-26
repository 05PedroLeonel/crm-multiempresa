// Para quem vai mudar o código: abre o CRM com as telas atualizando sozinhas a cada arquivo salvo.
//   npm run trabalhar          o da LN
//   npm run trabalhar -- uai   o da uAIInvest
// Usa os mesmos dados do INICIAR. Mudou o servidor ou uma regra? Ele monta e reinicia o servidor sozinho.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { get } from 'node:http'
import { resolve, sep } from 'node:path'
import { build, createServer } from 'vite'
import { arquivosDoBanco, servidorPara } from './montar.mjs'

const ed = process.argv.includes('uai') ? 'uai' : 'ln', mode = ed === 'uai' ? 'uai' : 'development', porta = ed === 'uai' ? 3022 : 3021, raiz = resolve('..')
if (existsSync('../.env')) process.loadEnvFile('../.env')
const pasta = `pronto/trabalho-${ed}`, espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const vivo = () => new Promise((ok) => { const r = get({ host: '127.0.0.1', port: porta, path: '/api/saude', agent: false }, (s) => { s.resume(); ok(true) }); r.on('error', () => ok(false)) })

let filho = null, fazendo = null, denovo = false
async function religar() {
  try { await build(servidorPara(ed, pasta)); arquivosDoBanco(pasta) } catch (e) { return console.error('\n  O servidor não montou. O antigo continua ligado.\n', e.message) }
  if (filho && filho.exitCode === null) await new Promise((ok) => { filho.once('exit', ok); filho.kill() })
  filho = spawn(process.execPath, [resolve(pasta, 'servidor.mjs')], { cwd: raiz, env: { ...process.env, PORT: String(porta), TELAS: resolve(pasta) }, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i < 150 && filho.exitCode === null && !(await vivo()); i++) await espera(200)
}
const servidorMudou = () => { if (fazendo) { denovo = true; return } fazendo = religar().then(() => { console.log('  Servidor atualizado.'); fazendo = null; if (denovo) { denovo = false; servidorMudou() } }) }

console.log('\n  Preparando…')
await religar()
if (filho?.exitCode !== null) process.exit(1)
const telas = await createServer({
  mode, clearScreen: false, logLevel: 'warn',
  plugins: [{ name: 'com-servidor', transformIndexHtml: (h) => h.replace('</head>', `<meta name="crm-servidor" content='{"intervalo":1500}'></head>`) }],
  server: { port: ed === 'uai' ? 5174 : 5173, open: !process.env.SEM_NAVEGADOR, proxy: Object.fromEntries(['/api', '/conversar/'].map((c) => [c, { target: `http://localhost:${porta}`, changeOrigin: true }])) },
})
await telas.listen()
console.log(`\n  CRM da ${ed === 'uai' ? 'uAIInvest' : 'LN'}: ${telas.resolvedUrls.local[0]}\n  Mude um arquivo e salve: a tela atualiza sozinha. Ctrl+C para parar.\n`)
let hora
telas.watcher.on('change', (f) => { if (/\.(ts|json)$/.test(f) && ['servidor', `src${sep}lib`, `src${sep}data`].some((p) => f.includes(`${sep}${p}${sep}`))) { clearTimeout(hora); hora = setTimeout(servidorMudou, 250) } })
const parar = async () => { filho?.kill(); await telas.close(); process.exit(0) }
process.on('SIGINT', parar); process.on('SIGTERM', parar)
