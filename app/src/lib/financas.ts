// =====================================================================
// Agente Financeiro, em modo de exemplo. Feito do mesmo jeito do agente da
// uAIInvest: a IA só entende a frase, quem soma é o código, e nenhum valor
// sai na resposta sem ter vindo de um lançamento. Aqui um leitor simples faz
// o papel da IA. Com o servidor ligado, quem entende a frase é a IA (servidor/agentes).
// =====================================================================
import { novoId } from './datas'
import { limpar } from './texto'

export interface Lancamento { id: string; tipo: 'gasto' | 'entrada'; centavos: number; categoria: string; forma: string; data: string }
type Falta = { tipo: Lancamento['tipo']; centavos?: number; categoria: string; forma?: string; data?: string; repetido?: boolean }
export interface Caixa { itens: Lancamento[]; falta?: Falta }
export interface RespostaFinancas { texto: string; porque: string; recusou?: boolean; caixa: Caixa }

const CATEGORIAS: [string, RegExp][] = [
  ['Mercado', /mercado|feira|padaria|acougue/], ['Alimentação', /almoco|jantar|lanche|restaurante|ifood|cafe\b/], ['Transporte', /uber|gasolina|combustivel|onibus|estacionamento|pedagio|frete/],
  ['Aluguel', /aluguel|condominio/], ['Contas', /\b(luz|agua|energia|internet|telefone|celular)\b/], ['Fornecedores', /fornecedor|estoque|mercadoria|material/], ['Equipe', /salario|funcionari|diarista|freela/],
  ['Impostos', /imposto|\bdas\b|\biss\b|simples nacional/], ['Anúncios', /anuncio|trafego|marketing/], ['Vendas', /venda|vendi|cliente|servico|consultoria|mensalidade/],
]
const FORMAS: [string, RegExp][] = [['Pix', /\bpix\b/], ['Débito', /debito/], ['Crédito', /credito|cartao/], ['Dinheiro', /dinheiro|especie/], ['Boleto', /boleto/]]
const GASTO = /(gast|pagu|pago\b|compr|saiu|saida)/
const ENTRADA = /(recebi|entrou|entrada|caiu|vendi|ganhei|depositaram)/
const OPINIAO = /(\bdevo\b|deveria|vale a pena|voce acha|vc acha|melhor (quitar|pagar|guardar|investir)|onde (eu )?(devo )?(invisto|invest|aplic|coloc)|me recomenda|compensa)/
const RESUMO = /(extrato|resumo|saldo|balanco|fechamento|quanto (eu )?(ja )?(gast|receb|entrou|sobrou|tenho|falta))/

export const emReais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const curta = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7)
const antes = (hoje: string, n: number) => { const d = new Date(hoje + 'T12:00:00'); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

// "1.200,50", "45", "R$ 30", "5 mil". Data, hora e parcela não são valor
export function lerValor(texto: string): number | null {
  const t = limpar(texto).replace(/\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, ' ').replace(/\bdia \d{1,2}\b/g, ' ').replace(/\b\d{1,2}\s?x\b/g, ' ').replace(/\b\d{1,2}(h|:)\d{0,2}\b/g, ' ')
  const mil = t.match(/(\d+(?:,\d+)?)\s*mil\b/)
  if (mil) return Math.round(Number(mil[1].replace(',', '.')) * 100000)
  const n = t.match(/\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?/)?.[0]
  if (!n) return null
  const v = Math.round(Number(/^\d{1,3}(\.\d{3})+/.test(n) ? n.replace(/\./g, '').replace(',', '.') : n.replace(',', '.')) * 100)
  return v > 0 ? v : null
}

export function lerData(texto: string, hoje: string): string | undefined {
  const t = limpar(texto)
  if (/anteontem/.test(t)) return antes(hoje, 2)
  if (/\bontem\b/.test(t)) return antes(hoje, 1)
  if (/\b(hoje|agora)\b/.test(t)) return hoje
  const m = t.match(/\b(\d{1,2})\/(\d{1,2})\b/) ?? t.match(/\bdia (\d{1,2})\b/)
  if (!m) return undefined
  let ano = Number(hoje.slice(0, 4)), mes = m[2] ? Number(m[2]) : Number(hoje.slice(5, 7))
  const dia = Number(m[1])
  const monta = () => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
  if (monta() > hoje) { if (m[2]) ano-- ; else if (--mes === 0) { mes = 12; ano-- } } // gasto não acontece no futuro
  const d = new Date(monta() + 'T12:00:00')
  return d.getDate() === dia && d.getMonth() + 1 === mes ? monta() : undefined
}

const qual = (lista: [string, RegExp][], t: string) => lista.find(([, r]) => r.test(t))?.[0]
export function somar(itens: Lancamento[], mes: string) {
  const l = itens.filter((i) => i.data.startsWith(mes))
  const t = (tipo: Lancamento['tipo']) => l.filter((i) => i.tipo === tipo).reduce((s, i) => s + i.centavos, 0)
  const grupos = new Map<string, number>()
  for (const i of l) if (i.tipo === 'gasto') grupos.set(i.categoria, (grupos.get(i.categoria) ?? 0) + i.centavos)
  return { quantos: l.length, entradas: t('entrada'), gastos: t('gasto'), saldo: t('entrada') - t('gasto'), categorias: [...grupos].sort((a, b) => b[1] - a[1]) }
}

export function conversarFinancas(caixa: Caixa, texto: string, hoje: string): RespostaFinancas | null {
  const t = limpar(texto), mes = hoje.slice(0, 7)
  const so = (x: string, porque: string, c: Caixa = caixa): RespostaFinancas => ({ texto: x, porque, caixa: c })
  const anotar = (f: Falta): RespostaFinancas => {
    const pede = (x: string, porque = 'Falta informação: pergunta, nunca presume') => so(x, porque, { ...caixa, falta: f })
    const oque = f.tipo === 'gasto' ? 'gasto' : 'entrada'
    if (!f.centavos) return pede(`Quanto foi ${f.tipo === 'gasto' ? 'esse gasto' : 'essa entrada'} em ${f.categoria}?`)
    const falta = [!f.data && 'Foi hoje, ontem ou em que dia?', !f.forma && 'Qual a forma: Pix, débito, crédito, dinheiro ou boleto?'].filter(Boolean)
    if (falta.length) return pede(`${emReais(f.centavos)} em ${f.categoria}. ${falta.join(' ')}`)
    if (!f.repetido && caixa.itens.some((i) => i.tipo === f.tipo && i.centavos === f.centavos && i.categoria === f.categoria && i.data === f.data)) return pede(`Já anotei ${f.tipo === 'gasto' ? 'um gasto' : 'uma entrada'} de ${emReais(f.centavos)} em ${f.categoria} em ${curta(f.data!)}. É outro ou é o mesmo?`, 'Confere para não contar duas vezes')
    const itens = [...caixa.itens, { id: novoId('lc'), tipo: f.tipo, centavos: f.centavos, categoria: f.categoria, forma: f.forma!, data: f.data! }]
    const s = somar(itens, f.data!.slice(0, 7))
    return so(`Anotado: ${oque} de ${emReais(f.centavos)} em ${f.categoria}, ${f.forma}, ${curta(f.data!)}. ${f.tipo === 'gasto' ? 'Gastos' : 'Entradas'} do mês: ${emReais(f.tipo === 'gasto' ? s.gastos : s.entradas)}.`, 'Lançou, e o sistema somou', { itens })
  }

  if (OPINIAO.test(t)) return { ...so('Não opino sobre o que fazer com o dinheiro: quem decide é você. Posso mostrar os números do mês para ajudar.', 'Nunca recomenda investimento nem corte'), recusou: true }
  const f = caixa.falta
  if (f) {
    if (f.repetido === undefined && f.centavos && f.data && f.forma) { // perguntou se era o mesmo
      if (/(mesmo|repetid|nao e outro)/.test(t)) return so('Certo, não anotei de novo.', 'Era o mesmo lançamento', { itens: caixa.itens })
      if (/(outro|diferente|sim|pode)/.test(t)) return anotar({ ...f, repetido: true })
    }
    const mais: Falta = { ...f, centavos: f.centavos ?? lerValor(texto) ?? undefined, data: f.data ?? lerData(texto, hoje), forma: f.forma ?? qual(FORMAS, t) }
    if (JSON.stringify(mais) !== JSON.stringify(f)) return anotar(mais)
  }
  const ultimo = caixa.itens[caixa.itens.length - 1]
  if (/(apag|remov|exclu|cancel|tira)\w*/.test(t) && /(ultim|lancament|ess[ea]|gasto|entrada)/.test(t)) return ultimo ? so(`Apaguei: ${emReais(ultimo.centavos)} em ${ultimo.categoria}, ${curta(ultimo.data)}.`, 'Apagou o último lançamento', { itens: caixa.itens.slice(0, -1) }) : so('Ainda não há lançamento para apagar.', 'Caixa vazio')
  if (/(nao foi|corrig|errei|na verdade|o certo)/.test(t) && ultimo) {
    const numeros = texto.match(/\d+(?:\.\d{3})*(?:,\d{1,2})?/g), novo = numeros && lerValor(numeros[numeros.length - 1])
    if (novo) return so(`Corrigido: ${ultimo.categoria} passou de ${emReais(ultimo.centavos)} para ${emReais(novo)}.`, 'Corrigiu o lançamento, sem criar outro', { itens: [...caixa.itens.slice(0, -1), { ...ultimo, centavos: novo }] })
  }
  const valor = lerValor(texto), entrou = ENTRADA.test(t), saiu = GASTO.test(t)
  if (RESUMO.test(t) && !valor) {
    const s = somar(caixa.itens, mes), cat = qual(CATEGORIAS, t)
    if (!s.quantos) return so('Ainda não há lançamentos neste mês. Me conte um gasto ou uma entrada e eu anoto.', 'Caixa vazio')
    if (cat && cat !== 'Vendas') return so(`${cat} neste mês: ${emReais(s.categorias.find(([c]) => c === cat)?.[1] ?? 0)}.`, 'O sistema somou a categoria')
    return so([`Entradas do mês: ${emReais(s.entradas)}`, `Gastos do mês: ${emReais(s.gastos)}`, `Saldo dos lançamentos: ${emReais(s.saldo)}`, ...(s.categorias.length ? ['', ...s.categorias.map(([c, v]) => `${c}: ${emReais(v)}`)] : [])].join('\n'), 'O sistema somou os lançamentos')
  }
  if ((entrou || saiu) && (valor || qual(CATEGORIAS, t))) return anotar({ tipo: entrou && !saiu ? 'entrada' : 'gasto', centavos: valor ?? undefined, categoria: qual(CATEGORIAS, t) ?? (entrou ? 'Outras entradas' : 'Outros gastos'), forma: qual(FORMAS, t), data: lerData(texto, hoje) })
  return null
}
