// O que roda quando a pessoa abre o CRM: lê o .env, liga e diz o endereço.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { bancoVazio } from '../src/data/limpo'
import { NOME_EMPRESA } from '../src/data/base'
import { Contas } from './contas'
import { abrirBanco } from './db'
import { Estado } from './estado'
import { aqui, lerOpcoes, ligar } from './principal'
import { abrirCofre } from './seguranca'

async function comecar() {
  for (const f of ['.env', join(aqui, '..', '..', '..', '.env')]) if (existsSync(f)) { process.loadEnvFile(f); break }
  const o = lerOpcoes()
  const [, , comando, ...resto] = process.argv
  if (comando === 'nova-senha') {
    const [email, senha] = resto
    if (!email || !senha) { console.log('Use: nova-senha seu@email.com "a senha nova"'); process.exit(1) }
    const db = await abrirBanco({ endereco: o.banco, pasta: join(o.pasta, 'banco') }), estado = new Estado(db, bancoVazio())
    await estado.carregar()
    const m = await new Contas(db, estado, abrirCofre(o.mestra, o.pasta), { local: o.local }).redefinir(email, senha)
    console.log(`Pronto. ${m.nome} já pode entrar com a senha nova.`)
    return db.fechar()
  }
  try {
    const x = await ligar(o)
    console.log(`\n  CRM da ${NOME_EMPRESA} no ar${o.local ? `: http://localhost:${o.porta}` : ` na porta ${o.porta}`}`)
    if (!x.estado.pronto) console.log('  Primeiro acesso: abra o endereço e crie o administrador.')
    const parar = () => { x.fechar().finally(() => process.exit(0)) }
    process.on('SIGINT', parar); process.on('SIGTERM', parar)
  } catch (e) {
    const err = e as NodeJS.ErrnoException
    console.error(err.code === 'EADDRINUSE' ? `\n  A porta ${o.porta} já está em uso. O CRM da ${NOME_EMPRESA} já deve estar aberto em outra janela.` : `\n  Não consegui ligar o CRM da ${NOME_EMPRESA}: ${err.message}`)
    process.exit(1)
  }
}
void comecar()
