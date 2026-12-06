// Normal Telegram /tg entry point; only a local SDK shell and API fixtures.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  await page.context().addInitScript(() => {
    const noop = () => {};
    window.Telegram = { WebApp: { initData: 'signed-checklist-fixture', initDataUnsafe: { start_param: 'cl_00000000-0000-4000-8000-000000000099' }, colorScheme: 'light', themeParams: {}, ready: noop, expand: noop, close: noop, onEvent: noop, offEvent: noop, HapticFeedback: { impactOccurred: noop, notificationOccurred: noop, selectionChanged: noop }, BackButton: { show: noop, hide: noop, onClick: noop, offClick: noop }, showScanQrPopup: noop, closeScanQrPopup: noop, showAlert: noop } };
  });
  const viewer = { userId: 'reviewer', name: 'Reviewer', canUpdate: true };
  const initial = { kind: 'checklist', id: '00000000-0000-4000-8000-000000000099', name: 'Service readiness', description: 'Prepare both systems.', sections: [{ id: null, name: 'Items', items: [{ id: 'a', label: 'Check cameras', checked: false, canToggle: true, assigneeNames: [] }, { id: 'b', label: 'Check sound', checked: false, canToggle: true, assigneeNames: [] }] }] };
  let server = structuredClone(initial);
  let held = null;
  let failedId = '';
  let writes = 0;
  let reads = 0;
  const unexpected = [];
  const errors = [];
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    if (!route.request().url().endsWith('/api/telegram/mini-app')) { unexpected.push(route.request().url()); return route.fulfill({ status: 500, json: {} }); }
    const input = route.request().postDataJSON();
    if (input.op === 'view') { reads += 1; return route.fulfill({ json: { ok: true, viewer, detail: server } }); }
    if (input.op !== 'checklist.toggle') { unexpected.push(input); return route.fulfill({ status: 500, json: {} }); }
    writes += 1;
    const gate = held;
    held = null;
    if (gate) { gate.started.resolve(); await gate.release.promise; }
    if (input.itemId === failedId) return route.fulfill({ status: 503, json: { ok: false, error: 'invalid', message: 'One item could not be saved. Try again.' } });
    server = { ...server, sections: server.sections.map(section => ({ ...section, items: section.items.map(item => item.id === input.itemId ? { ...item, checked: input.checked } : item) })) };
    return route.fulfill({ json: { ok: true, viewer, detail: server } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const firstId of ['a', 'b']) for (const failPosition of ['first', 'second']) {
    server = structuredClone(initial);
    failedId = failPosition === 'first' ? firstId : firstId === 'a' ? 'b' : 'a';
    await page.goto(origin + '/tg');
    const camera = page.getByRole('checkbox', { name: 'Check cameras', exact: true });
    const sound = page.getByRole('checkbox', { name: 'Check sound', exact: true });
    await camera.waitFor();
    const first = firstId === 'a' ? camera : sound;
    const second = firstId === 'a' ? sound : camera;
    const gate = { started: Promise.withResolvers(), release: Promise.withResolvers() };
    held = gate;
    const before = writes;
    const beforeReads = reads;
    await first.check();
    await gate.started.promise;
    await second.check();
    if (!(await camera.isChecked()) || !(await sound.isChecked())) throw new Error('Rapid mini-app intents were not both visible');
    if (writes !== before + 1 || !(await first.isDisabled()) || !(await second.isDisabled())) throw new Error('Mini-app request queue did not serialize pending item writes');
    gate.release.resolve();
    await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('One item could not be saved. Try again.', { exact: true }).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].every(input => !input.disabled));
    const failed = failedId === 'a' ? camera : sound;
    const succeeded = failedId === 'a' ? sound : camera;
    if (await failed.isChecked() || !(await succeeded.isChecked()) || !server.sections[0].items.find(item => item.id !== failedId).checked) throw new Error('A failed mini-app item reverted a separate successful item');
    if (reads <= beforeReads) throw new Error('A failed mini-app mutation did not refresh actual authority');
    await page.screenshot({ path: `output/playwright/mini-checklist-${firstId}-${failPosition}.png` });
    failedId = '';
    await failed.check();
    await page.waitForFunction(() => [...document.querySelectorAll('input[type=checkbox]')].every(input => !input.disabled));
    if (!(await camera.isChecked()) || !(await sound.isChecked())) throw new Error('Mini-app retry lost a successful item');
  }
  if (unexpected.length || errors.length) throw new Error(JSON.stringify({ unexpected, errors }));
  return { passed: ['A/B fast intents first failure', 'B/A fast intents first failure', 'A/B fast intents second failure', 'B/A fast intents second failure', 'authority refresh and item retry'], writes, reads, errors, unexpected };
}
