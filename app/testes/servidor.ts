// O servidor de verdade, ligado num banco vazio só para isto. Confere o que ninguém pode ver só olhando a tela:
// quem entra, o que cada pessoa recebe, o que é recusado e se os dados continuam lá depois de desligar.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EDICAO, UAI } from '../src/data/edicao'
import { bancoInicial } from '../src/data/seed'
import { comSemente } from '../src/lib/datas'
import { calcular, receber, type Envio } from '../src/lib/diferencas'
import { igual } from '../src/lib/igual'
import type { Banco } from '../src/types'
import { ligar, type Opcoes } from '../servidor/principal'
import { codigo2f, passo2f } from '../servidor/seguranca'
import { zerar } from './zerar'

const SENHA = 'girafa verde no parque'
let certas = 0
const erros: string[] = []
const certo = (v: unknown, oque: string) => { if (v) certas++; else { erros.push(oque); console.error('✗', oque) } }

const pasta = mkdtempSync(join(tmpdir(), 'crm-'))
const PORTA = UAI ? 4902 : 4901, BASE = `http://localhost:${PORTA}`
const opcoes: Opcoes = { porta: PORTA, endereco: '127.0.0.1', pasta, telas: join(process.cwd(), 'dist'), local: true, intervalo: 1000, semRotina: true, banco: process.env.BANCO_TESTE }
if (opcoes.banco) await zerar(opcoes.banco)

/** Uma pessoa com o próprio navegador. */
class Navegador {
  cookie = ''
  versao = -1
  banco!: Banco
  eu = ''
  async pedir(caminho: string, corpo?: unknown, cab: Record<string, string> = {}) {
    const r = await fetch(BASE + caminho, { method: corpo === undefined ? 'GET' : 'POST', headers: { 'X-CRM': '1', 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}), ...cab }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
    const novo = r.headers.get('set-cookie')
    if (novo) this.cookie = novo.split(';')[0]
    return { ...(await r.json().catch(() => ({})) as Record<string, unknown>), status: r.status } as { status: number; ok?: boolean; motivo?: string } & Record<string, unknown>
  }
  chegou(x: object) { const r = x as { versao?: number; envios?: Envio[]; tudo?: Banco }; if (r.tudo) this.banco = r.tudo; else if (r.envios) this.banco = receber(this.banco, r.envios); if (r.versao !== undefined) this.versao = r.versao }
  async abrir() { const r = await this.pedir('/api/estado') as unknown as { tudo: Banco; versao: number; eu: string; status: number }; if (r.status === 200) { this.chegou(r); this.eu = r.eu } return r }
  async novidades() { const r = await this.pedir(`/api/novidades?desde=${this.versao}`); this.chegou(r); return r }
  async alterar(f: (b: Banco) => Banco, id = `t-${Math.random().toString(36).slice(2, 12)}`) {
    const mudancas = calcular(this.banco, comSemente(id, () => f(this.banco)))
    const r = await this.pedir('/api/alterar', { id, desde: this.versao, mudancas, acao: 'Teste', detalhe: 'automático' })
    this.chegou(r)
    return r
  }
  async operar(nome: string, dados: object, id = `t-${Math.random().toString(36).slice(2, 12)}`) { const r = await this.pedir('/api/operar', { id, desde: this.versao, nome, dados, acao: 'Teste', detalhe: 'automático' }); this.chegou(r); return r }
}
const como = async (email: string) => { const n = new Navegador(), m = (await chefe.pedir('/api/ola')).exemplos as { id: string }[]; const id = x.estado.banco.membros.find((y) => y.email === email)!.id; certo(m.some((y) => y.id === id), `${email} aparece nos exemplos`); await n.pedir('/api/entrar-exemplo', { id }); await n.abrir(); return n }

let x = await ligar(opcoes)
const chefe = new Navegador()

// ---------- Primeiro acesso ----------
certo((await chefe.pedir('/api/ola')).situacao === 'primeiro', 'começa no primeiro acesso')
certo((await chefe.pedir('/api/estado')).status === 401, 'sem entrar, nada sai do servidor')
certo((await chefe.pedir('/api/primeiro', { nome: 'Pedro', email: 'chefe@teste.com', senha: 'curta', dados: 'limpo' })).status === 400, 'senha curta é recusada')
certo((await chefe.pedir('/api/primeiro', { nome: 'Pedro', email: 'chefe@teste.com', senha: '1234567890', dados: 'limpo' })).status === 400, 'senha óbvia é recusada')
certo((await chefe.pedir('/api/primeiro', { nome: 'Pedro', email: 'chefe@teste.com', senha: SENHA, dados: 'limpo' })).ok, 'cria o administrador')
certo((await new Navegador().pedir('/api/primeiro', { nome: 'Outro', email: 'outro@teste.com', senha: 'uma frase qualquer', dados: 'limpo' })).status === 409, 'primeiro acesso só acontece uma vez')
await chefe.abrir()
certo(chefe.banco.membros.length === 1 && chefe.banco.contas.length === 1 && chefe.banco.conversas.length === 0, 'começar limpo não traz cliente inventado')
certo(chefe.banco.equipes.length === 9 && chefe.banco.agentes.length === 3, 'começar limpo traz as equipes e os agentes da casa')
certo(chefe.banco.agentes.every((a) => (a.status === 'pausado') === /pesquisa/.test(a.id)), 'só o de pesquisa começa em pausa: ele é o único que gasta sozinho')
const inicial = bancoInicial()
await x.estado.trocarTudo({ ...inicial, membros: inicial.membros.map((m) => (m.id === 'u-pedro' ? { ...m, email: 'chefe@teste.com' } : m)), config: { ...inicial.config, politicas: { ...inicial.config.politicas, doisFatores: false } } })
await chefe.abrir()

// ---------- Portas ----------
const semCab = await fetch(`${BASE}/api/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
certo(semCab.status === 403, 'pedido de outro site é recusado')
certo((await new Navegador().pedir('/api/entrar', { email: 'chefe@teste.com', senha: SENHA }, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'origem de fora é recusada')
const outro = new Navegador()
certo((await outro.pedir('/api/entrar', { email: 'chefe@teste.com', senha: 'errada demais' })).status === 403, 'senha errada não entra')
const [semConta, comConta] = [await outro.pedir('/api/entrar', { email: 'ninguem@teste.com', senha: 'errada demais' }), await outro.pedir('/api/entrar', { email: 'chefe@teste.com', senha: 'errada demais' })]
certo(semConta.motivo === comConta.motivo, 'não dá para descobrir quais e-mails existem')
certo((await outro.pedir('/api/entrar', { email: 'Chefe@Teste.com ', senha: SENHA })).ok, 'e-mail não liga para maiúscula nem espaço')
for (let i = 0; i < 9; i++) await new Navegador().pedir('/api/entrar', { email: 'forca@bruta.com', senha: `tentativa ${i}` })
certo((await new Navegador().pedir('/api/entrar', { email: 'forca@bruta.com', senha: 'mais uma vez' })).status === 429, 'trava depois de muitas tentativas')
certo((await fetch(`${BASE}/api/estado`, { headers: { 'X-CRM': '1', Cookie: `crm_${EDICAO}=inventado` } })).status === 401, 'sessão inventada não vale')

// ---------- O que cada pessoa recebe ----------
const texto = (b: Banco) => JSON.stringify(b)
const cliente = await como(UAI ? 'gustavo@assinante.exemplo' : 'paula@clinica.exemplo').catch(() => null)
const clientes = x.estado.banco.membros.filter((m) => m.tipo === 'cliente' && m.status === 'ativo')
for (const m of clientes) {
  const n = new Navegador()
  await n.pedir('/api/entrar-exemplo', { id: m.id }); await n.abrir()
  const b = n.banco as Banco & Record<string, { contaId?: string }[]>
  for (const t of Object.keys(b)) if (Array.isArray(b[t]) && !['modelosagente', 'fornecedores', 'artigos', 'contas', 'mensagens'].includes(t)) certo(b[t].every((r) => r.contaId === m.contaId), `${m.email} só recebe a própria empresa em ${t}`)
  certo(b.contas.length === 1 && b.contas[0].id === m.contaId, `${m.email} só recebe a própria conta`)
  certo(b.equipes.length === 0 && b.agentes.every((a) => a.chave === '' && a.limiteGasto === 0) && b.versoes.every((v) => v.instrucoes === '') && b.consumo.every((c) => c.custoIA === 0), `${m.email} não recebe custo, chave nem instrução`)
}
for (const [email, some, tem] of (UAI ? [['caio@uai.exemplo', ['auditoria', 'contratos', 'faturas'], ['campanhas']], ['bianca@uai.exemplo', ['custos', 'campanhas'], ['conversas', 'chamados']]] : [
  ['livia@ln.exemplo', ['contratos', 'faturas', 'auditoria', 'conversas', 'custos', 'versoes', 'consumo'], ['campanhas', 'leadsmkt']], ['bruna@ln.exemplo', ['faturas', 'custos', 'auditoria', 'conversas', 'campanhas'], ['oportunidades', 'propostas']],
  ['julia@ln.exemplo', ['custos', 'auditoria', 'campanhas', 'propostas'], ['chamados', 'contas', 'conversas']], ['carla@ln.exemplo', ['auditoria', 'conversas', 'lgpd'], ['faturas', 'custos']]]) as [string, (keyof Banco)[], (keyof Banco)[]][]) {
  const n = await como(email)
  for (const t of some) certo((n.banco[t] as unknown[]).length === 0, `${email} não recebe ${t}`)
  for (const t of tem) certo((n.banco[t] as unknown[]).length > 0, `${email} recebe ${t}`)
  certo(n.banco.membros.filter((m) => m.tipo === 'interno' && m.id !== n.eu).every((m) => m.email === ''), `${email} não recebe o e-mail dos colegas`)
}
if (!UAI) {
  const julia = await como('julia@ln.exemplo'), leo = await como('leo@ln.exemplo'), bruno = await como('bruno@ln.exemplo')
  certo(julia.banco.conversas.every((c) => c.telefone.includes('•')) && !texto(julia.banco).includes('98812-4410'), 'atendimento recebe o telefone já mascarado')
  certo(!julia.banco.chamados.some((c) => c.equipeId === 'eq-n2' && !(c.passouPor ?? []).includes('eq-atendimento')), 'atendimento não recebe a fila do suporte técnico')
  certo(bruno.banco.chamados.some((c) => c.equipeId === 'eq-n2'), 'suporte técnico recebe a própria fila')
  certo(leo.banco.agentes.some((a) => a.chave) && julia.banco.agentes.every((a) => !a.chave.includes('9f2c4e')), 'chave do agente só para quem cuida dela')
  certo(leo.banco.execucoes.every((e) => e.custo === 0), 'quem só vê o custo mascarado não recebe o valor')

  // ---------- Gravar ----------
  const c = julia.banco.chamados.find((y) => y.equipeId === 'eq-atendimento' && !y.responsavelId)!
  const r1 = await julia.alterar((b) => ({ ...b, chamados: b.chamados.map((y) => (y.id === c.id ? { ...y, responsavelId: julia.eu, status: 'desenvolvimento' as const } : y)) }))
  certo(r1.ok && x.estado.banco.chamados.find((y) => y.id === c.id)!.responsavelId === julia.eu, 'atendente assume o chamado da própria fila')
  await chefe.novidades()
  certo(chefe.banco.chamados.find((y) => y.id === c.id)!.responsavelId === julia.eu, 'a outra tela recebe a mudança')
  certo(chefe.banco.auditoria[0].quem === 'Júlia Ramos', 'a mudança entra na auditoria com o nome certo')
  const antes = x.estado.banco
  const r2 = await julia.alterar((b) => ({ ...b, contas: b.contas.map((y) => (y.id === 'clinica' ? { ...y, desconto: 0.5 } : y)) }))
  certo(r2.status === 403 && x.estado.banco.contas.find((y) => y.id === 'clinica')!.desconto === 0, 'atendente não muda o desconto do cliente')
  certo(x.estado.banco.auditoria[0].acao === 'Bloqueado pelo Painel de Acessos' && antes.auditoria.length + 1 === x.estado.banco.auditoria.length, 'a tentativa barrada fica na auditoria')
  certo((await julia.pedir('/api/alterar', { id: 'forjado-0001', desde: 0, acao: 'x', detalhe: 'x', mudancas: [{ t: 'auditoria', id: 'au-1', apagar: true }] })).status === 400, 'ninguém apaga a auditoria')
  certo((await julia.pedir('/api/alterar', { id: 'forjado-0002', desde: 0, acao: 'x', detalhe: 'x', mudancas: [{ t: 'membros', id: julia.eu, campos: { admin: true }, antes: { admin: null } }] })).status === 403, 'ninguém se torna administrador')
  certo((await julia.pedir('/api/alterar', { id: 'forjado-0003', desde: 0, acao: 'x', detalhe: 'x', mudancas: [{ t: 'constructor', id: 'x', apagar: true }] })).status === 400, 'tabela inventada é recusada')

  // Duas pessoas no mesmo campo: a segunda é avisada, nada some
  const bruna = await como('bruna@ln.exemplo'), op = bruna.banco.oportunidades.find((o) => o.donoId === bruna.eu && o.etapa === 'proposta')!
  await chefe.novidades()
  certo((await chefe.alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, titulo: 'Título do chefe' } : o)) }))).ok, 'o chefe muda o título')
  const r3 = await bruna.alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, titulo: 'Título da Bruna' } : o)) }))
  certo(r3.status === 409 && x.estado.banco.oportunidades.find((o) => o.id === op.id)!.titulo === 'Título do chefe', 'mudança em cima de mudança é avisada')
  certo(bruna.banco.oportunidades.find((o) => o.id === op.id)!.titulo === 'Título do chefe', 'quem foi recusado recebe o estado certo')
  const r4 = await bruna.alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, contato: 'Caio Dias' } : o)) }))
  certo(r4.ok, 'campos diferentes do mesmo registro convivem')

  // O mesmo pedido duas vezes vale uma vez só
  const id = 'repetido-0001', nova = { id: 'at-nova', tipo: 'tarefa' as const, titulo: 'Uma vez só', donoId: bruna.eu, quando: '2026-12-30', concluida: false }
  await bruna.alterar((b) => ({ ...b, atividades: [...b.atividades, nova] }), id)
  await bruna.pedir('/api/alterar', { id, desde: bruna.versao, acao: 'x', detalhe: 'x', mudancas: [{ t: 'atividades', id: 'at-nova', novo: nova, fim: true }] })
  certo(x.estado.banco.atividades.filter((a) => a.titulo === 'Uma vez só').length === 1, 'pedido repetido não duplica')

  const paulaTenta = (nome: string, dados: object) => cliente!.operar(nome, dados)
  // Operação com nome: a tela manda só o código da proposta, e o servidor refaz a conta
  const pr = x.estado.banco.propostas.find((p) => p.status === 'enviada')!
  const contratos = x.estado.banco.contratos.length
  await bruna.novidades()
  const r5 = await bruna.operar('aceitarProposta', { id: pr.id, valorMensal: 1 })
  certo(r5.ok && x.estado.banco.contratos.length > contratos, 'proposta aceita cria os contratos no servidor')
  const feitos = x.estado.banco.contratos.length
  certo((await julia.operar('aceitarProposta', { id: pr.id })).status === 403 && (await bruna.operar('aceitarProposta', { id: pr.id })).status === 403 && x.estado.banco.contratos.length === feitos, 'proposta já aceita não gera contrato de novo, nem para quem pode')
  const outra = x.estado.banco.propostas.find((p) => p.status === 'rascunho')!
  certo((await julia.operar('aceitarProposta', { id: outra.id })).status === 403 && x.estado.banco.contratos.length === feitos, 'atendente não aceita proposta')
  certo((await paulaTenta('passarAuditor', { conversas: ['cv-1'] })).status === 403 && (await paulaTenta('gerarFaturas', { competencia: '2026-12', vencimento: '2026-12-30' })).status === 403, 'cliente não roda ação da equipe')
  certo((await bruna.operar('simularDia', { id: 'cp-clinicas' })).status === 400, 'o que é só da demonstração não existe no servidor')
  certo((await bruna.operar('toString', {})).status === 400, 'ação inventada é recusada')

  // Portal do cliente
  const paula = cliente!, meus = paula.banco.chamados.length
  const novo = { id: 'ch-novo-1', numero: 'CH-0001', contaId: 'clinica', titulo: 'Preciso de ajuda', descricao: 'Texto', tipo: 'suporte' as const, origem: 'externo' as const, canal: 'portal' as const, categoria: 'Dúvida', nivel: 1 as const, solicitanteId: paula.eu, status: 'triagem' as const, prioridade: 'media' as const, equipeId: 'eq-atendimento', criadoEm: '2020-01-01T00:00:00Z', prazo: '2026-12-30' }
  const r6 = await paula.alterar((b) => ({ ...b, chamados: [novo, ...b.chamados] }))
  const criado = x.estado.banco.chamados.find((y) => y.id === 'ch-novo-1')!
  certo(r6.ok && paula.banco.chamados.length === meus + 1, 'cliente abre chamado pelo portal')
  certo(criado.numero !== 'CH-0001' && x.estado.banco.chamados.filter((y) => y.numero === criado.numero).length === 1 && criado.criadoEm > '2026', 'número e hora do chamado são do servidor')
  const roubo = (mudancas: unknown) => paula.pedir('/api/alterar', { id: `roubo-${Math.random().toString(36).slice(2, 10)}`, desde: 0, acao: 'x', detalhe: 'x', mudancas })
  certo((await roubo([{ t: 'chamados', id: 'ch-novo-2', novo: { ...novo, id: 'ch-novo-2', contaId: 'escola' }, fim: false }])).status === 403, 'cliente não cria nada em outra empresa')
  certo((await roubo([{ t: 'chamados', id: 'ch-8', campos: { titulo: 'x' }, antes: { titulo: 'Alguns pais não recebem o boleto' } }])).status === 403, 'cliente não mexe em chamado de outra empresa')
  certo((await roubo([{ t: 'contratos', id: 'ct-x', novo: { id: 'ct-x', contaId: 'clinica', tipo: 'anexo', status: 'enviado', titulo: 'grátis', inicio: '2026-12-25', valorMensal: 0, desconto: 1 }, fim: true }])).status === 403, 'cliente não inventa contrato')
  certo((await roubo([{ t: 'membros', id: paula.eu, campos: { tipo: 'interno', contaId: 'ln' }, antes: { tipo: 'cliente', contaId: 'clinica' } }])).status === 403, 'cliente não vira colaborador')
  const r7 = await paula.operar('contratarPlano', { planoId: 'agente-essencial' })
  certo(r7.ok && x.estado.banco.contratos.some((y) => y.contaId === 'clinica' && y.planoId === 'agente-essencial' && y.valorMensal === 197), 'cliente contrata pelo preço do catálogo')
  // A segunda tranca é do próprio banco: mesmo com o código errado, a linha de outra empresa não entra
  if (x.db.tranca) {
    const e = await x.estado.gravar((b) => ({ banco: { ...b, contatos: [...b.contatos, { ...b.contatos[0], id: 'ctt-x', contaId: 'escola' }] }, resposta: null }), { portal: 'clinica' }).then(() => null, (er: Error) => er.message)
    certo(/row-level security/.test(e ?? ''), 'o banco recusa linha de outra empresa')
    certo(!x.estado.banco.contatos.some((y) => y.id === 'ctt-x'), 'e nada fica na memória')
  } else certo(false, 'a segunda tranca está ligada')

  // Caixa: quem cuida das contas lança; o servidor confere e numera
  const hoje = new Date().toLocaleDateString('sv-SE'), gasto = { contaId: 'ln', tipo: 'gasto', centavos: 12990, categoria: 'Ferramentas', descricao: 'Editor', forma: 'credito', dia: hoje }
  const carla = await como('carla@ln.exemplo'), maior = Math.max(...x.estado.banco.caixa.filter((y) => y.contaId === 'ln').map((y) => y.numero))
  certo((await carla.operar('lancarNoCaixa', gasto)).ok && x.estado.banco.caixa.at(-1)!.numero === maior + 1 && x.estado.banco.caixa.at(-1)!.quem === 'Carla Dias', 'o financeiro lança no caixa')
  certo((await julia.operar('lancarNoCaixa', gasto)).status === 403 && (await paula.operar('lancarNoCaixa', gasto)).status === 403, 'quem não cuida das contas não lança, nem o cliente no caixa da casa')
  certo((await carla.operar('lancarNoCaixa', { ...gasto, centavos: -5 })).status === 403 && (await carla.operar('lancarNoCaixa', { ...gasto, dia: '2999-01-01' })).status === 403, 'valor negativo e dia que não chegou são recusados')
  certo((await paula.operar('lancarNoCaixa', { ...gasto, contaId: 'clinica' })).ok && x.estado.banco.caixa.at(-1)!.contaId === 'clinica', 'cliente lança no próprio caixa')
  certo((await carla.alterar((b) => ({ ...b, caixa: b.caixa.map((y) => (y.contaId === 'ln' ? { ...y, numero: 1 } : y)) }))).status === 403, 'ninguém renumera lançamento')

  // Ver como o cliente
  const v = await julia.pedir('/api/ver-como', { contaId: 'clinica' }) as unknown as { banco: Banco }
  certo(v.banco.contas.length === 1 && v.banco.contas[0].id === 'clinica', 'atendimento abre o portal como o cliente')
  certo((await bruna.pedir('/api/ver-como', { contaId: 'clinica' })).status === 403, 'comercial não abre o portal como o cliente')
}

// ---------- Link de acesso, senha e duas etapas ----------
const alvo = x.estado.banco.membros.find((m) => m.tipo === 'interno' && m.status === 'ativo' && !m.admin)!
const l = await chefe.pedir('/api/acesso/criar', { membroId: alvo.id }) as unknown as { link: string }
const chave = l.link.split('/acesso/')[1], pessoa = new Navegador()
certo((await pessoa.pedir('/api/acesso/ver', { chave })).nome === alvo.nome, 'o link diz para quem é')
certo((await pessoa.pedir('/api/acesso/usar', { chave, senha: 'cavalo azul corre' })).ok, 'a pessoa cria a própria senha')
certo((await new Navegador().pedir('/api/acesso/usar', { chave, senha: 'outra pessoa aqui' })).status === 410, 'o link vale uma vez só')
await pessoa.abrir()
certo(pessoa.eu === alvo.id, 'e já entra na conta certa')
const s = await pessoa.pedir('/api/conta/2f/comecar', {}) as unknown as { segredo: string; selo: string }
certo((await pessoa.pedir('/api/conta/2f/ligar', { selo: s.selo, codigo: '000000' })).status === 403, 'código errado não liga as duas etapas')
certo((await pessoa.pedir('/api/conta/2f/ligar', { selo: s.selo, codigo: codigo2f(s.segredo, passo2f()) })).ok, 'liga as duas etapas')
const p2 = new Navegador(), pede = await p2.pedir('/api/entrar', { email: alvo.email, senha: 'cavalo azul corre' })
certo(pede.pede2f === true && !p2.cookie, 'com duas etapas, só a senha não entra')
certo((await p2.pedir('/api/entrar', { email: alvo.email, senha: 'cavalo azul corre', codigo: codigo2f(s.segredo, passo2f()) })).ok, 'senha e código entram')
certo((await new Navegador().pedir('/api/entrar', { email: alvo.email, senha: 'cavalo azul corre', codigo: codigo2f(s.segredo, passo2f()) })).status === 403, 'o mesmo código não vale duas vezes')
certo((await pessoa.pedir('/api/conta/senha', { atual: 'errada', nova: 'nova frase boa' })).status === 403, 'trocar a senha pede a atual')
certo((await pessoa.pedir('/api/conta/senha', { atual: 'cavalo azul corre', nova: 'nova frase boa' })).ok, 'troca a senha')
certo((await p2.pedir('/api/estado')).status === 401 && (await pessoa.pedir('/api/estado')).status === 200, 'trocar a senha derruba os outros aparelhos')
await chefe.novidades()
certo((await chefe.alterar((b) => ({ ...b, membros: b.membros.map((m) => (m.id === alvo.id ? { ...m, status: 'bloqueado' as const } : m)) }))).ok, 'administrador bloqueia alguém')
certo((await pessoa.pedir('/api/novidades?desde=0')).status === 401, 'bloqueado perde o acesso na hora')
certo((await chefe.alterar((b) => ({ ...b, membros: b.membros.map((m) => (m.id === chefe.eu ? { ...m, admin: false } : m)) }))).status === 403, 'não dá para ficar sem administrador')
certo((await chefe.alterar((b) => ({ ...b, config: { ...b.config, politicas: { ...b.config.politicas, doisFatores: true } } }))).ok, 'exige duas etapas de todos')
certo((await chefe.pedir('/api/estado')).falta2f === true, 'quem não ligou só vê a tela de ligar')
const s2 = await chefe.pedir('/api/conta/2f/comecar', {}) as unknown as { segredo: string; selo: string }
await chefe.pedir('/api/conta/2f/ligar', { selo: s2.selo, codigo: codigo2f(s2.segredo, passo2f()) })
certo((await chefe.pedir('/api/estado')).status === 200, 'ligou, entrou')

// ---------- Cadastro ----------
const joao = new Navegador()
certo((await joao.pedir('/api/cadastro/cliente', { nome: 'João', email: 'joao@empresa.com', telefone: '', empresa: 'Padaria do João', tipo: 'cliente', interesse: '', senha: 'pão quentinho cedo' })).ok, 'cliente novo cria a conta e entra')
await joao.abrir()
certo(joao.banco.contas[0]?.nome === 'Padaria do João' && joao.banco.contas.length === 1, 'e só vê a própria empresa')
certo((await new Navegador().pedir('/api/cadastro/cliente', { nome: 'X', email: 'JOAO@empresa.com', empresa: 'Y', tipo: 'cliente', senha: 'uma frase boa 9' })).status === 409, 'e-mail repetido é recusado')
const maria = new Navegador()
certo((await maria.pedir('/api/cadastro/interno', { nome: 'Maria', email: 'maria@teste.com', cargo: '', area: 'Comercial', senha: 'uma frase boa 9' })).ok, 'colaboradora pede acesso')
certo((await maria.pedir('/api/entrar', { email: 'maria@teste.com', senha: 'uma frase boa 9' })).status === 403, 'mas não entra antes de alguém liberar')
certo(x.estado.banco.chamados[0].titulo.includes('Maria'), 'o pedido cai na fila de quem libera')

// ---------- Desligar e ligar de novo ----------
const guardado = x.estado.banco
await x.fechar()
x = await ligar(opcoes)
for (const t of Object.keys(guardado) as (keyof Banco)[]) if (Array.isArray(guardado[t])) certo(igual(guardado[t], x.estado.banco[t]), `${t} volta igual, na mesma ordem, depois de desligar`)
certo(igual(guardado.config, x.estado.banco.config), 'as regras voltam iguais')
certo((await chefe.pedir('/api/estado')).status === 200, 'quem estava dentro continua dentro')
await x.contas.limpar()

// ---------- Cópia de segurança, volta e começo limpo ----------
{
  await chefe.abrir()
  const gente = new Navegador()
  certo((await new Navegador().pedir('/api/sistema')).status === 401 && (await joao.pedir('/api/sistema')).status === 403, 'cliente não vê como está o sistema')
  const copia = await chefe.pedir('/api/sistema/copia') as unknown as { formato: string; edicao: string; banco: Banco; status: number }
  certo(copia.status === 200 && copia.banco.membros.length === x.estado.banco.membros.length, 'administrador baixa a cópia')
  const senhas = await x.db.consultar<{ resumo: string; segredo_2f: string | null }>('select resumo, segredo_2f from senhas'), inteira = JSON.stringify(copia)
  certo(senhas.length > 2 && senhas.every((s) => !inteira.includes(s.resumo) && !(s.segredo_2f && inteira.includes(s.segredo_2f))), 'a cópia não leva senha')
  certo((await joao.pedir('/api/sistema/copia')).status === 403 && (await joao.pedir('/api/sistema/limpar', { confirmo: 'LIMPAR' })).status === 403, 'só administrador mexe nas cópias')
  certo((await chefe.pedir('/api/sistema/voltar', { copia: { ...copia, edicao: 'outra' } })).status === 400 && (await chefe.pedir('/api/sistema/voltar', { copia: { oi: 1 } })).status === 400, 'cópia de outro sistema é recusada')
  certo((await chefe.pedir('/api/sistema/limpar', { confirmo: 'sim' })).status === 400, 'começar limpo pede a palavra certa')
  const contasAntes = x.estado.banco.contas.length, email = x.estado.banco.membros.find((m) => m.id === chefe.eu)!.email
  certo((await chefe.pedir('/api/sistema/limpar', { confirmo: 'LIMPAR' })).status === 200 && x.estado.banco.contas.length === 1 && x.estado.banco.membros.length === 1 && x.estado.banco.membros[0].admin === true, 'começa limpo, com o administrador')
  certo((await chefe.pedir('/api/estado')).status === 401 && (await joao.pedir('/api/estado')).status === 401, 'todos precisam entrar de novo')
  certo(readdirSync(join(opcoes.pasta, 'copias')).some((n) => n.includes('antes-da-troca')), 'guardou uma cópia antes de apagar')
  const de2f = async (n: Navegador) => n.pedir('/api/entrar', { email, senha: SENHA, codigo: codigo2f(s2.segredo, passo2f() + 1) })
  certo((await de2f(gente)).status === 200, 'a senha do administrador continua valendo')
  await gente.abrir()
  certo((await gente.pedir('/api/sistema/voltar', { copia: { formato: copia.formato, edicao: copia.edicao, versao: 1, quando: '2026-12-25', banco: copia.banco } })).status === 200, 'volta a cópia')
  certo(x.estado.banco.contas.length === contasAntes && x.estado.banco.membros.filter((m) => m.email === email).length === 1 && igual(x.estado.banco.contatos, copia.banco.contatos), 'tudo volta como estava, sem repetir o administrador')
}
await x.fechar()
rmSync(pasta, { recursive: true, force: true })

console.log(erros.length ? `${erros.length} erros no servidor (${certas} certas).` : `${certas} conferências do servidor do CRM da ${UAI ? 'uAIInvest' : 'LN'}, todas certas.`)
process.exit(erros.length ? 1 : 0)
