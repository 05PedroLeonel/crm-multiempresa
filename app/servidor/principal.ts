// Liga tudo: lê as configurações, abre o banco, cuida das rotinas e começa a atender.
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EDICAO, UAI } from '../src/data/edicao'
import { bancoVazio } from '../src/data/limpo'
import { Agentes } from './agentes/agentes'
import type { IA } from './agentes/ia'
import { Pesquisa } from './agentes/pesquisa'
import { Visitas } from './agentes/visitas'
import { rotas } from './api'
import { Contas } from './contas'
import { chavesDoCofre } from './chavesDoCofre'
import { abrirBanco } from './db'
import { Estado, Recusa } from './estado'
import { rotasDosExternos } from './externos'
import { Servidor } from './http'
import { rotasDosAgentes } from './rotasAgentes'
import { rotasDaGestao, Vigia } from './gestao'
import { abrirCofre, iguais } from './seguranca'
import { copiaDoDia, rotasDoSistema } from './sistema'
import { umaJanelaSo } from './trava'

export const aqui = dirname(fileURLToPath(import.meta.url))
process.env.TZ ||= 'America/Sao_Paulo' // "hoje" é o dia de quem usa, não o do computador do Google

export interface Opcoes { porta: number; endereco: string; pasta: string; banco?: string; telas: string; local: boolean; codigo?: string; mestra?: string; intervalo: number; chaveIA?: string; enderecoIA?: string; ia?: IA; rotinas?: string; semRotina?: boolean; chavesAgentes?: string }

export function lerOpcoes(env = process.env): Opcoes {
  const nuvem = !!env.K_SERVICE || env.ABERTO_NA_INTERNET === '1'
  return {
    porta: Number(env.PORT || env[`PORTA_${EDICAO.toUpperCase()}`] || (UAI ? 3002 : 3001)), endereco: nuvem ? '0.0.0.0' : '127.0.0.1', local: !nuvem,
    pasta: resolve(env.PASTA_DADOS || 'dados', EDICAO), banco: env.BANCO || undefined, telas: resolve(env.TELAS || join(aqui, 'telas')),
    codigo: env.CODIGO_INICIAL || undefined, mestra: env.CHAVE_MESTRA || undefined, intervalo: Number(env.INTERVALO_MS || (nuvem ? 4000 : 1500)), chaveIA: env.ANTHROPIC_API_KEY || undefined, enderecoIA: env.ANTHROPIC_BASE_URL || undefined,
    rotinas: env.CHAVE_ROTINAS || undefined, chavesAgentes: env.CHAVES_AGENTES || undefined,
  }
}

export async function ligar(o: Opcoes) {
  if (!o.local && !o.mestra) throw new Error('Na internet, a CHAVE_MESTRA é obrigatória. Crie o segredo antes de publicar.')
  if (!o.local && !o.banco) throw new Error('Na internet, o BANCO é obrigatório: o disco do Google é apagado quando o programa reinicia.')
  const soltar = o.banco || o.pasta.startsWith('memory://') ? () => {} : await umaJanelaSo(o.pasta, o.porta)
  const db = await abrirBanco({ endereco: o.banco, pasta: join(o.pasta, 'banco') }).catch((e: Error) => { soltar(); throw e })
  const estado = new Estado(db, bancoVazio())
  await estado.carregar()
  const cofre = abrirCofre(o.mestra, o.pasta)
  const contas = new Contas(db, estado, cofre, { local: o.local, codigo: o.codigo })
  const marca = `<meta name="crm-servidor" content='${JSON.stringify({ intervalo: o.intervalo })}'>`
  const s = new Servidor({ local: o.local, pasta: o.telas, pagina: (h) => h.replace('</head>', `  ${marca}\n  </head>`).replace(' (demonstração)', '') })
  const agentes = new Agentes(estado, db, cofre, { chave: o.chaveIA, endereco: o.enderecoIA, ia: o.ia }), pesquisa = new Pesquisa(estado, db, agentes), vigia = new Vigia(estado, agentes)
  await agentes.iniciar()
  await chavesDoCofre(estado, db, o.chavesAgentes)
  const comSessao = rotas(s, estado, contas, () => agentes.marcar())
  rotasDosAgentes(s, comSessao, estado, db, agentes, new Visitas(estado, db, agentes), pesquisa)
  rotasDosExternos(s, estado, db)
  rotasDaGestao(s, comSessao, estado, agentes, vigia)
  rotasDoSistema(s, comSessao, estado, db, { local: o.local, pasta: o.pasta, ligouEm: Date.now() }, () => { contas.esquecerSessoes(); return agentes.marcar() })

  // O que roda sozinho. Cada parte vê se já é hora dela, e uma que falha não impede as outras
  const partes: [string, () => Promise<unknown>][] = [
    ['Chaves dos agentes', () => chavesDoCofre(estado, db, o.chavesAgentes)], ['Cópia do dia', () => copiaDoDia(estado, o)], ['Conversas paradas e fora do prazo', () => agentes.cuidar()], ['Rondas das sentinelas', () => vigia.naHora()], ['Pesquisa', () => pesquisa.naHora()],
  ]
  const rotinas = async () => { let falhas = 0; for (const [nome, f] of partes) try { await f() } catch (e) { falhas++; console.error(`${nome}:`, (e as Error).message) } return falhas }
  // No Google o programa dorme quando ninguém usa. O agendador de lá chama este endereço, com a chave combinada
  s.rota('POST', '/api/rotinas', async (p) => { if (!o.rotinas || !iguais(p.cabecalho('authorization'), `Bearer ${o.rotinas}`)) throw new Recusa(401, 'Chave errada.'); return { ok: (await rotinas()) === 0 } }, { livre: true })

  const cuidar = setInterval(() => { estado.conferir().catch((e: Error) => console.error('Banco:', e.message)) }, 10_000)
  const diario = setInterval(() => { contas.limpar().catch((e: Error) => console.error('Limpeza:', e.message)) }, 6 * 3_600_000)
  const rotina = setInterval(rotinas, 10 * 60_000), primeira = o.semRotina ? undefined : setTimeout(rotinas, 20_000)
  const aberto = await s.abrir(o.porta, o.endereco)
  return {
    db, estado, contas, cofre, agentes, pesquisa, vigia, rotinas,
    fechar: async () => { clearInterval(cuidar); clearInterval(diario); clearInterval(rotina); clearTimeout(primeira); aberto.closeAllConnections(); await new Promise((ok) => aberto.close(ok)); await db.fechar(); soltar() },
  }
}
