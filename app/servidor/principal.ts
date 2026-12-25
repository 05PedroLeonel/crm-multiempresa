// Liga tudo: lê as configurações, abre o banco, cuida das rotinas e começa a atender.
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EDICAO, UAI } from '../src/data/edicao'
import { bancoVazio } from '../src/data/limpo'
import { rotas } from './api'
import { Contas } from './contas'
import { abrirBanco } from './db'
import { Estado } from './estado'
import { Servidor } from './http'
import { abrirCofre } from './seguranca'

export const aqui = dirname(fileURLToPath(import.meta.url))
process.env.TZ ||= 'America/Sao_Paulo' // "hoje" é o dia de quem usa, não o do computador do Google

export interface Opcoes { porta: number; endereco: string; pasta: string; banco?: string; telas: string; local: boolean; codigo?: string; mestra?: string; intervalo: number }

export function lerOpcoes(env = process.env): Opcoes {
  const nuvem = !!env.K_SERVICE || env.ABERTO_NA_INTERNET === '1'
  return {
    porta: Number(env.PORT || env[`PORTA_${EDICAO.toUpperCase()}`] || (UAI ? 3002 : 3001)), endereco: nuvem ? '0.0.0.0' : '127.0.0.1', local: !nuvem,
    pasta: resolve(env.PASTA_DADOS || 'dados', EDICAO), banco: env.BANCO || undefined, telas: resolve(env.TELAS || join(aqui, 'telas')),
    codigo: env.CODIGO_INICIAL || undefined, mestra: env.CHAVE_MESTRA || undefined, intervalo: Number(env.INTERVALO_MS || (nuvem ? 4000 : 1500)),
  }
}

export async function ligar(o: Opcoes) {
  if (!o.local && !o.mestra) throw new Error('Na internet, a CHAVE_MESTRA é obrigatória. Crie o segredo antes de publicar.')
  const db = await abrirBanco({ endereco: o.banco, pasta: join(o.pasta, 'banco') })
  const estado = new Estado(db, bancoVazio())
  await estado.carregar()
  const cofre = abrirCofre(o.mestra, o.pasta)
  const contas = new Contas(db, estado, cofre, { local: o.local, codigo: o.codigo })
  const marca = `<meta name="crm-servidor" content='${JSON.stringify({ intervalo: o.intervalo })}'>`
  const s = new Servidor({ local: o.local, pasta: o.telas, pagina: (h) => h.replace('</head>', `  ${marca}\n  </head>`).replace(' · maquete', '') })
  rotas(s, estado, contas)

  const cuidar = setInterval(() => { estado.conferir().catch((e: Error) => console.error('Banco:', e.message)) }, 10_000)
  const diario = setInterval(() => { contas.limpar().catch((e: Error) => console.error('Limpeza:', e.message)) }, 6 * 3_600_000)
  const aberto = await s.abrir(o.porta, o.endereco)
  return {
    db, estado, contas, cofre,
    fechar: async () => { clearInterval(cuidar); clearInterval(diario); aberto.closeAllConnections(); await new Promise((ok) => aberto.close(ok)); await db.fechar() },
  }
}
