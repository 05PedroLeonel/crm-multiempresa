# CRM multiempresa

CRM para a empresa de soluções com IA, automação e sites. Cada cliente tem a própria conta, isolada das outras; a empresa principal enxerga e gerencia tudo. Todo agente nasce de um contrato e fica ligado a uma conta.

**Fase atual: maquete.** Funciona no navegador, com dados de exemplo, sem login real e sem custo nenhum. Os dados ficam só no navegador de quem abre. Serve para testar o fluxo, mostrar para o time e ajustar antes de construir o sistema de verdade.

Este repositório é separado da uAIInvest e de todos os outros. Nada aqui mexe no código deles.

## O que tem aqui

| Pasta | O que é |
|---|---|
| `app/` | A maquete (React + TypeScript). |
| `supabase/schema.sql` | O banco de dados de verdade, com o isolamento entre clientes. Ainda não está em uso. |
| `scripts/calcular_planos.py` | Calcula tokens, custo e margem de cada plano. |
| `docs/precos.md` | Resultado do cálculo, em texto. |
| `docs/integracao-uaiinvest.md` | Como a uAIInvest vai avisar o CRM do consumo, sem mudar o código dela agora. |
| `.github/workflows/publicar.yml` | Publica a maquete no GitHub Pages sozinho a cada envio. |

## O que dá pra fazer na maquete

- Entrar como pessoas diferentes (dono, comercial, técnico, financeiro, suporte, admin de cliente, operador…) e ver o que cada uma enxerga.
- Empresa principal: painel com receita, custo e margem por conta; contas; contratos (mestre + anexos); agentes; consumo de tokens; chamados; equipe; tabela de permissões; auditoria.
- Cliente: CRM com contatos e vendas, agentes contratados com uso da franquia, contratar plano, abrir chamado de sob medida, convidar membros.
- Chamado sob medida entregue vira agente ativo, com anexo de contrato.
- uAIInvest como parceiro fundador: 100% de desconto, mas o custo aparece.

## Rodar no computador (opcional)

Precisa do Node.js instalado.

```
cd app
npm install
npm run dev
```

Abre o endereço que aparecer (normalmente http://localhost:5173).

## Recalcular os preços

```
python3 scripts/calcular_planos.py
```

Atualiza `app/src/data/planos.json` e `docs/precos.md`.

## Próximos passos (quando for sair da maquete)

1. Criar o projeto no Supabase (plano grátis) e rodar `supabase/schema.sql`.
2. Trocar o armazenamento do navegador pelo Supabase e o "escolher perfil" por login de verdade.
3. Criar a função que recebe o consumo dos agentes (ver `docs/integracao-uaiinvest.md`).
4. Advogado revisa contrato-mestre, LGPD e propriedade do código antes do primeiro cliente pagante.
