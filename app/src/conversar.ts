// A página em que o cliente do cliente conversa com o agente: /conversar/<código>. Sem cadastro e leve, para abrir rápido no celular.
// Também aparece dentro do site da empresa, pelo botão de public/balao.js.
import './conversar.css'

interface Fala { id: string; de: 'cliente' | 'agente' | 'pessoa'; autor?: string; texto: string; quando: string }
interface Estado { situacao: 'agente' | 'esperando' | 'pessoa' | 'encerrada'; pensando: boolean; falas: Fala[] }
interface Quem { empresa: string; agente: string; apresentacao: string }

const codigo = decodeURIComponent(window.location.pathname.split('/').filter(Boolean)[1] ?? ''), dentro = window.parent !== window
const raiz = document.getElementById('conversa')!, GUARDA = `conversa-${codigo}`
// O navegador pode não deixar guardar (janela anônima, site de fora): a conversa funciona igual, só não volta depois
const ler = () => { try { return localStorage.getItem(GUARDA) ?? '' } catch { return '' } }
const guardar = (v: string) => { try { if (v) localStorage.setItem(GUARDA, v); else localStorage.removeItem(GUARDA) } catch { /* segue sem guardar */ } }

class Falhou extends Error { status: number; constructor(status: number, m: string) { super(m); this.status = status } }
async function pedir<T>(rota: string, corpo: object): Promise<T> {
  let r: Response
  try { r = await fetch(`/api/visita/${rota}`, { method: 'POST', headers: { 'X-CRM': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }) } catch { throw new Falhou(0, 'Sem internet. Tente de novo.') }
  const j = await r.json().catch(() => null) as { motivo?: string } | null
  if (r.ok && j) return j as T
  throw new Falhou(r.status, j?.motivo ?? 'Não deu certo. Tente de novo.')
}

/** Cria um elemento. Todo texto entra como texto, nunca como HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...filhos: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...filhos.filter((f): f is Node | string => f !== null))
  return e
}
/** Endereços e telefones viram link; o resto continua texto. */
function comLinks(t: string): (Node | string)[] {
  return t.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g).map((p) => (p.startsWith('https://') ? el('a', { href: p, target: '_blank', rel: 'noopener noreferrer', textContent: p }) : p))
}

let chave = ler(), estado: Estado | null = null, quem: Quem, enviando = '', erro = '', ultimaVez = Date.now()
let relogio: ReturnType<typeof setTimeout> | undefined

function topo() {
  return el('header', {}, el('div', { className: 'marca', textContent: quem.empresa.slice(0, 1).toUpperCase(), ariaHidden: 'true' }), el('div', {}, el('h1', { textContent: quem.empresa }), el('p', { textContent: situacao() })))
}
const situacao = () => (!estado ? 'Assistente virtual' : { agente: 'Assistente virtual', esperando: 'Chamando uma pessoa da equipe', pessoa: 'Falando com a equipe', encerrada: 'Conversa encerrada' }[estado.situacao])

function comecar() {
  const nome = el('input', { name: 'nome', autocomplete: 'name', maxLength: 60, required: true }), fone = el('input', { name: 'telefone', type: 'tel', autocomplete: 'tel', maxLength: 25 })
  const texto = el('textarea', { name: 'texto', rows: 3, maxLength: 2000, required: true }), aceite = el('input', { type: 'checkbox' }), botao = el('button', { textContent: 'Começar a conversa' }), aviso = el('p', { className: 'erro' })
  aviso.setAttribute('role', 'alert')
  const f = el('form', { className: 'comeco' }, el('p', { className: 'apresentacao', textContent: quem.apresentacao }),
    el('label', {}, 'Seu nome', nome), el('label', {}, el('span', {}, 'Telefone ', el('small', { textContent: 'se quiser que a equipe retorne' })), fone), el('label', {}, 'Como podemos ajudar?', texto),
    el('label', { className: 'aceite' }, aceite, el('span', { textContent: `Aceito receber mensagens de ${quem.empresa} no telefone acima.` })), aviso, botao,
    el('p', { className: 'mini', textContent: `As mensagens ficam guardadas para ${quem.empresa} poder atender. Não escreva senhas nem dados de cartão.` }))
  f.onsubmit = async (e) => {
    e.preventDefault()
    botao.disabled = true; botao.textContent = 'Um instante…'; aviso.textContent = ''
    try {
      const r = await pedir<Estado & { chave: string }>('enviar', { codigo, nome: nome.value, telefone: fone.value, autorizou: aceite.checked && !!fone.value.trim(), texto: texto.value })
      chave = r.chave; guardar(chave); estado = r; ultimaVez = Date.now(); desenhar(); bater()
    } catch (x) { aviso.textContent = (x as Error).message; botao.disabled = false; botao.textContent = 'Começar a conversa' }
  }
  return f
}

function balao(f: Pick<Fala, 'de' | 'autor' | 'texto'>) {
  return el('div', { className: `balao ${f.de}` }, f.de === 'pessoa' ? el('strong', { textContent: f.autor ?? 'Equipe' }) : null, el('p', {}, ...comLinks(f.texto)))
}

let lista: HTMLElement, campo: HTMLTextAreaElement
function janela() {
  lista = el('div', { className: 'falas' })
  lista.setAttribute('aria-live', 'polite')
  campo = el('textarea', { rows: 1, maxLength: 2000, placeholder: 'Escreva uma mensagem', ariaLabel: 'Mensagem' })
  campo.oninput = () => { campo.style.height = 'auto'; campo.style.height = `${Math.min(campo.scrollHeight, 130)}px` }
  campo.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void enviar() } }
  const f = el('form', { className: 'escrever' }, campo, el('button', { textContent: 'Enviar' }))
  f.onsubmit = (e) => { e.preventDefault(); void enviar() }
  return [lista, f]
}
function atualizar() {
  if (!lista?.isConnected || !estado) return
  const chegou = enviando && estado.falas.some((x) => x.de === 'cliente' && x.texto === enviando && Date.now() - +new Date(x.quando) < 120_000)
  lista.replaceChildren(...estado.falas.map(balao), ...(enviando && !chegou ? [balao({ de: 'cliente', texto: enviando })] : []),
    ...((enviando && estado.situacao === 'agente') || estado.pensando ? [el('div', { className: 'balao agente digitando', ariaLabel: 'Respondendo' }, el('i'), el('i'), el('i'))] : []),
    ...(erro ? [el('p', { className: 'erro', textContent: erro })] : []))
  lista.scrollTop = lista.scrollHeight
  const p = raiz.querySelector('header p')
  if (p) p.textContent = situacao()
}
async function enviar() {
  const texto = campo.value.trim()
  if (!texto || enviando) return
  enviando = texto; erro = ''; campo.value = ''; campo.style.height = 'auto'; ultimaVez = Date.now()
  atualizar()
  try { estado = await pedir<Estado>('enviar', { codigo, chave, texto }) } catch (x) {
    if ((x as Falhou).status === 410) return recomecar()
    erro = (x as Error).message; campo.value = texto
  }
  enviando = ''
  atualizar(); bater(); campo.focus()
}
function recomecar() { chave = ''; estado = null; enviando = ''; guardar(''); clearTimeout(relogio); desenhar() }

/** Pergunta se chegou resposta. Depressa enquanto a conversa está viva, devagar depois, e para quando ninguém está olhando. */
function bater() {
  clearTimeout(relogio)
  if (!chave) return
  const parado = Date.now() - ultimaVez
  if (parado > 40 * 60_000) return
  relogio = setTimeout(async () => {
    if (!document.hidden && !enviando) {
      try { const antes = estado?.falas.length; estado = await pedir<Estado>('falas', { chave }); if (estado.falas.length !== antes) ultimaVez = Date.now(); erro = ''; atualizar() } catch (x) { if ((x as Falhou).status === 410) return recomecar() }
    }
    bater()
  }, parado < 5 * 60_000 ? 4000 : 20_000)
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { ultimaVez = Math.max(ultimaVez, Date.now() - 5 * 60_000); bater() } })

function desenhar() {
  document.title = `${quem.empresa}: conversa`
  document.body.classList.toggle('dentro', dentro)
  if (estado) { raiz.replaceChildren(topo(), ...janela()); atualizar(); if (!dentro) campo.focus() } else raiz.replaceChildren(topo(), comecar())
}

async function abrir() {
  try {
    quem = await pedir<Quem>('abrir', { codigo })
    if (chave) try { estado = await pedir<Estado>('falas', { chave }) } catch { chave = ''; guardar('') }
    desenhar(); bater()
  } catch (x) { raiz.replaceChildren(el('div', { className: 'fechada' }, el('h1', { textContent: (x as Falhou).status === 0 ? 'Sem ligação' : 'Página não encontrada' }), el('p', { textContent: (x as Error).message }))) }
}
void abrir()
