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

    // Positions are only final once the entrance animations have finished.
    async function settleMotion() {
        await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => undefined))));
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
    assert(await initial.getByRole('button', { name: 'Dismiss', exact: true }).count() === 1, 'The dismiss action is hidden from assistive technology before focusing notifications');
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
    assert(await success.getByRole('button', { name: 'Dismiss', exact: true }).count() === 1, 'A transient toast cannot be dismissed by assistive technology before focusing notifications');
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
    await settleMotion();
    const desktop = await cards.last().boundingBox();
    assert(desktop && Math.abs(1440 - desktop.x - desktop.width - 24) < 2, 'Desktop placement is not bottom right');
    assert(desktop && Math.abs(900 - desktop.y - desktop.height - 24) < 2, 'Desktop bottom inset is incorrect');
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    assert(await cards.count() === 8, 'The first six independent errors were not retained');
    assert(await cards.evaluateAll(elements => elements.every(element => !element.inert)), 'Notifications cannot be interacted with at the visible limit');
    const firstStackPositions = await cards.evaluateAll(elements => elements.slice(0, 2).map(element => element.getBoundingClientRect().y));
    assert(firstStackPositions.length === 2 && firstStackPositions[0] < firstStackPositions[1], 'The oldest toast does not appear first in DOM and visual order');
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    await settle();
    assert(await cards.count() === 14, 'Older notifications were discarded after more than eight were added');
    assert(await cards.evaluateAll(elements => elements.every(element => !element.inert)), 'An older notification became unreachable after more than eight were added');
    const orderedTitles = await cards.evaluateAll(elements => elements.map(element => element.innerText.split('\n')[0]));
    assert(orderedTitles[0] === 'Initial load failed' && orderedTitles[1] === 'Persistent information' && orderedTitles.at(-1) === 'Independent error 12', 'DOM reading order does not run from oldest to newest');
    const visualOrder = await cards.evaluateAll(elements => [elements[0].getBoundingClientRect().y, elements[elements.length - 1].getBoundingClientRect().y]);
    assert(visualOrder[0] < visualOrder[1], 'Visual stack order does not run from oldest at the top to newest at the bottom');
    const stackViewport = await region.evaluate(element => ({ height: element.clientHeight, scrollHeight: element.scrollHeight, overflow: getComputedStyle(element).overflowY }));
    assert(stackViewport.overflow === 'auto' && stackViewport.scrollHeight > stackViewport.height && stackViewport.height <= 900, 'The full notification stack is not available in a bounded scrollable viewport');
    const bottomPosition = await region.evaluate(element => ({ top: element.scrollTop, max: element.scrollHeight - element.clientHeight }));
    assert(Math.abs(bottomPosition.max - bottomPosition.top) < 2, 'A reader at the bottom did not follow the newest notification');

    await region.evaluate(element => { element.scrollTop = 0; });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    await settle();
    assert(await cards.count() === 20, 'Additional notifications were discarded while the reader was scrolled up');
    const readerPosition = await region.evaluate(element => element.scrollTop);
    assert(readerPosition < 2, 'Adding a notification jumped a reader who had scrolled up to the newest item');

    assert(await initial.evaluate(element => !element.inert), 'The oldest notification is inert after the stack grows');
    await page.keyboard.press('F6');
    await page.keyboard.press('Tab');
    const firstTabFocus = await page.evaluate(() => {
        const active = document.activeElement;
        const card = active?.closest('[role="dialog"], [role="alertdialog"]');
        const bounds = card?.getBoundingClientRect();
        const viewport = document.querySelector('[aria-label="Notifications"]')?.getBoundingClientRect();
        return { title: card?.textContent ?? '', visible: Boolean(bounds && viewport && bounds.bottom > viewport.top && bounds.top < viewport.bottom) };
    });
    assert(firstTabFocus.title.includes('Initial load failed') && firstTabFocus.visible, 'F6 + Tab did not focus the oldest notification and scroll it into view');
    let oldestDismissReached = false;
    for (let index = 0; index < 40 && !oldestDismissReached; index += 1) {
        oldestDismissReached = await page.evaluate(() => {
            const active = document.activeElement;
            const card = active?.closest('[role="dialog"], [role="alertdialog"]');
            return Boolean(card?.textContent?.includes('Initial load failed') && active?.getAttribute('aria-label') === 'Dismiss');
        });
        if (oldestDismissReached) break;
        await page.keyboard.press('Tab');
        oldestDismissReached = await page.evaluate(() => {
            const active = document.activeElement;
            const card = active?.closest('[role="dialog"], [role="alertdialog"]');
            return Boolean(card?.textContent?.includes('Initial load failed') && active?.getAttribute('aria-label') === 'Dismiss');
        });
    }
    assert(oldestDismissReached, 'Keyboard traversal cannot reach the oldest notification dismiss control');
    await page.keyboard.press('Tab');
    const nextTabCard = await page.evaluate(() => document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')?.textContent ?? '');
    assert(nextTabCard.includes('Persistent information'), 'Tab did not continue from the oldest toast to the next toast');
    await initial.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await initial.waitFor({ state: 'detached' });
    assert(await cards.count() === 19, 'Dismissing the oldest notification removed unrelated errors');
    const errorSeven = cards.filter({ hasText: 'Independent error 7' });
    const errorEight = cards.filter({ hasText: 'Independent error 8' });
    await dismiss(errorSeven);
    assert(await errorEight.count() === 1 && await cards.count() === 18, 'Dismissing one overflowed notification removed its neighbors');
    await settle();
    await page.screenshot({ path: 'output/playwright/notifications/desktop-stack.png', scale: 'css' });

    await reset(390, 844);
    await settleMotion();
    const mobile = await cards.last().boundingBox();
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
    const longError = cards.filter({ hasText: 'Long error' });
    await longError.waitFor();
    const longRetry = longError.getByRole('button', { name: 'Retry', exact: true });
    assert(await longRetry.count() === 1, 'Long notification action is hidden from assistive technology');
    await page.keyboard.press('F6');
    let longCardFocused = false;
    for (let index = 0; index < 40 && !longCardFocused; index += 1) {
        await page.keyboard.press('Tab');
        longCardFocused = await page.evaluate(() => document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')?.textContent?.includes('Long error') ?? false);
    }
    assert(longCardFocused, 'Keyboard traversal cannot reach the long notification');
    const longCardVisibility = await page.evaluate(() => {
        const card = document.activeElement?.closest('[role="dialog"], [role="alertdialog"]');
        const bounds = card?.getBoundingClientRect();
        const viewport = document.querySelector('[aria-label="Notifications"]')?.getBoundingClientRect();
        return Boolean(bounds && viewport && bounds.bottom > viewport.top && bounds.top < viewport.bottom);
    });
    assert(longCardVisibility, 'Focusing a long notification did not scroll it into the notification viewport');
    await page.keyboard.press('Tab');
    assert(await longRetry.evaluate(element => element === document.activeElement), 'Tab did not reach the long notification Retry action');
    await settleMotion();
    const longRetryBounds = await longRetry.boundingBox();
    const notificationBounds = await region.boundingBox();
    assert(longRetryBounds && notificationBounds && longRetryBounds.y >= notificationBounds.y && longRetryBounds.y + longRetryBounds.height <= notificationBounds.y + notificationBounds.height, 'The long notification Retry action is clipped outside the notification viewport');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-testid="long-retry-count"]')?.textContent?.includes('1'));

    await reset(320, 480);
    await page.getByRole('button', { name: 'Show six errors', exact: true }).click();
    await settleMotion();
    const blankViewportTarget = await page.evaluate(() => {
        const viewport = document.querySelector('[aria-label="Notifications"]');
        const target = [...document.querySelectorAll('main button')].find(button => button.textContent?.trim() === 'Show deduped error');
        if (!viewport || !target) return null;
        const viewportBounds = viewport.getBoundingClientRect();
        const cards = [...viewport.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map(card => card.getBoundingClientRect());
        // Bring the button under the gap by scrolling, wherever the page's layout puts it.
        for (let scrollTop = 0; scrollTop <= document.documentElement.scrollHeight - window.innerHeight; scrollTop += 4) {
            window.scrollTo({ top: scrollTop, behavior: 'instant' });
            const targetBounds = target.getBoundingClientRect();
            const x = targetBounds.x + targetBounds.width / 2;
            for (let y = Math.ceil(targetBounds.top); y < targetBounds.bottom; y += 2) {
                const inGap = cards.some((card, index) => index > 0 && cards[index - 1].bottom <= y && card.top >= y);
                const inViewport = x >= viewportBounds.left && x <= viewportBounds.right && y >= viewportBounds.top && y <= viewportBounds.bottom;
                const insideCard = cards.some(card => x >= card.left && x <= card.right && y >= card.top && y <= card.bottom);
                const hit = document.elementFromPoint(x, y);
                if (inViewport && inGap && !insideCard && (hit === target || target.contains(hit))) return { x, y, inGap, inViewport, insideCard, targetHit: true };
            }
        }
        return null;
    });
    assert(blankViewportTarget?.inViewport && blankViewportTarget.inGap && !blankViewportTarget.insideCard && blankViewportTarget.targetHit, 'The empty gap in the notification viewport blocks a page control');
    await page.mouse.click(blankViewportTarget.x, blankViewportTarget.y);
    await page.getByTestId('dedupe-ids').filter({ hasText: 'toast:resource:workspace-a' }).waitFor();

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
    assert(await workspaceA.getByRole('button', { name: 'Dismiss', exact: true }).count() === 1, 'A transient toast dismiss action is hidden from assistive technology before focusing notifications');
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
    await updatedPendingRetry.focus();
    assert(await updatedPendingRetry.evaluate(element => element === document.activeElement), 'The aria-disabled retry cannot keep keyboard focus while pending');
    await page.keyboard.press('Enter');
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
    const fieldErrorBeforeTimeout = await fieldError.isVisible();
    await page.waitForTimeout(4200);
    const fieldErrorAfterTimeout = await fieldError.isVisible();
    assert(fieldErrorAfterTimeout, `A field-level dialog error disappeared with transient feedback (before=${fieldErrorBeforeTimeout}, dialogCount=${await dialog.count()}, body=${(await page.locator('body').innerText()).slice(-300)})`);
    assert(await region.getByText("Couldn't complete action", { exact: true }).count() === 0, 'A field-level dialog error was copied into the notification stack');

    await page.locator('main button').filter({ hasText: 'Show action error' }).evaluate(element => element.click());
    const actionFailure = cards.filter({ hasText: 'Action failed' });
    await actionFailure.waitFor();
    assert(await actionFailure.getByRole('button', { name: 'Dismiss', exact: true }).count() === 1, 'A toast dismiss action is hidden from assistive technology while the dialog is open');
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

    for (const [width, height] of [[320, 480], [390, 500]]) {
        await reset(width, height);
        await dismiss(initial);
        await dismiss(cards.filter({ hasText: 'Persistent information' }));
        await opener.click();
        const compactDialog = page.getByRole('alertdialog', { name: 'Confirm operation', exact: true });
        await compactDialog.waitFor();
        await page.locator('main button').filter({ hasText: 'Show six errors' }).evaluate(element => element.click());
        await page.locator('main button').filter({ hasText: 'Show six errors' }).evaluate(element => element.click());
        await settle();
        assert(await cards.count() === 12, `Expected the full notification stack at ${width}×${height}`);
        await settleMotion();
        const compactDock = await region.boundingBox();
        assert(compactDock && compactDock.y <= 18, `Notifications did not move to the top at ${width}×${height}`);
        const compactViewport = await region.evaluate(element => ({ height: element.clientHeight, maxHeight: Number.parseFloat(getComputedStyle(element).maxHeight), scrollHeight: element.scrollHeight, inertCount: Array.from(element.children).filter(child => child.inert).length }));
        assert(compactViewport.height <= compactViewport.maxHeight + 1 && compactViewport.scrollHeight > compactViewport.height && compactViewport.inertCount === 0, `The stacked notifications are not reachable in the compact viewport at ${width}×${height}`);
        const compactCancel = compactDialog.getByRole('button', { name: 'Cancel', exact: true });
        const compactTarget = await compactCancel.evaluate(element => {
            const bounds = element.getBoundingClientRect();
            const x = bounds.x + bounds.width / 2;
            const y = bounds.y + bounds.height / 2;
            const hit = document.elementFromPoint(x, y);
            return { x, y, hitTarget: hit === element || element.contains(hit) };
        });
        assert(compactTarget.hitTarget, `The notification stack blocks Cancel at ${width}×${height}`);
        await page.screenshot({ path: `output/playwright/notifications/modal-toast-${width}x${height}.png`, scale: 'css' });
        await page.mouse.click(compactTarget.x, compactTarget.y);
        await compactDialog.waitFor({ state: 'detached' });
        await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());
        assert(await cards.count() === 12, `Closing the dialog dismissed the stacked notifications at ${width}×${height}`);
    }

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
    assert(await initial.evaluate(element => element === document.activeElement || element.contains(document.activeElement)), 'Tab did not enter the oldest notification');
    await page.keyboard.press('Tab');
    assert(await initial.getByRole('button', { name: 'Retry', exact: true }).evaluate(element => element === document.activeElement), 'Tab did not reach the oldest notification retry action');
    const oldestDismissButton = initial.getByRole('button', { name: 'Dismiss', exact: true });
    await page.keyboard.press('Tab');
    assert(await oldestDismissButton.evaluate(element => element === document.activeElement), 'Tab did not reach the oldest notification dismiss control');
    await page.keyboard.press('Escape');
    await initial.waitFor({ state: 'detached' });
    assert(await keyboardDialog.isVisible() && await keyboardFailure.isVisible(), 'The first Escape dismissed the modal or an unrelated notification');
    await keyboardDialog.getByRole('button', { name: 'Cancel', exact: true }).focus();
    await page.keyboard.press('Escape');
    await keyboardDialog.waitFor({ state: 'detached' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());

    await reset(390, 844);
    await opener.click();
    const pinnedDialog = page.getByRole('alertdialog', { name: 'Confirm operation', exact: true });
    await pinnedDialog.waitFor();
    await page.locator('main button').filter({ hasText: 'Show non-dismissible error' }).evaluate(element => element.click());
    const pinnedError = cards.filter({ hasText: 'Pinned error' });
    await pinnedError.waitFor();
    assert(await pinnedError.getByRole('button', { name: 'Dismiss', exact: true }).count() === 0, 'A non-dismissible toast exposed a dismiss control');
    await page.keyboard.press('F6');
    await page.keyboard.press('Tab');
    let pinnedToastFocused = false;
    for (let index = 0; index < 40 && !pinnedToastFocused; index += 1) {
        pinnedToastFocused = await page.evaluate(() => document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')?.textContent?.includes('Pinned error') ?? false);
        if (pinnedToastFocused) break;
        await page.keyboard.press('Tab');
    }
    assert(pinnedToastFocused, 'Keyboard traversal cannot reach a non-dismissible notification');
    await page.keyboard.press('Escape');
    assert(await pinnedError.isVisible() && await pinnedDialog.isVisible(), 'Escape dismissed a non-dismissible notice or its modal');
    assert(await region.evaluate(element => element === document.activeElement), 'Escape did not return focus to Notifications after a non-dismissible notice');
    await page.keyboard.press('Shift+Tab');
    assert(await pinnedDialog.evaluate(dialogElement => dialogElement.contains(document.activeElement)), 'Shift+Tab did not restore focus from Notifications to the modal');
    await page.keyboard.press('Escape');
    await pinnedDialog.waitFor({ state: 'detached' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());
    assert(await pinnedError.isVisible(), 'Closing the modal dismissed a non-dismissible notification');

    await reset();
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.contains(document.querySelector('[aria-label="Notifications"]')));
    await dismiss(initial);
    assert(await page.evaluate(() => document.fullscreenElement !== null), 'Notification dismissal exited fullscreen');
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => document.querySelector('#overlay-root')?.contains(document.querySelector('[aria-label="Notifications"]')));

    return 'Passed: StrictMode, updates, retry loading, dismissal, source cleanup/reactivation, success timeout, persistent errors, independent stacks, desktop/mobile placement, overflow, long text, F6, modal hit-testing at compact sizes, and fullscreen.';
}
