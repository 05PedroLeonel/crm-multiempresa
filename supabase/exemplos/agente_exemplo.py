"""Exemplo de agente ligado ao CRM da LN. Só usa o que já vem no Python.

Para ligar um agente de verdade, copie a classe CRM e a ordem dos passos em `atender`.
O resto é uma conversa de mentira, para testar a ligação sem gastar com IA nem WhatsApp.
O formato completo está em docs/contrato-integracao.md.

Ficam no cofre de segredos do servidor, nunca no código:
  CRM_URL            https://<projeto>.supabase.co
  CRM_CHAVE_PUBLICA  a chave publicável do projeto (só diz qual projeto é)
  CRM_CHAVE_AGENTE   agt_live_... (uma por agente, criada no CRM)
"""
import json, os, time, urllib.error, urllib.request, uuid


class Recusado(Exception):
    """O CRM entendeu e disse não. Tentar de novo não muda a resposta."""
    def __init__(self, status, mensagem):
        super().__init__(mensagem)
        self.status = status


class CRM:
    def __init__(self, url, publica, agente, esperas=(0, 1, 4)):
        self.url, self.publica, self.agente, self.esperas = url.rstrip('/'), publica, agente, esperas
        self.pendentes = []          # no agente de verdade, guarde no banco: se ele reiniciar, nada se perde
        self.ultima = (0, None)      # última resposta sobre poder trabalhar

    def chamar(self, funcao, **dados):
        corpo = json.dumps({'_chave': self.agente, **dados}).encode()
        for espera in self.esperas:
            time.sleep(espera)
            pedido = urllib.request.Request(f'{self.url}/rest/v1/rpc/{funcao}', corpo, {'apikey': self.publica, 'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(pedido, timeout=5) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if e.code < 500 and e.code != 429:
                    raise Recusado(e.code, json.load(e).get('message', '')) from None
            except (urllib.error.URLError, TimeoutError):
                pass
        raise ConnectionError('O CRM não respondeu')

    def avisar(self, funcao, **aviso):
        """Se o CRM estiver fora do ar, guarda para depois. A chave_unica impede de contar duas vezes."""
        try:
            return self.chamar(funcao, _aviso=aviso)
        except ConnectionError:
            self.pendentes.append((funcao, aviso))
            return None

    def mandar_pendentes(self):
        fila, self.pendentes = self.pendentes, []
        for funcao, aviso in fila:
            self.avisar(funcao, **aviso)

    def pode_trabalhar(self):
        """Pausa e limite de gasto são do CRM. Sem resposta, vale a última por 10 minutos; depois disso, para."""
        try:
            self.ultima = (time.time(), self.chamar('agente_situacao'))
        except ConnectionError:
            if time.time() - self.ultima[0] > 600:
                return False
        return self.ultima[1]['pode_responder']


def atender(crm, mensagem, pensar, enviar):
    """Uma mensagem do cliente, do começo ao fim. Devolve o que aconteceu."""
    inicio = time.time()
    r = crm.avisar('registrar_mensagem', conversa=mensagem['conversa'], chave_unica=mensagem['id'], de='cliente', texto=mensagem['texto'],
                   pessoa=mensagem['pessoa'], telefone=mensagem['telefone'], canal='whatsapp')
    if (r and r['quem_responde'] == 'pessoa') or not crm.pode_trabalhar():
        return 'uma pessoa responde'

    ia = pensar(mensagem['texto'])                              # aqui entra a chamada de verdade para a IA
    try:                                                        # registra antes de enviar: se alguém assumiu agora, o agente cala
        crm.avisar('registrar_mensagem', conversa=mensagem['conversa'], chave_unica='r-' + mensagem['id'], de='agente', texto=ia['texto'])
    except Recusado as e:
        if e.status == 409:
            return 'uma pessoa assumiu'
        raise
    enviar(mensagem['telefone'], ia['texto'])
    if ia.get('chamar_pessoa'):
        crm.avisar('chamar_pessoa', conversa=mensagem['conversa'], motivo=ia['chamar_pessoa'], resumo=ia.get('resumo', ''))
    crm.avisar('registrar_execucao', chave_unica='x-' + mensagem['id'], conversa=mensagem['conversa'], versao=ia['versao'], modelo=ia['modelo'],
               tokens_entrada=ia['entrada'], tokens_cache=ia['cache'], tokens_saida=ia['saida'], mensagens_whatsapp=1,
               duracao_ms=round((time.time() - inicio) * 1000), resultado='transferida' if ia.get('chamar_pessoa') else 'respondida', ferramentas=ia.get('ferramentas', []))
    return 'transferido' if ia.get('chamar_pessoa') else 'respondido'


def ia_de_mentira(texto):
    sabe = 'horário' in texto.lower()
    return {'texto': 'Sou o assistente virtual. Abrimos das 8h às 18h.' if sabe else 'Vou chamar alguém da equipe para te ajudar.', 'chamar_pessoa': None if sabe else 'nao_soube',
            'resumo': texto[:200], 'versao': 1, 'modelo': 'claude-haiku-5-5', 'entrada': 2000, 'cache': 1500, 'saida': 120}


if __name__ == '__main__':
    crm = CRM(os.environ['CRM_URL'], os.environ['CRM_CHAVE_PUBLICA'], os.environ['CRM_CHAVE_AGENTE'])
    conversa = 'teste-' + uuid.uuid4().hex[:8]
    for texto in ('Oi, qual o horário?', 'Vocês fazem entrega?', 'Alguém aí?'):
        m = {'id': uuid.uuid4().hex, 'conversa': conversa, 'texto': texto, 'pessoa': 'Pessoa de teste', 'telefone': '31900000000'}
        print(f'{texto:22} -> {atender(crm, m, ia_de_mentira, lambda telefone, t: None)}')
