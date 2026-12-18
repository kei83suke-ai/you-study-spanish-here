from playwright.sync_api import sync_playwright
import json
rows=[['カードID', '日本語（表）', 'Español（裏）', 'English_UK（裏・補足）', '品詞', '推奨CEFR', 'CEFR確信度', 'デッキ', '注意点', 'CEFR根拠']]
demo=[rows[0]]+[[f'T{j:03}',a,b,d,'名詞','A1','高','基本','',''] for j,(a,b,d) in enumerate([('子ども','el niño, la niña','child'),('海','el mar','sea'),('森','el bosque','forest'),('空','el cielo','sky'),('川','el río','river'),('太陽','el sol','sun'),('庭','el jardín','garden'),('湖','el lago','lake'),('風','el viento','wind')])]
import tempfile
shots=tempfile.mkdtemp()+'/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for data in [demo]:
  c=b.new_context(viewport={'width':820,'height':1180},has_touch=True)
  p=c.new_page();p.on('pageerror',lambda e:print('error',e));p.on('dialog',lambda d:(print(d.message[:45]),d.accept()))
  p.set_default_timeout(4500)
  p.goto('http://127.0.0.1:3000')
  def click(k):p.locator('[data-do="'+k+'"]').first.click()
  def upload(k,buf):p.locator('#'+k).set_input_files(dict(name='test.json',mimeType='application/json',buffer=buf))
  p.evaluate('navigator.serviceWorker.ready.then(()=>true)');p.wait_for_timeout(400);click('settings');upload('data',json.dumps(data,ensure_ascii=False).encode())
  p.wait_for_selector('text=Vol. 1',state='attached') if False else p.wait_for_selector('text=候補除外',timeout=15000)
  p.locator('[data-key=auto]').uncheck();click('home');click('start:cards')
  w=data[1][0];m='mark:1:'+w;u='mark:2:'+w
  if data==demo:
   for theme,colors in [('light',['ffffff','ddefe4','ffe3dc','ffc9bd']),('dark',['25332f','203d55','592f35','784039'])]:
    click('settings');p.select_option('[data-key=theme]',theme);click('return')
    for j,cmd in enumerate([None,'flip','flip','flip']):
     if cmd:click(cmd)
     if j==2:click(m)
     card=p.locator('.big')
     color=card.evaluate("e=>getComputedStyle(e).backgroundColor")
     print(theme,j,color)
     assert color=='rgb(%d, %d, %d)'%tuple(bytes.fromhex(colors[j]))
     card.screenshot(path=shots+theme+str(j)+'.png')
     if j==3:
      click(u);assert card.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(%d, %d, %d)'%tuple(bytes.fromhex(colors[1]))
      click('flip')
   click(m);click('flip');click('home');click('start:grid');assert len(p.locator('.grid').evaluate("e=>getComputedStyle(e).gridTemplateColumns").split())==3
   click('settings')
   with p.expect_download() as dl:click('backup')
   buf=dl.value.path().read_bytes();click('reset');click('settings');upload('restore',buf);p.wait_for_selector('[data-do=resume]')
  p.evaluate('navigator.serviceWorker.ready.then(()=>true)');c.set_offline(True);p.reload();click('start:cards')
  p.wait_for_selector('.big.is-weak');print('offline OK',len(data)-1)
  c.close()
