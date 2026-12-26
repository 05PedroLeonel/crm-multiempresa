// Monta os dois CRMs prontos para rodar, cada um na sua pasta: pronto/ln e pronto/uai.
//   telas/        o que o navegador abre
//   servidor.mjs  o servidor inteiro num arquivo só (não precisa de npm install para rodar)
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { build } from 'vite'

const quais = process.argv.slice(2).length ? process.argv.slice(2) : ['ln', 'uai']
for (const ed of quais) {
  const mode = ed === 'uai' ? 'uai' : 'production', pasta = `pronto/${ed}`
  rmSync(pasta, { recursive: true, force: true })
  mkdirSync(pasta, { recursive: true })
  await build({ mode, logLevel: 'warn', build: { outDir: `${pasta}/telas`, emptyOutDir: true, rolldownOptions: { input: ['index.html', 'conversar.html'] } } })
  await build({ mode, logLevel: 'warn', publicDir: false, build: { ssr: 'servidor/iniciar.ts', outDir: pasta, emptyOutDir: false } })
  for (const f of ['pglite.wasm', 'pglite.data', 'initdb.wasm']) cpSync(`node_modules/@electric-sql/pglite/dist/${f}`, `${pasta}/${f}`)
  console.log(`Pronto: ${pasta}`)
}
