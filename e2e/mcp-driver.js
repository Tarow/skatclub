// Playwright MCP driver: plays one hand through the UI across all open browser contexts.
// Configure via window.__drive on the first page:
//   { policy: "mh18" | "allpass", game: "Grand" | "Null" | "Kreuz" | ..., hand, schwarz, kontra, maxSteps }
// Run with browser_run_code_unsafe { filename: "e2e/mcp-driver.js" }.
async (page) => {
  const pages = page.context().browser().contexts().flatMap((c) => c.pages());
  const cfg = (await pages[0].evaluate(() => window.__drive)) ?? {};
  const policy = cfg.policy ?? 'mh18';
  const game = cfg.game ?? 'Grand';
  const log = [];
  let kontraDone = !cfg.kontra;
  let reDone = !cfg.kontra;

  // panels that are animating out are inert; only look at live ones
  const live = (p) => p.locator('.dock > :not([inert])');
  const vis = async (loc) => (await loc.count()) > 0 && (await loc.first().isVisible().catch(() => false));
  // a click may race an animation; if it fails the next step simply re-reads the table state
  const tap = async (loc, opts = {}) => {
    try {
      await loc.click({ timeout: 2500, ...opts });
      return true;
    } catch {
      return false;
    }
  };
  const edge = { position: { x: 8, y: 24 } };

  for (let step = 0; step < (cfg.maxSteps ?? 140); step++) {
    if (await vis(pages[0].locator('[data-testid=result]'))) break;
    let acted = false;
    for (const [i, p] of pages.entries()) {
      const dock = live(p);
      const btn = (name) => dock.getByRole('button', { name, exact: true }).first();
      if (!kontraDone && (await vis(btn('Kontra geben')))) {
        if ((acted = await tap(btn('Kontra geben')))) (kontraDone = true), log.push(`p${i}: Kontra`);
        break;
      }
      if (!reDone && (await vis(btn('Re geben')))) {
        if ((acted = await tap(btn('Re geben')))) (reDone = true), log.push(`p${i}: Re`);
        break;
      }
      const bid = p.locator('[aria-label=Reizen]:not([inert])');
      if (await vis(bid)) {
        const b18 = bid.getByRole('button', { name: '18', exact: true });
        const pass = bid.getByRole('button', { name: /passe/i });
        if (policy === 'mh18' && (await vis(b18))) (acted = await tap(b18)) && log.push(`p${i}: 18`);
        else (acted = await tap(pass)) && log.push(`p${i}: passe`);
        break;
      }
      if (await vis(btn('Skat aufnehmen'))) {
        (acted = await tap(btn(cfg.hand ? 'Hand spielen' : 'Skat aufnehmen'))) && log.push(`p${i}: ${cfg.hand ? 'Hand' : 'Skat'}`);
        break;
      }
      if (await vis(btn('Spiel ansagen'))) {
        if (await vis(p.locator('[aria-label="Gedrückte Karten"]'))) {
          for (let k = 0; k < 4 && (await p.locator('.hand [aria-pressed=true]').count()) < 2; k++) {
            await tap(p.locator('.hand .slot:not([inert]) [aria-pressed=false]').first(), edge);
            await p.waitForTimeout(80);
          }
        }
        await tap(p.getByRole('radio', { name: game }));
        if (cfg.schwarz) await p.getByLabel('Schwarz').check().catch(() => {});
        (acted = await tap(btn('Spiel ansagen'))) && log.push(`p${i}: ${game}`);
        break;
      }
      const playable = p.locator('.hand .slot:not([inert]) button.playable:not(.dim)');
      if (await vis(playable)) {
        const c = await playable.first().getAttribute('data-card');
        (acted = await tap(playable.first(), edge)) && log.push(`p${i}: ${c}`);
        break;
      }
    }
    await pages[0].waitForTimeout(acted ? 140 : 300);
  }
  const result = await pages[0].locator('[data-testid=result]').innerText().catch(() => 'no result');
  const sheet = await pages[0].locator('.sheet table').innerText().catch(() => '');
  return { log: log.join(' | '), result, sheet };
}
