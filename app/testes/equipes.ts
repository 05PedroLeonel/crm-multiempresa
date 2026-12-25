// As equipes usadas no teste do banco têm de ser as mesmas da maquete.
// Conferir: npm test. Gravar de novo depois de mudar uma equipe: npm run equipes
import { readFileSync, writeFileSync } from 'node:fs'
import { bancoInicial } from '../src/data/seed'

const ARQUIVO = '../supabase/testes/equipes.json'
const linhas = bancoInicial().equipes.map((e) => `  ${JSON.stringify(e.id)}: ${JSON.stringify({ nome: e.nome, protegida: !!e.protegida, fila: e.fila ?? null, enviaPara: e.enviaPara, acessos: e.acessos })}`)
const texto = `{\n${linhas.join(',\n')}\n}\n`
if (process.argv.includes('--gravar')) { writeFileSync(ARQUIVO, texto); console.log('Equipes gravadas em supabase/testes/equipes.json') }
else if (readFileSync(ARQUIVO, 'utf8') !== texto) { console.error('As equipes mudaram e o teste do banco ainda usa as antigas. Rode: npm run equipes'); process.exit(1) }
