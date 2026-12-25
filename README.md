# LN CRM

CRM da LN (nome temporário), empresa de soluções com IA, automação e sites. Cada cliente tem a própria conta, isolada das outras; a equipe da LN trabalha em aplicativos por área, e o acesso de cada pessoa é organizado no **Painel de Acessos**.

**Fase atual: maquete.** Funciona no navegador, com dados de exemplo, sem senha e sem custo. Os dados ficam só no navegador de quem abre.

O mesmo código monta dois CRMs separados:

| CRM | Endereço de teste | Entre com |
|---|---|---|
| Da LN: vende, implanta e cuida dos agentes | https://05pedroleonel.github.io/crm-multiempresa/ | `pedro@ln.exemplo` |
| Da uAIInvest: cuida dos assinantes e dos agentes dela | https://05pedroleonel.github.io/crm-multiempresa/uai/ | `pedro@uai.exemplo` |

Este repositório é separado da uAIInvest e de todos os outros. Nada aqui mexe no código deles. Veja `docs/dois-crms.md`.

## Como funciona a entrada

- **Entrar:** a pessoa digita o e-mail. Depois do primeiro acesso, o aparelho fica lembrado e ela entra direto.
- **Criar cadastro → Trabalho na LN:** o cadastro fica parado e vira sozinho uma ocorrência na fila do **Suporte Técnico (N2)**, que escolhe as equipes da pessoa e libera a entrada.
- **Criar cadastro → Sou cliente → Quero conhecer ou contratar:** cria a conta da empresa (ou da pessoa), já entra no Portal do Cliente e vira um lead no Hub de Vendas.
- **Criar cadastro → Sou cliente → Minha empresa já usa:** a pessoa digita o código de convite da empresa; o administrador da empresa aprova em *Membros*.

Na versão real: quem é da LN entra com a conta Microsoft ou Google da empresa (como o Dynamics); cliente entra com e-mail e link de acesso, com verificação em duas etapas. Tudo pelo login do Supabase.

## Aplicativos (como no Dynamics 365)

| Aplicativo | O que tem |
|---|---|
| Início | O resumo da empresa, conforme o acesso. Diretoria vê **Geral da empresa** (o caminho do cliente, do anúncio até a receita, e como está cada área). As outras pessoas veem uma exibição por área que têm. Não tem painel, cobrança nem atividade. Busca global (tecla /) e sino de avisos ficam no topo |
| Hub de Vendas | Resumo, atividades (ligação, reunião, e-mail, tarefa), oportunidades em quadro, propostas (aceita vira contrato + implantação), contas, metas por vendedor, catálogo |
| Hub de Marketing | Resumo das campanhas com conselho, o que divulgamos, campanhas passo a passo com aprovação da verba, visão do Meta (campanha → conjunto → anúncio + o que só o CRM sabe), criativos, públicos, leads, verba do mês, conexão. **Números de exemplo: o Meta ainda não está ligado** |
| Atendimento | **Painel do Agente** por equipe (Aguardando Atendimento, Em Atendimento, Aguardando Solicitante, Problemas), Visão e Qualidade do atendimento, fila com N1 → N2 e Central interna, **Problemas** (várias ocorrências com a mesma causa), conversa com nota interna e respostas prontas, visão 360 do cliente, usuários dos clientes, “ver como o cliente”, base de conhecimento, prazos (SLA), dados dos clientes |
| Central de ajuda (?) | A pessoa da LN abre uma **ocorrência** para outra equipe. Suporte Técnico e Central interna atendem todo mundo; as outras aparecem se a equipe dela puder mandar para lá. Cai no painel de quem resolve. Também tem artigos e avaliação |
| Contratos e Jurídico | Painel jurídico, contratos com assinaturas e renovação automática, renovações por prazo, pedidos de titulares (LGPD, 15 dias), modelos com campos automáticos |
| Financeiro | Resultado, receita recorrente, faturas, inadimplência por faixa de atraso, custos fixos e ponto de equilíbrio, consumo de IA |
| Operação de IA | Saúde dos agentes, cadastro com versões, testes e simulador (**Experimentar**), modelos de agente para vender, implantações com aprovação do cliente, conversas ao vivo, auditor, agendas, execuções e erros, incidentes com roteiro, consumo |
| Painel de Acessos | Usuários, equipes (acessos, fila e envio, membros), pedidos de acesso, regras de segurança, auditoria. Não tem painel: pedido de acesso é ocorrência do Suporte Técnico |
| Portal do Cliente | O CRM do cliente, agentes, consumo, contratar, chamados, contratos, membros |

### Painéis e exibições (como no Dynamics)

- **Exibição** = um filtro salvo sobre uma tabela: colunas, ordem e condições com E/OU e grupos. Há operadores para texto, número, valor em R$, datas (hoje, últimos/próximos N dias, este mês, mês passado…), opções, sim/não e ligações ("sou eu", "das minhas equipes").
- **Painel** = blocos (número, lista, barras, colunas, rosca, linha no tempo), cada um usando uma exibição. Formatos: Visão geral (4 colunas), 3 colunas, Destaque, 2 colunas, Em branco.
- **Fila de trabalho**: bloco de painel com cartões do que dá para assumir (chamados, incidentes, implantações, pedidos LGPD, leads, usuários para aprovar…). Cada cartão tem ações rápidas (Assumir, Resolver, Escalar N2, Avançar etapa, Aprovar, Marcar paga) que conferem o acesso e ficam na auditoria; clicar abre o registro no aplicativo.
- Cada aplicativo (menos o Painel de Acessos) tem a área **Painéis**, que abre na **fila** da área: chamados, ocorrências e outros itens para assumir. Chamado abre por cima da tela, sem trocar de aplicativo.
- **Seletor de equipe**, ao lado do seletor de painel: aparece quando mais de uma equipe atende no mesmo aplicativo (hoje, no Atendimento). A pessoa só escolhe entre as equipes dela; quem vê tudo escolhe qualquer uma. Vale para todos os painéis do aplicativo, então não é preciso duplicar painel por equipe.
- Criar painel e exibição segue **Personalização do sistema**: *Próprio* = só para mim, *Equipe* = para uma equipe minha, *Tudo* = para todos da LN.
- **Operação de IA → Desenvolvimento**: todas as exibições e painéis, e o catálogo de **tabelas e campos** (tipo, valores possíveis, campo sensível).
- A mesma exibição traz registros diferentes para cada pessoa, conforme os acessos. Campo restrito não aparece, não filtra e não soma. Clicar numa barra ou fatia mostra os registros.

### Chamado e ocorrência

- **Chamado** = pedido de um cliente. **Ocorrência** = pedido de uma área da LN para outra. Usam a mesma tabela, com prazo, conversa, nota interna e avaliação.
- Suporte e ocorrência: *Aguardando atendimento → Em atendimento ⇄ Aguardando solicitante → Resolvido*. Enquanto espera quem pediu, o prazo para de correr; quando a pessoa responde, ele volta. Projeto sob medida passa também por *Proposta enviada* e *Aprovado*.
- Quem mexe é a equipe da fila. Quem pediu, a equipe que já passou o chamado adiante e o dono da conta do cliente **acompanham**, sem mexer.
- **Problema** = a causa de várias ocorrências: *Identificado → Aguardando solução → Operação assistida → Resolvido*. Resolver o problema fecha as ocorrências ligadas e avisa quem pediu.

### Do anúncio até a venda

Campanha aprovada → contato chega em **Leads** → *Mandar para Vendas* cria a oportunidade → proposta aceita cria contrato e implantação. O caminho inteiro fica ligado, então o resumo mostra quantas vendas cada campanha trouxe. Projeto com CRM próprio (uAIInvest) recebe os contatos direto no CRM dele.

### Equipes de atendimento

- **Atendimento ao Cliente (N1):** primeira resposta a clientes (portal, WhatsApp, e-mail, telefone).
- **Suporte Técnico (N2):** recebe o que o N1 escala (erro de agente, integração) e **entrega acesso**: cadastro novo e pedido de acesso caem na fila dele.
- **Central interna:** atende a própria equipe da LN.
- Uma equipe não abre a fila da outra. Uma pessoa pode estar em mais de uma (ex.: Davi está no N1 e na Central).

## Painel de Acessos

- **Equipes** recebem acessos em três camadas:
  1. **Aplicativos** — a porta de entrada.
  2. **Tabelas** — para cada privilégio (ler, criar, editar, apagar, atribuir) um nível: *Nenhum*, *Próprio* (só o que é dela), *Equipe* (das pessoas das mesmas equipes) ou *Tudo*.
  3. **Campos sensíveis** — desconto, valores, custos, chaves, telefones: *Oculto*, *Mascarado*, *Ler* ou *Editar*.
- **Usuários** pertencem a uma ou mais equipes e podem ter **acessos individuais** (exceções).
- O **acesso final** é a soma de tudo; vale sempre o maior nível. A aba "Acesso final" mostra de onde vem cada coisa.
- **Criar** e **Atribuir** também olham para quem o registro vai. Em *Equipes → Fila e envio* fica a lista de equipes para quem cada uma pode mandar: *Próprio* só cria e assume para si, *Equipe* manda para colegas e para as equipes da lista, *Tudo* manda para qualquer uma.
- **Entregar acesso** (Usuários → Atribuir) é colocar a pessoa numa equipe já aprovada, ou dar um acesso individual que alguma dessas equipes já tem. Equipe **protegida** (Diretoria e as que dão poder sobre os acessos) só administrador mexe.
- **Administrador** acessa tudo. Ninguém mexe nos próprios acessos.
- Toda gravação passa por um guarda (`app/src/lib/regras.ts`): se a tela deixar passar algo que o Painel de Acessos não permite, não salva, avisa e registra na auditoria.
- Tudo fica na **Auditoria**.

## Pastas

| Pasta | O que é |
|---|---|
| `app/` | As telas (React + TypeScript), para os dois CRMs. O que existe para liberar está em `app/src/lib/acessos.ts`; quem pode o quê, em `app/src/lib/regras.ts` |
| `app/testes/` | Tenta cada ação do sistema com cada pessoa de exemplo, nas duas edições. Roda antes de cada publicação |
| `agentes/` | Os agentes de verdade da LN: Atendimento, Financeiro, Pesquisa e Agenda. Comece pelo `agentes/README.md` |
| `supabase/` | O banco de verdade, com as mesmas regras de acesso aplicadas por ele. Ainda não está em uso. Rodar nesta ordem: `schema.sql`, `operacao.sql`, `agentes.sql` |
| `supabase/testes/` | Montam o banco do zero e conferem acesso, operação e os agentes conversando com ele, com a IA simulada |
| `scripts/calcular_planos.py` | Calcula tokens, custo e margem de cada plano |

## Documentos

| Documento | O que responde |
|---|---|
| `docs/referencia-agentes.md` | O que usamos do prompt de referência, o desenho do banco, as próximas tarefas, os riscos e as perguntas |
| `docs/dois-crms.md` | O que é igual e o que muda entre o CRM da LN e o da uAIInvest |
| `docs/contrato-integracao.md` | Como um agente conversa com o CRM |
| `docs/precos.md` | Custo e margem de cada plano |
| `docs/integracao-meta.md` | Fases, custos e regras para ligar os anúncios do Meta |

## Rodar no computador (opcional)

```
cd app
npm install
npm run dev        # o CRM da LN
npm run dev:uai    # o CRM da uAIInvest
npm test           # confere as regras
```

## Próximos passos

A ordem completa, com o que falta e quando cada tarefa está pronta, está em `docs/referencia-agentes.md`. Em resumo:

1. Criar o projeto no Supabase (plano grátis) e rodar os três arquivos do banco.
2. Ligar o login de verdade e trocar o armazenamento do navegador pelo banco, uma área por vez.
3. Rodar os testes dos agentes com a IA de verdade.
4. Deixar o repositório privado e levar o site para uma hospedagem que aceite uso comercial, antes de entrar qualquer dado real.
5. Piloto: primeiro o número da própria LN, depois uma empresa.
6. Advogado revisa contrato, LGPD e propriedade do código antes do primeiro cliente pagante.
