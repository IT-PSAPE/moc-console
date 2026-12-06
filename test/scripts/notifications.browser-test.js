// node test/scripts/serve-feedback-fixture.ts
// playwright-cli -s=moc-notifications open http://127.0.0.1:5199/output/playwright/notifications/ --browser chrome
// playwright-cli -s=moc-notifications run-code --filename test/scripts/notifications.browser-test.js
async (page) => {
    const region = page.getByRole('region', { name: 'Notifications' });
    const cards = region.locator('[role="dialog"], [role="alertdialog"]');
    const initial = cards.filter({ hasText: 'Initial load failed' });

    function assert(condition, message) {
        if (!condition) throw new Error(message);
    }

    async function reset(width = 1440, height = 900) {
        await page.setViewportSize({ width, height });
        await page.reload();
        await initial.waitFor();
        await page.waitForFunction(() => document.querySelector('[aria-label="Notifications"]')?.children.length >= 2);
        await settle();
    }

    async function dismiss(card) {
        await card.locator('button[aria-label="Dismiss"]').click();
        await card.waitFor({ state: 'detached' });
    }

    async function settle() {
        await page.waitForFunction(() => !document.querySelector('[aria-label="Notifications"] [data-starting-style], [aria-label="Notifications"] [data-ending-style]'));
    }

    await reset();
    assert(await cards.count() === 2, 'StrictMode duplicated the initial notifications');
    await page.getByRole('button', { name: 'Rerender source', exact: true }).click();
    assert(await cards.count() === 2, 'A source rerender duplicated notifications');

    assert(await initial.getByRole('button', { name: 'Retry', exact: true }).count() === 1, 'The retry action is hidden from assistive technology before focusing notifications');
    await page.keyboard.press('F6');
    assert(await region.evaluate(element => element === document.activeElement), 'F6 did not focus notifications');
    await initial.getByRole('button', { name: 'Retry', exact: true }).click();
    const retrying = initial.locator('button').filter({ hasText: 'Retrying…' });
    await retrying.waitFor();
    assert(await retrying.isDisabled(), 'Retry remains enabled while running');
    assert(await cards.count() === 2, 'Retry state duplicated its notification');
    await page.getByRole('button', { name: 'Finish retry', exact: true }).click();
    await page.keyboard.press('F6');
    await initial.getByRole('button', { name: 'Retry', exact: true }).waitFor();
    await dismiss(initial);
    await page.getByRole('button', { name: 'Rerender source', exact: true }).click();
    assert(await initial.count() === 0, 'A dismissed notification reappeared on rerender');
    await page.getByRole('button', { name: 'Change notification message', exact: true }).click();
    assert(await initial.count() === 0, 'A dismissed notification reappeared after its message changed');
    await page.getByRole('button', { name: 'Toggle source', exact: true }).click();
    await page.getByRole('button', { name: 'Toggle source', exact: true }).click();
    await initial.waitFor();
    await page.getByRole('button', { name: 'Toggle source', exact: true }).click();
    await initial.waitFor({ state: 'detached' });

    await reset();
    await page.getByRole('button', { name: 'Show success', exact: true }).click();
    const success = cards.filter({ hasText: 'Saved successfully' });
    await success.waitFor();
    await settle();
    await success.hover();
    await page.waitForTimeout(700);
    assert(await success.isVisible(), 'Hover did not pause a transient notification');
    await page.mouse.move(0, 0);
    await success.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Show action error', exact: true }).click();
    const persistentError = cards.filter({ hasText: 'Action failed' });
    await persistentError.waitFor();
    await page.waitForTimeout(4200);
    const persistentErrorCount = await persistentError.count();
    assert(persistentErrorCount === 1, `Expected one persistent error notification; found ${persistentErrorCount}: ${await region.innerText()}`);

    await reset();
    const desktop = await cards.first().boundingBox();
    assert(desktop && Math.abs(1440 - desktop.x - desktop.width - 24) < 2, 'Desktop placement is not bottom right');
    assert(desktop && Math.abs(900 - desktop.y - desktop.height - 24) < 2, 'Desktop bottom inset is incorrect');
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    assert(await cards.count() === 8, 'More than three errors were discarded');
    assert(await cards.evaluateAll(elements => elements.every(element => !element.inert)), 'Overflow notifications cannot be interacted with');
    const firstStackPositions = await cards.evaluateAll(elements => elements.slice(0, 2).map(element => element.getBoundingClientRect().y));
    assert(firstStackPositions.length === 2 && firstStackPositions[0] > firstStackPositions[1], 'The newest notification is not at the bottom of the visual stack');
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    await settle();
    assert(await cards.count() === 8, 'The notification queue exceeded its eight visible slots');
    await dismiss(cards.filter({ hasText: 'Independent error 4' }));
    await settle();
    assert(await cards.count() === 8, 'Dismissing a visible notification did not promote a queued error');
    await settle();
    await page.screenshot({ path: 'output/playwright/notifications/desktop-stack.png', scale: 'css' });

    await reset(390, 844);
    const mobile = await cards.first().boundingBox();
    assert(mobile && Math.abs(mobile.x + mobile.width / 2 - 195) < 2, 'Mobile notifications are not centered');
    assert(mobile && Math.abs(844 - mobile.y - mobile.height - 16) < 2, 'Mobile notifications are not at the bottom');
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    await dismiss(cards.filter({ hasText: 'Independent error 1' }));
    assert(await cards.count() === 7, 'An old notification was lost from the mobile stack');
    await region.evaluate(element => { element.scrollTop = 0; });
    await settle();
    await page.screenshot({ path: 'output/playwright/notifications/mobile-stack.png', scale: 'css' });
    await page.getByRole('button', { name: 'Show long error', exact: true }).click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Long notifications overflow the mobile viewport');

    await reset();
    const showDeduped = page.getByRole('button', { name: 'Show deduped error', exact: true });
    const updateDeduped = page.getByRole('button', { name: 'Update deduped error', exact: true });
    const dedupeIds = page.getByTestId('dedupe-ids');
    const dedupeRetryCount = page.getByTestId('dedupe-retry-count');
    await showDeduped.click();
    const workspaceA = cards.filter({ hasText: 'workspace-a refresh failed' });
    await workspaceA.waitFor();
    await showDeduped.click();
    assert(await workspaceA.count() === 1, 'Repeated same-key errors created duplicate notifications');
    const initialDedupeIds = await dedupeIds.innerText();
    assert(initialDedupeIds.includes('toast:resource:workspace-a,toast:resource:workspace-a'), 'Repeated same-key errors returned different IDs');
    assert(await workspaceA.getByRole('button', { name: 'Retry', exact: true }).count() === 1, 'A transient toast retry is hidden from assistive technology before focusing notifications');
    await page.keyboard.press('F6');
    assert(await region.evaluate(element => element === document.activeElement), 'F6 did not expose a deduplicated error to keyboard users');
    await workspaceA.getByRole('button', { name: 'Retry', exact: true }).click();
    const retryingDedupe = workspaceA.locator('button').filter({ hasText: 'Retrying…' });
    await retryingDedupe.waitFor();
    assert(await retryingDedupe.getAttribute('aria-disabled') === 'true' && await retryingDedupe.getAttribute('aria-busy') === 'true', 'A deduplicated retry remains enabled while pending');
    assert(await retryingDedupe.evaluate(element => element === document.activeElement), 'A pending deduplicated retry lost keyboard focus');
    await updateDeduped.click();
    const updatedWorkspaceA = cards.filter({ hasText: 'workspace-a refresh still failed' });
    await updatedWorkspaceA.waitFor();
    const updatedPendingRetry = updatedWorkspaceA.locator('button').filter({ hasText: 'Retrying…' });
    await updatedPendingRetry.waitFor();
    assert(await updatedPendingRetry.getAttribute('aria-disabled') === 'true', 'Updating a pending error re-enabled its retry');
    await page.keyboard.press('F6');
    await updatedPendingRetry.click();
    assert((await dedupeRetryCount.innerText()).includes('1'), 'Retrying the same deduplicated action invoked it twice');
    await page.keyboard.press('F6');
    await updatedWorkspaceA.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await updatedWorkspaceA.waitFor({ state: 'detached' });
    await showDeduped.click();
    const readdedWorkspaceA = cards.filter({ hasText: 'workspace-a refresh failed' });
    await readdedWorkspaceA.waitFor();
    assert(await readdedWorkspaceA.count() === 1, 'Re-adding a pending same-key error created duplicates');
    const readdedPendingRetry = readdedWorkspaceA.locator('button').filter({ hasText: 'Retrying…' });
    await readdedPendingRetry.waitFor();
    assert(await readdedPendingRetry.getAttribute('aria-disabled') === 'true', 'Dismissing and re-adding a pending retry cleared its lock');
    assert((await dedupeIds.innerText()).includes('toast:resource:workspace-a,toast:resource:workspace-a,toast:resource:workspace-a,toast:resource:workspace-a'), 'Re-adding a scoped error returned a different ID');
    await page.getByRole('button', { name: 'Finish deduped retry', exact: true }).click();
    await page.keyboard.press('F6');
    await readdedWorkspaceA.getByRole('button', { name: 'Retry', exact: true }).waitFor();
    assert((await dedupeRetryCount.innerText()).includes('1'), 'Finishing a stale retry started or repeated another action');

    await page.getByRole('button', { name: 'Switch feedback scope', exact: true }).click();
    await showDeduped.click();
    const workspaceB = cards.filter({ hasText: 'workspace-b refresh failed' });
    await workspaceB.waitFor();
    assert(await readdedWorkspaceA.count() === 1, 'A new workspace error replaced the previous workspace notification');
    await page.getByRole('button', { name: 'Dismiss deduped error', exact: true }).click();
    await workspaceB.waitFor({ state: 'detached' });
    assert(await readdedWorkspaceA.count() === 1, 'Dismissing one scoped error removed another workspace notice');
    await showDeduped.click();
    await workspaceB.waitFor();
    assert(await workspaceB.count() === 1, 'Re-adding a dismissed same-key error created duplicates');

    await reset(390, 844);
    const opener = page.getByRole('button', { name: 'Open dialog', exact: true });
    await opener.click();
    const dialog = page.getByRole('alertdialog', { name: 'Confirm operation', exact: true });
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
    const fieldError = dialog.getByRole('alert').filter({ hasText: "Couldn't complete action" });
    await fieldError.waitFor();
    await page.waitForTimeout(4200);
    assert(await fieldError.isVisible(), 'A field-level dialog error disappeared with transient feedback');
    assert(await region.getByText("Couldn't complete action", { exact: true }).count() === 0, 'A field-level dialog error was copied into the notification stack');

    await page.locator('main button').filter({ hasText: 'Show action error' }).evaluate(element => element.click());
    const actionFailure = cards.filter({ hasText: 'Action failed' });
    await actionFailure.waitFor();
    assert(await region.evaluate(element => getComputedStyle(element).zIndex) === '10000', 'Notification layer is below dialogs');
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
    const cancelTarget = await cancel.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const x = bounds.x + bounds.width / 2;
        const y = bounds.y + bounds.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { x, y, hitTarget: hit === element || element.contains(hit) };
    });
    assert(cancelTarget.hitTarget, 'The toast stack blocks the open dialog Cancel control on mobile');
    await page.screenshot({ path: 'output/playwright/notifications/modal-toast-mobile.png', scale: 'css' });
    await page.mouse.click(cancelTarget.x, cancelTarget.y);
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());
    assert(await actionFailure.isVisible(), 'Closing the dialog dismissed an independent notification');

    await reset(390, 844);
    await opener.click();
    await page.getByRole('alertdialog', { name: 'Confirm operation', exact: true }).waitFor();
    await page.locator('main button').filter({ hasText: 'Show action error' }).evaluate(element => element.click());
    const keyboardDialog = page.getByRole('alertdialog', { name: 'Confirm operation', exact: true });
    const keyboardFailure = cards.filter({ hasText: 'Action failed' });
    await keyboardFailure.waitFor();
    await page.keyboard.press('F6');
    assert(await region.evaluate(element => element === document.activeElement), 'F6 did not focus notifications while a dialog was open');
    assert(await keyboardFailure.getAttribute('aria-hidden') !== 'true', 'The active notification is hidden from assistive technology');
    await page.keyboard.press('Tab');
    assert(await keyboardFailure.evaluate(element => element === document.activeElement || element.contains(document.activeElement)), 'Tab did not enter the active notification');
    const dismissButton = keyboardFailure.getByRole('button', { name: 'Dismiss', exact: true });
    await page.keyboard.press('Tab');
    assert(await dismissButton.evaluate(element => element === document.activeElement), 'Tab did not reach the notification dismiss control');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Escape');
    await keyboardFailure.waitFor({ state: 'detached' });
    assert(await keyboardDialog.isVisible(), 'Escape dismissed the modal while a toast was the active layer');
    await page.keyboard.press('Escape');
    await keyboardDialog.waitFor({ state: 'detached' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());

    await reset();
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.contains(document.querySelector('[aria-label="Notifications"]')));
    await dismiss(initial);
    assert(await page.evaluate(() => document.fullscreenElement !== null), 'Notification dismissal exited fullscreen');
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => document.querySelector('#overlay-root')?.contains(document.querySelector('[aria-label="Notifications"]')));

    return 'Passed: StrictMode, updates, retry loading, dismissal, source cleanup/reactivation, success timeout, persistent errors, independent stacks, desktop/mobile placement, overflow, long text, F6, modal interactions, and fullscreen.';
}
