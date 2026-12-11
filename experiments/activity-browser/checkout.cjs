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

(async () => {
  const before = await api();
  await api("/save", { baseRevision: before.revision, diagram: { title: "Checkout verification", nodes: [], flows: [] } });
  const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads:true });
    page.on("pageerror", error => console.log("PAGE ERROR", String(error)));
    page.on("console", message => { if(message.type()==="error") console.log("CONSOLE ERROR",message.text()); });
    await page.addInitScript(() => { if (!localStorage.getItem("scaffold-activity-view-v1")) localStorage.setItem("scaffold-activity-view-v1", JSON.stringify({ positions:{}, camera:{x:0,y:0,zoom:1} })); });
    await page.goto(origin);
    await page.getByRole("button", { name:/Add block/ }).waitFor();
    const block = (label) => page.locator(".react-flow__node").filter({has:page.locator("strong").getByText(label,{exact:true})});
    const inspector = page.getByRole("complementary", {name:"Selection properties"});
    page.setDefaultTimeout(12000);
    async function place(kind, x, y, label=kind, keyboard=false) {
      await page.getByRole("button", { name:/Add block/ }).click();
      const tool = page.getByRole("button", { name:kind,exact:true });
      if(keyboard) await tool.press("Enter");
      else { await tool.click(); console.log("place",kind,await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.className,{x,y})); await page.mouse.click(x,y); }
      await inspector.getByLabel("Label", {exact:true}).waitFor().catch(async e => { console.log("placement",kind,x,y,await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.outerHTML.slice(0,200),{x,y})); await page.screenshot({path:scratch+"/placement-failure.png"}); throw e; });
      if(kind!==label) {
        const input = inspector.getByLabel("Label", {exact:true});
        await input.fill(label);
        await input.press("Tab");
      }
      await block(label).waitFor().catch(async e=>{console.log("node missing",kind,await page.evaluate(({x,y})=>({target:document.elementFromPoint(x,y)?.outerHTML.slice(0,200),nodes:[...document.querySelectorAll(".react-flow__node")].map(n=>n.textContent),pane:document.querySelector(".react-flow__pane")?.getBoundingClientRect().toJSON()}),{x,y}));await page.screenshot({path:scratch+"/node-failure.png"});throw e;});
    }
    await place("Start", 650, 178);
    await place("Decision", 650, 250, "Cart valid?");
    await place("Fork", 520, 380);
    await place("Action", 800, 380, "Show error");
    await place("Action", 345, 520, "Reserve stock");
    await place("Action", 615, 515, "Authorize payment");
    await place("Join", 510, 650);
    await place("Merge", 670, 750);
    await place("End", 690, 880);
    await place("Action", 0,0, "Temporary keyboard block", true);
    await page.getByRole("button", {name:"Undo",exact:true}).click();
    // Undo first reverts the label edit, then the placement.
    await page.getByRole("button", {name:"Undo",exact:true}).click();
    assert.equal(await block("Temporary keyboard block").count(), 0);
    async function connect(from,to,guard="") {
      await block(from).click();
      await inspector.getByLabel("Connect to").selectOption({label:to});
      await inspector.getByRole("button",{name:"Connect",exact:true}).click();
      const field = inspector.getByLabel("Branch guard");
      await field.waitFor();
      if(guard) { await field.fill(guard); await field.press("Tab"); }
    }
    // Actual handle-to-handle pointer gesture.
    const from = await block("Start").locator(".react-flow__handle.source").boundingBox();
    const to = await block("Cart valid?").locator(".react-flow__handle.target").boundingBox();
    assert.ok(from && to);
    await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
    await page.mouse.down();
    await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:16});
    await page.mouse.up();
    await inspector.getByLabel("Branch guard").waitFor();
    await connect("Cart valid?","Fork","[valid]");
    await connect("Cart valid?","Show error","[invalid]");
    await connect("Fork","Reserve stock");
    await connect("Fork","Authorize payment");
    await connect("Reserve stock","Join");
    await connect("Authorize payment","Join");
    await connect("Join","Merge");
    await connect("Show error","Merge");
    await connect("Merge","End");
    await page.getByRole("button",{name:"Save",exact:true}).click();
    await page.getByText(/Saved · revision/).waitFor();
    const state = await api();
    assert.equal(state.diagram.nodes.length,9);
    assert.equal(state.diagram.flows.length,10);
    assert.deepEqual(state.diagram.flows.slice(1,3).map(f=>f.label),["[valid]","[invalid]"]);
    console.log("Saved checkout through live UI",state.revision,state.diagram.nodes.length,state.diagram.flows.length);
    await page.screenshot({path:scratch+"/activity-assistant-closed.png"});
    await page.getByRole("button",{name:"LFM3",exact:true}).click();
    await page.screenshot({path:scratch+"/activity-assistant-open.png"});
    if (!process.env.STUDIO_SKIP_ASSISTANT) {
      const chat = page.getByRole("complementary",{name:"LFM3 assistant"});
      await chat.getByRole("textbox").fill("Add exactly one action labeled Audit order with ID audit_order. Return exactly one add_node operation. Do not add any flow.");
      await chat.getByRole("button",{name:"Send",exact:true}).click();
      await page.getByRole("alert").or(page.locator(".uml-cursor")).first().waitFor({timeout:70000});
      const error = page.getByRole("alert");
      if(await error.count()) throw Error(await error.innerText());
      await page.screenshot({path:scratch+"/activity-model-cursor.png"});
      const withModel = await api();
      assert.ok(withModel.diagram.nodes.some(n=>n.id==="audit_order"));
      assert.equal(withModel.revision,state.revision+1);
      await page.getByRole("button",{name:"Undo",exact:true}).click();
      await page.getByRole("button",{name:"Save",exact:true}).click();
      await page.getByText(/Saved · revision/).waitFor();
      assert.equal((await api()).diagram.nodes.length,9);
    }
    await page.reload();
    await block("Merge").waitFor();
    assert.equal(await block("Audit order").count(),0);
    await page.getByRole("button",{name:"Export Markdown",exact:true}).click();
    const markdown = page.getByRole("complementary",{name:"Markdown preview"});
    await markdown.waitFor({timeout:75000});
    const preview = await markdown.innerText();
    for(const expected of ["[valid]","[invalid]","Fork","Join","Merge","Reserve stock","Authorize payment"]) assert.ok(preview.includes(expected),expected);
    const download = page.waitForEvent("download");
    await markdown.getByRole("button",{name:"Download README.md"}).click();
    const item = await download;
    assert.equal(item.suggestedFilename(),"README.md");
    await item.saveAs(scratch+"/README.md");
    await page.screenshot({path:scratch+"/activity-markdown.png"});
    console.log("PASS pointer placement, keyboard placement, undo, handle connection, accessible connection, guard edit, local LFM3, undo save reload, and Markdown download", process.env.STUDIO_SKIP_ASSISTANT ? "(assistant call skipped)" : "");
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
