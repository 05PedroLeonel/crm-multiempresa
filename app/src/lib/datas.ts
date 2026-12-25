// Datas sempre no fuso de quem usa. toISOString() devolve UTC: depois das 21h no
// Brasil ele já está no dia seguinte, e "hoje" virava "amanhã".
export const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// dia(0) = hoje, dia(3) = três dias atrás, dia(-3) = daqui a três dias
export function dia(diasAtras: number) {
  const d = new Date()
  d.setDate(d.getDate() - diasAtras)
  return isoLocal(d)
}

// mes(0) = este mês (AAAA-MM), mes(1) = mês passado
export function mes(mesesAtras = 0) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - mesesAtras)
  return isoLocal(d).slice(0, 7)
}

// Data e hora de N dias atrás. Horário de hoje que ainda não chegou vira "agora há pouco".
export function hora(diasAtras: number, h: number, min = 0) {
  const d = new Date()
  d.setDate(d.getDate() - diasAtras)
  d.setHours(h, min, 0, 0)
  const limite = Date.now() - 5 * 60000
  return new Date(Math.min(d.getTime(), limite)).toISOString()
}

// Quantos dias faltam (positivo) ou passaram (negativo), contando dias do calendário
export function diasAte(iso?: string) {
  if (!iso) return null
  const alvo = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)
  const hoje = new Date()
  const a = new Date(alvo.getFullYear(), alvo.getMonth(), alvo.getDate()).getTime()
  const b = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime()
  return Math.round((a - b) / 86400000)
}

// Números "aleatórios" que saem sempre iguais, para os dados de exemplo
export function aleatorio(semente: number) {
  let s = semente
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

let semente: string | null = null, contador = 0
/** Roda `f` com ids previsíveis: a tela mostra na hora e o servidor, refazendo a conta, chega nos mesmos ids. */
export function comSemente<T>(s: string, f: () => T): T {
  const antes = [semente, contador] as const
  semente = s; contador = 0
  try { return f() } finally { [semente, contador] = antes }
}
export function novoId(prefixo: string) {
  if (semente) return `${prefixo}-${semente}${(contador++).toString(36)}`
  return `${prefixo}-${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => x.toString(36)).join('')}`
}
