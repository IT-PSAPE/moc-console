// Run against an isolated loopback Console preview; every API call is intercepted.
async (entryPage) => {
  const origin = new URL(entryPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback Console preview.');
  const context = await entryPage.context().browser().newContext({ hasTouch: true });
  try {
    const page = await context.newPage();
    const user = { id: 'scheduled-browser-editor', email: 'scheduled@example.test', name: 'Scheduled', surname: 'Editor', emailVerified: true, image: null };
    const workspace = 'scheduled-browser-workspace';
    const role = { id: 'scheduled-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
    const members = Array.from({ length: 40 }, (_, index) => ({ id: `roster-${index}`, name: `Participant ${index} ${'Volunteer '.repeat(6)}`.trim(), memberTypeId: 'members' }));
    const key = '40000000-0000-4000-8000-000000000001';
    const draft = { idempotencyKey: key, messageType: 'attendance', body: `<p>${'Welcome '.repeat(250)}</p>`, attendanceGroups: [], attendeeIds: members.map(member => member.id), memberSearch: '', groupChatId: '-10001', threadId: '', sendMode: 'now', startsOn: '2026-11-19T10:00', frequency: 'once', untilOn: '', followUpAmount: '24', followUpUnit: 'hours' };
    const storageKey = `moc-scheduled-message-attempt:${user.id}:${workspace}`;
    const snapshot = { workspaceTimezone: 'Africa/Johannesburg', schedules: [], occurrences: [], memberTypes: [{ id: 'members', name: 'Members', is_default: true }], groups: [{ chat_id: '-10001', title: 'Production team', telegram_group_topics: [] }], members };
    let destinationCatalog = snapshot.groups;
    const writes = [];
    const edits = [];
    const missing = new Set();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => {
      if (dialog.type() === 'beforeunload') {
        await dialog.accept();
        return;
      }
      errors.push(`Unexpected ${dialog.type()} dialog: ${dialog.message()}`);
      await dialog.dismiss();
    });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'scheduled-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
      if (!path.startsWith('/api/platform/')) { missing.add(path);return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: path } } }); }
      const { operation, input } = route.request().postDataJSON();
      const operationKey = `${path.split('/').pop()}.${operation}`;
      let json;
      if (operationKey === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
      else if (operationKey === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
      else if (operationKey === 'workspaces.directory') json = { workspaces: [{ id: workspace, name: 'Scheduled team', slug: 'scheduled-team', description: null }], memberships: [{ workspaceId: workspace, userId: user.id, role }] };
      else if (operationKey === 'telegram.scheduled.snapshot') json = { ...snapshot, groups: destinationCatalog };
      else if (operationKey === 'telegram.scheduled.mutate') {
        if (input.op === 'schedule.create') {
          writes.push(input.data);
          if (writes.length === 1) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Could not confirm readback. Retry this message.' } } });
        } else if (input.op === 'occurrence.edit') {
          edits.push(input.data);
          const occurrence = snapshot.occurrences.find(item => item.id === input.data.id);
          if (!occurrence) throw new Error('Fixture edit targets a missing occurrence');
          if (input.data.field === 'body') occurrence.body = input.data.value;
          if (input.data.field === 'eventOn') occurrence.send_on = input.data.value;
          occurrence.revision += 1;
        } else throw new Error(`Unexpected scheduled mutation ${input.op}`);
        json = snapshot;
      } else if (operationKey === 'notification-settings.get') json = { workspaceId: workspace, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
      else if (operationKey === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
      else if (['requests.listCategories','notification-settings.templates','overview.scheduledMessages','users.availableRoles','users.all','users.withRoles','users.memberTypes','requests.listAssignedIds', 'requests.listAssignees', 'requests.list', 'bookings.list', 'venueBookings.list'].includes(operationKey)) json = [];
      else { missing.add(operationKey);return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: operationKey } } }); }
      return route.fulfill({ json });
    });
    await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(workspace => {
      localStorage.setItem('currentWorkspaceId', workspace);
    }, workspace);
    await page.goto(`${origin}/scheduled-messages`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Messages', exact: true }).waitFor();
    const primaryAction = page.getByRole('link', { name: 'New message', exact: true });
    const messagesHeading = page.getByRole('heading', { name: 'Messages', exact: true });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      if (await primaryAction.count() !== 1) throw new Error('Upcoming empty state duplicates the New message action');
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Messages list overflows the ${width}px portrait viewport`);
      // Read both together: the header is still moving into its portrait layout after a resize.
      const headingElement = await messagesHeading.elementHandle();
      const actionElement = await primaryAction.elementHandle();
      try {
        await page.waitForFunction(([heading, action]) => {
          const headingBounds = heading.getBoundingClientRect();
          const actionBounds = action.getBoundingClientRect();
          return Math.abs((headingBounds.y + headingBounds.height / 2) - (actionBounds.y + actionBounds.height / 2)) <= 4 && headingBounds.right <= actionBounds.x;
        }, [headingElement, actionElement], { timeout: 5000 });
      } catch (error) {
        throw new Error(`Messages header wraps before its actions at ${width}px`, { cause: error });
      }
      await page.screenshot({ path: `output/playwright/scheduled-messages-empty-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'More message actions', exact: true }).click();
    const mobileActionsPanel = page.getByRole('dialog', { name: 'Actions', exact: true });
    await mobileActionsPanel.waitFor();
    await page.getByRole('menuitem', { name: 'Refresh messages', exact: true }).waitFor();
    await page.getByRole('menuitem', { name: 'Sync Telegram commands', exact: true }).waitFor();
    await page.waitForTimeout(250);
    const mobileActionsBounds = await mobileActionsPanel.boundingBox();
    if (!mobileActionsBounds || mobileActionsBounds.width < 300 || mobileActionsBounds.y >= 844) throw new Error('Mobile secondary actions sheet is not visible in the viewport');
    await page.screenshot({ path: 'output/playwright/scheduled-messages-actions-390.png' });
    await page.keyboard.press('Escape');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(({ storageKey, draft }) => {
        sessionStorage.setItem(storageKey, JSON.stringify({ ...draft, groupChatId: '-10099', body: '<p>Retained service message</p>', attendeeIds: draft.attendeeIds.slice(0, 2) }));
      }, { storageKey, draft });
      if (width === 1440) {
        destinationCatalog = [...snapshot.groups, { chat_id: '-10099', title: 'Retired team', telegram_group_topics: [] }];
        await page.goto(`${origin}/scheduled-messages`, { waitUntil: 'domcontentloaded' });
        const openComposer = page.locator('header').getByRole('link', { name: 'New message', exact: true });
        await openComposer.waitFor();
        destinationCatalog = snapshot.groups;
        await openComposer.click();
      } else {
        await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
      }
      const destination = page.getByRole('combobox', { name: 'Telegram group or topic', exact: true });
      const review = page.getByRole('button', { name: 'Review send', exact: true });
      await destination.waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Telegram group or topic');
      const associatedError = await destination.evaluate(control => {
        const error = document.getElementById(control.getAttribute('aria-describedby') ?? '');
        return control.labels[0]?.htmlFor === control.id && control.getAttribute('aria-invalid') === 'true' && error?.textContent;
      });
      if (!associatedError?.includes('no longer available') || !await review.isDisabled()) throw new Error('Retired destination did not expose a field error and block review');
      await destination.press('ArrowDown');
      await page.getByRole('option', { name: 'Production team', exact: true }).waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option' && document.activeElement.textContent.trim() === 'Production team');
      await page.keyboard.press('Enter');
      await review.and(page.locator(':enabled')).waitFor();
      if (await destination.getAttribute('aria-invalid') === 'true' || await destination.getAttribute('aria-describedby')) throw new Error('Selecting a replacement kept the retired destination error');
      if (await page.getByRole('textbox', { name: 'Message body', exact: true }).innerText() !== 'Retained service message') throw new Error('Selecting a replacement lost the drafted message');
      await review.press('Enter');
      const confirmation = page.getByRole('alertdialog', { name: 'Send this message now?', exact: true });
      await confirmation.getByText(/Production team/).waitFor();
      await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
      if (writes.length) throw new Error('Destination review unexpectedly submitted the draft');
    }
    await page.evaluate(({ storageKey, draft }) => {
      sessionStorage.setItem(storageKey, JSON.stringify(draft));
    }, { storageKey, draft });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
    const overflow = page.getByRole('alert').filter({ hasText: 'Message exceeds Telegram’s text limit' });
    await overflow.waitFor();
    const review = page.getByRole('button', { name: 'Review send', exact: true });
    if (!await review.isDisabled()) throw new Error('Over-limit roster can reach confirmation');
    if (await page.getByRole('alertdialog').count()) throw new Error('Invalid draft opened a confirmation');
    await overflow.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'output/playwright/scheduled-roster-overflow-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await overflow.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'output/playwright/scheduled-roster-overflow-portrait.png' });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Scheduled composer overflows portrait viewport');
    const messageBody = page.getByRole('textbox', { name: 'Message body', exact: true });
    if (await messageBody.getAttribute('aria-multiline') !== 'true' || await messageBody.getAttribute('contenteditable') !== 'true') throw new Error('Message body is not a named multiline editable textbox');
    await messageBody.focus();
    await messageBody.press('ControlOrMeta+A');
    await messageBody.press('Backspace');
    await messageBody.pressSequentially('Shortened service reminder');
    await overflow.waitFor({ state: 'hidden' });
    if (!await review.isEnabled()) throw new Error('Corrected draft remains blocked');
    await review.focus();
    await review.press('Enter');
    await page.getByRole('alertdialog', { name: 'Send this message now?', exact: true }).getByRole('button', { name: 'Send now', exact: true }).click();
    await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('Could not confirm readback. Retry this message.', { exact: true }).waitFor();
    if (writes.length !== 1 || writes[0].idempotencyKey !== key) throw new Error('First attempt lost reviewed identity');
    await page.reload();
    await messageBody.waitFor();
    if (await messageBody.innerText() !== 'Shortened service reminder') throw new Error('Ambiguous create reload lost reviewed content');
    await page.getByRole('button', { name: 'Review send', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Send this message now?', exact: true }).getByRole('button', { name: 'Send now', exact: true }).click();
    await page.waitForURL(`${origin}/scheduled-messages`);
    if (writes.length !== 2 || writes[1].idempotencyKey !== writes[0].idempotencyKey) throw new Error('Retry generated a fresh create identity');
    if (await page.evaluate(storageKey => sessionStorage.getItem(storageKey), storageKey)) throw new Error('Confirmed create retained stale reviewed attempt');
    await page.screenshot({ path: 'output/playwright/scheduled-create-retry-success.png' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/account/settings/message-templates/request.created`);
    const templateBody = page.getByRole('textbox', { name: 'Message template body', exact: true });
    await templateBody.waitFor();
    if (await templateBody.getAttribute('aria-multiline') !== 'true' || await templateBody.getAttribute('contenteditable') !== 'true') throw new Error('Template body is not a named multiline editable textbox');
    await templateBody.focus();
    await templateBody.press('ArrowRight');
    if (!await templateBody.evaluate(element => element === document.activeElement)) throw new Error('Template textbox cannot receive keyboard focus');
    const templateText = await templateBody.innerText();
    await page.getByRole('button', { name: 'Source', exact: true }).click();
    await page.getByRole('textbox', { name: 'Message template source', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Editor', exact: true }).click();
    await templateBody.waitFor();
    if (await templateBody.innerText() !== templateText) throw new Error('Switching template views changed content or lost its accessible label');
    await page.screenshot({ path: 'output/playwright/shared-editor-accessible-label.png' });

    // The editor finishes focusing in timers of up to 20ms. Typing sooner lets them undo the caret or hide Add block.
    async function focusLastBlock(element) {
      element.focus();
      await new Promise(resolve => setTimeout(resolve, 50));
      const paragraph = element.lastElementChild;
      const selection = document.getSelection();
      if (!paragraph || !selection) throw new Error('Message is missing its final block');
      const trailingBreak = paragraph.lastElementChild?.classList.contains('ProseMirror-trailingBreak');
      selection.collapse(paragraph, paragraph.childNodes.length - (trailingBreak ? 1 : 0));
      document.dispatchEvent(new Event('selectionchange'));
    }

    // Positions are only final once the entrance animations have finished.
    async function settleMotion() {
      await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => undefined))));
    }

    async function checkInlineBlockTrigger(editor, trigger) {
      await trigger.waitFor();
      await settleMotion();
      const addBounds = await trigger.boundingBox();
      const glyph = await trigger.locator('svg').boundingBox();
      const text = await editor.evaluate(element => {
        const editorBounds = element.getBoundingClientRect();
        const first = element.firstElementChild.getBoundingClientRect();
        const last = element.lastElementChild.getBoundingClientRect();
        return { inset: first.left - editorBounds.left, x: last.left, y: last.top + last.height / 2 };
      });
      const background = await trigger.evaluate(element => getComputedStyle(element).backgroundColor);
      if (!addBounds || !glyph || text.inset > 16 || Math.abs(addBounds.y + addBounds.height / 2 - text.y) > 10
        || addBounds.x < text.x || glyph.x - text.x > 14 || glyph.width > 16 || addBounds.width < 24 || addBounds.height < 24
        || background !== 'rgba(0, 0, 0, 0)') {
        throw new Error(`Add block takes up a gutter or crowds the caret: ${JSON.stringify({ addBounds, glyph, text, background })}`);
      }
      return text;
    }

    async function openBlockPicker(trigger, touch) {
      if (touch) await trigger.tap();
      else await trigger.click();
      const picker = page.getByRole('dialog', { name: 'Block type', exact: true });
      await picker.getByRole('button', { name: 'Heading 2', exact: true }).waitFor();
      await page.waitForFunction(() => {
        const menu = document.querySelector('[role="dialog"][aria-label="Block type"]');
        return menu && Number(getComputedStyle(menu).opacity) > 0.99;
      });
      return picker;
    }

    await page.evaluate(({ storageKey, draft }) => {
      sessionStorage.setItem(storageKey, JSON.stringify({
        ...draft, idempotencyKey: '40000000-0000-4000-8000-000000000002', attendanceTiming: 'event',
        sendMode: 'scheduled', startsOn: '2099-03-15T10:00', attendeeIds: draft.attendeeIds.slice(0, 2),
        body: '<p>Weekend rehearsal</p>',
      }));
    }, { storageKey, draft });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/scheduled-messages/new`);
    const composerBody = page.getByRole('textbox', { name: 'Message body', exact: true });
    const composerTrigger = page.getByRole('button', { name: 'Add block', exact: true });
    await composerBody.waitFor();
    await composerBody.evaluate(focusLastBlock);
    if (await composerTrigger.isVisible()) throw new Error('The composer shows the add control on a filled paragraph');
    await page.keyboard.press('Enter');
    const composerLine = await checkInlineBlockTrigger(composerBody, composerTrigger);
    await page.touchscreen.tap(composerLine.x + 1, composerLine.y);
    if (await page.getByRole('dialog', { name: 'Block type', exact: true }).count()) throw new Error('Tapping the caret opened the adjacent block picker');
    const composerPicker = await openBlockPicker(composerTrigger, true);
    await page.screenshot({ path: 'output/playwright/scheduled-inline-block-create-390.png', animations: 'disabled' });
    await composerPicker.getByRole('button', { name: 'Heading 2', exact: true }).tap();
    await composerPicker.waitFor({ state: 'hidden' });
    await page.keyboard.type('Meet at the hall');
    if (await composerBody.locator('h2').innerText() !== 'Meet at the hall') throw new Error('Choosing a block in the composer lost typing focus');

    const eventField = page.getByRole('group', { name: 'Event date and time', exact: true });
    await eventField.waitFor();
    await eventField.locator('input[type=time]').fill('11:00');
    await page.getByRole('spinbutton', { name: 'Pre-attendance lead time' }).fill('12');
    await page.getByRole('button', { name: 'Review schedule', exact: true }).click();
    const scheduleReview = page.getByRole('alertdialog', { name: 'Schedule this message?', exact: true });
    await scheduleReview.getByText(/Pre-attendance sends.*Attendance sends at the event/).waitFor();
    await scheduleReview.getByRole('button', { name: 'Schedule message', exact: true }).click();
    await page.waitForURL(`${origin}/scheduled-messages`);
    if (writes[2]?.eventOn !== '2099-03-15T09:00:00.000Z' || writes[2].followUpMinutes !== 720 || 'startsOn' in writes[2]) {
      throw new Error(`Wrong Attendance timing: ${JSON.stringify({ eventOn: writes[2]?.eventOn, startsOn: writes[2]?.startsOn, lead: writes[2]?.followUpMinutes })}`);
    }
    if (!writes[2].body.includes('<h2>Meet at the hall</h2>')) throw new Error('The created message lost its chosen block type');

    snapshot.occurrences.push({
      id: 'attendance-child', workspace_id: workspace, schedule_id: 'attendance-schedule',
      occurrence_on: '2099-03-15', send_on: '2099-03-15T09:00:00.000Z', post_role: 'follow_up',
      parent_occurrence_id: 'attendance-parent', legacy_closed: false, message_type: 'attendance',
      body: '<p>Weekend rehearsal</p><p>Bring a notebook</p>', attendee_ids: [], attendance_groups: [],
      state: 'scheduled', revision: 1, synced_revision: 0, telegram_message_id: null, last_sync_error: null,
    });
    await page.reload();
    await page.getByRole('button', { name: /More actions for Weekend rehearsal/ }).click();
    await page.getByRole('menuitem', { name: 'Reschedule', exact: true }).click();
    const manage = page.getByRole('dialog', { name: /^Manage/ });
    const eventTime = manage.getByRole('group', { name: 'Event date and time', exact: true }).locator('input[type=time]');
    await eventTime.waitFor();
    if (await eventTime.inputValue() !== '11:00') throw new Error('Reschedule did not open at the saved event time');
    await eventTime.fill('12:15');
    await manage.getByRole('button', { name: 'Apply change', exact: true }).click();
    await manage.waitFor({ state: 'hidden' });
    if (edits[0]?.value !== '2099-03-15T10:15:00.000Z' || edits[0].field !== 'eventOn') throw new Error('Reschedule submitted the wrong field or time');
    await page.reload();

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole('button', { name: /Manage Weekend rehearsal/ }).click();
      const savedBody = manage.getByRole('textbox', { name: 'Message body', exact: true });
      const addBlock = manage.getByRole('button', { name: 'Add block', exact: true });
      async function waitForBlockTrigger(stage) {
        try {
          await addBlock.waitFor({ timeout: 5000 });
        } catch (error) {
          const focus = await savedBody.evaluate(element => ({
            active: document.activeElement?.outerHTML.slice(0, 170),
            caret: document.getSelection()?.anchorNode?.parentElement?.outerHTML.slice(0, 170),
            body: element.innerHTML,
          }));
          throw new Error(`Add block did not appear ${stage} at ${width}px: ${JSON.stringify(focus)}`, { cause: error });
        }
        // A click also focuses the editor, so let those timers finish before the next key.
        await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
      }
      await savedBody.waitFor();
      await savedBody.evaluate(focusLastBlock);
      if (await addBlock.isVisible() || await manage.getByRole('group', { name: 'Text formatting' }).count()) throw new Error('The existing paragraph shows persistent formatting controls');
      await page.keyboard.press('Enter');
      await waitForBlockTrigger('after Enter');
      await page.keyboard.type('New block');
      await addBlock.waitFor({ state: 'hidden' });
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type('same block');
      await page.keyboard.press('Shift+Enter');
      const blocks = savedBody.locator(':scope > p');
      if (await blocks.count() !== 3 || await blocks.nth(2).locator('br:not(.ProseMirror-trailingBreak)').count() !== 3) throw new Error(`Wrong block structure after Enter and Shift+Enter: ${await savedBody.innerHTML()}`);
      await manage.getByRole('button', { name: 'Apply change', exact: true }).click();
      await manage.waitFor({ state: 'hidden' });
      if (!edits.at(-1)?.value.includes('<p>New block<br><br>same block<br></p>')) throw new Error('Saved paragraph did not retain its soft line breaks');
      await page.reload();
      await page.getByRole('button', { name: /Manage Weekend rehearsal/ }).click();
      await savedBody.waitFor();
      if (await blocks.count() !== 3 || await blocks.nth(2).locator('br:not(.ProseMirror-trailingBreak)').count() !== 3) throw new Error('Reopening a saved paragraph split a soft line break into a new block');
      await savedBody.evaluate(focusLastBlock);
      await page.keyboard.press('Enter');
      await waitForBlockTrigger('after Enter on a reopened message');
      await checkInlineBlockTrigger(savedBody, addBlock);
      if (width === 1440) {
        await page.keyboard.press('Tab');
        if (!await addBlock.evaluate(element => element === document.activeElement)) throw new Error('Tab did not reach Add block from the editor');
        await page.keyboard.press('Tab');
        await addBlock.waitFor({ state: 'hidden', timeout: 2000 });
        await blocks.last().click({ position: { x: 1, y: 6 } });
        await waitForBlockTrigger('after returning from the next field');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        const keyboardPicker = page.getByRole('dialog', { name: 'Block type', exact: true });
        await keyboardPicker.getByRole('button', { name: 'Heading 6', exact: true }).focus();
        await page.keyboard.press('Tab');
        await keyboardPicker.waitFor({ state: 'hidden' });
        if (await savedBody.evaluate(element => element === document.activeElement)) throw new Error('Tab out of the block picker moved focus back to the editor');
        await blocks.last().click({ position: { x: 1, y: 6 } });
        await waitForBlockTrigger('after Tabbing out of the picker');
      }
      const picker = await openBlockPicker(addBlock, width < 768);
      await page.keyboard.press('Escape');
      await picker.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Message body');
      await openBlockPicker(addBlock, width < 768);
      await page.screenshot({ path: `output/playwright/scheduled-block-picker-${width}.png`, animations: 'disabled' });
      await picker.getByRole('button', { name: 'Heading 2', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      const heading = savedBody.locator(':scope > h2');
      await heading.waitFor();
      await page.keyboard.type('Heading block');
      if (await heading.innerText() !== 'Heading block' || !await blocks.first().innerText().then(text => text.includes('Weekend rehearsal'))) throw new Error('Block choice or keyboard focus did not follow the empty paragraph');
      await manage.getByRole('button', { name: 'Preview', exact: true }).click();
      await manage.getByRole('region', { name: 'Telegram preview' }).waitFor();
      await addBlock.waitFor({ state: 'hidden' });
      await manage.getByRole('button', { name: 'Editor', exact: true }).click();
      await savedBody.waitFor();
      if (await heading.innerText() !== 'Heading block') throw new Error('Preview changed the selected block type');
      if (await manage.evaluate(element => element.scrollWidth > element.clientWidth)) throw new Error(`The saved message editor overflows its ${width}px dialog`);
      await page.screenshot({ path: `output/playwright/scheduled-block-editor-${width}.png`, animations: 'disabled' });
      await manage.getByRole('button', { name: 'Apply change', exact: true }).click();
      await manage.waitFor({ state: 'hidden' });
      if (!edits.at(-1)?.value.includes('<h2>Heading block</h2>') || !edits.at(-1)?.value.includes('<p>New block<br><br>same block<br></p>')) throw new Error('Saved message lost its heading or its soft line breaks');
      snapshot.occurrences[0].body = '<p>Weekend rehearsal</p><p>Bring a notebook</p>';
      await page.reload();
    }
    if (missing.size || errors.length) throw new Error(JSON.stringify({ missing: [...missing], errors }));
    return { result: 'PASS', checks: ['mobile Messages has one New message CTA and no horizontal overflow', 'mobile overflow menu exposes refresh and Telegram sync actions', 'desktop/portrait retired destination focus, field error, and keyboard replacement', 'desktop/portrait overflow validation', 'named multiline textbox and keyboard editing', 'keyboard review', 'ambiguous create reload retains content and identity', 'successful retry clears attempt', 'template textbox label/focus survives Source/Editor switches', 'event-based Attendance creation and Reschedule action', 'saved desktop and mobile editors support Enter, Shift+Enter and block formatting'], createAttempts: writes.length, sameIdentity: writes[0].idempotencyKey === writes[1].idempotencyKey, missingFixtures: [...missing], pageErrors: errors };
  } finally {
    await context.close();
  }
}
