// O que roda quando a pessoa abre o CRM: lê o .env, liga e diz o endereço.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { bancoVazio } from '../src/data/limpo'
import { NOME_EMPRESA } from '../src/data/base'
import { EDICAO } from '../src/data/edicao'
import { Contas } from './contas'
import { abrirBanco } from './db'
import { Estado } from './estado'
import { aqui, lerOpcoes, ligar } from './principal'
import { abrirCofre } from './seguranca'
import { JaAberto, umaJanelaSo } from './trava'

async function comecar() {
  // No Google o arquivo vem do cofre de segredos. No computador, é o .env ao lado do INICIAR
  for (const f of [process.env.ARQUIVO_ENV, '.env', join(aqui, '..', '..', '..', '.env')]) if (f && existsSync(f)) { process.loadEnvFile(f); break }
  const o = lerOpcoes()
  const [, , comando, ...resto] = process.argv
  if (comando === 'nova-senha') {
    const [email, senha] = resto
    if (!email || !senha) { console.log('Use: nova-senha seu@email.com "a senha nova"'); process.exit(1) }
    let soltar = () => {}
    try {
      if (!o.banco) soltar = await umaJanelaSo(o.pasta, o.porta)
      const db = await abrirBanco({ endereco: o.banco, pasta: join(o.pasta, 'banco') }), estado = new Estado(db, bancoVazio())
      await estado.carregar()
      const m = await new Contas(db, estado, abrirCofre(o.mestra, o.pasta), { local: o.local }).redefinir(email, senha)
      await db.fechar()
      console.log(`Pronto. ${m.nome} já pode entrar com a senha nova.`)
    } catch (e) { console.error(e instanceof JaAberto ? 'Feche o CRM primeiro e tente de novo.' : (e as Error).message); process.exitCode = 1 }
    soltar()
    process.exit()
  }
  try {
    const x = await ligar(o)
    console.log(`\n  CRM da ${NOME_EMPRESA} no ar${o.local ? `: http://localhost:${o.porta}` : ` na porta ${o.porta}`}`)
    if (!x.estado.pronto) console.log('  Primeiro acesso: abra o endereço e crie o administrador.')
    const parar = () => { x.fechar().finally(() => process.exit(0)) }
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, parar)
  } catch (e) {
    const err = e as NodeJS.ErrnoException
    console.error(e instanceof JaAberto ? `\n  O CRM da ${NOME_EMPRESA} já está aberto em outra janela.`
      : err.code === 'EADDRINUSE' ? `\n  Outro programa já usa a porta ${o.porta}. Feche esse programa ou escolha outra porta: PORTA_${EDICAO.toUpperCase()} no arquivo .env.`
        : `\n  Não consegui ligar o CRM da ${NOME_EMPRESA}: ${err.message}`)
    process.exit(1)
  }
}
void comecar()
