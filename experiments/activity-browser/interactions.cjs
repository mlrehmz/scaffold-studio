// Verify editor input and persistence through the browser and the real Rust API.
// Use a disposable backend: this script replaces the saved activity graph.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.STUDIO_PLAYWRIGHT_CORE || 'playwright-core');
const origin = process.env.STUDIO_BROWSER_URL || 'http://127.0.0.1:4173';
const evidence = process.env.STUDIO_BROWSER_EVIDENCE || '/tmp/scaffold-interaction-evidence';
require('node:fs').mkdirSync(evidence, { recursive: true });
async function api(action = '', body) {
  const response = await fetch(origin + '/api/activity-workspace' + action, body === undefined ? {} : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const value = await response.json();
  assert.ok(response.ok, JSON.stringify(value));
  return value;
}
(async () => {
  const before = await api();
  await api('/save', { baseRevision: before.revision, diagram: { title: 'Interaction regression', nodes: [
    { id: 'start', kind: 'initial', label: 'Start', description: '' },
    { id: 'finish', kind: 'final', label: 'Finish', description: '' },
  ], flows: [] } });
  const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(origin);
    const palette = page.getByRole('complementary', { name: 'UML block palette' });
    await palette.getByRole('button', { name: 'Action', exact: true }).press('Enter');
    await page.locator('.react-flow__node').filter({ hasText: 'Action' }).waitFor();
    assert.equal(await page.locator('.react-flow__node').count(), 3);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await page.locator('.react-flow__node').count(), 2);
    const connectTool = page.getByRole('toolbar').getByRole('button', { name: 'Connect', exact: true });
    await connectTool.press('Enter');
    assert.equal(await connectTool.getAttribute('aria-pressed'), 'true');
    await page.locator('.react-flow__node[data-id="start"]').click();
    const inspector = page.getByRole('complementary', { name: 'Selection properties' });
    await inspector.getByLabel('Connect to').selectOption('finish');
    await inspector.getByRole('button', { name: 'Connect', exact: true }).press('Enter');
    const guard = page.getByRole('textbox', { name: 'Branch guard on canvas', exact: true });
    await guard.fill('[ready]');
    await guard.press('Enter');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText(/Saved · revision/).waitFor();
    assert.equal((await api()).diagram.flows[0].label, '[ready]');
    await page.reload();
    await page.getByRole('button', { name: '[ready]', exact: true }).waitFor();
    await page.screenshot({ path: evidence + '/interaction-assistant-closed.png' });
    await page.getByRole('button', { name: 'LFM3', exact: true }).click();
    await page.getByRole('complementary', { name: 'LFM3 assistant' }).waitFor();
    await page.screenshot({ path: evidence + '/interaction-assistant-open.png' });
    assert.deepEqual(errors, []);
    console.log('PASS Chromium ' + browser.version() + ': keyboard placement, undo, Connect, inline guard, save/reload, assistant open/closed; no page errors');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
