// Playwright MCP helper: logs anna (current page) plus ben, cora and dirk (own contexts) into a fresh table.
// On a fresh database the players are registered first (needs open registration, the default).
// Run with browser_run_code_unsafe { filename: "e2e/mcp-setup.js" }. Returns the table URL.
async (page) => {
  const base = 'http://127.0.0.1:5173';
  const browser = page.context().browser();
  for (const ctx of browser.contexts()) if (ctx !== page.context()) await ctx.close();
  for (const p of page.context().pages()) if (p !== page) await p.close();
  const vp = { width: 1440, height: 900 };
  const signIn = async (request, username) => {
    const creds = { username, password: 'secret123' };
    const res = await request.post(`${base}/api/login`, { data: creds });
    if (!res.ok()) await request.post(`${base}/api/register`, { data: { ...creds, email: `${username}@skatclub.test` } });
  };
  await page.setViewportSize(vp);
  await signIn(page.context().request, 'anna');
  const res = await page.context().request.post(`${base}/api/tables`, { data: { name: 'Clubabend' } });
  const { id } = await res.json();
  const url = `${base}/#/table/${id}`;
  await page.goto(url);
  for (const name of ['ben', 'cora', 'dirk']) {
    const ctx = await browser.newContext({ viewport: vp });
    await signIn(ctx.request, name);
    const p = await ctx.newPage();
    await p.goto(url);
  }
  await page.waitForTimeout(1200);
  return url;
}
