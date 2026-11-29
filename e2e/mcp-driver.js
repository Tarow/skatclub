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
  // hand cards overlap, so click the visible left edge with the corner index
  const edge = { position: { x: 8, y: 24 } };

  for (let step = 0; step < (cfg.maxSteps ?? 160); step++) {
    if (await vis(pages[0].locator('[data-testid=result]'))) break;
    let acted = false;
    for (const [i, p] of pages.entries()) {
      const sheet = p.locator('.sheet');
      const btn = (name) => sheet.getByRole('button', { name, exact: true }).first();
      if (!kontraDone && (await vis(btn('Kontra')))) {
        if ((acted = await tap(btn('Kontra')))) (kontraDone = true), log.push(`p${i}: Kontra`);
        break;
      }
      if (await vis(btn('Re!'))) {
        const choice = reDone ? 'Ohne Re weiter' : 'Re!';
        if ((acted = await tap(btn(choice)))) (reDone = true), log.push(`p${i}: ${choice}`);
        break;
      }
      if (await vis(btn('Passe'))) {
        const b18 = btn('18 sagen');
        if (policy === 'mh18' && (await vis(b18))) (acted = await tap(b18)) && log.push(`p${i}: 18`);
        else (acted = await tap(btn('Passe'))) && log.push(`p${i}: passe`);
        break;
      }
      if (await vis(btn('Einpassen'))) {
        (acted = await tap(btn(policy === 'allpass' ? 'Einpassen' : '18 spielen'))) && log.push(`p${i}: allein`);
        break;
      }
      if (await vis(btn('Skat aufnehmen'))) {
        (acted = await tap(btn(cfg.hand ? 'Hand spielen' : 'Skat aufnehmen'))) && log.push(`p${i}: ${cfg.hand ? 'Hand' : 'Skat'}`);
        break;
      }
      if (await vis(btn('Drücken & weiter'))) {
        for (let k = 0; k < 4 && (await p.locator('.hand-bar [aria-pressed=true]').count()) < 2; k++) {
          await tap(p.locator('.hand-bar button.card[aria-pressed=false]').first(), edge);
          await p.waitForTimeout(80);
        }
        (acted = await tap(btn('Drücken & weiter'))) && log.push(`p${i}: gedrückt`);
        break;
      }
      const announce = sheet.getByRole('button', { name: /ansagen$/ }).first();
      if (await vis(announce)) {
        await tap(sheet.getByRole('radio', { name: new RegExp(`^${game}\\b`) }));
        if (cfg.schwarz) await tap(sheet.getByText('Schwarz', { exact: true }));
        (acted = await tap(announce)) && log.push(`p${i}: ${game}`);
        break;
      }
      const playable = p.locator('.hand-bar button.card.playable');
      if (await vis(playable)) {
        const c = await playable.first().getAttribute('data-card');
        await tap(playable.first(), edge);
        (acted = await tap(sheet.getByRole('button', { name: /spielen$/ }).first())) && log.push(`p${i}: ${c}`);
        break;
      }
    }
    await pages[0].waitForTimeout(acted ? 140 : 300);
  }
  const result = await pages[0].locator('[data-testid=result]').innerText().catch(() => 'no result');
  return { log: log.join(' | '), result };
}
