# Dois CRMs, um código

A LN e a uAIInvest usam o mesmo sistema, cada uma com o seu.

| | CRM da LN | CRM da uAIInvest |
|---|---|---|
| Endereço de teste | https://05pedroleonel.github.io/crm-multiempresa/ | https://05pedroleonel.github.io/crm-multiempresa/uai/ |
| Para que serve | Vender agentes, implantar em empresas e cuidar delas | Cuidar dos assinantes, dos agentes dela e do dinheiro dela |
| Quem são os clientes | Empresas | Pessoas que assinam |
| Agentes | Atendimento, Financeiro e Pesquisa da LN, mais os que ela vende | Os três da uAIInvest |
| Dados | Separados: um não enxerga o outro | Separados: um não enxerga o outro |

Pessoas, preços e números dos dois são inventados. Os planos da uAIInvest também são só exemplo.

## O que é igual e o que muda

As telas, as regras de acesso, os painéis e o contrato dos agentes são um código só. Uma melhoria entra nos dois ao mesmo tempo.

O que muda fica em dois arquivos: `app/src/data/edicao.ts` (nome, ofertas e o que não aparece) e `app/src/data/seedUai.ts` (os dados de exemplo dela). A uAIInvest não vê modelos para vender, implantação em cliente nem agenda, porque ela não faz isso.

No computador, `npm run dev` abre o da LN e `npm run dev:uai` abre o dela.

## Os agentes

Os da LN ficam na pasta `agentes/`. Foram escritos do zero, com a mesma forma e as mesmas regras dos da uAIInvest: um motor só, instruções separadas do código, valor e data nunca presumidos, soma feita pelo sistema, notícia sempre com fonte e nenhum conselho de investimento.

O código da uAIInvest não foi copiado nem alterado. Ele continua privado, no repositório dela.

Duas diferenças nos da LN:

- Atendem várias empresas ao mesmo tempo. A base, o tom, o limite e as ferramentas vêm do CRM, então vender para mais uma não mexe no código.
- Avisam o CRM de tudo: conversa, custo, erro e quando uma pessoa precisa assumir.

## Quando os agentes da uAIInvest se ligarem ao CRM dela

Nada muda no código dela agora. Quando chegar a hora, são quatro avisos, descritos em `docs/contrato-integracao.md`:

1. perguntar se pode trabalhar;
2. registrar a mensagem;
3. registrar a resposta, com os tokens que a própria IA já informa;
4. chamar uma pessoa quando não souber.

A chave de cada agente nasce no CRM e fica no cofre de segredos da uAIInvest, nunca na tela nem no repositório.

Falta decidir quem da uAIInvest entra no CRM e com qual acesso.

## A uAIInvest dentro do CRM da LN

Ela também é uma conta no CRM da LN, como parceira: contrato com 100% de desconto e consumo medido. A ficha dela tem o botão **Abrir o CRM dela**.

Cada agente deve avisar um CRM só, o da empresa dele. Quando os dois forem de verdade, o da uAIInvest pode mandar para a LN apenas o total do mês.

## Quando forem de verdade

Cada CRM terá o próprio projeto no Supabase, com os mesmos três arquivos de banco. O plano grátis [permite dois projetos](https://supabase.com/pricing), o suficiente para testar os dois.
