from lib import *
print('Phase 1')
for r in ['home','tasks','ai','habits','more','goals','calendar','journal','stats','rewards','settings']:
    go(r); ok(p.locator('#view').inner_text().strip()!='', f'route {r} renders')
    ok(p.evaluate('document.documentElement.scrollWidth')<=360, f'{r}: no sideways scroll at 360px')
ok(p.locator('#nav a').count()==5, 'bottom nav has 5 items')
go('home'); p.click('#cust'); p.click('[data-mv="0,1"]'); p.click('#lay-done'); p.wait_for_timeout(300)
ok('MISSIONS' in p.locator('section h2').first.inner_text().upper(), 'dashboard sections rearrange')
p.click('#dens'); p.wait_for_timeout(300); ok(p.locator('.compact').count()==1, 'compact layout')
done()
