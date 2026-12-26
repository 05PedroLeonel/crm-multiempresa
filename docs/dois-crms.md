# Dois CRMs, um código

A LN e a uAIInvest usam o mesmo sistema, cada uma com o seu.

| | CRM da LN | CRM da uAIInvest |
|---|---|---|
| Para que serve | Vender agentes, implantar em empresas e cuidar delas | Cuidar dos assinantes, dos agentes dela e do dinheiro dela |
| Quem são os clientes | Empresas | Pessoas que assinam |
| Agentes | Atendimento, Financeiro e Pesquisa da LN, mais os que ela vende | Os três da uAIInvest, que rodam no código dela |
| Dados, equipe e senhas | Separados | Separados |
| Cor | Verde-escuro com roxo | Preto com vermelho |

Pessoas, preços e números dos dois são inventados. Os planos da uAIInvest também são só exemplo.

## O que é igual e o que muda

As telas, as regras de acesso, os painéis e o servidor são um código só. Uma melhoria entra nos dois ao mesmo tempo.

O que muda fica em `app/src/data/edicao.ts` (nome, ofertas e o que não aparece), `planosUai.ts`, `seedUai.ts` (os dados de exemplo dela) e no começo de `app/src/index.css` (as cores). A uAIInvest não vê modelos para vender, implantação em cliente nem agenda, porque ela não faz isso.

## Os agentes

Os da LN ficam em `app/servidor/agentes/`. Foram escritos do zero, com a mesma forma e as mesmas regras dos da uAIInvest: um motor só, instruções separadas do código, valor e data nunca presumidos, soma feita pelo sistema, notícia sempre com fonte e nenhum conselho de investimento.

O código da uAIInvest não foi copiado nem alterado. Ele continua privado, no repositório dela.

Uma diferença importante: os da LN atendem várias empresas ao mesmo tempo. A base, o tom, o limite e as ferramentas vêm do CRM, então vender para mais uma não mexe no código.

## Quando os agentes da uAIInvest se ligarem ao CRM dela

Nada muda no código dela agora. Quando chegar a hora, são quatro avisos, descritos em [contrato-integracao.md](contrato-integracao.md):

1. perguntar se pode trabalhar;
2. registrar a mensagem;
3. registrar a resposta, com os tokens que a própria IA já informa;
4. chamar uma pessoa quando não souber.

A chave de cada agente nasce no CRM e fica no cofre de segredos da uAIInvest.

## A uAIInvest dentro do CRM da LN

Ela também é uma conta no CRM da LN, como parceira: contrato com 100% de desconto e consumo medido.

Cada agente avisa um CRM só, o da empresa dele.

## Quem é dono do quê

A estrutura é da LN, e a uAIInvest usa sem pagar. Isso precisa estar **por escrito**, porque ela tem outros sócios: de quem é o código, de quem são os dados, o que acontece se um dos lados sair, e que a LN só mexe nos dados dela para dar suporte. É também o que a LGPD pede quando uma empresa guarda dados pessoais para outra. Um advogado fecha isso em um documento curto.
