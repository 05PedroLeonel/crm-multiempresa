import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// O mesmo código faz os dois CRMs: `vite build` monta o da LN e `vite build --mode uai` monta o da uAIInvest.
// No segundo, o nome da empresa é trocado nos textos aqui, na montagem. Nestes dois arquivos "LN" é mesmo a LN.
const FICAM = /\/src\/data\/(seedUai|edicao)\.ts$/
const trocarNome = (nome: string): Plugin => ({
  name: 'trocar-nome',
  enforce: 'pre',
  transform: (codigo, id) => (/\/(src|servidor)\/.*\.tsx?$/.test(id) && !FICAM.test(id) ? { code: codigo.replace(/\bLN\b/g, nome), map: null } : undefined),
  transformIndexHtml: (html) => html.replace(/\bLN\b/g, nome),
})

export default defineConfig(({ mode, isSsrBuild }) => {
  const uai = mode === 'uai'
  return {
    plugins: [...(uai ? [trocarNome('uAIInvest')] : []), react()],
    define: { __EDICAO__: JSON.stringify(uai ? 'uai' : 'ln') },
    base: './', // funciona dentro do GitHub Pages, em qualquer pasta
    build: isSsrBuild
      ? { target: 'node22', rolldownOptions: { output: { format: 'esm', entryFileNames: 'servidor.mjs', chunkFileNames: '[name].mjs' }, external: ['pg-native'] } }
      : { outDir: uai ? 'dist/uai' : 'dist', emptyOutDir: true },
    ssr: { noExternal: true },
  }
})
