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
    v = b.new_page(viewport={'width': 360, 'height': 640}); v.on('pageerror', lambda e: errs.append(str(e)))
    v.add_init_script("window.__said=0; window.webkitSpeechRecognition = class { start() { window.__mic = this; } abort() { window.__mic = null; } }; window.SpeechRecognition = window.webkitSpeechRecognition; window.say = t => window.__mic && window.__mic.onresult({ results: [[{ transcript: t }]] })")
    v.goto('http://127.0.0.1:8765/'); v.fill('#rounds', '2'); v.click('#optBtn'); v.select_option('#voice', '1'); v.fill('#flash', '0.2'); v.click('#options .back')
    v.select_option('#type', 'up'); v.fill('#start', '3'); v.click('#go')
    v.wait_for_selector('#num:text-is("?")', timeout=30000); assert v.evaluate('!!window.__mic')
    v.evaluate("window.__mic.onresult({ results: [Object.assign([{ transcript: 'no' }], { isFinal: false })] })"); assert v.inner_text('#num') == '?'  # unfinished 'no' is ignored
    assert v.inner_text('body').strip() == '?'  # nothing but the math
    v.evaluate("say('yes')"); v.wait_for_selector('#num:text-is("✓")'); assert v.evaluate('!window.__mic')  # not listening during flashes
    v.wait_for_selector('#num:text-is("?")', timeout=30000); v.evaluate("say('no')")
    v.wait_for_selector('#answer', state='visible'); assert 'Session: 1 of 2' in v.inner_text('#result')
    assert v.evaluate('!window.__mic') and v.is_visible('#voiceOff') and not v.is_visible('#keys button')
    v.click('#voiceOff'); assert v.evaluate("JSON.parse(localStorage.opts).voice") == ''
    v.click('.quit >> visible=true'); v.click('#optBtn'); v.click('#reset'); assert v.evaluate('JSON.parse(localStorage.log).length') == 2
    v.click('#reset'); v.click('#options .back'); v.click('#progBtn'); assert 'No scores yet' in v.inner_text('#stats')
    assert not errs, errs
    b.close()
print('screen test passed')
