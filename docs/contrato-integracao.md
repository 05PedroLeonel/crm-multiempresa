# Como um agente de outro sistema conversa com o CRM

Para agentes que rodam fora daqui, como os da uAIInvest, em qualquer linguagem. Os agentes que moram no CRM não precisam disto.

## A ideia

1. Antes de responder, o agente **pergunta se pode trabalhar**. Pausa e limite de gasto são do CRM.
2. Ele **registra a mensagem do cliente**. A resposta diz quem deve falar: o agente ou uma pessoa.
3. Ele responde e **registra a execução**: tokens, tempo e resultado. O custo quem calcula é o CRM.
4. Se não souber, ou se a pessoa pedir, ele **chama uma pessoa** e para de responder.

O agente nunca diz de qual empresa é. O CRM descobre pela chave, então um agente não consegue escrever na conta de outra empresa.

## Endereço e chave

```
POST https://<endereço do CRM>/api/agente/<função>
Authorization: Bearer agt_...
Content-Type: application/json
```

- A chave nasce em *Operação de IA → Agentes → o agente → Integração* e aparece uma vez só. O banco guarda apenas um resumo dela.
- Ela fica no cofre de segredos do sistema do agente. Nunca no navegador, no código ou no repositório.
- Trocar a chave no CRM faz a antiga parar na hora.

## Funções

| Função | Quando | Devolve |
|---|---|---|
| `situacao` | Antes de responder, no máximo a cada minuto | `pode_responder`, `motivo`, `versao`, `empresa`, `segmento`, `canal` e o `aviso` de assistente virtual |
| `mensagem` | A cada mensagem do cliente e a cada resposta | `quem_responde` (`agente` ou `pessoa`) e `repetida` |
| `historico` | Antes de chamar a IA | As últimas mensagens, sem as notas internas |
| `execucao` | Depois de cada resposta da IA | `pode_responder`, `motivo`, `versao`, `repetida` |
| `pessoa` | Não soube, pediram uma pessoa, assunto sensível | `quem_responde` |
| `erro` | Algo quebrou no agente | `incidente`, `repetida` |
| `contato` | Falou com alguém novo | `contato`, `repetido` |
| `venda` | Fechou uma venda | `repetida` |
| `assinante` | Alguém criou conta no aplicativo da empresa | `conta`, `repetido` |

### `mensagem`

```json
{ "chave_unica": "wamid.HBgM...", "conversa": "5531988887777", "de": "cliente", "texto": "Oi, qual o horário?",
  "pessoa": "Maria", "telefone": "5531988887777", "canal": "whatsapp", "pediu_parar": false }
```

`de` é `cliente` ou `agente`. `canal` é `whatsapp`, `site` ou `crm`. **Registre a resposta do agente antes de enviá-la**: se alguém da equipe assumiu a conversa naquele instante, o CRM recusa com 409 e o agente cala.

### `historico`

`{ "conversa": "5531988887777", "quantas": 20 }`, no máximo 50.

### `execucao`

```json
{ "chave_unica": "wamid.HBgM...", "conversa": "5531988887777", "versao": 3, "modelo": "claude-haiku-5-5",
  "tokens_entrada": 4300, "tokens_cache": 3200, "tokens_saida": 430,
  "mensagens_whatsapp": 1, "duracao_ms": 1800, "resultado": "respondida" }
```

- `chave_unica`: um código que não se repete, como o número da mensagem do WhatsApp. É ele que impede contar duas vezes.
- `tokens_entrada` é **tudo** que entrou, incluindo o cache. `tokens_cache` é a parte que veio do cache.
- `mensagens_whatsapp`: quantos balões foram enviados. Três balões são três mensagens cobradas.
- `resultado`: `respondida`, `transferida`, `recusada` ou `erro`.
- `partes` (opcional), quando a resposta usou mais de um modelo: uma linha por chamada, com `modelo`, `entrada`, `cache`, `gravado` e `saida`. A soma precisa bater com os totais.

Se vier `pode_responder: false`, o agente para. `motivo` diz por quê: `pausado_cliente`, `pausado_ln`, `pausado_limite` ou `fora_do_ar`.

### `pessoa`

`{ "conversa": "5531988887777", "motivo": "nao_soube", "resumo": "Quer saber de entrega" }`

`motivo`: `pediu_pessoa`, `nao_soube`, `assunto_sensivel`, `reclamacao`, `erro` ou `limite`.

### `erro`

`{ "chave_unica": "erro-8841", "tipo": "fora_do_ar", "descricao": "Número desconectado" }`

`tipo`: `erro`, `lentidao` ou `fora_do_ar`. Abre um incidente. A mesma falha, enquanto o incidente está aberto, soma nele.

### `contato` e `venda`

`{ "chave_unica": "ct-1", "nome": "Maria", "telefone": "5531988887777" }`

`{ "chave_unica": "vd-1", "valor": 197.00, "descricao": "Plano mensal", "telefone": "5531988887777" }`

### `assinante`

`{ "codigo": "número da pessoa no aplicativo", "nome": "Maria", "email": "maria@exemplo.com" }`

Só para os agentes da própria empresa dona do CRM. `codigo` impede cadastrar a mesma pessoa duas vezes.

## Quando dá errado

| Resposta | O que é | O que fazer |
|---|---|---|
| 400 | O aviso está errado. `motivo` diz o quê, em português | Corrigir. Não repetir |
| 401 | Chave errada ou trocada | Parar e avisar quem cuida |
| 404 | A conversa ainda não existe | Registrar a mensagem antes |
| 409 | Uma pessoa assumiu a conversa | Calar |
| 429 | Tentativas demais com chave errada | Esperar dez minutos |
| 5xx ou sem resposta | O CRM está fora do ar | Tentar de novo com a **mesma** `chave_unica`, guardar e mandar depois |

Sem o CRM, siga com a última autorização por até 10 minutos. Depois disso o agente deve parar, porque ninguém consegue mais pausá-lo.
