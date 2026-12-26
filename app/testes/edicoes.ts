// Os dois CRMs saem do mesmo código. Este teste roda uma vez para cada um: confere se os dados de exemplo
// batem entre si, se nenhum cliente recebe o que é de outro, se o que foi escondido sumiu mesmo e se a conta do
// resultado inclui o que os agentes da própria empresa gastam. Rodar: npm test.
import { EDICAO, escondida, TABELAS_OCULTAS, UAI } from '../src/data/edicao'
import { EMPRESA_PRINCIPAL, NOME_EMPRESA, PLANOS } from '../src/data/base'
import { bancoInicial } from '../src/data/seed'
import { APPS, CAMPOS, GRUPOS_TABELAS, TABELAS } from '../src/lib/acessos'
import { faltaFaturar, gerarFaturas, totalItens, usoProprio } from '../src/lib/cobranca'
import { dia, mes } from '../src/lib/datas'
import { receitaConta } from '../src/lib/formato'
import { indicadores } from '../src/lib/indicadores'
import { TABELAS_META, tabelaMeta } from '../src/lib/metadados'
import { aprovarSugestao, EFEITOS_SUGESTAO } from '../src/lib/operacao'
import * as R from '../src/lib/regras'
import { contasDoMes } from '../src/lib/resumos'
import { aceitarProposta, EFEITOS_ACEITE } from '../src/lib/vendas'
import { PUBLICAS, SO_DA_LN, visivelPara } from '../src/lib/visivel'
import type { Banco, Membro } from '../src/types'

const B = bancoInicial()
let feitos = 0
const falhas: string[] = []
const certo = (ok: boolean, texto: string) => { feitos++; if (!ok) falhas.push(texto) }
type Linha = { id: string } & Record<string, unknown>
const listas = (Object.keys(B) as (keyof Banco)[]).filter((k) => Array.isArray(B[k]))
const linhas = (k: keyof Banco, b: Banco = B) => b[k] as unknown as Linha[]
const contas = B.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)

// ---------- 1. Tudo que aponta para outro registro encontra o registro ----------
{
  const ids = (k: keyof Banco) => new Set(linhas(k).map((l) => l.id))
  const alvo: Record<string, Set<string>> = {
    contaId: ids('contas'), agenteId: ids('agentes'), modeloId: ids('modelosagente'), planoId: new Set(PLANOS.map((p) => p.id)), contratoId: ids('contratos'), chamadoId: ids('chamados'), problemaId: ids('problemas'),
    conversaId: ids('conversas'), oportunidadeId: ids('oportunidades'), campanhaId: ids('campanhas'), projetoId: ids('projetos'), conjuntoId: ids('conjuntos'), anuncioId: ids('anuncios'), criativoId: ids('criativos'), publicoId: ids('publicos'),
    equipeId: ids('equipes'), donoId: ids('membros'), responsavelId: ids('membros'), solicitanteId: ids('membros'), membroId: ids('membros'), assumidaPor: ids('membros'), autorId: ids('membros'), criadoPorId: ids('membros'), exibicaoId: ids('exibicoes'),
  }
  for (const k of listas) {
    certo(new Set(linhas(k).map((l) => l.id)).size === linhas(k).length, `${k}: há registro com o mesmo código`)
    for (const l of linhas(k)) for (const [campo, existe] of Object.entries(alvo)) {
      const v = l[campo]
      if (typeof v === 'string' && v !== '') certo(existe.has(v), `${k} ${l.id}: ${campo} aponta para “${v}”, que não existe`)
    }
  }
  for (const m of B.membros) certo(m.equipes.every((e) => alvo.equipeId.has(e)), `${m.id}: equipe que não existe`)
  for (const p of B.propostas) certo(p.itens.every((i) => alvo.planoId.has(i.planoId)), `${p.numero}: plano que não existe`)
  for (const p of B.paineis) certo(p.componentes.every((c) => !c.exibicaoId || alvo.exibicaoId.has(c.exibicaoId)), `${p.nome}: bloco sem exibição`)
  for (const x of B.exibicoes) {
    const t = tabelaMeta(x.tabela)
    certo(!!t && x.colunas.every((c) => t.campos.some((f) => f.id === c)), `${x.nome}: coluna ou tabela que não existe`)
  }
  certo(new Set(B.membros.map((m) => m.email)).size === B.membros.length, 'há dois cadastros com o mesmo e-mail')
  certo(B.membros.every((m) => m.email.endsWith('.exemplo') || m.email.endsWith('exemplo.com')), 'só pode haver e-mail de exemplo nos dados')
}

// ---------- 2. Cada cliente recebe só o que é dele ----------
for (const conta of contas) {
  const u: Membro | undefined = B.membros.find((m) => m.contaId === conta.id)
  if (!u) continue
  const v = visivelPara(B, u)
  for (const k of listas) {
    if (k in SO_DA_LN) { certo(linhas(k, v).length === 0, `${conta.id} recebe ${k}`); continue }
    if (PUBLICAS.includes(k)) continue
    certo(linhas(k, v).every((l) => (k === 'contas' ? l.id : k === 'mensagens' ? B.chamados.find((c) => c.id === l.chamadoId)?.contaId : l.contaId) === conta.id), `${conta.id} recebe linha de outra conta em ${k}`)
  }
  const tudo = JSON.stringify(v)
  for (const o of contas) if (o.id !== conta.id) certo(!tudo.includes(o.nome.replace(' (exemplo)', '')), `o nome de ${o.nome} aparece no que ${conta.id} recebe`)
  certo(!B.agentes.some((a) => tudo.includes(a.chave)), `${conta.id} recebe chave de agente`)
}

// ---------- 3. O que a edição não usa sumiu de todo lugar ----------
{
  const areas = APPS.flatMap((a) => a.areas.map((x) => ({ app: a.id, ...x })))
  certo(areas.every((x) => TABELAS.some((t) => t.id === x.tabela)), 'há área que depende de uma tabela fora do Painel de Acessos')
  certo(GRUPOS_TABELAS.flatMap((g) => g.tabelas).sort().join() === TABELAS.map((t) => t.id).sort().join(), 'os grupos do Painel de Acessos não batem com as tabelas')
  certo(CAMPOS.every((c) => TABELAS.some((t) => t.id === c.tabela)), 'há campo sensível de uma tabela que não existe')
  certo(TABELAS_META.every((t) => TABELAS.some((x) => x.id === t.acesso)), 'há tabela em Desenvolvimento sem controle no Painel de Acessos')
  for (const e of B.equipes) certo(Object.keys(e.acessos.tabelas).every((t) => TABELAS.some((x) => x.id === t)), `${e.nome}: acesso a uma tabela que não existe`)
  for (const t of TABELAS_OCULTAS) certo(!areas.some((x) => x.tabela === t) && !TABELAS_META.some((x) => x.acesso === t), `${t} devia ter sumido`)
  // Cada pessoa da equipe tem para onde ir
  for (const m of B.membros.filter((x) => x.tipo === 'interno' && x.status === 'ativo')) {
    const e = R.efetivoDe(B, m)
    certo(m.admin || e.apps.every((id) => APPS.find((a) => a.id === id)!.areas.some((ar) => (e.tabelas[ar.tabela]?.ler ?? 0) > 0)), `${m.nome}: aplicativo liberado sem nenhuma área`)
  }
  certo(indicadores(B).every((g) => g.itens.length > 0), 'grupo de indicadores vazio')
}

// ---------- 4. As contas do mês ----------
{
  const c = contasDoMes(B), casa = usoProprio(B), perto = (a: number, b: number) => Math.abs(a - b) < 0.01
  certo(casa.total > 0 && B.agentes.some((a) => a.contaId === EMPRESA_PRINCIPAL), 'a empresa devia ter os próprios agentes trabalhando')
  certo(perto(c.ia, B.consumo.reduce((s, x) => s + x.custoIA, 0)) && perto(c.whats, B.consumo.reduce((s, x) => s + x.custoWhats, 0)), 'o resultado deixou consumo de fora')
  certo(perto(c.receita, contas.reduce((s, x) => s + receitaConta(B, x.id), 0)) && perto(c.resultado, c.receita - c.ia - c.whats - c.impostos - c.fixos - c.anuncios), 'a conta do resultado não fecha')
  certo(B.faturas.every((f) => perto(f.valor, totalItens(f.itens))), 'o total de alguma fatura não bate com os itens')
  certo(!B.faturas.some((f) => f.contaId === EMPRESA_PRINCIPAL), 'a empresa cobrou dela mesma')
  const g = gerarFaturas({ ...B, faturas: [] }, mes(0), dia(-10))
  certo(faltaFaturar(g, mes(0)).length === 0 && new Set(g.faturas.map((f) => f.contaId)).size === g.faturas.length, 'gerar as faturas do mês deixou alguém de fora ou repetiu')
}

// ---------- 5. Da proposta à assinatura ----------
{
  const p = B.propostas.find((x) => x.status === 'enviada')!, quem = B.membros.find((m) => m.id === p.donoId)!
  const d = aceitarProposta(B, p, quem.nome), nao = R.conferir(B, d, quem, EFEITOS_ACEITE)
  certo(nao === null, `aceitar a proposta foi barrado: ${nao}`)
  certo(d.oportunidades.find((o) => o.id === p.oportunidadeId)?.etapa === 'ganha' && d.contratos.length > B.contratos.length, 'a proposta aceita não virou contrato')
  if (UAI) certo(d.agentes.length === B.agentes.length && d.implantacoes.length === 0, 'assinar o Copiloto não pode criar um agente novo')
}

// ---------- 6. Só na uAIInvest ----------
if (UAI) {
  certo(NOME_EMPRESA === 'uAIInvest' && B.agentes.length === 3 && B.agentes.every((a) => a.contaId === EMPRESA_PRINCIPAL && a.externo), 'os três agentes são dela e rodam no código dela')
  certo(!B.modelosagente.length && !B.implantacoes.length && !B.agendas.length, 'sobrou dado do que ela não usa')
  const n1 = B.membros.find((m) => m.id === 'u-bianca')!, cv = B.conversas.find((c) => c.situacao === 'esperando')!
  certo(R.conferir(B, { ...B, conversas: B.conversas.map((c) => (c.id === cv.id ? { ...c, situacao: 'pessoa' as const, assumidaPor: n1.id } : c)) }, n1) === null, 'o Atendimento dela precisa conseguir assumir uma conversa')
  // Sugestão do auditor para agente que roda no código dela vira ocorrência para o Técnico de IA
  const av = B.avaliacoes.find((a) => a.sugestao)!, tec = B.membros.find((m) => m.id === 'u-thiago')!, d = aprovarSugestao(B, av, 'Funciona no navegador do tablet.', tec.nome, tec.id)
  certo(!!av && d.chamados.length === B.chamados.length + 1 && d.chamados[0].equipeId === 'eq-ia' && R.conferir(B, d, tec, EFEITOS_SUGESTAO) === null, `aprovar a sugestão devia abrir ocorrência: ${R.conferir(B, d, tec, EFEITOS_SUGESTAO)}`)
  const texto = JSON.stringify(B)
  certo(!/recomendo (comprar|vender)|garantid|lucro certo|ganho certo/i.test(texto.replace(/Não recomend\w+ (compra|comprar)/gi, '')), 'há promessa ou recomendação de investimento nos textos')
} else {
  certo(!escondida('modelos') && B.contas.some((c) => c.outroCrm), 'a ficha da uAIInvest devia abrir o CRM dela')
}

if (falhas.length) { console.error(`CRM da ${EDICAO}: ${falhas.length} de ${feitos} conferências falharam:\n- ${falhas.slice(0, 40).join('\n- ')}`); process.exit(1) }
console.log(`${feitos} conferências dos dados e das contas do CRM da ${NOME_EMPRESA}, todas certas.`)
