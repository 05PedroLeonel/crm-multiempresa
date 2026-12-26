// Roda os testes, cada um nas edições que precisa: node scripts/testar.mjs regras operacao edicoes:2 servidor:2 agentes:2 gestao:2
// Com BANCO_TESTE=postgres://…, os do servidor usam um Postgres de verdade. ATENÇÃO: ele é apagado antes de cada rodada.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync } from 'node:fs'
import { build } from 'rolldown'
import { ciclos } from './ciclos.mjs'

// Os testes nunca enxergam a chave de verdade da IA: assim é impossível gastar sem querer
const limpo = { ...Object.fromEntries(Object.entries(process.env).filter(([nome]) => !nome.startsWith('ANTHROPIC'))), TZ: 'America/Sao_Paulo' }
const [pedidos, extra] = [process.argv.slice(2).filter((x) => !x.startsWith('--')), process.argv.slice(2).filter((x) => x.startsWith('--'))]
const emCirculo = ciclos()
if (emCirculo.length) { console.error('Arquivos que dependem uns dos outros em círculo:\n' + emCirculo.map((c) => c.join('\n')).join('\n\n')); process.exit(1) }

for (const p of pedidos) {
  const [nome, vezes] = p.split(':'), pasta = `node_modules/.tmp/t-${nome}`
  await build({ input: `testes/${nome}.ts`, platform: 'node', external: ['pg-native'], logLevel: 'silent', output: { dir: pasta, format: 'esm', entryFileNames: 'teste.mjs', cleanDir: true } })
  if (['servidor', 'agentes', 'gestao'].includes(nome)) for (const f of ['pglite.wasm', 'pglite.data', 'initdb.wasm']) if (existsSync(`node_modules/@electric-sql/pglite/dist/${f}`)) cpSync(`node_modules/@electric-sql/pglite/dist/${f}`, `${pasta}/${f}`)
  for (const ed of vezes === '2' ? ['ln', 'uai'] : ['ln']) {
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,globalThis.__EDICAO__='${ed}'`, `${pasta}/teste.mjs`, ...extra], { stdio: 'inherit', env: limpo })
    if (r.status) process.exit(r.status)
  }
}
