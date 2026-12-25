// Modelos de documento do CRM da uAIInvest. São rascunhos para o jurídico, como os da LN em pages/Juridico.tsx.
export const DOCUMENTOS_UAI = [
  { nome: 'Termos de uso', uso: 'Aceito no cadastro', texto: [
    'O SERVIÇO. A uAIInvest explica notícias e conceitos do mercado e ajuda a organizar renda e gastos. Ela não recomenda compra nem venda, não opera e não acessa corretora ou banco.',
    'QUEM DECIDE. As decisões sobre dinheiro são sempre do ASSINANTE.',
    'INTELIGÊNCIA ARTIFICIAL. As respostas são escritas por inteligência artificial e podem ter erro. O agente se apresenta como assistente virtual e sempre oferece uma pessoa.',
    'ASSINATURA: {{plano.nome}}, {{plano.preco}} por mês. O cancelamento vale para o mês seguinte.',
    'CONTA. O acesso é pessoal. Não compartilhe o seu.',
    'ATENDIMENTO. Prazo de resposta conforme a prioridade: alta {{sla.alta}}, média {{sla.media}}, baixa {{sla.baixa}}.',
  ] },
  { nome: 'Política de privacidade (LGPD)', uso: 'Aceita no cadastro', texto: [
    'A uAIInvest é a controladora dos dados do ASSINANTE.',
    'O que guardamos: cadastro, o que a pessoa acompanha, conversas com os agentes e os lançamentos que ela informa.',
    'Para quê: responder, enviar as notícias escolhidas, organizar os lançamentos e cobrar a assinatura.',
    'Quem mais recebe: {{fornecedores}}. A lista atualizada fica no portal, em Dados e privacidade.',
    'Por quanto tempo: conversas por {{config.guarda}} dias. Cadastro e faturas pelo prazo da lei.',
    'As conversas não são usadas para treinar inteligência artificial, e a equipe só abre uma conversa para resolver um problema.',
    'O ASSINANTE pode ver, corrigir, levar ou apagar os dados pelo portal, com resposta em até 15 dias.',
  ] },
  { nome: 'Aviso de conteúdo informativo', uso: 'Em todo conteúdo, resumo e anúncio', texto: [
    'Conteúdo informativo. Não é recomendação de compra ou venda.',
    'Resultado passado não garante resultado futuro.',
  ] },
  { nome: 'Contrato de parceria', uso: 'Para grupos e comunidades', texto: [
    'PARCEIRO: {{conta.nome}}. Leva a assinatura para os membros com desconto de {{conta.desconto}}.',
    'Cada membro aceita os Termos de uso por conta própria. O PARCEIRO não recebe dado pessoal nem conversa de nenhum membro.',
    'O PARCEIRO não promete ganho nem fala em nome da uAIInvest.',
    'SAÍDA. Qualquer parte pode encerrar com {{parceria.aviso}} dias de aviso. Quem já assina continua até o fim do mês pago.',
  ] },
]
