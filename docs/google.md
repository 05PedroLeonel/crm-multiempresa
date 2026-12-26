# O CRM no Google Cloud

Um passo de cada vez, para quem nunca mexeu. Faça a parte 1 com calma: é a única que pode trancar alguém para fora.

## Como fica

```
Conta de faturamento (o cartão e o crédito de teste)
 ├─ projeto da uAIInvest   → o que ela já tem + o CRM dela
 └─ projeto da LN          → o CRM da LN e os agentes que a LN vende
```

Um projeto é uma gaveta: tem os próprios programas, banco, segredos e pessoas. Os dois podem dividir a mesma conta de faturamento, inclusive durante o teste grátis ([Google](https://support.google.com/cloud/answer/6330231)).

## 1. Colocar o e-mail da LN como principal

Nada para de funcionar nesta troca. O segredo é **somar o e-mail novo primeiro e só depois tirar o antigo**.

1. Se a LN ainda não tem conta Google, crie em https://accounts.google.com/signup. Pode usar um e-mail próprio, não precisa ser Gmail. Ligue a verificação em duas etapas.
2. Entre em https://console.cloud.google.com com a conta **antiga** e escolha o projeto no topo.
3. Menu, *IAM e administrador*, *IAM*, *Conceder acesso*. Escreva o e-mail da LN, papel **Proprietário**, *Salvar*.
4. O Google manda um convite para o e-mail da LN. Abra e aceite. Enquanto não aceitar, ele não é dono ([Google](https://support.google.com/googleapi/answer/6158846)).
5. Se no topo aparece o nome de uma organização, repita o passo 3 nela. O convite vale 30 dias ([Google](https://docs.cloud.google.com/resource-manager/docs/standalone-organization-overview)).
6. Menu, *Faturamento*, *Gerenciamento da conta*, *Adicionar principal*. O e-mail da LN, papel **Administrador da conta de faturamento** ([Google](https://docs.cloud.google.com/billing/docs/how-to/grant-access-to-billing)).
7. Saia, entre com o e-mail da LN e confira: o projeto abre? O faturamento abre?

**Ainda não tire o e-mail antigo do faturamento.** Se o perfil de pagamento é de pessoa física, ele pertence só a quem criou ([Google](https://docs.cloud.google.com/billing/docs/how-to/modify-contacts)). Deixe os dois até a LN ter o próprio cartão ou CNPJ cadastrado.

## 2. O teste grátis

- Dá US$ 300 por 90 dias, **uma vez por cliente** ([Google](https://docs.cloud.google.com/free/docs/free-cloud-features)). Trocar o e-mail não começa outro, e o que já está correndo continua valendo para todos os projetos da conta.
- Quando acaba, tudo para. O Google guarda por 30 dias.
- Para não parar, é só ativar a conta paga antes. O crédito que sobrou continua até o fim dos 90 dias.

## 3. Criar o projeto da LN

Pule esta parte se for publicar só o CRM da uAIInvest.

1. No topo da página, clique no nome do projeto e em *Novo projeto*. Nome: `crm-ln`.
2. Em *Conta de faturamento*, escolha a que já existe. *Criar*.
3. Selecione o projeto novo no topo.

## 4. Publicar

1. Escolha no topo **o projeto da empresa** cujo CRM vai para o ar.
2. Clique no botão `>_`, no canto de cima à direita. Abre o Cloud Shell, um terminal dentro da página.
3. No terminal, clique nos três pontinhos, *Fazer upload*, e escolha o arquivo `crm-ln.zip`.
4. Cole uma destas linhas e aperte Enter:

```
unzip -oq crm-ln.zip && cd crm-ln && bash google/publicar.sh uai
```
```
unzip -oq crm-ln.zip && cd crm-ln && bash google/publicar.sh ln
```

O roteiro mostra a conta e o projeto e pergunta antes de criar qualquer coisa que custe. No fim ele escreve o endereço e um **código de primeiro acesso**, que serve uma vez para criar o administrador.

5. Abra o endereço, crie o administrador e ligue a IA em *Painel de Acessos*, *Conexões*.
6. Ligue a verificação em duas etapas: clique no seu nome, no topo.

Para levar o que você já fez no computador: *Conexões*, *Baixar uma cópia* no computador, e *Voltar uma cópia* no Google.

## 5. Quanto custa

| Peça | Quanto |
|---|---|
| Programa (Cloud Run) | Dorme quando ninguém usa. Um CRM com pouca gente costuma caber na [faixa grátis](https://docs.cloud.google.com/free/docs/free-cloud-features) |
| Banco (Cloud SQL) | Não tem faixa grátis. O menor custa perto de US$ 12 por mês. Se o projeto já tem um, o CRM usa o mesmo e o custo não muda |
| Segredos, agendador, montagem | Dentro da faixa grátis |
| IA (Anthropic) | À parte, pelo uso. O CRM para no teto do dia |

Crie um aviso de gasto: *Faturamento*, *Orçamentos e alertas*, *Criar orçamento*. Ele avisa por e-mail, mas não desliga nada.

## 6. Se algo falhar

| Mensagem | O que é |
|---|---|
| `not linked to a billing account` ou o aviso de faturamento | O projeto não foi ligado à conta de faturamento. *Faturamento*, *Meus projetos* |
| `PERMISSION_DENIED` na montagem | Espere dois minutos e rode de novo: permissão nova demora a valer |
| `allUsers` recusado por uma regra da organização | A organização proíbe endereço público. *IAM*, *Políticas da organização*, *Compartilhamento restrito ao domínio* |
| O endereço abre com erro | Menu, *Cloud Run*, o serviço, *Registros*. A primeira linha em vermelho diz o motivo |

Pode rodar o roteiro quantas vezes quiser. Ele não apaga nem recria banco e segredos.

## 7. Atualizar e desfazer

- **Versão nova do programa:** mande o zip novo e rode a mesma linha. Os dados ficam.
- **Voltar para a versão anterior:** *Cloud Run*, o serviço, *Revisões*, escolha a anterior, *Gerenciar tráfego*.
- **Tirar do ar:** *Cloud Run*, marque o serviço, *Excluir*. Os dados continuam no banco. Apagar o banco é outra decisão: baixe uma cópia antes.

## Ligar os agentes de outro sistema sem copiar chave

Quando o agente roda em outro sistema (os da uAIInvest rodam no aplicativo dela), as chaves podem nascer e ficar no cofre do Google:

```bash
LEITORES="conta-do-outro-sistema@PROJETO.iam.gserviceaccount.com" \
  bash google/chaves-agentes.sh uai crm-agents support=ag-atendimento finance=ag-financeiro research=ag-pesquisa
bash google/publicar.sh uai
```

O outro sistema lê as chaves do segredo `crm-agents`. O CRM recebe só o resumo de cada uma. Ninguém vê nem copia nada. Se alguém trocar a chave pela tela depois, vale a da tela.

## Situação

Os dois CRMs estão no ar no Google desde 26/12/2026, cada um no projeto da própria empresa, com banco e segredos separados. O da uAIInvest usa um banco dentro do servidor que ela já tinha. O da LN tem servidor próprio.

- **Versão nova:** no Cloud Shell, `cd ~/crm && git pull && PROJETO=codigo-do-projeto bash google/publicar.sh uai` (ou `ln`).
- **O Cloud Shell desliga sozinho** depois de um tempo parado. Ao voltar, clique em *Reconectar* e em *Autorizar*.
