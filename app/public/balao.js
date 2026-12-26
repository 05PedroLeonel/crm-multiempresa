// Botão de conversa para o site do cliente. Uso: <script src="https://SEU-CRM/balao.js" data-codigo="CODIGO" async></script>
(function () {
  var s = document.currentScript, codigo = s && s.getAttribute('data-codigo')
  if (!codigo || document.getElementById('crm-balao')) return
  var base = new URL(s.src).origin, cor = s.getAttribute('data-cor') || '#17624a', aberto = false, janela = null
  if (!/^#[0-9a-f]{3,8}$/i.test(cor)) cor = '#17624a'
  var estilo = function (e, o) { for (var k in o) e.style.setProperty(k, o[k], 'important'); return e }
  var icone = function (d) { return '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>' }
  var FALAR = icone('M4 5h16v11H10l-5 4v-4H4z'), FECHAR = icone('M6 6l12 12M18 6L6 18')
  var botao = document.createElement('button')
  botao.id = 'crm-balao'; botao.type = 'button'; botao.innerHTML = FALAR
  botao.setAttribute('aria-label', 'Abrir conversa'); botao.setAttribute('aria-expanded', 'false')
  estilo(botao, { position: 'fixed', right: '20px', bottom: '20px', width: '58px', height: '58px', 'border-radius': '50%', border: '0', padding: '0', background: cor, cursor: 'pointer', 'z-index': '2147483001', display: 'grid', 'place-items': 'center', 'box-shadow': '0 4px 14px rgba(0,0,0,.25)' })
  function arrumar() {
    var pequeno = window.innerWidth < 520
    if (janela) estilo(janela, { position: 'fixed', right: pequeno ? '0' : '20px', bottom: pequeno ? '0' : '90px', width: pequeno ? '100%' : '390px', height: pequeno ? '100%' : 'min(620px, calc(100vh - 110px))', border: '0', 'border-radius': pequeno ? '0' : '14px', 'box-shadow': '0 10px 34px rgba(0,0,0,.28)', 'z-index': '2147483000', background: '#fff', display: aberto ? 'block' : 'none', 'max-width': 'none' })
    // Com a janela aberta no celular, o botão vira o de fechar, no canto de cima
    estilo(botao, pequeno && aberto ? { top: '10px', bottom: 'auto', right: '10px', width: '44px', height: '44px', 'box-shadow': 'none', background: 'transparent' } : { top: 'auto', bottom: '20px', right: '20px', width: '58px', height: '58px', 'box-shadow': '0 4px 14px rgba(0,0,0,.25)', background: cor })
  }
  function trocar() {
    aberto = !aberto
    if (aberto && !janela) { janela = document.createElement('iframe'); janela.src = base + '/conversar/' + encodeURIComponent(codigo); janela.title = 'Conversa'; janela.allow = 'clipboard-write'; document.body.appendChild(janela) }
    botao.innerHTML = aberto ? FECHAR : FALAR
    botao.setAttribute('aria-label', aberto ? 'Fechar conversa' : 'Abrir conversa'); botao.setAttribute('aria-expanded', String(aberto))
    arrumar()
    if (aberto) janela.focus(); else botao.focus()
  }
  botao.addEventListener('click', trocar)
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && aberto) trocar() })
  window.addEventListener('resize', arrumar)
  var por = function () { document.body.appendChild(botao) }
  if (document.body) por(); else document.addEventListener('DOMContentLoaded', por)
})()
