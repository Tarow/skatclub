// Playwright MCP driver: plays one hand through the UI across all open browser contexts.
// Configure via window.__drive on the first page: { policy: "mh18"|"allpass", game: "Grand"|"Null"|"Kreuz"..., hand, schwarz, kontra }.
// Run with browser_run_code_unsafe { filename: "e2e/mcp-driver.js" }.
async (page) => {
  // Config is read from window.__drive on the first page (set beforehand via evaluate).
  const pages = page.context().browser().contexts().flatMap((c) => c.pages());
  const cfg = (await pages[0].evaluate(() => window.__drive)) ?? {};
  const policy = cfg.policy ?? 'mh18';
  const game = cfg.game ?? 'Grand';
  const kontra = !!cfg.kontra;
  const log = [];
  const nameOf = async (p) => { const l = p.locator('.controls .who strong'); return (await l.count()) ? await l.first().textContent() : 'spectator'; };
  const vis = async (loc) => (await loc.count()) > 0 && (await loc.first().isVisible());
  let kontraDone = false;
  let reDone = false;
  for (let step = 0; step < 120; step++) {
    if (await vis(pages[0].locator('[data-testid=result]'))) break;
    let acted = false;
    for (const p of pages) {
      const who = await nameOf(p);
      const btn = (name, exact = true) => p.getByRole('button', { name, exact });
      if (kontra && !kontraDone && (await vis(btn('Kontra')))) {
        await btn('Kontra').click(); kontraDone = true; log.push(`${who}: Kontra`); acted = true; break;
      }
      if (kontra && !reDone && (await vis(btn('Re')))) {
        await btn('Re').click(); reDone = true; log.push(`${who}: Re`); acted = true; break;
      }
      const bid = p.locator('[aria-label=Reizen]');
      if (await vis(bid)) {
        if (policy === 'mh18' && (await vis(bid.getByRole('button', { name: '18', exact: true })))) {
          await bid.getByRole('button', { name: '18', exact: true }).click(); log.push(`${who}: 18`);
        } else {
          await bid.getByRole('button', { name: 'Passe' }).click(); log.push(`${who}: passe`);
        }
        acted = true; break;
      }
      if (await vis(btn('Skat aufnehmen'))) {
        await btn(cfg.hand ? 'Hand spielen' : 'Skat aufnehmen').click(); log.push(`${who}: ${cfg.hand ? 'Hand' : 'Skat'}`); acted = true; break;
      }
      if (await vis(btn('Spiel ansagen'))) {
        if (await vis(p.getByText('Wähle zwei Karten'))) {
          const cards = p.locator('.hand [data-card]');
          await cards.nth(0).click(); await cards.nth(1).click();
        }
        await p.getByRole('radio', { name: game }).click();
        if (cfg.schwarz) await p.getByLabel('Schwarz').check();
        await btn('Spiel ansagen').click(); log.push(`${who}: ${game}`); acted = true; break;
      }
      const playable = p.locator('.hand button.playable:not(.dim)');
      if (await vis(playable)) {
        const c = await playable.first().getAttribute('data-card');
        await playable.first().click(); log.push(`${who}: ${c}`); acted = true; break;
      }
    }
    await pages[0].waitForTimeout(acted ? 120 : 300);
  }
  const result = await pages[0].locator('[data-testid=result]').innerText().catch(() => 'no result');
  const sheet = await pages[0].locator('.block table').innerText();
  return { log: log.join(' | '), result, sheet };
}
