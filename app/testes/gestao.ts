// Gestão, sentinelas e modo privado: o que cada pessoa vê, a ata virando combinado, as rondas e a IA só quando há novidade.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bancoInicial } from '../src/data/seed'
import { UAI } from '../src/data/edicao'
import { dia } from '../src/lib/datas'
import { reais } from '../src/lib/formato'
import { agoraLocal, anterior, fecharAta, lideradosDe, pautaPronta, proximaData, saudeDaSemana } from '../src/lib/gestao'
import { esconder, ligarPrivado } from '../src/lib/privado'
import { recortar } from '../src/lib/recorte'
import { novosDe, olhar, registrarRonda, rondar, SENTINELAS, ultimaRonda } from '../src/lib/sentinelas'
import type { Banco, Membro } from '../src/types'
import { Simulada } from '../servidor/agentes/ia'
import { ligar } from '../servidor/principal'
import { zerar } from './zerar'

let certas = 0
const erros: string[] = []
const certo = (v: unknown, oque: string) => { if (v) certas++; else { erros.push(oque); console.error('✗', oque) } }
const B = bancoInicial(), eu = (id: string): Membro => B.membros.find((m) => m.id === id)!, r = (b: Banco, id: string) => b.reunioes.find((x) => x.id === id)
const [tec, socio, junior] = UAI ? ['u-thiago', 'u-diego', 'u-caio'] : ['u-leo', 'u-helena', 'u-julia']

// ---------- Quem vê ----------
const dePedro = recortar(B, eu('u-pedro')), doTec = recortar(B, eu(tec)), doSocio = recortar(B, eu(socio)), doJunior = recortar(B, eu(junior))
certo(!!r(dePedro, 're-7')?.anotacoes && !!r(doTec, 're-7') && !r(doTec, 're-7')!.anotacoes && !JSON.stringify(doTec).includes('puxando muita coisa'), 'as anotações são só de quem conduz')
certo(!r(doSocio, 're-1') && !r(doJunior, 're-1') && !!r(doTec, 're-1'), 'conversa a dois é só dos dois, nem a diretoria vê')
if (!UAI) certo(!r(dePedro, 're-11') && !!r(doSocio, 're-11'), 'nem o administrador vê o 1 a 1 dos outros')
certo(!doSocio.combinados.some((c) => c.id === 'cb-1') && !doJunior.combinados.some((c) => c.id === 'cb-1') && doTec.combinados.some((c) => c.id === 'cb-1'), 'o que foi combinado a dois também não aparece para os outros')
certo(dePedro.combinados.some((c) => c.id === 'cb-4') && !doJunior.combinados.some((c) => c.id === 'cb-4'), 'combinado da diretoria não chega na equipe')
certo(!!r(doJunior, 're-5') && !r(doJunior, 're-2'), 'a equipe vê a reunião dela, não a da diretoria')
certo(doTec.desenvolvimento.some((p) => p.pessoaId === tec) && !doJunior.desenvolvimento.some((p) => p.pessoaId === tec), 'o plano é da pessoa e de quem lidera')
certo(dePedro.rondas.length > 0 && doTec.rondas.length > 0 && doJunior.rondas.length === 0, 'ronda, que mostra tudo, só para quem pode ver tudo')
const cliente = B.membros.find((m) => m.tipo === 'cliente' && m.status === 'ativo')!, doCliente = recortar(B, cliente)
certo((['reunioes', 'combinados', 'desenvolvimento', 'coberturas', 'iniciativas', 'rondas'] as const).every((t) => doCliente[t].length === 0), 'cliente não recebe nada da gestão')

// ---------- Pauta pronta e saúde ----------
const p1 = pautaPronta(B, r(B, 're-1')!), junto = p1.flatMap((b) => b.fatos.map((f) => f.texto)).join(' | ')
certo(anterior(B, r(B, 're-1')!)?.id === 're-7' && junto.includes('era para') && junto.includes('(feito)'), 'a pauta traz o que ficou combinado na última conversa, com o atraso')
certo(p1.length >= 2 && !junto.includes('puxando'), 'e nunca copia as anotações')
certo(pautaPronta(B, r(B, 're-3')!).length > 0, 'reunião com cliente traz os números dele')
const s = saudeDaSemana(B, 'u-pedro')
certo(s.pessoas.length === lideradosDe(B, 'u-pedro').length && s.alertas.some((a) => a.texto.startsWith('Marque um 1 a 1')) && s.semAta === 1, 'a saúde da semana avisa quem ficou sem conversa e a ata que falta')
certo(!s.alertas.some((a) => a.texto.includes(`1 a 1 com ${eu(tec).nome.split(' ')[0]}`)), 'quem já tem conversa marcada não vira aviso')
certo(proximaData('2020-01-06T10:00', 'quinzenal') > agoraLocal() && proximaData('2020-01-06T10:00', 'semanal').endsWith('T10:00'), 'a próxima cai sempre no futuro, na mesma hora')

// ---------- Ata ----------
{
  const antes = r(B, 're-1')!, visto: Banco = { ...B, reunioes: B.reunioes.map((x) => (x.id === 're-1' ? { ...x, pauta: x.pauta.map((p, i) => ({ ...p, visto: i === 0 })) } : x)) }
  const d = fecharAta(visto, { id: 're-1', fatos: ['Fato'], decisoes: ['  ', 'Decisão'], combinados: [{ texto: 'Fazer X', donoId: tec, prazo: dia(-3) }, { texto: 'Sem dono', donoId: 'ninguem' }], anotacoes: 'só meu' }, eu('u-pedro')), nova = d.reunioes.at(-1)!
  certo(r(d, 're-1')!.situacao === 'feita' && r(d, 're-1')!.decisoes.length === 1 && d.combinados[0].donoId === tec && d.combinados.length === B.combinados.length + 1, 'a ata vira combinado com dono; sem dono não entra')
  certo(nova.situacao === 'marcada' && nova.quando > antes.quando && nova.pauta.length === antes.pauta.length - 1 && !nova.anotacoes, 'a próxima já fica marcada, só com o que faltou conversar')
  certo(fecharAta(d, { id: 're-1', fatos: [], decisoes: [], combinados: [] }, eu('u-pedro')) === d, 'fechar duas vezes não repete')
}

// ---------- Sentinelas ----------
certo(SENTINELAS.every((x) => Array.isArray(olhar(B, x.id))) && olhar(B, 'gestao').length > 1, 'todas as sentinelas olham')
certo(!JSON.stringify(olhar(B, 'gestao')).includes('puxando') && !JSON.stringify(olhar(B, 'gestao')).includes('Terminar a base'), 'a ronda da gestão não conta o assunto de conversa a dois')
{
  const b0 = registrarRonda({ ...B, rondas: [] }, rondar({ ...B, rondas: [] }, 'gestao')), igual_ = rondar(b0, 'gestao')
  certo(b0.rondas[0].novos.length > 0 && igual_.novos.length === 0, 'a segunda ronda igual não traz nada novo')
  const menos: Banco = { ...b0, combinados: b0.combinados.map((c) => (c.id === 'cb-1' ? { ...c, situacao: 'feito' as const } : c)) }, mais: Banco = { ...b0, combinados: [...b0.combinados, { ...b0.combinados[0], id: 'x', situacao: 'aberto', prazo: dia(9) }] }
  certo(!rondar(menos, 'gestao').novos.includes('g-combinados') && rondar(mais, 'gestao').novos.includes('g-combinados'), 'diminuir não avisa, aumentar avisa')
  certo(novosDe([{ chave: 'a', texto: '', detalhe: '', ir: '', tom: 'ambar', n: 1 }]).length === 1, 'sem ronda anterior, tudo é novo')
  let g = B; for (let i = 0; i < 60; i++) g = registrarRonda(g, { ...rondar(g, 'vendas'), id: `r${i}` })
  certo(g.rondas.filter((x) => x.sentinela === 'vendas').length === 40, 'guarda só as últimas rondas')
}

// ---------- Modo privado ----------
{
  ligarPrivado(true)
  const e = esconder(B), t = JSON.stringify({ ...e, equipes: [], artigos: [], modelosagente: [], versoes: [], testes: [], criativos: [], campanhas: [], projetos: [], anuncios: [], conjuntos: [], publicos: [], caixa: [], achados: [], custos: [], execucoes: [], eventos: [], avaliacoes: [], prontas: [], iniciativas: [], config: null, agentes: [] })
  const nomes = B.contas.filter((c) => c.tipo !== 'principal').map((c) => c.nome.replace(/ \(exemplo\)$/, '')).filter((n) => n.length > 3), sobrou = nomes.filter((n) => t.includes(n))
  certo(sobrou.length === 0, `nome de cliente que escapou no modo privado: ${sobrou.join(', ')} ${sobrou.map((n) => t.slice(Math.max(0, t.indexOf(n) - 80), t.indexOf(n) + 40)).join(' ## ')}`)
  certo(reais(1234) === 'R$ ••••' && !B.falas.some((f) => f.texto.length > 12 && t.includes(f.texto)), 'valores e textos de conversa somem')
  certo(!t.includes('puxando') && !t.includes('@'), `anotações e e-mails também ${t.includes('@') ? t.slice(t.indexOf('@') - 160, t.indexOf('@') + 40) : ''}`)
  ligarPrivado(false)
  certo(reais(1234).includes('1.234') && esconder(B) === e, 'desligou, volta; e a mesma tela não refaz a conta')
}

// ---------- No servidor ----------
const pasta = mkdtempSync(join(tmpdir(), 'crm-ge-')), PORTA = UAI ? 4922 : 4921, ia = new Simulada()
if (process.env.BANCO_TESTE) await zerar(process.env.BANCO_TESTE)
const x = await ligar({ porta: PORTA, endereco: '127.0.0.1', pasta, telas: pasta, local: true, intervalo: 1000, banco: process.env.BANCO_TESTE, ia, semRotina: true, rotinas: 'chave-das-rotinas' })
await x.estado.trocarTudo({ ...B, config: { ...B.config, politicas: { ...B.config.politicas, doisFatores: false } } })
await x.agentes.marcar()
type R = Record<string, unknown> & { status: number }
const pedir = async (c: string, corpo?: object, cookie = '', cab: Record<string, string> = {}): Promise<R> => { const q = await fetch(`http://localhost:${PORTA}${c}`, { method: corpo ? 'POST' : 'GET', headers: { 'X-CRM': '1', 'Content-Type': 'application/json', Cookie: cookie, ...cab }, body: corpo && JSON.stringify(corpo) }); return { ...(await q.json() as object), status: q.status, cookie: q.headers.get('set-cookie')?.split(';')[0] } }
const entrar = async (id: string) => (await pedir('/api/entrar-exemplo', { id })).cookie as string
const pedro = await entrar('u-pedro'), leo = await entrar(tec), julia = await entrar(junior), nomeTec = eu(tec).nome
const texto = `${nomeTec.split(' ')[0]} vai subir a base até sexta\nficou decidido testar com dois clientes`
ia.proximos(JSON.stringify({ fatos: [], decisoes: ['Testar com dois clientes'], combinados: [{ texto: 'Subir a base', quem: nomeTec, quando: dia(-5) }, { texto: 'Ver com alguém', quem: 'Fulano de Tal', quando: '1999-01-01' }] }))
const o = await pedir('/api/reunioes/re-1/organizar', { anotacoes: texto }, pedro), c = o.combinados as { donoId: string; prazo: string }[]
certo(o.status === 200 && c[0].donoId === tec && c[0].prazo === dia(-5) && c[1].donoId === '' && c[1].prazo === '', 'a IA organiza, e nome ou data que não existe volta em branco')
certo(ia.pedidos.at(-1)!.variavel.includes(nomeTec) && !ia.pedidos.at(-1)!.fixo.includes(nomeTec), 'os nomes não vão para a parte guardada em cache')
certo((await pedir('/api/reunioes/re-1/organizar', { anotacoes: texto }, leo)).status === 403 && x.agentes.situacao().gasto.gestao > 0, 'só quem conduz organiza, e o gasto entra na conta')
const estado = async (k: string) => (await pedir('/api/estado', undefined, k)) as unknown as { tudo: Banco; versao: number }
const v = await estado(pedro), fechou = await pedir('/api/operar', { id: 'ata-00001', desde: v.versao, nome: 'fecharAta', dados: { id: 're-1', fatos: [], decisoes: ['Testar com dois clientes'], combinados: [{ texto: 'Subir a base', donoId: tec, prazo: dia(-5) }] }, acao: 'Ata fechada', detalhe: 'Conversa a dois' }, pedro)
certo(fechou.status === 200 && (await estado(leo)).tudo.combinados.some((y) => y.texto === 'Subir a base' && y.donoId === tec) && !(await estado(julia)).tudo.combinados.some((y) => y.texto === 'Subir a base'), 'fechou a ata: o combinado chega para quem vai fazer, e só para quem estava na conversa')
certo((await pedir('/api/operar', { id: 'ata-00002', desde: 0, nome: 'fecharAta', dados: { id: 're-2', fatos: ['x'], decisoes: [], combinados: [] }, acao: 'x', detalhe: 'x' }, leo)).status === 403, 'quem não conduz não fecha a ata')
{
  const e = await estado(leo), re = r(x.estado.banco, 're-2')!
  certo((await pedir('/api/alterar', { id: 'forja-00001', desde: e.versao, acao: 'x', detalhe: 'x', mudancas: [{ t: 'reunioes', id: 're-2', campos: { titulo: 'Mudei' }, antes: { titulo: re.titulo } }] }, leo)).status === 403, 'nem muda a reunião que ela nem recebeu')
  certo((await pedir('/api/alterar', { id: 'forja-00002', desde: e.versao, acao: 'x', detalhe: 'x', mudancas: [{ t: 'rondas', id: 'x', novo: { id: 'x' } }] }, pedro)).status === 400, 'ronda só o sistema escreve')
}
// A IA só é chamada quando há coisa nova, e texto com número inventado é jogado fora
await x.estado.gravar((b) => ({ banco: { ...b, rondas: [] }, resposta: null }))
const antesIA = ia.pedidos.length
ia.proximos('{"resumo":"Há combinados fora do prazo.","pontos":[{"fato":"Combinado atrasado","passo":"Fale com quem ficou de fazer."}]}')
const r1 = await x.vigia.ronda('gestao'), r2 = await x.vigia.ronda('gestao')
certo(r1.resumo === 'Há combinados fora do prazo.' && r1.custo > 0 && ia.pedidos.length === antesIA + 1 && r2.novos.length === 0 && r2.custo === 0, 'a segunda ronda, igual, não gasta nada')
await x.estado.gravar((b) => ({ banco: { ...b, rondas: b.rondas.filter((y) => y.sentinela !== 'atendimento') }, resposta: null }))
ia.proximos('{"resumo":"O prejuízo é de R$ 9.999,00.","pontos":[]}')
const r3 = await x.vigia.ronda('atendimento')
certo(r3.pontos.length === 0 || (!r3.resumo && r3.custo > 0), 'aviso com valor inventado não aparece')
const n = ia.pedidos.length
ia.proximos(...Array.from({ length: SENTINELAS.length }, () => '{"resumo":"Há pontos novos.","pontos":[]}'))
await x.vigia.naHora()
certo(SENTINELAS.every((y) => !!ultimaRonda(x.estado.banco, y.id)) && ia.pedidos.length >= n, 'na hora certa, todas passam')
const quantas = x.estado.banco.rondas.length
await x.vigia.naHora()
certo(x.estado.banco.rondas.length === quantas, 'e não passam de novo antes do tempo')
certo((await pedir('/api/sentinelas/vendas/rodar', {}, julia)).status === 403 && (await pedir('/api/sentinelas/vendas/rodar', {}, pedro)).status === 200, 'só quem cuida das sentinelas manda passar agora')
certo((await pedir('/api/rotinas', {})).status === 401 && (await pedir('/api/rotinas', {}, '', { Authorization: 'Bearer chave-das-rotinas' })).status === 200, 'o agendador do Google entra com a chave dele')
await x.fechar()
rmSync(pasta, { recursive: true, force: true })
console.log(erros.length ? `${erros.length} erros na gestão (${certas} certas).` : `${certas} conferências da gestão no CRM da ${UAI ? 'uAIInvest' : 'LN'}, todas certas.`)
process.exit(erros.length ? 1 : 0)
