# Browser test: python3 test/screen.py
import http.server, threading, functools
from playwright.sync_api import sync_playwright
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory='public')
H.func.log_message = lambda *a: None
s = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H); threading.Thread(target=s.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 360, 'height': 640}); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto('http://127.0.0.1:8765/'); g.fill('#rounds', '500'); g.screenshot(path='/tmp/home.png')
    g.click('#go'); g.wait_for_selector('#num:not(:empty)')
    assert g.inner_text('body').strip() == g.inner_text('#num').strip()  # only numbers on screen
    g.click('#stage'); assert g.is_visible('#restart'); g.click('#resume')
    g.wait_for_selector('#answer', state='visible'); g.click('#keys button >> text="1"'); g.click('#submit')
    assert g.is_visible('#next'); assert g.evaluate("JSON.parse(localStorage.opts).rounds") == 500; g.click('.quit >> visible=true')
    g.click('#progBtn'); assert 'Addition 1x1' in g.inner_text('#stats'); g.click('#progress .back')
    g.click('#optBtn'); g.fill('#flash', '0.2'); g.select_option('#decimals', '1'); g.click('#options .back')
    for t in ['sub', 'mul', 'div', 'down', 'up', 'mulchain', 'mix']:
        g.select_option('#type', t); g.fill('#start', '12') if g.is_visible('#start') else None
        g.select_option('#step', '1') if g.is_visible('#step') else None
        g.click('#go'); g.wait_for_selector('#answer', state='visible', timeout=60000)
        if t in ('down', 'up'): g.click('#yes'); assert 'Right' in g.inner_text('#result')
        g.click('.quit >> visible=true')
    g.select_option('#type', 'mul'); g.select_option('#a', '10'); g.select_option('#b', '10'); g.click('#go')
    g.wait_for_selector('#num:not(:empty)', timeout=5000)
    assert not errs, errs
    b.close()
print('screen test passed')
