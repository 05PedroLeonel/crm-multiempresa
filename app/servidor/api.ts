// As rotas do CRM. Cada uma diz quem pode chamar; o que muda dado passa sempre por mudancas.ts.
import { EDICAO } from '../src/data/edicao'
import type { Banco, Membro } from '../src/types'
import { EMPRESA_PRINCIPAL } from '../src/data/base'
import { auditar } from '../src/lib/cadastros'
import { recortar } from '../src/lib/recorte'
import { nivelQ, quemE } from '../src/lib/regras'
import type { Contas } from './contas'
import { Recusa, type Estado } from './estado'
import type { Pedido, Servidor } from './http'
import { alterar, barrado, lerRotulo, operar } from './mudancas'

export type ComSessao = (f: (eu: Membro, p: Pedido) => unknown) => (p: Pedido) => Promise<unknown>

/** O que esta pessoa vê deste estado do banco. null = ela não existe mais ou foi bloqueada. */
export const cortarPara = (id: string) => (b: Banco): Banco | null => { const eu = b.membros.find((m) => m.id === id); return eu?.status === 'ativo' ? recortar(b, eu) : null }

export function rotas(s: Servidor, estado: Estado, contas: Contas, nasceu: () => Promise<void>): ComSessao {
  const comSessao: ComSessao = (f) => async (p) => {
    const eu = await contas.quem(p)
    if (await contas.falta2f(eu)) throw new Recusa(403, 'A empresa pede a verificação em duas etapas. Ligue a sua para continuar.', { falta2f: true })
    return f(eu, p)
  }
  const meu = (f: (eu: Membro, p: Pedido) => unknown) => async (p: Pedido) => f(await contas.quem(p), p) // sem exigir duas etapas: é onde a pessoa liga

  s.rota('GET', '/api/saude', () => ({ ok: true, crm: EDICAO, pronto: estado.pronto }), { livre: true })
  s.rota('GET', '/api/ola', () => contas.ola())
  s.rota('POST', '/api/primeiro', async (p) => { const r = await contas.primeiro(p); await nasceu(); return r })
  s.rota('POST', '/api/entrar', (p) => contas.entrar(p))
  s.rota('POST', '/api/entrar-exemplo', (p) => contas.entrarExemplo(p))
  s.rota('POST', '/api/sair', (p) => contas.sair(p))
  s.rota('POST', '/api/cadastro/interno', (p) => contas.cadastrar(p, 'interno'))
  s.rota('POST', '/api/cadastro/cliente', (p) => contas.cadastrar(p, 'cliente'))
  s.rota('POST', '/api/cadastro/convite', (p) => contas.cadastrar(p, 'convite'))
  s.rota('POST', '/api/acesso/ver', (p) => contas.verLink(p))
  s.rota('POST', '/api/acesso/usar', (p) => contas.usarLink(p))
  s.rota('POST', '/api/acesso/criar', comSessao((eu, p) => contas.criarLink(eu, p)))
  s.rota('GET', '/api/conta', meu((eu, p) => contas.conta(eu, p)))
  s.rota('POST', '/api/conta/senha', meu((eu, p) => contas.trocarSenha(eu, p)))
  s.rota('POST', '/api/conta/sair-dos-outros', meu((eu, p) => contas.encerrarOutros(eu, p)))
  s.rota('POST', '/api/conta/2f/comecar', meu((eu) => contas.comecar2f(eu)))
  s.rota('POST', '/api/conta/2f/ligar', meu((eu, p) => contas.ligar2f(eu, p)))
  s.rota('POST', '/api/conta/2f/desligar', meu((eu, p) => contas.desligar2f(eu, p)))

  s.rota('GET', '/api/estado', comSessao((eu) => ({ versao: estado.versao, tudo: recortar(estado.banco, eu), eu: eu.id })))
  s.rota('GET', '/api/novidades', comSessao((eu, p) => estado.novidades(Number(p.busca.get('desde')), cortarPara(eu.id))))

  // Mudança que veio de uma tela. Se for recusada, a tela recebe o motivo e o estado certo para voltar atrás.
  const gravar = (fazer: (b: Banco, eu: Membro, p: Pedido, id: string) => Banco) => comSessao(async (eu, p) => {
    const id = typeof p.corpo.id === 'string' && /^[\w-]{8,64}$/.test(p.corpo.id) ? p.corpo.id : null
    if (!id) throw new Recusa(400, 'Pedido sem código.')
    const portal = eu.tipo === 'cliente' ? eu.contaId : undefined, desde = Number(p.corpo.desde)
    try {
      await estado.gravar((b) => {
        const agora = b.membros.find((m) => m.id === eu.id) // o acesso dela neste instante, não o de quando o pedido chegou
        if (agora?.status !== 'ativo') throw new Recusa(401, 'Entre de novo.')
        return { banco: fazer(b, agora, p, id), resposta: null }
      }, { portal, pedido: `${eu.id}:${id}` })
    } catch (e) {
      if (!(e instanceof Recusa) || e.status === 401) throw e
      if (e.extra.barrado) await estado.gravar((b) => ({ banco: barrado(b, eu, lerRotulo(p.corpo, eu), e.message), resposta: null }), { portal })
      throw new Recusa(e.status, e.message, { ...estado.novidades(desde, cortarPara(eu.id)) })
    }
    return { ok: true, ...estado.novidades(desde, cortarPara(eu.id)) }
  })
  s.rota('POST', '/api/alterar', gravar((b, eu, p) => alterar(b, eu, p.corpo.mudancas, lerRotulo(p.corpo, eu))), { limite: 5_000_000 })
  s.rota('POST', '/api/operar', gravar((b, eu, p, id) => operar(b, eu, p.corpo.nome, p.corpo.dados, id, lerRotulo(p.corpo, eu))))

  s.rota('POST', '/api/ver-como', comSessao(async (eu, p) => {
    const b = estado.banco, conta = b.contas.find((c) => c.id === p.corpo.contaId && c.id !== EMPRESA_PRINCIPAL)
    if (!conta || eu.tipo !== 'interno' || nivelQ(quemE(b, eu), 'vercomo', 'ler') === 0) throw new Recusa(403, 'Você não abre o portal como o cliente.')
    await estado.gravar((x) => ({ banco: auditar(x, eu.nome, conta.id, 'Abriu o portal como o cliente', `${conta.nome} · somente leitura`, 'acesso'), resposta: null }))
    return { banco: recortar(estado.banco, { ...eu, tipo: 'cliente', contaId: conta.id, papel: 'admin_cliente', equipes: [], admin: false }) }
  }))
  return comSessao
}
