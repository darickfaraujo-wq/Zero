"""Teste de navegador (opcional): executa o _onRender REAL da ficha sobre o HTML renderizado e clica nas abas.
Uso: node tests/render-sheet.mjs && python3 tests/browser-tabs.py   (requer playwright + chromium)"""
import http.server, threading, functools, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k): pass
handler = functools.partial(Quiet, directory=str(root))
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_address[1]}"

with sync_playwright() as p:
    browser = p.chromium.launch(); page = browser.new_page(viewport={"width": 990, "height": 850})
    errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{base}/.preview/actor.html")
    page.evaluate("""async () => {
      const { installFoundry } = await import('/tests/foundry-stub.mjs'); installFoundry();
      const { ZeroActorSheet } = await import('/scripts/sheets/actor-sheet.mjs');
      window.__calls = [];
      const sheet = new ZeroActorSheet({ document: { system: { defense: { defending: false } }, update: async data => { window.__calls.push(data); } } });
      Object.defineProperty(sheet, 'element', { value: document.querySelector('.zero.sheet') });
      sheet._onRender({}, {});
      window.__sheet = sheet;
    }""")
    state = lambda: page.evaluate("""() => ({
      tab: [...document.querySelectorAll('.zero-tab-button.active')].map(b => b.dataset.zeroTab),
      panel: [...document.querySelectorAll('.zero-tab-panel.active')].map(b => b.dataset.tab),
      visible: [...document.querySelectorAll('.zero-tab-panel')].filter(p => getComputedStyle(p).display !== 'none').map(p => p.dataset.tab) })""")
    assert state() == {"tab": ["ficha"], "panel": ["ficha"], "visible": ["ficha"]}, state()
    for tab in ["pericias", "talentos", "magias", "combate", "aspectos", "ferimentos", "biografia", "ficha"]:
        page.click(f".zero-tab-button[data-zero-tab='{tab}']")
        s = state()
        assert s == {"tab": [tab], "panel": [tab], "visible": [tab]}, (tab, s)
    # botões de operação (data-action="op"): um clique = uma execução
    page.click(".zero-tab-button[data-zero-tab='combate']")
    page.click("[data-op='toggleDefending']")
    page.wait_for_timeout(100)
    calls = page.evaluate("window.__calls")
    assert calls == [{"system.defense.defending": True}], calls
    # ícones do cabeçalho da janela: o CSS do sistema não pode sobrescrever a fonte de ícones
    page.evaluate("""() => {
      const style = document.createElement('style'); style.textContent = '.fa-solid { font-family: "FA Test Family" !important; }'.replace(' !important', '');
      document.head.append(style);
      const header = document.createElement('header'); header.className = 'window-header';
      header.innerHTML = '<button type="button" class="header-control icon fa-solid fa-xmark" id="hc-test"></button>';
      document.querySelector('.zero.sheet').prepend(header);
    }""")
    family = page.evaluate("getComputedStyle(document.getElementById('hc-test')).fontFamily")
    assert "FA Test Family" in family, family
    # botões das perícias ficam em UMA linha (não empilham)
    page.click(".zero-tab-button[data-zero-tab='pericias']")
    rows = page.evaluate("""() => [...document.querySelectorAll('.zero-duras tr')].map(tr => { const b = [...tr.querySelectorAll('.dura-tools button')]; return { n: b.length, tops: new Set(b.map(x => Math.round(x.getBoundingClientRect().top))).size, h: Math.round(tr.querySelector('.dura-tools').getBoundingClientRect().height) }; }).filter(r => r.n > 1)""")
    assert rows and all(r["tops"] == 1 for r in rows), rows
    assert max(r["h"] for r in rows) < 40, ("coluna de botões alta demais", max(r["h"] for r in rows))
    # abas maiores
    fs = page.evaluate("parseFloat(getComputedStyle(document.querySelector('.zero-tab-button')).fontSize)")
    h = page.evaluate("document.querySelector('.zero-tab-button').getBoundingClientRect().height")
    assert fs >= 14 and h >= 46, (fs, h)
    # favoritas aparecem no centro da ficha
    page.click(".zero-tab-button[data-zero-tab='ficha']")
    favs = page.evaluate("document.querySelectorAll('.zero-favorites .zero-fav').length")
    assert favs == 4, favs
    # pia-mater recolhida continua recolhida depois de a ficha ser redesenhada (ex.: ao modificar uma dura-mater)
    page.click(".zero-tab-button[data-zero-tab='pericias']")
    page.evaluate("""() => { window.__fresh = document.querySelector('.zero.sheet .zero-shell').innerHTML; }""")
    page.click(".zero-pia[data-zero-open='pia-guerra'] > summary")
    page.wait_for_timeout(150)
    assert page.evaluate("document.querySelector(\"[data-zero-open='pia-guerra']\").open") is False
    page.evaluate("""() => { document.querySelector('.zero.sheet .zero-shell').innerHTML = window.__fresh; window.__sheet._onRender({}, {}); }""")
    states = page.evaluate("Object.fromEntries([...document.querySelectorAll('.zero-pia')].map(d => [d.dataset.zeroOpen, d.open]))")
    assert states["pia-guerra"] is False, states
    assert all(v for k, v in states.items() if k != "pia-guerra"), states
    # a rolagem da aba também volta
    page.evaluate("document.querySelector('.zero-tab-panel[data-tab=pericias]').scrollTop = 120")
    page.wait_for_timeout(150)
    page.evaluate("""() => { const shell = document.querySelector('.zero.sheet .zero-shell'); shell.innerHTML = window.__fresh; window.__sheet._onRender({}, {}); }""")
    assert page.evaluate("document.querySelector('.zero-tab-panel[data-tab=pericias]').scrollTop") in range(100, 121), "rolagem preservada"
    # botão de passo da criação guiada também navega
    page.evaluate("document.querySelector('.zero-steps') && document.querySelector('.zero-steps [data-zero-tab]').click()")
    assert not errors, errors
    print("navegador OK: abas, botão op 1x/clique, ícones do cabeçalho, perícias em linha, abas maiores, favoritas, pias recolhidas e rolagem preservadas")
    browser.close()
