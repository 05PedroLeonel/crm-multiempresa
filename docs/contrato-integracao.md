# Contrato de integração: como um agente conversa com o CRM

Vale para qualquer agente, em qualquer linguagem: os da LN e os da uAIInvest. O agente só precisa de quatro passos. O lado do agente, pronto em Python, está em `agentes/ln_agentes/crm.py`: é um arquivo só e não depende de nada.

> **Situação:** o banco e os agentes da LN estão prontos e testados aqui, sem nenhum serviço pago. O endereço da internet passa a existir quando o projeto do Supabase for criado.

## A ideia

1. Antes de responder, o agente **pergunta se pode trabalhar**. Pausa e limite de gasto são do CRM.
2. Ele **registra a mensagem do cliente**. A resposta diz quem deve falar: o agente ou uma pessoa.
3. Ele responde, e **registra a execução**: tokens, tempo e resultado. O custo quem calcula é o CRM.
4. Se não souber, ou se a pessoa pedir, ele **chama uma pessoa** e para de responder.

O agente nunca diz de qual empresa é. O CRM descobre pela chave, então um agente não consegue escrever na conta de outra empresa.

## Endereço e chave

```
POST https://<projeto>.supabase.co/rest/v1/rpc/<função>
apikey: <chave publicável do projeto>
Content-Type: application/json

{ "_chave": "agt_live_...", "_aviso": { ... } }
```

- A **chave do agente** (`agt_live_...`) nasce no CRM, em *Operação de IA → Agentes → Integração*. O banco guarda só o resumo dela, então ela aparece uma vez.
- Ela fica no cofre de segredos do servidor do agente. Nunca no navegador, no código ou no repositório.
- Trocar a chave no CRM faz a antiga parar na hora.

## Funções

| Função | Quando | Devolve |
|---|---|---|
| `agente_situacao(_chave)` | Antes de responder, no máximo a cada minuto | `pode_responder`, `motivo`, `versao`, `empresa`, `segmento`, `canal`, o `aviso` de assistente virtual e a configuração que está no ar |
| `registrar_mensagem(_chave, _aviso)` | A cada mensagem do cliente e a cada resposta | `quem_responde`: `agente` ou `pessoa`, e `repetida` se ela já tinha chegado |
| `agente_historico(_chave, _conversa, _quantas)` | Antes de chamar a IA | As últimas mensagens, sem as notas internas |
| `registrar_execucao(_chave, _aviso)` | Depois de cada resposta da IA | `repetida`, `pode_responder` |
| `chamar_pessoa(_chave, _aviso)` | Não soube, pediram uma pessoa, assunto sensível | `quem_responde` |
| `avisar_erro(_chave, _aviso)` | Algo quebrou no agente | `incidente` |
| `registrar_contato(_chave, _aviso)` | Falou com alguém novo | `contato`, `repetido` |
| `registrar_venda(_chave, _aviso)` | Fechou uma venda | `repetida` |
| `agente_agenda`, `agente_horarios`, `agente_segurar`, `agente_confirmar`, `agente_cancelar` | Agente com agenda | Serviços, profissionais, horários calculados pelo banco, reserva e confirmação |
| `caixa_lancar`, `caixa_extrato`, `caixa_corrigir`, `caixa_apagar` | Agente Financeiro | O lançamento e o total do mês, somado pelo banco |
| `publicar_achado`, `agente_achados` | Agente de Pesquisa | As novidades da empresa, com a fonte |
| `agente_para_testar`, `registrar_rodada` | Antes de publicar uma versão | As perguntas de teste e, depois, se já pode publicar |

As funções de agenda, caixa e pesquisa só funcionam se a versão no ar tiver a ferramenta ligada.

### `registrar_execucao`

```json
{
  "chave_unica": "wamid.HBgM...",
  "conversa": "5531988887777",
  "versao": 3,
  "modelo": "claude-haiku-5-5",
  "tokens_entrada": 4300,
  "tokens_cache": 3200,
  "tokens_saida": 430,
  "mensagens_whatsapp": 1,
  "duracao_ms": 1800,
  "resultado": "respondida",
  "ferramentas": ["consultar_agenda"]
}
```

- `chave_unica`: um código que não se repete por resposta, como o número da mensagem do WhatsApp. É ele que impede contar duas vezes.
- `tokens_entrada`: **tudo** que entrou, incluindo o cache. `tokens_cache` é a parte que veio do cache.
- `mensagens_whatsapp`: quantos balões foram enviados. Três balões são três mensagens cobradas.
- `resultado`: `respondida`, `transferida`, `recusada` ou `erro`.
- `partes` (opcional): quando a resposta usou mais de um modelo, uma linha por chamada, com `modelo`, `entrada`, `cache`, `gravado` e `saida`. A soma precisa bater com os totais. Assim cada parte é cobrada pelo preço certo.

Resposta: `{"pode_responder": true, "motivo": null, "versao": 3, "repetida": false}`. Se vier `pode_responder: false`, o agente para. `motivo` diz por quê: `pausado_cliente`, `pausado_ln` ou `pausado_limite`.

### `registrar_mensagem`

```json
{ "chave_unica": "wamid.HBgM...", "conversa": "5531988887777", "de": "cliente", "texto": "Oi, qual o horário?",
  "pessoa": "Maria", "telefone": "5531988887777", "canal": "whatsapp", "pediu_parar": false }
```

`de` é `cliente` ou `agente`. **Registre a resposta do agente antes de enviá-la**: se alguém da equipe assumiu a conversa naquele instante, o CRM recusa com 409 e o agente cala.

### `chamar_pessoa`

`{ "conversa": "5531988887777", "motivo": "nao_soube", "resumo": "Quer saber de entrega" }`

`motivo`: `pediu_pessoa`, `nao_soube`, `assunto_sensivel`, `reclamacao`, `erro` ou `limite`.

### `avisar_erro`

`{ "chave_unica": "erro-8841", "tipo": "fora_do_ar", "descricao": "Número desconectado" }`

`tipo`: `erro`, `lentidao` ou `fora_do_ar`. Abre um incidente. A mesma falha no mesmo dia soma no que já está aberto.

### Agenda

1. `agente_horarios(_chave, _servico, _de, _ate)` devolve só o que está livre. A IA escolhe da lista, nunca inventa.
2. `agente_segurar(_chave, _servico, _profissional, _inicio, _pessoa, _telefone)` reserva por alguns minutos.
3. O agente repete serviço, profissional e data completa. A pessoa confirma.
4. `agente_confirmar(_chave, _horario)`. Se a reserva venceu, ele consulta de novo.

Se vier `fora_do_ar: true`, o agente não promete horário: anota o pedido e chama uma pessoa.

`agente_agenda(_chave, _telefone)` traz os serviços, os profissionais e os horários que aquela pessoa já tem.

### Caixa

```json
{ "chave_unica": "cx-wamid.HBgM...", "telefone": "5531988887777", "confirmado": false,
  "itens": [{ "tipo": "gasto", "valor": 45.90, "categoria": "Mercado", "descricao": "", "forma": "pix", "dia": "2026-12-25" }] }
```

- Só funciona para o telefone que a empresa liberou. Os outros recebem 403.
- `forma`: `pix`, `debito`, `credito`, `dinheiro`, `boleto` ou `outra`. Forma e dia são obrigatórios: se a pessoa não disse, o agente pergunta.
- Vários itens entram juntos ou não entra nenhum.
- Se já existe um igual, volta `gravado: false` com o parecido. O agente pergunta e, se for outro mesmo, manda de novo com `confirmado: true`.
- Quem soma é o banco. O agente só repete os números que vieram.

### Testes da versão

`agente_para_testar(_chave)` devolve o rascunho e as perguntas. O serviço responde todas e manda a nota com `registrar_rodada`: `{ "versao_id": "...", "certos": 4, "total": 4, "detalhes": [...] }`. Se acertar menos que a versão no ar, o CRM não deixa publicar.

## Quando dá errado

| Resposta | O que é | O que fazer |
|---|---|---|
| 400 | O aviso está errado. `message` diz o quê, em português | Corrigir. Não repetir |
| 401 | Chave errada ou trocada | Parar e avisar quem cuida |
| 403 | Esta pessoa não está liberada para o caixa | Não insistir. Chamar uma pessoa |
| 409 | Uma pessoa assumiu a conversa | Calar |
| 5xx, 429 ou sem resposta | O CRM está fora do ar | Tentar de novo com a **mesma** `chave_unica`, guardar e mandar depois |

Sem o CRM, o agente segue com a última autorização por até 10 minutos. Depois disso ele para, porque ninguém consegue mais pausá-lo.

## Como foi testado

Dois testes montam tudo num banco vazio, com dados inventados:

- `supabase/testes/testar_operacao.py`: chave errada, aviso repetido, pausa, limite de gasto, isolamento entre empresas, cobrança e oito pedidos juntos para o mesmo horário.
- `supabase/testes/testar_agentes.py`: os agentes da pasta `agentes/` conversando com o banco pela rede, com a IA simulada. Inclui o CRM cair depois de gravar, ficar fora do ar, uma pessoa assumir no meio e a mesma mensagem chegar duas vezes.

O Supabase é imitado por um servidor local, com as [respostas de erro da documentação](https://docs.postgrest.org/en/v14/references/errors.html). **Contra o Supabase de verdade ainda não foi testado.**
