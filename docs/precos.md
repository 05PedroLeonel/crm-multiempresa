# Planos: média de tokens, custo e margem

Gerado por `scripts/calcular_planos.py`. Para mudar um número, edite o script e rode de novo.

## Premissas

- Dólar: R$ 5,77 (fechamento de 15/12/2026)
- Claude Haiku 5.5: US$ 0,10 entrada / US$ 0,50 saída / US$ 0,01 em cache (por milhão de tokens)
- Claude Sonnet 5.5: US$ 2 entrada / US$ 10 saída / US$ 0,10 em cache (por milhão de tokens)
- WhatsApp (Brasil): US$ 0,0068 por mensagem de atendimento/utilitária (Meta cobra por mensagem desde 01/10/2026)
- Plataforma: R$ 259,65 por mês (Supabase Pro + servidor dos agentes), dividida por 20 contas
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

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.5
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

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.5
- Tokens por resposta: 4300 de entrada (3210 reaproveitados do cache) e 430 de saída
- Custo por resposta: R$ 0,0123 de IA + R$ 0,0392 de WhatsApp
- Franquia inteira (1000 respostas): R$ 51,55
- Plataforma + impostos: R$ 54,13
- **Custo total: R$ 105,68 · Margem: R$ 291,32 (73,4%)**

### Agente Pro — R$ 997,00/mês
Agente com ferramentas (agenda, vendas, consultas) no WhatsApp e no CRM. 3.000 respostas/mês

- Modelos: Claude Haiku 5.5 + Claude Sonnet 5.5
- Tokens por resposta: 6500 de entrada (4700 reaproveitados do cache) e 600 de saída
- Custo por resposta: R$ 0,0487 de IA + R$ 0,0392 de WhatsApp
- Franquia inteira (3000 respostas): R$ 263,84
- Plataforma + impostos: R$ 132,62
- **Custo total: R$ 396,46 · Margem: R$ 600,54 (60,2%)**

### Sob medida — R$ 497,00/mês
Projeto a partir de R$ 3.000 (pago uma vez) + manutenção mensal a partir de R$ 497 + consumo

- Plataforma + impostos: R$ 72,62
- **Custo total: R$ 72,62 · Margem: R$ 424,38 (85,4%)**

## uAIInvest (parceiro fundador)

Contrato normal com 100% de desconto na mensalidade. O consumo é medido igual ao de qualquer cliente,
para saber o custo real. Gratuidade combinada por escrito com os sócios.
