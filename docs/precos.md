# Planos: média de tokens, custo e margem

Gerado por `scripts/calcular_planos.py`. Para mudar um número, edite o script e rode de novo.

## Premissas

- Dólar: R$ 5,77 (fechamento de 15/12/2026)
- Claude Haiku 5.5: US$ 0,10 entrada / US$ 0,50 saída / US$ 0,01 em cache (por milhão de tokens)
- Claude Sonnet 5.6: US$ 2,00 entrada / US$ 10,00 saída / US$ 0,10 em cache (por milhão de tokens)
- WhatsApp (Brasil): R$ 0,0350 por mensagem de atendimento ou utilidade e R$ 0,3217 por mensagem de marketing. A Meta cobra por mensagem desde 01/10/2026, e as 1000 primeiras de atendimento de cada número são grátis no mês (não descontadas aqui)
- Plataforma: R$ 259,65 por mês de reserva para banco e servidor no Google, dividida por 20 contas
- Imposto + taxa de cobrança: 12% do preço (suposição — confirmar com contador)
- Custo calculado com a franquia usada inteira (pior caso). Tamanho das conversas é estimativa até o CRM medir de verdade.
- Excedente: R$ 0,05 por resposta no CRM/site e R$ 0,15 no WhatsApp

## Planos

### CRM Start — R$ 97,00/mês
Até 3 membros, 1.000 contatos, portal do cliente

- Plataforma + impostos: R$ 24,62
- **Custo total: R$ 24,62 · Margem: R$ 72,38 (74,6%)**

### CRM Pro — R$ 247,00/mês
Até 10 membros, 10.000 contatos, relatórios e auditoria

- Plataforma + impostos: R$ 55,60
- **Custo total: R$ 55,60 · Margem: R$ 191,40 (77,5%)**

### Copiloto do CRM — R$ 147,00/mês
Agente dentro do CRM: resume cliente, sugere follow-up. 500 ações/mês

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.6
- Tokens por resposta: 7500 de entrada (3200 reaproveitados do cache) e 700 de saída
- Custo por resposta: R$ 0,0825 de IA
- Franquia inteira (500 respostas): R$ 41,23
- Plataforma + impostos: R$ 17,64
- **Custo total: R$ 58,87 · Margem: R$ 88,13 (60,0%)**

### Agente Essencial — R$ 197,00/mês
Atendimento simples (FAQ) no chat do CRM ou no site. 2.000 respostas/mês

- Modelos: Claude Haiku 5.5
- Tokens por resposta: 2000 de entrada (1500 reaproveitados do cache) e 250 de saída
- Custo por resposta: R$ 0,0011 de IA
- Franquia inteira (2000 respostas): R$ 2,19
- Plataforma + impostos: R$ 30,13
- **Custo total: R$ 32,32 · Margem: R$ 164,68 (83,6%)**

### Agente WhatsApp — R$ 397,00/mês
Atendimento no WhatsApp, registra tudo no CRM. 1.000 respostas/mês

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.6
- Tokens por resposta: 4300 de entrada (3210 reaproveitados do cache) e 430 de saída
- Custo por resposta: R$ 0,0123 de IA + R$ 0,0350 de WhatsApp
- Franquia inteira (1000 respostas): R$ 47,31
- Plataforma + impostos: R$ 54,13
- **Custo total: R$ 101,44 · Margem: R$ 295,56 (74,4%)**

### Agente Pro — R$ 997,00/mês
Agente com ferramentas (agenda, vendas, consultas) no WhatsApp e no CRM. 3.000 respostas/mês

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.6
- Tokens por resposta: 6500 de entrada (4700 reaproveitados do cache) e 600 de saída
- Custo por resposta: R$ 0,0487 de IA + R$ 0,0350 de WhatsApp
- Franquia inteira (3000 respostas): R$ 251,13
- Plataforma + impostos: R$ 132,62
- **Custo total: R$ 383,75 · Margem: R$ 613,25 (61,5%)**

### Sob medida — R$ 497,00/mês
Projeto a partir de R$ 3.000 (pago uma vez) + manutenção mensal a partir de R$ 497 + consumo

- Plataforma + impostos: R$ 72,62
- **Custo total: R$ 72,62 · Margem: R$ 424,38 (85,4%)**

## Quando o agente responde em vários balões

Cada balão no WhatsApp é uma mensagem cobrada. A conta acima usa um balão por resposta. Se virar três:

| Plano | Margem com 1 balão | Margem com 3 balões |
|---|---|---|
| Agente WhatsApp | R$ 295,56 | R$ 225,56 |
| Agente Pro | R$ 613,25 | R$ 403,25 |

Por isso o agente junta as mensagens que chegam seguidas e responde uma vez só.

## Implantação (valor único)

Sugestão, ainda sem confirmação. Horas estimadas e R$ 40,00 por hora de quem monta.

| Dificuldade | Horas | Custo | Preço sugerido |
|---|---|---|---|
| Simples | 5 | R$ 200,00 | R$ 390,00 |
| Média | 12 | R$ 480,00 | R$ 890,00 |
| Alta | 25 | R$ 1.000,00 | R$ 1.890,00 |

## uAIInvest (parceiro fundador)

Contrato normal com 100% de desconto na mensalidade. O consumo é medido igual ao de qualquer cliente,
para saber o custo real. Gratuidade combinada por escrito com os sócios.

## De onde vêm os preços

- Claude: https://platform.claude.com/docs/en/about-claude/pricing
- WhatsApp, tabela em reais: https://wabaindex.com/learn/whatsapp-api-pricing-brazil (confira na página da Meta antes de fechar contrato: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
