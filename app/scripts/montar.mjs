// Monta os dois CRMs prontos para rodar, cada um na sua pasta: pronto/ln e pronto/uai.
//   telas/        o que o navegador abre
//   servidor.mjs  o servidor inteiro num arquivo só (não precisa de npm install para rodar)
//   Dockerfile    a receita para o Google rodar exatamente estes arquivos, sem baixar mais nada
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const modo = (ed) => (ed === 'uai' ? 'uai' : 'production')
export const servidorPara = (ed, pasta) => ({ mode: modo(ed), logLevel: 'error', publicDir: false, build: { ssr: 'servidor/iniciar.ts', outDir: pasta, emptyOutDir: false } })
// O banco que roda dentro do programa, usado só no computador
export const arquivosDoBanco = (pasta) => { for (const f of ['pglite.wasm', 'pglite.data', 'initdb.wasm']) cpSync(`node_modules/@electric-sql/pglite/dist/${f}`, `${pasta}/${f}`) }

const RECEITA = `# Feito por scripts/montar.mjs. O programa já vem pronto: aqui não se instala nada.
FROM node:22-slim
ENV NODE_ENV=production TZ=America/Sao_Paulo ABERTO_NA_INTERNET=1
WORKDIR /crm
COPY . .
USER node
CMD ["node", "servidor.mjs"]
`

if (process.argv[1]?.endsWith('montar.mjs')) {
  const quais = process.argv.slice(2).length ? process.argv.slice(2) : ['ln', 'uai']
  for (const ed of quais) {
    const pasta = `pronto/${ed}`
    rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
    mkdirSync(pasta, { recursive: true })
    await build({ mode: modo(ed), logLevel: 'error', build: { outDir: `${pasta}/telas`, emptyOutDir: true, rolldownOptions: { input: ['index.html', 'conversar.html'] } } })
    await build(servidorPara(ed, pasta))
    arquivosDoBanco(pasta)
    writeFileSync(`${pasta}/Dockerfile`, RECEITA)
    // O banco de dentro do programa não vai para o Google: lá o banco é o Cloud SQL
    writeFileSync(`${pasta}/.gcloudignore`, 'pglite.*\ninitdb.wasm\n.gcloudignore\n')
    console.log(`Pronto: ${pasta}`)
  }
}
