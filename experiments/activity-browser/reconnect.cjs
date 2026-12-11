// This check replaces the graph. Use a disposable backend.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.STUDIO_PLAYWRIGHT_CORE || 'playwright-core');
(async()=>{const b=await chromium.launch({executablePath:process.env.STUDIO_BROWSER_EXECUTABLE});try{
const root=process.env.STUDIO_BROWSER_URL || 'http://127.0.0.1:4173';
const before=await (await fetch(root+'/api/activity-workspace')).json();
await fetch(root+'/api/activity-workspace/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({baseRevision:before.revision,diagram:{title:'Reconnect',nodes:[{id:'s',kind:'initial',label:'Start'},{id:'a',kind:'action',label:'Review'},{id:'e',kind:'final',label:'Finish'}],flows:[{from:'s',to:'e',label:'ready'}]}})});
const p=await b.newPage({viewport:{width:1440,height:1000}});
await p.addInitScript(()=>localStorage.setItem('scaffold-activity-view-v1',JSON.stringify({positions:{s:{x:400,y:160},a:{x:700,y:380},e:{x:400,y:560}},camera:{x:0,y:0,zoom:1}})));
await p.goto(root);await p.getByRole('button',{name:'ready',exact:true}).click();
const handle=p.locator('.react-flow__edgeupdater-target');await handle.waitFor();
const from=await handle.boundingBox(),to=await p.locator('.react-flow__node[data-id="a"] .react-flow__handle.target').boundingBox();
assert.ok(from&&to);await p.mouse.move(from.x+from.width/2,from.y+from.height/2);await p.mouse.down();await p.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:16});await p.mouse.up();
await p.getByRole('button',{name:'Save',exact:true}).click();await p.getByText(/Saved · revision/).waitFor();const after=await(await fetch(root+'/api/activity-workspace')).json();assert.deepEqual(after.diagram.flows,[{from:'s',to:'a',label:'ready'}]);
await p.getByRole('button',{name:'Undo',exact:true}).click();await p.getByRole('button',{name:'Save',exact:true}).click();await p.getByText(/Saved · revision/).waitFor();assert.equal((await(await fetch(root+'/api/activity-workspace')).json()).diagram.flows[0].to,'e');
console.log('PASS pointer endpoint reconnect preserves guard, saves through Rust, and undoes in one step');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
