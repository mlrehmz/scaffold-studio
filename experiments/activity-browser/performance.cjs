const assert = require("node:assert/strict");
const { chromium } = require(process.env.STUDIO_PLAYWRIGHT_CORE || "playwright-core");
const origin = process.env.STUDIO_BROWSER_URL || "http://127.0.0.1:4173";
const scratch = process.env.STUDIO_BROWSER_EVIDENCE || "/tmp/scaffold-browser-evidence";
require("node:fs").mkdirSync(scratch, { recursive: true });
const api = async (action = "", body) => {
  const response = await fetch(origin + "/api/activity-workspace" + action, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(JSON.stringify(data));
  return data;
};
const id = i => "perf_" + i;
const nodes = Array.from({length:100}, (_,i) => ({ id:id(i), label:"Block "+i, kind:i===0?"initial":i===99?"final":"action", description:"" }));
const flows = Array.from({length:99}, (_,i) => ({from:id(i), to:id(i+1),label:""}));
flows.push(...Array.from({length:51},(_,i)=>({from:id(i),to:id(i+11),label:""})));
const positions = Object.fromEntries(nodes.map((node,i)=>[node.id,{x:200+(i%10)*148,y:150+Math.floor(i/10)*110}]));
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
  const before = await api();
  await api("/save",{ baseRevision:before.revision,diagram:{title:"100 / 150 instrumented checkout",nodes,flows} });
  const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER_EXECUTABLE });
  try{
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    await page.addInitScript((positions)=>localStorage.setItem("scaffold-activity-view-v1", JSON.stringify({positions,camera:{x:40,y:65,zoom:0.72}})),positions);
    await page.goto(origin);
    if (process.env.STUDIO_PROFILE_COMPOSITE) {
      await page.addStyleTag({ content: ".uml-workspace .react-flow__viewport { will-change: transform }" });
    }
    const node = page.locator('.react-flow__node[data-id="perf_23"]');
    await node.waitFor();
    console.log("Chromium",browser.version(),"rendered nodes",await page.locator('.react-flow__node').count(),"rendered flows",await page.locator('.react-flow__edge').count());
    const result = [];
    async function run(mode, gesture) {
      const drag = gesture==="drag";
      await page.getByRole("button",{name:drag?"Select":"Hand",exact:true}).click();
      const nodePosition = await node.boundingBox();
      const before = await page.locator(".react-flow__viewport").evaluate(element => element.style.transform);
      const position = drag ? {x:nodePosition.x+nodePosition.width/2,y:nodePosition.y+nodePosition.height/2} : {x:530,y:215};
      await page.mouse.move(position.x,position.y);
      await page.evaluate(()=>{
        let previous;
        window.frameIntervals=[];
        window.sampleId=requestAnimationFrame(function tick(now){
          if(previous!==undefined) window.frameIntervals.push(now-previous);
          previous=now;
          window.sampleId=requestAnimationFrame(tick);
        });
      });
      await page.mouse.down();
      for(let step=1;step<=70;step++){
        await page.mouse.move(position.x+(drag?35:70)*Math.sin(step*0.073),position.y+22*Math.sin(step*0.131));
        await delay(10);
      }
      await page.mouse.up();
      if(drag) {
        const after = await node.boundingBox();
        assert.ok(Math.abs(after.x - nodePosition.x) > 5, "dragged node must actually move");
      } else {
        const after = await page.locator(".react-flow__viewport").evaluate(element => element.style.transform);
        assert.notEqual(after, before, "camera must actually pan");
      }
      const intervals=await page.evaluate(()=>{cancelAnimationFrame(window.sampleId);return window.frameIntervals;});
      const sorted=[...intervals].sort((a,b)=>a-b);
      const p95=sorted[Math.ceil(sorted.length*0.95)-1];
      const missed60=intervals.reduce((total,frame)=>total+Math.max(0,Math.round(frame/(1000/60))-1),0);
      const row={mode,gesture,count:sorted.length,p95Ms:p95,missed60};
      result.push(row);
      console.log(JSON.stringify(row));
    }
    for(const gesture of ["drag","pan"]) await run("idle",gesture);
    await page.getByRole("button",{name:"LFM3",exact:true}).click();
    const chat=page.getByRole("complementary",{name:"LFM3 assistant"});
    await chat.getByRole("textbox").fill("Explain this workflow in approximately 160 words, using concrete observations about the blocks and their sequence. Use the reply field, and return an empty operations array.");
    await chat.getByRole("button",{name:"Send",exact:true}).click();
    await chat.getByRole("status").waitFor();
    for(const gesture of ["drag","pan"]) await run("inference pending",gesture);
    assert.ok(await chat.getByRole("status").count(),"model was not waiting/generating throughout measurements");
    if (process.env.STUDIO_PROFILE_TOKEN_PHASE) {
      await chat.getByText("LFM3 is responding…", { exact: false }).waitFor({ timeout: 65000 });
      for (const gesture of ["drag", "pan"]) await run("token decoding", gesture);
    }
    const cancel = chat.getByRole("button",{name:"Cancel",exact:true});
    if (await cancel.isVisible().catch(() => false)) await cancel.click();
    await page.screenshot({path:scratch+"/activity-performance.png"});
    require("node:fs").writeFileSync(scratch+"/performance.json",JSON.stringify(result,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
