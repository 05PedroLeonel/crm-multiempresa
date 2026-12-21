# Como a uAIInvest vai se ligar ao CRM (plano, sem mexer em código)

Nada aqui altera o código da uAIInvest. É o combinado de como os dois sistemas vão conversar quando chegar a hora.

## A ideia

- A uAIInvest continua com o código dela, no repositório dela.
- O CRM continua neste repositório.
- Os agentes da uAIInvest (Pesquisa, Atendimento e Financeiro) passam a **avisar o CRM** do que fizeram. Só isso.

## O que cada agente vai receber

Uma chave própria (`agt_...`), criada no CRM, ligada à conta da uAIInvest. Ela fica no cofre de segredos da uAIInvest (Secret Manager), nunca no front.

## O que o agente manda para o CRM

Depois de cada resposta (ou em lote, a cada minuto), um envio para o endereço do CRM, por exemplo `POST /registrar-consumo`:

```json
{
  "modelo": "claude-sonnet-5-5",
  "respostas": 1,
  "tokens_entrada": 6500,
  "tokens_cache": 4700,
  "tokens_saida": 600,
  "mensagens_whatsapp": 1
}
```

O CRM descobre sozinho, pela chave, qual agente e qual conta são. O agente não informa a conta — assim ele não consegue escrever em outra.

Quando o agente conversar com alguém novo, manda também o contato (`POST /registrar-contato`) e, se fechar venda, a venda (`POST /registrar-venda`). Isso alimenta o CRM da uAIInvest.

## O que falta decidir (depois)

1. Onde o CRM vai rodar de verdade (Supabase é a recomendação).
2. Se o envio é a cada resposta ou em lote.
3. Quem da uAIInvest vai ter login no CRM e com qual papel.

Os números (tokens) já vêm na resposta da API da Anthropic, então do lado da uAIInvest é pouca coisa: ler esses números e mandar.
