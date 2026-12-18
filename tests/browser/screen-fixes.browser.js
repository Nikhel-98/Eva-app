// Approved 1.1 screen-fix checks. Fictional demo data only.
// Usage: PLAYWRIGHT_PATH=<playwright package> node tests/browser/screen-fixes.browser.js
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.join(__dirname,'..','..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p==='/')p='/index.html';const file=path.join(root,p);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));});
const results=[];const check=(name,ok,detail='')=>{results.push({name,ok:!!ok});console.log((ok?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));};
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:375,height:812},acceptDownloads:true});let confirmText='';
 page.on('dialog',async d=>{if(d.type()==='confirm')confirmText=d.message();if(d.type()==='prompt'){await d.accept('Call the garage');return;}await d.accept();});
 await page.goto(base);await page.waitForSelector('#page-content .welcome');
 check('A2: dashboard uses Needs a look rather than fixed sample tasks',await page.locator('#page-content').getByRole('heading',{name:'Needs a look'}).count()===1 && !(await page.locator('#page-content').getByText('Review this month’s spending',{exact:true}).count()));
 await page.locator('#add-personal-task').click();await page.waitForTimeout(100);check('A2: user can add a personal task',await page.getByText('Call the garage',{exact:true}).count()===1);
 check('A3: net worth card explains that vehicles are included',/assets incl\. vehicles/.test(await page.locator('#page-content').innerText()));
 await page.locator('[data-go="wealth"]').first().click();await page.locator('[data-tab="Accounts"]').click();
 check('A10: Wealth account table stacks at 375px',await page.locator('.table-wrap.stack').count()>0 && await page.locator('.table-wrap.stack table').evaluate(el=>getComputedStyle(el).minWidth)==='0px');
 await page.locator('[data-page="garage"]').click();await page.locator('[data-tab="Costs"]').click();
 check('A13: Garage cost table stacks at 375px',await page.locator('.table-wrap.stack').count()>0 && await page.locator('.table-wrap.stack table').evaluate(el=>getComputedStyle(el).minWidth)==='0px');
 await page.locator('[data-page="wealth"]').click();await page.locator('[data-tab="Accounts"]').click();await page.locator('[data-add="account"]').click();
 await page.locator('#f-name').fill('Focus check account');await page.locator('#f-institution').fill('Test');await page.locator('#f-type').selectOption('Current');await page.locator('#f-balance').fill('10');await page.locator('#f-balanceAsOfDate').fill('2026-12-18');await page.locator('#record-form button[type="submit"]').click();
 check('A23: after save, focus returns to page content',await page.locator('#page-content').evaluate(el=>el===document.activeElement));
 await page.locator('[data-delete="account"][data-id="a2"]').click();
 check('A5: account deletion states transaction and savings-goal impact',/transaction/.test(confirmText)&&/savings goal/.test(confirmText)&&/links will be removed/.test(confirmText),confirmText);
 await page.locator('[data-tab="Budgets"]').click();await page.locator('[data-add="budget"]').click();
 check('A7: budget limit is required and cannot be blank',await page.locator('#f-limit').getAttribute('required')!==null && !(await page.locator('#f-limit').evaluate(el=>el.checkValidity())));
 await page.locator('[data-page="settings"]').click();
 check('Settings: Army, Fitness and Travel are described as coming later',await page.getByText('Army, Fitness and Travel',{exact:true}).count()===1 && await page.getByText('Coming later',{exact:true}).count()===1);
 await browser.close();server.close();const failed=results.filter(x=>!x.ok);console.log(JSON.stringify({checks:results.length,passed:results.length-failed.length,failed:failed.map(x=>x.name)}));process.exitCode=failed.length?1:0;
})().catch(async e=>{console.error(e);server.close();process.exit(1);});
