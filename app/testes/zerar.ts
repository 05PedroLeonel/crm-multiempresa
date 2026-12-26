// Deixa vazio o Postgres dos testes. Só mexe em banco com "teste" no nome, para nunca apagar um de verdade por engano.
import pg from 'pg'

export async function zerar(endereco: string) {
  if (!new URL(endereco).pathname.includes('teste')) throw new Error('BANCO_TESTE precisa apontar para um banco com "teste" no nome.')
  const c = new pg.Client({ connectionString: endereco })
  await c.connect()
  await c.query('drop schema public cascade; create schema public')
  await c.end()
}
