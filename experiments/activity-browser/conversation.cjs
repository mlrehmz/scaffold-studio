// Run against a fresh disposable backend and the model-double.ts runtime.
const evidence=process.env.STUDIO_BROWSER_EVIDENCE || "/tmp/scaffold-conversation-evidence";
require("node:fs").mkdirSync(evidence,{recursive:true});
const assert = require('node:assert/strict');
const {chromium}=require(process.env.STUDIO_PLAYWRIGHT_CORE || 'playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER_EXECUTABLE});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(process.env.STUDIO_BROWSER_URL || 'http://127.0.0.1:4173');
 await page.getByRole('button',{name:'[valid]',exact:true}).click();
 await page.getByRole('button',{name:'LFM3',exact:true}).click();
 const chat=page.getByRole('complementary',{name:'LFM3 assistant'});
 const input=chat.getByRole('textbox');
 await input.fill('Explain the payment workflow with a table.');await input.press('Enter');
 await chat.getByRole('article',{name:'Your message'}).filter({hasText:'Explain the payment workflow with a table.'}).waitFor({timeout:1000});
 assert.equal(await input.inputValue(),'');
 assert.equal(await page.getByRole('textbox',{name:'Branch guard on canvas',exact:true}).isDisabled(),true);
 const live=chat.getByRole('article',{name:'Assistant message'}).last();
 await live.getByRole('heading',{name:'Payment review'}).waitFor();
 const early=await live.innerText();
 await input.fill("My next question stays here.");
 assert.ok(!early.includes('const ready = true'),'reply is visible before completion');
 await chat.getByRole('table').waitFor();
 await chat.getByRole('button',{name:'Send',exact:true}).waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('.conversation-progress'));
 assert.equal(await input.inputValue(),"My next question stays here.");
 assert.equal(await live.locator('strong').innerText(),'Confirm payment');
 assert.equal(await live.locator('em').innerText(),'failure path');
 assert.ok((await live.innerText()).includes('const ready = true;'));
 const composer=await input.boundingBox();assert.ok(composer.y+composer.height<1000,'composer remains in viewport');
 await page.screenshot({path:evidence+'/conversation-markdown.png'});
 await input.fill('Stop this reply');await input.press('Enter');
 await chat.getByRole('article',{name:'Assistant message'}).last().getByRole('heading').waitFor();
 await chat.getByRole('button',{name:'Cancel',exact:true}).click();
 await chat.getByText('Response stopped.',{exact:false}).waitFor();
 await page.reload();
 await page.getByRole('button',{name:'LFM3',exact:true}).click();
 await chat.getByRole('table').waitFor();
 await page.getByRole('button',{name:'Export Markdown',exact:true}).click();
 const preview=page.getByRole('complementary',{name:'Markdown preview'});
 await preview.getByRole('heading',{name:'Payment review'}).waitFor();
 assert.ok(await preview.getByRole('table').count());
 await page.screenshot({path:evidence+'/export-markdown.png'});
 assert.deepEqual(errors,[]);
 console.log('PASS immediate user message, progressive Markdown, emphasis/table/code, composer visibility, stop retains partial reply, persisted chat reload, rendered export; no page errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
