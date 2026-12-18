import subprocess, atexit, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8123','-d','/home/claude/jarvis/app'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
atexit.register(srv.kill); time.sleep(.6)
pw = sync_playwright().start()
br = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
ctx = br.new_context(viewport={'width':360,'height':800}, has_touch=True, accept_downloads=True)
p = ctx.new_page(); errors=[]
p.on('pageerror', lambda e: errors.append(str(e)))
URL='http://localhost:8123/'
p.goto(URL); p.wait_for_timeout(900)
fails=0
def ok(c, name):
    global fails; fails += (not c); print('  PASS' if c else '  FAIL', name)
def go(h, pg=None):
    pg = pg or p; pg.evaluate(f"location.hash='{h}'"); pg.wait_for_timeout(300)
def done():
    ok(not errors, 'no JavaScript errors ' + str(errors[:3])); print('FAILURES:', fails)
