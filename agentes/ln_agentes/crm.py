"""O lado do agente no contrato de integração (docs/contrato-integracao.md). Só usa o que já vem no Python.

Ficam no cofre de segredos do servidor, nunca no código:
  CRM_URL            https://<projeto>.supabase.co
  CRM_CHAVE_PUBLICA  a chave publicável do projeto (só diz qual projeto é)
  CRM_CHAVE_AGENTE   agt_live_... (uma por agente, criada no CRM)
"""
import hashlib, json, sqlite3, threading, time, urllib.error, urllib.request
from . import config


class Recusado(Exception):
    """O CRM entendeu e disse não. Tentar de novo não muda a resposta."""
    def __init__(self, status, mensagem):
        super().__init__(mensagem)
        self.status = status


class SemCRM(ConnectionError):
    """O CRM não respondeu nem depois de tentar de novo."""


class CRM:
    def __init__(self, url, publica, chave, guarda=':memory:', esperas=(0, 1, 4), relogio=time.time):
        self.url, self.publica, self.chave, self.esperas, self.relogio = url.rstrip('/'), publica, chave, esperas, relogio
        self.agente = hashlib.sha256(chave.encode()).hexdigest()[:16]     # para separar os avisos guardados sem guardar a chave
        self.lida, self.ultima, self.caiu = 0, None, None
        self.trava = threading.RLock()
        self.banco = sqlite3.connect(guarda, check_same_thread=False)     # se o agente reiniciar, nada se perde
        with self.banco:
            self.banco.execute('create table if not exists avisos (id integer primary key, agente text, funcao text, aviso text)')

    def chamar(self, funcao, **dados):
        corpo = json.dumps({'_chave': self.chave, **dados}).encode()
        caido = self.caiu is not None and self.relogio() - self.caiu < 30     # acabou de falhar: uma tentativa só, para ninguém esperar minutos
        for espera in (0,) if caido else self.esperas:
            time.sleep(espera)
            pedido = urllib.request.Request(f'{self.url}/rest/v1/rpc/{funcao}', corpo, {'apikey': self.publica, 'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(pedido, timeout=3 if caido else 10) as r:
                    resposta = json.load(r)
                self.caiu = None
                return resposta
            except urllib.error.HTTPError as e:
                if e.code < 500 and e.code != 429:
                    raise Recusado(e.code, json.load(e).get('message', '')) from None
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
                pass
        self.caiu = self.relogio()
        raise SemCRM('O CRM não respondeu')

    # ---------- Avisos: se o CRM cair, ficam guardados e vão depois. A chave_unica impede de contar duas vezes. ----------
    def avisar(self, funcao, **aviso):
        try:
            return self.chamar(funcao, _aviso=aviso)
        except SemCRM:
            with self.trava, self.banco:
                self.banco.execute('insert into avisos (agente, funcao, aviso) values (?, ?, ?)', (self.agente, funcao, json.dumps(aviso)))
            return None

    def guardados(self):
        with self.trava:
            return self.banco.execute('select id, funcao, aviso from avisos where agente = ? order by id', (self.agente,)).fetchall()

    def mandar_guardados(self):
        """Na ordem em que aconteceram. Para no primeiro que não passar; o que o CRM recusar não adianta insistir."""
        for id, funcao, aviso in self.guardados():
            try:
                self.chamar(funcao, _aviso=json.loads(aviso))
            except SemCRM:
                return False
            except Recusado:
                pass
            with self.trava, self.banco:
                self.banco.execute('delete from avisos where id = ?', (id,))
        return True

    # ---------- Posso trabalhar? Com qual versão? ----------
    def situacao(self, nova=False):
        """Pausa e limite são do CRM. Lê no máximo uma vez por minuto. Sem o CRM, a última resposta vale por 10 minutos; depois, para."""
        agora = self.relogio()
        if self.ultima and not nova and agora - self.lida < 60:
            return self.ultima
        try:
            self.ultima, self.lida = self.chamar('agente_situacao'), agora
        except SemCRM:
            if not self.ultima or agora - self.lida > config.MINUTOS_SEM_CRM * 60:
                return {**(self.ultima or {}), 'pode_responder': False, 'motivo': 'sem_crm'}
        return self.ultima

    def aprender(self, resposta):
        """Toda resposta do CRM diz se o agente ainda pode trabalhar: vale na hora, sem esperar o minuto."""
        if resposta and self.ultima and 'pode_responder' in resposta:
            self.ultima = {**self.ultima, 'pode_responder': resposta['pode_responder'], 'motivo': resposta.get('motivo')}
