// Quem é quem: primeiro acesso, entrar, sair, cadastro, link de acesso, troca de senha e verificação em duas etapas.
import qrcode from 'qrcode-generator'
import type { Banco, Membro } from '../src/types'
import { dia, EMPRESA_PRINCIPAL, NOME_EMPRESA } from '../src/data/base'
import { bancoInicial } from '../src/data/seed'
import { bancoLimpo } from '../src/data/limpo'
import { EDICAO } from '../src/data/edicao'
import { ACESSO_VAZIO } from '../src/lib/acessos'
import { auditar, cadastrarCliente, cadastrarInterno, entrarComConvite, normalizar, porqueNaoEntra, type Cadastro } from '../src/lib/cadastros'
import { podePortal } from '../src/lib/permissoes'
import { porqueNaoMexe, quemE } from '../src/lib/regras'
import type { Banda } from './db'
import { Recusa, type Estado } from './estado'
import { Resposta, type Pedido } from './http'
import { type Cofre, confere2f, confereSenha, Freio, gastarTempo, guardarSenha, novoSegredo2f, porqueSenhaFraca, resumo, sorteio } from './seguranca'

const COOKIE = `crm_${EDICAO}`
const DIA = 86_400_000
const t = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const obrigatorio = (v: string, motivo: string) => { if (!v) throw new Recusa(400, motivo); return v }
const emailDe = (v: unknown) => { const e = normalizar(t(v)); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Recusa(400, 'Confira o e-mail.'); return e }
const exemplo = (m: Membro) => m.email.endsWith('.exemplo')

interface Sessao { membro: string; criada: number; vista: number }

export class Contas {
  private db: Banda
  private estado: Estado
  private cofre: Cofre
  private o: { local: boolean; codigo?: string }
  private lembradas = new Map<string, Sessao & { ate: number }>()
  private erros = new Freio(8, 15 * 60_000) // por e-mail
  private portas = new Freio(60, 15 * 60_000) // por endereço de internet
  private cadastros = new Freio(10, 60 * 60_000)
  private usados = new Map<string, number>() // código de 2 etapas já usado

  constructor(db: Banda, estado: Estado, cofre: Cofre, o: { local: boolean; codigo?: string }) { this.db = db; this.estado = estado; this.cofre = cofre; this.o = o }

  // ---------- Sessão ----------
  private async abrirSessao(m: Membro, p: Pedido): Promise<Resposta> {
    const chave = sorteio(32)
    await this.db.consultar('insert into sessoes (resumo, membro, aparelho) values ($1, $2, $3)', [resumo(chave), m.id, aparelho(p.cabecalho('user-agent'))])
    await this.estado.gravar((b) => ({ banco: auditar({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, ultimoAcesso: new Date().toISOString() } : x)) }, m.nome, m.contaId, 'Entrou no sistema', m.email, 'acesso'), resposta: null }))
    return new Resposta({ ok: true }, { 'Set-Cookie': this.cookie(chave, p, this.estado.banco.config.politicas.sessaoDias) })
  }
  private cookie = (valor: string, p: Pedido, dias: number) => `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.round(dias * 86400)}${p.seguro ? '; Secure' : ''}`

  /** Quem está pedindo. Sem sessão válida, 401. */
  async quem(p: Pedido): Promise<Membro> {
    const chave = p.cookies[COOKIE], nao = () => new Recusa(401, 'Entre de novo para continuar.')
    if (!chave || !this.estado.pronto) throw nao()
    const r = resumo(chave), agora = Date.now()
    let s = this.lembradas.get(r)
    if (!s || s.ate < agora) {
      const [x] = await this.db.consultar<{ membro: string; criada_em: Date; vista_em: Date }>('select membro, criada_em, vista_em from sessoes where resumo = $1', [r])
      if (!x) throw nao()
      s = { membro: x.membro, criada: +new Date(x.criada_em), vista: +new Date(x.vista_em), ate: agora + 20_000 }
      if (this.lembradas.size > 5000) this.lembradas.clear()
      this.lembradas.set(r, s)
      if (agora - s.vista > 10 * 60_000) await this.db.consultar('update sessoes set vista_em = now() where resumo = $1', [r])
    }
    const m = this.estado.banco.membros.find((x) => x.id === s.membro)
    if (!m || m.status !== 'ativo' || agora - s.criada > this.estado.banco.config.politicas.sessaoDias * DIA) { await this.db.consultar('delete from sessoes where resumo = $1', [r]); this.lembradas.delete(r); throw nao() }
    return m
  }
  /** As sessões foram apagadas no banco (volta de uma cópia): não vale mais nada do que está lembrado. */
  esquecerSessoes() { this.lembradas.clear() }
  private async encerrar(membro: string, menos?: string) {
    await this.db.consultar('delete from sessoes where membro = $1 and resumo <> $2', [membro, menos ?? ''])
    this.lembradas.clear()
  }
  async sair(p: Pedido) {
    const chave = p.cookies[COOKIE]
    if (chave) { await this.db.consultar('delete from sessoes where resumo = $1', [resumo(chave)]); this.lembradas.delete(resumo(chave)) }
    return new Resposta({ ok: true }, { 'Set-Cookie': this.cookie('', p, 0) })
  }

  // ---------- O que a página de entrada precisa saber ----------
  ola() {
    if (!this.estado.pronto) return { situacao: 'primeiro', precisaCodigo: !this.o.local }
    const b = this.estado.banco
    return {
      situacao: 'pronto', areas: b.equipes.map((e) => e.nome), aprovacaoInterna: b.config.politicas.aprovacaoInterna, cadastroAberto: b.config.politicas.cadastroAberto !== false,
      quemAprova: b.equipes.find((e) => e.fila?.assuntos.includes('Acesso a sistema'))?.nome,
      // Entrar com um clique nos perfis inventados: só no próprio computador, nunca na internet
      exemplos: this.o.local ? b.membros.filter((m) => m.status === 'ativo' && exemplo(m)).map((m) => ({ id: m.id, nome: m.nome, tipo: m.tipo, papel: m.papel, detalhe: m.tipo === 'interno' ? m.equipes.map((e) => b.equipes.find((x) => x.id === e)?.nome).join(' + ') : b.contas.find((c) => c.id === m.contaId)?.nome ?? '' })) : [],
    }
  }

  // ---------- Primeiro acesso: nasce o banco e o administrador ----------
  async primeiro(p: Pedido) {
    if (this.estado.pronto) throw new Recusa(409, 'O sistema já foi iniciado. Use a entrada normal.')
    if (!this.o.local && (!this.o.codigo || t(p.corpo.codigo) !== this.o.codigo)) { if (!this.portas.passa(p.ip)) throw new Recusa(429, 'Tentativas demais. Espere 15 minutos.'); throw new Recusa(403, 'O código de primeiro acesso não confere. Ele está no segredo CODIGO_INICIAL, no Google Cloud.') }
    const nome = obrigatorio(t(p.corpo.nome, 80), 'Escreva o seu nome.'), email = emailDe(p.corpo.email), senha = p.corpo.senha
    const fraca = porqueSenhaFraca(senha, email)
    if (fraca) throw new Recusa(400, fraca)
    const comExemplos = p.corpo.dados === 'exemplos'
    const b = comExemplos ? bancoInicial() : bancoLimpo()
    const eu: Membro = { id: 'u-pedro', contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome, email, cargo: 'Direção', status: 'ativo', admin: true, equipes: ['eq-diretoria'], acessos: ACESSO_VAZIO, criadoEm: dia(0) }
    const banco: Banco = { ...b, membros: [eu, ...b.membros.filter((m) => m.id !== eu.id)], config: { ...b.config, politicas: { ...b.config.politicas, doisFatores: false } } }
    await this.estado.trocarTudo(auditar(banco, nome, EMPRESA_PRINCIPAL, 'Iniciou o CRM', `${NOME_EMPRESA}, ${comExemplos ? 'com dados de exemplo' : 'começando limpo'}`, 'acesso'))
    await this.db.consultar('delete from senhas'); await this.db.consultar('delete from sessoes')
    await this.definirSenha(eu.id, senha as string)
    return this.abrirSessao(eu, p)
  }

  // ---------- Entrar ----------
  private async definirSenha(membro: string, senha: string) { await this.db.consultar('insert into senhas (membro, resumo) values ($1, $2) on conflict (membro) do update set resumo = excluded.resumo, trocada_em = now()', [membro, await guardarSenha(senha)]) }

  async entrar(p: Pedido) {
    const email = emailDe(p.corpo.email), senha = typeof p.corpo.senha === 'string' ? p.corpo.senha.slice(0, 200) : ''
    if (!this.portas.passa(p.ip) || !this.erros.passa(email)) throw new Recusa(429, 'Tentativas demais. Espere 15 minutos e tente de novo.')
    const b = this.estado.banco, m = b.membros.find((x) => normalizar(x.email) === email)
    const [s] = m ? await this.db.consultar<{ resumo: string; segredo_2f: string | null; ligado_2f: boolean }>('select resumo, segredo_2f, ligado_2f from senhas where membro = $1', [m.id]) : []
    if (!s) await gastarTempo(senha)
    if (!m || !s || !(await confereSenha(senha, s.resumo))) throw new Recusa(403, 'E-mail ou senha não conferem. Se você ainda não tem senha, peça o link de acesso a quem cuida dos acessos.')
    const nao = porqueNaoEntra(b, m)
    if (nao) throw new Recusa(403, nao)
    const parado = m.tipo === 'interno' && !m.admin && m.ultimoAcesso && Date.now() - +new Date(m.ultimoAcesso) > b.config.politicas.bloquearAposInatividadeDias * DIA
    if (parado) throw new Recusa(403, `Este acesso ficou mais de ${b.config.politicas.bloquearAposInatividadeDias} dias sem uso. Peça um link de acesso novo para voltar.`)
    if (s.ligado_2f) {
      if (!p.corpo.codigo) { this.erros.esquecer(email); throw new Recusa(403, 'Digite o código do aplicativo autenticador.', { pede2f: true }) }
      const segredo = this.cofre.abrir(s.segredo_2f ?? ''), passo = segredo ? confere2f(segredo, p.corpo.codigo) : null
      if (passo === null || this.usados.get(m.id) === passo) throw new Recusa(403, 'Esse código não confere. Espere o próximo e tente de novo.', { pede2f: true })
      this.usados.set(m.id, passo)
    }
    this.erros.esquecer(email)
    return this.abrirSessao(m, p)
  }
  async entrarExemplo(p: Pedido) {
    const m = this.o.local ? this.estado.banco.membros.find((x) => x.id === p.corpo.id && x.status === 'ativo' && exemplo(x)) : undefined
    if (!m) throw new Recusa(403, 'Esse perfil não abre com um clique.')
    return this.abrirSessao(m, p)
  }

  // ---------- Cadastro ----------
  async cadastrar(p: Pedido, tipo: 'interno' | 'cliente' | 'convite') {
    if (!this.cadastros.passa(p.ip)) throw new Recusa(429, 'Cadastros demais deste endereço. Tente mais tarde.')
    if (tipo === 'cliente' && this.estado.banco.config.politicas.cadastroAberto === false) throw new Recusa(403, 'O cadastro pela página está fechado. Peça um convite.')
    const nome = obrigatorio(t(p.corpo.nome, 80), 'Escreva o seu nome.'), email = emailDe(p.corpo.email), senha = p.corpo.senha
    const fraca = porqueSenhaFraca(senha, email), dominio = this.estado.banco.config.politicas.dominioInterno.toLowerCase()
    if (fraca) throw new Recusa(400, fraca)
    if (tipo === 'interno' && dominio && !dominio.endsWith('.exemplo') && !email.endsWith('@' + dominio)) throw new Recusa(403, `Quem trabalha aqui se cadastra com o e-mail @${dominio}.`)
    const feito = await this.estado.gravar((b) => {
      const r: Cadastro = tipo === 'interno' ? cadastrarInterno(b, { nome, email, cargo: t(p.corpo.cargo, 80), area: t(p.corpo.area, 80) || 'Outra' })
        : tipo === 'convite' ? entrarComConvite(b, { nome, email, codigo: t(p.corpo.codigo, 40) })
        : cadastrarCliente(b, { nome, email, telefone: t(p.corpo.telefone, 40), empresa: p.corpo.tipo === 'direto' ? nome : obrigatorio(t(p.corpo.empresa, 100), 'Escreva o nome da empresa.'), tipo: p.corpo.tipo === 'direto' ? 'direto' : 'cliente', interesse: t(p.corpo.interesse, 100) })
      if (!r.ok) throw new Recusa(409, r.motivo)
      return { banco: auditar(r.banco, r.membro.nome, r.contaId, r.acao, r.detalhe, 'acesso'), resposta: r.membro }
    })
    await this.definirSenha(feito!.id, senha as string)
    return tipo === 'cliente' ? this.abrirSessao(feito!, p) : { ok: true }
  }

  // ---------- Link de acesso: quem cuida dos acessos gera, a pessoa cria a própria senha ----------
  async criarLink(eu: Membro, p: Pedido) {
    const b = this.estado.banco, m = b.membros.find((x) => x.id === p.corpo.membroId)
    if (!m) throw new Recusa(404, 'Essa pessoa não existe.')
    if (m.id !== eu.id) {
      if (eu.tipo === 'cliente') { if (m.contaId !== eu.contaId || !podePortal(eu.papel, 'gerir_membros')) throw new Recusa(403, 'Só o administrador da empresa gera o link.') }
      else if (m.tipo === 'cliente') { if (!this.pode(eu, 'membrosclientes', m)) throw new Recusa(403, 'Você não cuida dos usuários dos clientes.') }
      else { const nao = porqueNaoMexe(quemE(b, eu), m); if (nao) throw new Recusa(403, nao) }
    }
    if (m.status !== 'ativo') throw new Recusa(409, m.status === 'pendente' ? 'Aprove o cadastro antes de mandar o link.' : 'Esta pessoa está bloqueada.')
    const chave = sorteio(24), vence = new Date(Date.now() + 2 * DIA)
    await this.db.consultar('delete from convites where membro = $1', [m.id])
    await this.db.consultar('insert into convites (resumo, membro, vence_em) values ($1, $2, $3)', [resumo(chave), m.id, vence])
    await this.estado.gravar((x) => ({ banco: auditar(x, eu.nome, m.contaId, 'Gerou link de acesso', `${m.nome} · vale 48 horas e uma vez só`, 'acesso'), resposta: null }))
    return { link: `${p.origem}/#/acesso/${chave}`, venceEm: vence.toISOString() }
  }
  private pode = (eu: Membro, tabela: 'membrosclientes', m: Membro) => { const q = quemE(this.estado.banco, eu); const n = q.efetivo.tabelas[tabela]; return (n?.editar ?? 0) === 3 || ((n?.criar ?? 0) > 0 && this.estado.banco.contas.some((c) => c.id === m.contaId && (c.donoId === eu.id || (n?.criar ?? 0) === 3))) }
  private async convite(chave: unknown): Promise<Membro> {
    const [c] = await this.db.consultar<{ membro: string; vence_em: Date; usado_em: Date | null }>('select membro, vence_em, usado_em from convites where resumo = $1', [resumo(t(chave, 80))])
    const m = c && !c.usado_em && +new Date(c.vence_em) > Date.now() ? this.estado.banco.membros.find((x) => x.id === c.membro && x.status === 'ativo') : undefined
    if (!m) throw new Recusa(410, 'Este link já foi usado ou venceu. Peça outro a quem cuida dos acessos.')
    return m
  }
  async verLink(p: Pedido) { if (!this.portas.passa(p.ip)) throw new Recusa(429, 'Tentativas demais. Espere 15 minutos.'); const m = await this.convite(p.corpo.chave); return { nome: m.nome, email: m.email } }
  async usarLink(p: Pedido) {
    if (!this.portas.passa(p.ip)) throw new Recusa(429, 'Tentativas demais. Espere 15 minutos.')
    const m = await this.convite(p.corpo.chave), fraca = porqueSenhaFraca(p.corpo.senha, m.email)
    if (fraca) throw new Recusa(400, fraca)
    const [usou] = await this.db.consultar('update convites set usado_em = now() where resumo = $1 and usado_em is null returning membro', [resumo(t(p.corpo.chave, 80))])
    if (!usou) throw new Recusa(410, 'Este link já foi usado.')
    await this.definirSenha(m.id, p.corpo.senha as string)
    await this.db.consultar('update senhas set ligado_2f = false, segredo_2f = null where membro = $1', [m.id]) // perdeu o celular: começa de novo
    await this.encerrar(m.id)
    return this.abrirSessao(m, p)
  }

  // ---------- Minha conta ----------
  async conta(eu: Membro, p: Pedido) {
    const [s] = await this.db.consultar<{ ligado_2f: boolean; trocada_em: Date }>('select ligado_2f, trocada_em from senhas where membro = $1', [eu.id])
    const atual = resumo(p.cookies[COOKIE] ?? '')
    const l = await this.db.consultar<{ resumo: string; aparelho: string; criada_em: Date; vista_em: Date }>('select resumo, aparelho, criada_em, vista_em from sessoes where membro = $1 order by vista_em desc', [eu.id])
    return { temSenha: !!s, doisFatores: !!s?.ligado_2f, senhaDe: s?.trocada_em ?? null, aparelhos: l.map((x) => ({ nome: x.aparelho || 'Navegador', entrou: x.criada_em, visto: x.vista_em, este: x.resumo === atual })) }
  }
  private async conferirAtual(eu: Membro, senha: unknown) {
    if (!this.erros.passa(eu.id)) throw new Recusa(429, 'Tentativas demais. Espere 15 minutos.')
    const [s] = await this.db.consultar<{ resumo: string }>('select resumo from senhas where membro = $1', [eu.id])
    if (!s || typeof senha !== 'string' || !(await confereSenha(senha, s.resumo))) throw new Recusa(403, 'A senha atual não confere.')
    this.erros.esquecer(eu.id)
  }
  private anotar = (eu: Membro, acao: string) => this.estado.gravar((b) => ({ banco: auditar(b, eu.nome, eu.contaId, acao, eu.email, 'acesso'), resposta: null }))
  async trocarSenha(eu: Membro, p: Pedido) {
    await this.conferirAtual(eu, p.corpo.atual)
    const fraca = porqueSenhaFraca(p.corpo.nova, eu.email)
    if (fraca) throw new Recusa(400, fraca)
    await this.definirSenha(eu.id, p.corpo.nova as string)
    await this.encerrar(eu.id, resumo(p.cookies[COOKIE]))
    await this.anotar(eu, 'Trocou a própria senha')
    return { ok: true }
  }
  async encerrarOutros(eu: Membro, p: Pedido) { await this.encerrar(eu.id, resumo(p.cookies[COOKIE])); await this.anotar(eu, 'Saiu dos outros aparelhos'); return { ok: true } }
  comecar2f(eu: Membro) {
    const segredo = novoSegredo2f(), q = qrcode(0, 'M')
    q.addData(`otpauth://totp/${encodeURIComponent(`${NOME_EMPRESA} CRM:${eu.email}`)}?secret=${segredo}&issuer=${encodeURIComponent(`${NOME_EMPRESA} CRM`)}`)
    q.make()
    const n = q.getModuleCount()
    let desenho = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) desenho += `M${x} ${y}h1v1h-1z`
    return { segredo, tamanho: n, desenho, selo: this.cofre.selar({ membro: eu.id, segredo }, 15) }
  }
  async ligar2f(eu: Membro, p: Pedido) {
    const x = this.cofre.ler<{ membro: string; segredo: string }>(p.corpo.selo)
    if (!x || x.membro !== eu.id) throw new Recusa(400, 'Passou muito tempo. Comece de novo.')
    if (confere2f(x.segredo, p.corpo.codigo) === null) throw new Recusa(403, 'Esse código não confere. Espere o próximo e tente de novo.')
    const [s] = await this.db.consultar('update senhas set segredo_2f = $2, ligado_2f = true where membro = $1 returning membro', [eu.id, this.cofre.cifrar(x.segredo)])
    if (!s) throw new Recusa(409, 'Crie uma senha antes.')
    await this.anotar(eu, 'Ligou a verificação em duas etapas')
    return { ok: true }
  }
  async desligar2f(eu: Membro, p: Pedido) {
    if (eu.tipo === 'interno' && this.estado.banco.config.politicas.doisFatores) throw new Recusa(403, 'A empresa exige a verificação em duas etapas.')
    await this.conferirAtual(eu, p.corpo.senha)
    await this.db.consultar('update senhas set segredo_2f = null, ligado_2f = false where membro = $1', [eu.id])
    await this.anotar(eu, 'Desligou a verificação em duas etapas')
    return { ok: true }
  }
  /** A empresa exige duas etapas e a pessoa ainda não ligou: ela só vê a tela de ligar. */
  async falta2f(eu: Membro): Promise<boolean> {
    if (eu.tipo !== 'interno' || !this.estado.banco.config.politicas.doisFatores || (this.o.local && exemplo(eu))) return false
    const [s] = await this.db.consultar<{ ligado_2f: boolean }>('select ligado_2f from senhas where membro = $1', [eu.id])
    return !s?.ligado_2f
  }
  /** Limpeza diária: sessão velha, link usado e pedido repetido que já não importa. */
  async limpar() {
    await this.db.consultar(`delete from sessoes where vista_em < now() - make_interval(days => $1)`, [Math.max(1, Math.round(this.estado.pronto ? this.estado.banco.config.politicas.sessaoDias : 30))])
    await this.db.consultar(`delete from convites where vence_em < now() - interval '7 days'`)
    await this.db.consultar(`delete from pedidos where quando < now() - interval '2 days'`)
  }
  /** Pela janela preta do computador: perdeu a senha e não há outro administrador. */
  async redefinir(email: string, senha: string) {
    const m = this.estado.banco.membros.find((x) => normalizar(x.email) === normalizar(email))
    if (!m) throw new Recusa(404, `Não achei ninguém com o e-mail ${email}.`)
    const fraca = porqueSenhaFraca(senha, email)
    if (fraca) throw new Recusa(400, fraca)
    await this.definirSenha(m.id, senha)
    await this.db.consultar('update senhas set ligado_2f = false, segredo_2f = null where membro = $1', [m.id])
    await this.encerrar(m.id)
    await this.estado.gravar((b) => ({ banco: auditar(b, 'Sistema', m.contaId, 'Senha refeita pelo computador do servidor', m.email, 'acesso'), resposta: null }))
    return m
  }
}

function aparelho(ua: string): string {
  const onde = /iPhone|iPad/.test(ua) ? 'iPhone ou iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Aparelho'
  const com = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''
  return com ? `${com} no ${onde}` : onde
}
