// Um pedido feito direto ao servidor (falar com um agente, rodar testes, trocar a chave). As gravações normais passam por `alterar` e `operar`.
import { useState } from 'react'
import { useDados } from './contexto'
import { pedir } from './servidor'
import { privado } from './privado'

export function usePedido() {
  const { atualizar } = useDados()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  /** Devolve a resposta, ou null quando deu errado (o motivo fica em `erro`). */
  async function fazer<T = Record<string, unknown>>(caminho: string, corpo: object = {}): Promise<T | null> {
    if (privado()) { setErro('O modo privado está ligado. Desligue no topo da tela para continuar.'); return null }
    setOcupado(true); setErro('')
    try { return await pedir<T>(caminho, corpo) } catch (e) { setErro((e as Error).message); return null } finally { setOcupado(false); atualizar() }
  }
  return { fazer, ocupado, erro, setErro }
}

/** Copia e avisa por um instante. Sem permissão do navegador, a pessoa ainda pode selecionar o texto. */
export function useCopiar() {
  const [copiado, setCopiado] = useState('')
  return { copiado, copiar: (texto: string) => { navigator.clipboard?.writeText(texto).then(() => { setCopiado(texto); setTimeout(() => setCopiado(''), 2000) }, () => {}) } }
}
