# LN CRM

CRM da LN (nome temporário), empresa de soluções com IA, automação e sites. Cada cliente tem a própria conta, isolada das outras; a equipe da LN trabalha em aplicativos por área, e o acesso de cada pessoa é organizado no **Painel de Acessos**.

**Fase atual: maquete.** Funciona no navegador, com dados de exemplo, sem senha e sem custo. Os dados ficam só no navegador de quem abre.

Site de teste: https://05pedroleonel.github.io/crm-multiempresa/

Este repositório é separado da uAIInvest e de todos os outros. Nada aqui mexe no código deles.

## Como funciona a entrada

- **Entrar:** a pessoa digita o e-mail. Depois do primeiro acesso, o aparelho fica lembrado e ela entra direto.
- **Criar cadastro → Trabalho na LN:** o pedido fica parado em *Painel de Acessos → Pedidos de acesso* até um administrador escolher as equipes da pessoa.
- **Criar cadastro → Sou cliente → Quero conhecer ou contratar:** cria a conta da empresa (ou da pessoa), já entra no Portal do Cliente e vira um lead no Hub de Vendas.
- **Criar cadastro → Sou cliente → Minha empresa já usa:** a pessoa digita o código de convite da empresa; o administrador da empresa aprova em *Membros*.

Na versão real: quem é da LN entra com a conta Microsoft ou Google da empresa (como o Dynamics); cliente entra com e-mail e link de acesso, com verificação em duas etapas. Tudo pelo login do Supabase.

## Aplicativos (como no Dynamics 365)

| Aplicativo | O que tem |
|---|---|
| Início | O resumo da empresa, conforme o acesso. Diretoria vê **Geral da empresa** (o caminho do cliente, do anúncio até a receita, e como está cada área). As outras pessoas veem uma exibição por área que têm. Não tem painel, cobrança nem atividade. Busca global (tecla /) e sino de avisos ficam no topo |
| Hub de Vendas | Resumo, atividades (ligação, reunião, e-mail, tarefa), oportunidades em quadro, propostas (aceita vira contrato + implantação), contas, metas por vendedor, catálogo |
| Hub de Marketing | Resumo das campanhas com conselho, o que divulgamos, campanhas passo a passo com aprovação da verba, visão do Meta (campanha → conjunto → anúncio + o que só o CRM sabe), criativos, públicos, leads, verba do mês, conexão. **Números de exemplo: o Meta ainda não está ligado** |
| Atendimento | Painel com prazos, fila com N1 → N2 e Central interna, conversa com nota interna e respostas prontas, visão 360 do cliente, usuários dos clientes, “ver como o cliente”, base de conhecimento, prazos (SLA), dados dos clientes |
| Central de ajuda (?) | Qualquer pessoa da LN abre uma **ocorrência** para outra área (Central interna, Vendas, Marketing, Jurídico, Financeiro, Operação de IA). Ela cai no painel de quem resolve. Também tem artigos e avaliação |
| Contratos e Jurídico | Painel jurídico, contratos com assinaturas e renovação automática, renovações por prazo, pedidos de titulares (LGPD, 15 dias), modelos com campos automáticos |
| Financeiro | Resultado, receita recorrente, faturas, inadimplência por faixa de atraso, custos fixos e ponto de equilíbrio, consumo de IA |
| Operação de IA | Saúde dos agentes, configuração (modelo, tom, horário, versão do prompt, chave), implantações com checklist, incidentes, consumo |
| Painel de Acessos | Usuários, equipes, pedidos de acesso, regras de segurança, auditoria |
| Portal do Cliente | O CRM do cliente, agentes, consumo, contratar, chamados, contratos, membros |

### Painéis e exibições (como no Dynamics)

- **Exibição** = um filtro salvo sobre uma tabela: colunas, ordem e condições com E/OU e grupos. Há operadores para texto, número, valor em R$, datas (hoje, últimos/próximos N dias, este mês, mês passado…), opções, sim/não e ligações ("sou eu", "das minhas equipes").
- **Painel** = blocos (número, lista, barras, colunas, rosca, linha no tempo), cada um usando uma exibição. Formatos: Visão geral (4 colunas), 3 colunas, Destaque, 2 colunas, Em branco.
- **Fila de trabalho**: bloco de painel com cartões do que dá para assumir (chamados, incidentes, implantações, pedidos LGPD, leads, usuários para aprovar…). Cada cartão tem ações rápidas (Assumir, Resolver, Escalar N2, Avançar etapa, Aprovar, Marcar paga) que conferem o acesso e ficam na auditoria; clicar abre o registro no aplicativo.
- Cada aplicativo tem a área **Painéis**, que abre na **fila** da área: chamados, ocorrências e outros itens para assumir. Chamado abre por cima da tela, sem trocar de aplicativo. Qualquer pessoa cria e duplica painéis pessoais; publicar para todos exige o acesso **Personalização do sistema**.
- **Operação de IA → Desenvolvimento**: todas as exibições e painéis, e o catálogo de **tabelas e campos** (tipo, valores possíveis, campo sensível).
- A mesma exibição traz registros diferentes para cada pessoa, conforme os acessos. Campo restrito não aparece, não filtra e não soma. Clicar numa barra ou fatia mostra os registros.

### Chamado e ocorrência

- **Chamado** = pedido de um cliente. **Ocorrência** = pedido de uma área da LN para outra. Usam a mesma tabela, com prazo, conversa, nota interna e avaliação.
- Suporte e ocorrência: *Na fila → Em andamento → Resolvido*. Projeto sob medida passa também por *Proposta enviada* e *Aprovado*.

### Do anúncio até a venda

Campanha aprovada → contato chega em **Leads** → *Mandar para Vendas* cria a oportunidade → proposta aceita cria contrato e implantação. O caminho inteiro fica ligado, então o resumo mostra quantas vendas cada campanha trouxe. Projeto com CRM próprio (uAIInvest) recebe os contatos direto no CRM dele.

### Equipes de atendimento

- **Atendimento ao Cliente (N1):** primeira resposta a clientes (portal, WhatsApp, e-mail, telefone).
- **Suporte Técnico (N2):** recebe o que o N1 escala (erro de agente, integração).
- **Central interna:** atende a própria equipe da LN.
- Uma pessoa pode estar em mais de uma (ex.: Davi está no N1 e na Central).

## Painel de Acessos

- **Equipes** recebem acessos em três camadas:
  1. **Aplicativos** — a porta de entrada.
  2. **Tabelas** — para cada privilégio (ler, criar, editar, apagar, atribuir) um nível: *Nenhum*, *Próprio* (só o que é dela), *Equipe* (das pessoas das mesmas equipes) ou *Tudo*.
  3. **Campos sensíveis** — desconto, valores, custos, chaves, telefones: *Oculto*, *Mascarado*, *Ler* ou *Editar*.
- **Usuários** pertencem a uma ou mais equipes e podem ter **acessos individuais** (exceções).
- O **acesso final** é a soma de tudo; vale sempre o maior nível. A aba "Acesso final" mostra de onde vem cada coisa.
- **Administrador** acessa tudo. Ninguém concede mais do que tem, e ninguém mexe nos próprios acessos.
- Tudo fica na **Auditoria**.

## Pastas

| Pasta | O que é |
|---|---|
| `app/` | A maquete (React + TypeScript). O motor de acessos está em `app/src/lib/acessos.ts`. |
| `supabase/schema.sql` | O banco de verdade, com as mesmas regras de acesso aplicadas pelo próprio banco. Ainda não está em uso. |
| `supabase/testes/` | Teste das regras de acesso num Postgres local (38 verificações: quem vê, quem aprova, o que sai mascarado). |
| `scripts/calcular_planos.py` | Calcula tokens, custo e margem de cada plano. |
| `docs/precos.md` | Resultado do cálculo. |
| `docs/integracao-uaiinvest.md` | Como a uAIInvest vai avisar o CRM do consumo, sem mudar o código dela agora. |
| `docs/integracao-meta.md` | Fases, custos e regras para ligar o Meta. |

## Rodar no computador (opcional)

```
cd app
npm install
npm run dev
```

## Próximos passos (quando sair da maquete)

1. Criar o projeto no Supabase (plano grátis), rodar `supabase/schema.sql` e ligar o login com Microsoft/Google.
2. Trocar o armazenamento do navegador pelo Supabase.
3. Função que recebe o consumo dos agentes (ver `docs/integracao-uaiinvest.md`).
4. Ligar o Meta para ler os números das campanhas (ver `docs/integracao-meta.md`).
5. Advogado revisa contrato-mestre, LGPD e propriedade do código antes do primeiro cliente pagante.
6. Deixar o repositório privado antes de entrar qualquer dado real.
