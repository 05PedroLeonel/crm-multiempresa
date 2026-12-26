# Ligação com o Meta (Facebook e Instagram)

Hoje o Hub de Marketing usa **dados de exemplo**. Este documento explica o que muda quando a ligação existir, na ordem em que vale fazer.

## O que já funciona sem ligação nenhuma

- Planejar a campanha no CRM: projeto, objetivo, público, criativo, verba e datas.
- Aprovação da verba pela diretoria antes de gastar.
- **Copiar ficha para o Meta**: texto pronto para criar a campanha à mão no Gerenciador.
- Botões que abrem o Gerenciador de Anúncios, o Business Suite e a Biblioteca de Anúncios (para ver o que os concorrentes anunciam).
- Leads, encaminhamento para Vendas e o caminho até a venda.

## Por que o Meta abre em outra aba

O Facebook manda o navegador recusar a própria tela dentro de outro site (cabeçalho `X-Frame-Options: DENY`). É uma proteção contra roubo de senha e não dá para contornar. Por isso o CRM abre o Meta em outra aba, com o login de quem clicou, e mostra os números na nossa própria tela.

## Fases

| Fase | O que passa a funcionar | O que precisa |
|---|---|---|
| 0 (agora) | Planejar aqui, criar lá à mão | Nada |
| 1 | Gasto, exibições, cliques e contatos entram sozinhos | O CRM publicado no Google, aplicativo nosso no Meta, permissão `ads_read` |
| 2 | Campanha aprovada nasce **pausada** no Meta; pausar e mudar a verba pelo CRM | Permissão `ads_management` |
| 3 | Formulário do Meta caindo no CRM; avisar o Meta quando um contato virou venda | Análise do Meta para `leads_retrieval`; API de Conversões |

Para usar só a **nossa própria** conta de anúncios, o acesso padrão basta e não precisa passar pela análise do Meta. Ela só é obrigatória para mexer na conta de outras empresas ou para receber os formulários deles.

- Autorização: https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization
- Formulários de contato: https://developers.facebook.com/docs/marketing-api/guides/lead-ads/

## Como vai ligar (fase 1)

```
Rotina do servidor (algumas vezes por dia)
  → lê a chave no cofre de segredos
  → GET /act_<conta>/insights?level=ad&time_increment=1
      campos: spend, impressions, clicks, actions
  → grava em desempenho_anuncios (uma linha por anúncio por dia)
  → a tela lê a mesma tabela que hoje tem os dados de exemplo
```

A chave **nunca** vai para a página: quem abre o site consegue ler tudo que está nela. A demonstração no GitHub não tem servidor, então a ligação só funciona no CRM instalado.

Na fase 2, a campanha é criada com `status: PAUSED`. Alguém confere no Gerenciador e liga. O CRM nunca começa a gastar sozinho.

## Custos

- O acesso à API não tem cobrança na documentação do Meta.
- Desde janeiro de 2026 o Meta soma **12,15%** de impostos na fatura (PIS/Cofins 9,25% + ISS 2,9%). O Gerenciador mostra o valor **sem** imposto; o CRM mostra os dois.
- Nada de ferramenta extra: o servidor é o mesmo do CRM.

## Cuidado com a uAIInvest

Anúncio de produto financeiro tem regra própria: a plataforma precisa verificar quem paga e, quando for o caso, o registro no órgão regulador (Portaria Conjunta nº 3, de 2026). O CRM mostra esse aviso ao montar a campanha. Os contatos dela vão direto para o CRM da uAIInvest, e não para o Hub de Vendas da LN.

## Atalho sem programar

O Meta tem um conector oficial para assistentes de IA (`https://mcp.facebook.com/ads`). Ligado ao Claude, dá para perguntar pelos resultados na conversa antes de a fase 1 ficar pronta. Ele funciona na conversa, não dentro do CRM.
