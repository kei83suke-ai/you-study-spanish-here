# Run against a local build served on port 3000 with playwright and Chromium.
import hashlib, json, tempfile
from pathlib import Path
shots=Path(tempfile.mkdtemp(prefix="yssh-test-"))
print("Synthetic screenshots:",shots)
data=[["Part of speech","Español","English","Category","Level"]]
for i in range(15665):
 data.append(["Noun",f"X{i}",f"Y{i}","M / N",["A1","A2","B1","B2","C1","C2"][i%6]])
for i,(x,y) in enumerate([("bonito/a","beautiful"),("alto/a","tall"),("feliz","happy"),("francés/a","French"),("trabajador/a","hardworking"),("el/la estudiante","student")],1):
 data[i][0:3]=["Adjective" if i<6 else "Noun",x,y]
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=b.new_context(viewport={'width':390,'height':844},has_touch=True)
 p=c.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:print(e.text[:100]) if e.type=='error' else None)
 p.on('dialog',lambda d:(print(d.message[:55]),d.accept()))
 p.set_default_timeout(7000)
 p.add_init_script("""window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};window.spoken=[];window.overlap=false;let active=null
 Object.defineProperty(window,'speechSynthesis',{value:{
 getVoices:()=>['en-US','es-ES','es-MX'].map(lang=>({lang,voiceURI:lang,name:lang,localService:true})),
 addEventListener(){},cancel(){active=null},speak(u){if(active)overlap=true;active=u;spoken.push(u.text);setTimeout(()=>{if(active===u){active=null;u.onend()}},550)}
 }})""")
 p.goto('http://127.0.0.1:3000')
 p.locator('#data').set_input_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(data).encode()))
 p.wait_for_selector('[data-do=resume]')

 def click(a):p.locator('[data-do="'+a+'"]').first.click()
 def check():
  assert not errors,errors
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 def mark(n,j=0):p.locator('[data-do^="mark:'+str(n)+':"]').nth(j).click()
 def rgb(sel):return p.locator(sel).first.evaluate('x=>getComputedStyle(x).backgroundColor')
 def state(key='current'):return p.evaluate("""key=>new Promise(resolve=>{const r=indexedDB.open('YSSH-local-v1');r.onsuccess=()=>{const a=r.result.transaction('state').objectStore('state').get(key);a.onsuccess=()=>{resolve(a.result);r.result.close()}}})""",key)
 def shot(name):
  p.wait_for_timeout(200)
  p.screenshot(path=shots/(name+'.png'))
 click('start:cards')
 mark(2);assert not state()['h']
 mark(1);mark(1);assert list(state()['h'].values())==[1]
 assert rgb('.big')=='rgb(220, 233, 219)'
 click('flip');assert 'bonito, bonita' in p.inner_text('.big')
 assert rgb('.big')=='rgb(220, 233, 219)'
 click('settings');click('return');assert p.locator('.big.back.is-weak').count()==1
 click('next');click('prev');assert p.locator('.big.back.is-weak').count()==1
 p.reload();click('resume');assert p.locator('.big.back.is-weak').count()==1
 shot('YSSH-weak101')
 mark(2);assert list(state()['h'].values())==[4]
 assert p.locator('.big.back:not(.is-weak)').count()==1
 mark(1);click('home');click('start:grid')
 assert p.locator('article.back.is-weak').count()==1
 p.locator('[data-do^="turn:"]').nth(1).click()
 click('settings');click('return');assert p.locator('article.back').count()==2
 p.evaluate('scrollTo(0,0)');shot('YSSH-grid101')
 p.locator('[data-do^="large:"]').first.click();assert p.locator('.big.back.is-weak').count()==1
 click('settings')
 def choose(k,v):p.locator('[data-key="'+k+'"]').select_option(v)
 choose('theme','dark');choose('flip','1');choose('next','1')
 click('return');assert rgb('.big')=='rgb(54, 85, 65)'
 shot('YSSH-dark101')
 click('home');click('weak');mark(2);assert '絞り込み 0' in p.inner_text('main')
 click('home');click('study');click('filters');click('resetFilters');click('apply')
 click('start:cards');click('flip')
 p.evaluate('spoken.length=0')
 click('play')
 for _ in range(100):
  if len(p.evaluate('spoken'))>=3: break
  p.wait_for_timeout(80)
 assert p.locator('.big.back').count()==1,p.evaluate('spoken')
 print(p.evaluate("spoken"));assert p.evaluate('spoken')[:3]==['beautiful','bonito','bonita']
 p.wait_for_timeout(750);assert '1 / ' in p.inner_text('main')
 p.wait_for_timeout(1100);assert '2 / ' in p.inner_text('main')
 click('play');click('home');click('start:listen');click('play');click('home')
 n=p.evaluate('spoken.length');p.wait_for_timeout(1000);assert p.evaluate('spoken.length')==n
 assert not p.evaluate('overlap')
 click('start:quiz'); click('begin'); click('answer:0'); click('end'); check()
 click('search'); p.locator('input').fill('bonita'); assert p.locator('article').count()==1
 mark(1);assert p.locator('article.is-weak').count()==1
 click('stats'); assert '克服' not in p.inner_text('main')
 click('home')
 print('audio + faces PASS')
 click('start:grid')
 for w,h in [(375,812),(820,1180),(1440,900)]:
  p.set_viewport_size({'width':w,'height':h});check()
  assert p.locator('article').nth(2).bounding_box()['y']==p.locator('article').first.bounding_box()['y']
 ids=p.locator('article').evaluate_all('els=>els.slice(0,4).map(x=>x.dataset.id)')
 legacy=state();legacy['h']=dict(zip(ids,[1,2,5,6]));legacy['filters']['status']=['克服','苦手'];legacy['positions']['grid']=ids[1]
 p.evaluate("""s=>new Promise(resolve=>{const r=indexedDB.open('YSSH-local-v1');r.onsuccess=()=>{const t=r.result.transaction('state','readwrite');t.objectStore('state').put(s,'current');t.oncomplete=()=>{r.result.close();resolve()}}})""",legacy)
 p.reload();p.wait_for_selector('header')
 assert state('before-101')==legacy
 assert list(state()['h'].values())==[1,0,5,4]
 assert state()['positions']==legacy['positions']
 assert state()['filters']['status']==['苦手']

 payload=json.dumps(dict(state=legacy,version='a'*32))
 restored=json.dumps(dict(payload=payload,hash=hashlib.sha256(payload.encode()).hexdigest()[:32]))
 click('settings');p.locator('#restore').set_input_files({'name':'old.json','mimeType':'application/json','buffer':restored.encode()})
 p.wait_for_selector('[data-do=resume]');assert list(state()['h'].values())==[1,0,5,4]
 c.set_offline(True);p.reload();click('weak');assert '1 / 2' in p.inner_text('main')
 assert not errors,errors
 print('legacy migration, backup and offline PASS')
