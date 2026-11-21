# Quality findings catalog

This catalog records the confirmed defects and design issues found during the November 2026 quality review. It consolidates duplicate reports by their underlying failure, while retaining the original IDs so each observation can be traced to its evidence. Closely related failures share an entry when they need the same correction. Each demonstrated consequence remains explicit within that entry.

The latest completed blind assessment averaged **8.05 out of 10**, with **8.17 for code quality**, **7.93 for product and interface design**, and a **CHANGES** verdict. The R10 findings are in the current coordinated repair batch.

## Reading the status

- **Previously verified** means the central inventory records an implemented correction with integration verification before the later discovery and repair waves. Current combined acceptance is recorded separately below.
- **Locally verified** identifies an earlier correction with supporting focused evidence and passing local gates. New open extensions within the same family are stated separately. Provider-hosted behavior and physical-device limits remain explicit below.
- **Open** means the defect is confirmed and still needs an accepted correction.
- **Repair in progress** means source changes are underway and a frozen implementation receipt is outstanding.
- **Implemented with integration pending** means a repair is frozen with focused evidence. The current combined build, full suites, and production browser gates remain outstanding.
- **Candidate** means the evidence still needs confirmation, classification, or a check against the frozen source.
- **Withdrawn claim** means a stronger interpretation was disproved or superseded. It is retained to prevent it from being counted again.

Historical entries cite the earlier R4 integrated passes. Acceptance of active repair source is tracked in the current repair phase below.

Priority labels reflect the reported consequence. P1 concerns include lost work, privacy exposure, data corruption, or incorrect durable delivery. P2 covers material workflow, reliability, accessibility, and responsive failures. P3 identifies smaller usability or maintenance issues. A priority range preserves differences between reports of the same finding.

## Evidence and limits

The primary discovery records are the [central inventory](/tmp/moc-fix-verify.6sfoso/inventory.md), [Streams and Scheduling catalog](/tmp/moc-fix-verify.6sfoso/hunt-stream-schedule-findings.md), [authentication and notification findings](/tmp/moc-hauth.G7isiV/findings.json), [authentication saturation receipt](/tmp/moc-hauth-saturation.DqwSq5/saturation-receipt.json), and [Console inventory and browser receipts](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json). Temporary evidence paths refer to the local review session. Repository source and maintained tests are linked alongside them where practical.

The [frozen batch status index](/tmp/moc-fix-verify.6sfoso/batch-status.md) supplies the later repair dispositions. More specific receipts are the [final Streams batch](/tmp/moc-fix-verify.6sfoso/streams-batch-receipt.md), [notification batch](/tmp/moc-notifications.B38Syz/receipt.json), [auth batch](/Users/Craig/Developer/Projects/moc-console/output/quality/auth-batch-receipt.json), and [Kanban settlement batch](/Users/Craig/Developer/Projects/moc-console/output/quality/hcon19-interaction-receipt.json). The final Streams compatibility run records 116 tests across 17 files. The final public protocol slice records 142 tests, including 11 UTF8 PostgreSQL tests. These are focused slice receipts, and they supersede earlier in-progress status only for their stated scope.

Evidence includes real local PostgreSQL 18 transactions, held-response and failure fixtures, mounted-hook tests, provider contract fixtures, and rendered browser observations at desktop and phone widths. Some discovery probes intentionally asserted the defective behavior and serve as reproduction evidence. External Telegram, YouTube, and Zoom requests used fixtures. Live OAuth, deployed cron, physical camera or printer, hosted migration, and production-provider behavior remain unverified.

## Completed R5 independent review

Larch, Granite, and Ash each reviewed an identical isolated copy without earlier findings, scores, or the acceptance target. Each returned the same independent verdict.

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Larch | 7.0 | 7.5 | 7.25 | Changes required |
| Granite | 7.0 | 7.5 | 7.25 | Changes required |
| Ash | 7.0 | 7.5 | 7.25 | Changes required |
| Panel | 7.0 | 7.5 | 7.25 | Changes required |

Production builds, lint, and local PostgreSQL and browser suites passed. Additional normal-workflow probes found faults in equipment handoff, permission revocation, shared links, retry behavior, and product wording. An isolated serial OAuth browser check timed out during a transition and passed in its focused rerun. Providers used fixtures.

| Area | Findings | Repair |
| --- | --- | --- |
| Credential handling | Q150 | The working-tree notes no longer contain the credential or saved-session instructions. Earlier history still contains the original notes. Validity and external rotation are unverified. |
| Database and booking state | Q154, Q156, Q170 | Preserve the planned and actual checkout times, condition status changes on the observed version, and prevent committed versions from moving backward. |
| Console sessions | Q152, Q174 | Preserve the shared path and authorized workspace through sign-in. Let authoritative sign-out proceed while optional push cleanup is pending. |
| Console views | Q151, Q153, Q158, Q160, Q173 | Respect the system theme, give role-appropriate setup guidance, name detail headings, reveal the selected calendar day, and show healthy work when a separate source is unavailable. |
| Telegram Mini App | Q155, Q172 | Persist one notification per scan completion and attribute checklist changes to the verified member. |
| Public Request | Q162, Q164, Q165 | Recover a stale delete inline, provide app install metadata, and describe equipment requests and staff allocation accurately. |
| Public Broadcast | Q157, Q159, Q161 | Recover a temporarily missing broadcast, give accurate playback instructions, and render a branded fallback for malformed paths. |
| Provider synchronization | Q168, Q169, Q175 | Bound playlist-membership work, report detail failures accurately, and validate nonexistent local times before saving. |
| Quote creation and fixtures | Q163, Q167 | Reuse creation receipts on retry and make disposable test fixtures reusable. |
| Storage authorization | Q171 | Check current workspace and purpose permissions through staging and finalization, and retain owner cancellation. |
| Documentation | Q166, Q176 | Document the current tracking locks, delivery schedule, and the purposes of Overview and Work. |

The frozen review copies were sanitized after assessment to remove the plaintext credential from their notes. [Booking status evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n3nm6gya/one/output/larch/db-probe-result.log), [sign-out evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n3nm6gya/two/output/quality/granite-push-signout-result.log), [version and attribution evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n3nm6gya/three/output/quality/check-version-and-attribution.log), [Work browser evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n3nm6gya/three/output/quality/check-work-failure.log)

## Follow-up repair verification

The R5 follow-up PostgreSQL suite passed 2,171 tests across 346 files, with 21 skips. The separate authentication run passed 13 tests, legacy import passed two, and the old notification destination rehearsal passed six. The current SQL contract replayed twice, all seven migration rehearsals passed, and all production builds, workspace lint, and the production dependency audit passed. [Database](/tmp/moc-fix-verify.6sfoso/r5-integrated-final-database.log), [SQL replay](/tmp/moc-fix-verify.6sfoso/r5-migrations-final-replay.log), [build](/tmp/moc-fix-verify.6sfoso/r5-integrated-build.log), [final Console build](/tmp/moc-fix-verify.6sfoso/r5-integrated-final-console-build.log), [lint](/tmp/moc-fix-verify.6sfoso/r5-integrated-final-lint.log), [dependency audit](/tmp/moc-fix-verify.6sfoso/r5-integrated-audit.log)

Whole-view Request, Equipment, and Booking checks passed in Chromium at 1440px, 390px, and 320px in both OS themes. They cover heading names, aligned property values, control sizes, native date and time contrast, and layout containment. Work, Scheduled Messages, Request tracking, Telegram, and Broadcast also have focused production evidence. [Whole views](/tmp/moc-fix-verify.6sfoso/final-case-whole-view-system-theme.log), [Console views](/tmp/moc-fix-verify.6sfoso/console-view-repair-receipt.json), [Request tracking](/tmp/moc-fix-verify.6sfoso/request-public-late), [Telegram](/tmp/moc-fix-verify.6sfoso/telegram-scan-browser.log), [Broadcast](/tmp/moc-broadcast-public.ZkKcIM/browser-final.log)

The repairs have separate verification for booking lifecycle, lost-response creates, provider reconciliation, upload revocation, and Console authentication. Provider effects used fixtures. Browser installation eligibility was verified in Chromium. Native installation, physical scanning devices, and hosted services were outside the local runs. [Booking lifecycle](/tmp/moc-booking-pg.UGWivX/final-source.log), [quote retries](/tmp/moc-fix-verify.6sfoso/quote-consumer-browser-rerun.log), [providers](/tmp/moc-provider-late-check/receipt.md), [storage](/tmp/moc-upload-permissions.vtH27Q/tests.log), [authentication](/tmp/moc-fix-verify.6sfoso/session-pg.log)

- **Q177:** The browser runner now fails when Playwright reports an assertion error in its response and exits successfully. A negative control confirmed the gate stops before marking the case passed. [Gate control](/tmp/moc-fix-verify.6sfoso/r5-browser-gate-negative.log)
- **Q178:** Fixture cleanup had disabled the last-manager trigger across the shared database. The trigger now allows the foreign-key cascade after its workspace is deleted and continues protecting surviving workspaces. Fixtures clean up their own workspaces with the protection active. The final parallel suite passed.
- **Q199:** The phone profile assertion now reads the account trigger before opening the modal menu, while the trigger is exposed in the accessibility tree. All 18 maintained Console browser cases passed across the strict reruns. The Request, Broadcast, and shared-control gates also passed. [Console final cases](/tmp/moc-fix-verify.6sfoso/r5-integrated-final-console-auth-onward.log)

## Completed R6 independent review

Orbit, Fjord, and Maple Leaf reviewed separate copies of source digest `c04390add649d21ee53d46b1044d0f1cd5a97c5ad8c84e96f38e518e7ac466cd` without earlier findings, scores, or the acceptance target. The panel weights code and design equally.

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Orbit | 7.8 | 8.0 | 7.90 | Changes required |
| Fjord | 7.8 | 7.7 | 7.75 | Changes required |
| Maple Leaf | 7.4 | 7.6 | 7.50 | Changes required |
| Panel | 7.67 | 7.77 | 7.72 | Changes required |

The exact panel mean is 7.716666666666667. Production probes surfaced authorization, data integrity, and recovery defects after the maintained tests passed. Reviewers used PostgreSQL 18 and Chromium, and confirmed the initially timed-out database tests in focused reruns. [Orbit evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.96vbwgqp/one/output/quality), [Fjord evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.96vbwgqp/two/output/quality), [Maple Leaf evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-maple.Ri3AMs)

| Area | Findings | Verified failure |
| --- | --- | --- |
| Request and Equipment date/time | Q180, Q187 | Unchanged dates shift or lose precision on unrelated public edits. Spring-forward gaps are silently accepted on public and staff forms. |
| Venue reservation and recovery | Q182, Q185, Q186, Q191, Q201 | Review omits unavailable choices and recovery. Slot identity disagrees across APIs. Repeated-hour writes can reserve a different instant. Availability conflicts unnecessarily block the editor. |
| Public draft identity | Q181, Q197, Q198 | Completed drafts reappear, editing a lookup input loses an open edit, and two tabs can create from the same saved draft twice. |
| Console access and deletion | Q192, Q193 | Permission changes leave stale read/edit access in the interface. An older confirmation can delete a newer record. |
| Broadcast availability | Q188, Q190, Q202 | The tiny shared lookup quota denies normal audiences. Queue uploads can exceed the save contract. Revisions can arrive during a refresh without reaching the player. |
| Control focus and responsive views | Q184, Q189, Q195, Q196 | Category and destination validation fail to move focus to the affected control. Week view loses its labels horizontally. The Zoom guide overflows at 320px. |
| SDK, setup and release | Q179, Q183, Q194, Q200 | Auth routes and Broadcast origins are misdocumented, the public SDK permits a missing required deadline, and the cutover command fails under plain Node. |

### R6 repair verification

The final local serial run passed 2,211 tests across 349 files, with 21 skips, plus 13 authentication tests in the separate database. The initial concurrent run crossed source changes and recorded test timeouts. The exact final run used a 45-second limit for tests and hooks under local contention. The Request, Console, Broadcast, API and shared package builds passed, with a focused rebuild for the corrected Request type check. Neon type checking, workspace lint, and the production dependency audit also passed. [Database](/tmp/moc-fix-verify.6sfoso/r6-integrated-final-database.log), [workspace build](/tmp/moc-fix-verify.6sfoso/r6-integrated-build.log), [final Request build](/tmp/moc-fix-verify.6sfoso/r6-integrated-request-build.log), [Neon](/tmp/moc-fix-verify.6sfoso/r6-integrated-neon-build.log), [lint](/tmp/moc-fix-verify.6sfoso/r6-integrated-lint.log), [dependency audit](/tmp/moc-fix-verify.6sfoso/r6-integrated-final-audit.log)

All six maintained Request browser cases, Broadcast, shared controls, and 18 whole-view checks passed in production Chromium. The whole-view checks covered Request, Equipment, and Booking at 1440px, 390px, and 320px in both actual OS themes. Focused Console cases verified time fields, role changes, stale deletes, and scheduled destination recovery. The combined Console gate exposed Q217 in ordinary workspace switching. [Request](/tmp/moc-fix-verify.6sfoso/r6-integrated-final-request.log), [Broadcast](/tmp/moc-fix-verify.6sfoso/r6-integrated-broadcast.log), [shared controls](/tmp/moc-fix-verify.6sfoso/r6-integrated-property.log), [whole views](/tmp/moc-fix-verify.6sfoso/final-case-r6-whole-view-system-theme.log), [Checklist regression](/tmp/moc-fix-verify.6sfoso/r6-integrated-final-console-workspace.log)

The local browser, HTTP API and PostgreSQL stored one request and one receipt per cross-tab draft. Both branches of the New York clock-change workflow passed in the integrated builds. PostgreSQL preserved the original microseconds for unchanged dates and recorded only the title edits. Existing entity versions now bind six staff deletion variants. The Broadcast implementation served 60 fresh same-network snapshots and 12 concurrent SSE streams in the local fixture. The 600-per-minute network budget is an implementation limit. [Draft receipts](/tmp/moc-fix-verify.6sfoso/r6-public-drafts-pg.log), [date persistence](/tmp/moc-fix-verify.6sfoso/civil-time-postgres.log), [delete contract](/tmp/moc-fix-verify.6sfoso/observed-delete-pg18-final.log), [Broadcast HTTP](/tmp/moc-broadcast-delivery.auaZVW/http-proof.log)

The ordered SQL contract includes the Broadcast delivery and Venue slot integrity upgrades. It replayed twice on a disposable database. All seven historical migration rehearsals passed across the original and serial retries. Legacy import passed two tests and notification destination history passed six. The documented Node cutover entry point also reported the correct readiness result for both a complete local schema and absent configuration. [SQL replay](/tmp/moc-fix-verify.6sfoso/r6-provisional-migrations.log), [import parity](/tmp/moc-fix-verify.6sfoso/r6-retry-import.log), [notification history](/tmp/moc-fix-verify.6sfoso/r6-integrated-final-destination.log), [cutover](/tmp/moc-fix-verify.6sfoso/r6-cutover-native.log)

## Completed R7 independent review

Nimbus, Sable, and Elmwood rated identical isolated copies of source digest `d5cf26434ea204fc14260f43ce4a9c6ce44f1946bb0dc5280362d3f0c3d2cafd`. The copies excluded earlier reports, scores, and the target. Each reviewer weighted code and design equally.

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Nimbus | 7.5 | 7.8 | 7.65 | Changes required |
| Sable | 7.8 | 8.0 | 7.90 | Changes required |
| Elmwood | 8.2 | 7.6 | 7.90 | Changes required |
| Panel | 7.83 | 7.80 | 7.82 | Changes required |

The exact overall mean is 7.816666666666667. The reviewers used compiled Chromium, disposable PostgreSQL, and synthetic provider effects. They independently confirmed the same dirty-editor navigation and video fullscreen failures. The review found further integrity and recovery issues during normal operations. Local CPU and memory contention caused some full-suite timeouts. The separate serial project run and focused reviewer reruns establish the passing cases recorded in their evidence. [Nimbus evidence](/tmp/moc-nimbus.Xay34t), [Elmwood screenshots](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.ebwp0trm/four/output/playwright), [Sable screenshots](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.ebwp0trm/two/output/playwright)

| Area | Findings | Demonstrated failure |
| --- | --- | --- |
| Public forms and tracking | Q203, Q204, Q205, Q208, Q216 | Public equipment intent and staff allocation disagree across layers. Historical bookings may reject unrelated edits. Dirty tracking editors lose changes by some navigation routes. Existing receipts can be blocked by current category or date checks. Confirmation lacks arrival focus. |
| Venue validation | Q215, Q206 candidate | A long valid recurrence repeats timezone and calendar-grid work. Review of exact versions for ordinary staff decisions is underway. |
| Console session and relationships | Q209, Q210, Q212, Q214 | A temporary auth outage appears as sign-in failure. An expired session waits until focus to refresh. Older edits silently replace newer Request links. Category management applies different permissions in forms and persistence. |
| Video playback | Q207, Q211, Q213 | Fullscreen retains the small normal video and queue layout. Recorded speech has no supported caption track. The seek control has low contrast and the fullscreen control clips its focus ring. |
| Console navigation and verification | Q217, Q218, Q219 | A permission repair regressed ordinary workspace draft retention. A broken URL silently redirects. A browser fixture could race an expiring toast. |

### R7 focused repair verification

The workspace regression fix preserves checklist drafts and reload warnings when a user changes between authorized workspaces. Confirmed loss of read access still clears the affected workspace, and a late denial from a previous workspace leaves the active workspace mounted. All 21 focused tests passed. The production workspace-authority, auth-admission, and checklist browser suites also passed. [Workspace authority](/tmp/moc-fix-verify.6sfoso/r6-authority-switch-console-workspace-authority.log), [auth admission](/tmp/moc-fix-verify.6sfoso/r6-authority-switch-console-auth-admission.log), [checklists](/tmp/moc-fix-verify.6sfoso/r6-authority-switch-console-checklists.log)

Request category mutations now match the Console’s manager permission. Thirty-two focused tests passed. Each of four API and row-level permission cases passed on both fresh and upgraded PostgreSQL 18 databases. The cases cover a custom manager without ordinary write permissions, an ordinary editor, and read-only category use. The migration also replayed successfully. [Fresh database](/tmp/moc-category-auth.UOgrUi/fresh-tests.log), [upgraded database](/tmp/moc-category-auth.UOgrUi/upgrade-tests.log), [migration replay](/tmp/moc-category-auth.UOgrUi/policy-replay.log)

The standard public Venue submission path saved 52 occurrences and 208 slots in a local PostgreSQL session with a 15-second statement limit. It resolved the time zone once and generated a slot grid once per booked civil day. Staff decisions also use the revision they reviewed, with refresh and another confirmation if details changed. All 55 focused tests passed. [Timing and call counts](/tmp/moc-venue-validation.E9pRg6/timings-receipt.log), [focused tests](/tmp/moc-venue-validation.E9pRg6/focused-final.log)

A whole-view review found three more shared issues. At 320px, a long linked Request overlapped adjacent Booking content. On desktop, standard property controls and their menus stretched to about 829px even where Request Type was 192px. Request, Booking, and Equipment also used visual labels for sections that need headings, and Request collapsed authored event line breaks. The shared row sizing, heading, and wrapping changes passed all 18 whole-view production checks at 1440px, 390px, and 320px in both system themes. [Phone before](/Users/Craig/Developer/Projects/moc-console/output/playwright/r6-whole-view-system-theme/booking-dark-320-middle.png), [phone after](/Users/Craig/Developer/Projects/moc-console/output/playwright/r7-whole-view-system-theme/booking-dark-320-middle.png), [desktop Request](/Users/Craig/Developer/Projects/moc-console/output/playwright/r7-whole-view-system-theme/request-light-1440-top.png), [browser matrix](/tmp/moc-fix-verify.6sfoso/r7-integrated-console-whole-view.log)

Broadcast production checks exercised video fullscreen at 1440×900, 390×844, and 844×390, including playback, seek, playlist, and exit focus. Local browser and API checks with PostgreSQL verified authoring, cue playback, replacement and removal of optional WebVTT tracks. Caption authoring also exposed duplicate Audio and Video names in the accessibility tree. The corrected shared Radio gives each option its own visible name, with keyboard selection verified at three widths. [Fullscreen verification](/tmp/moc-fix-verify.6sfoso/r7-video-layout-production.log), [caption authoring](/tmp/moc-broadcast-captions.JnIw8y/console-browser-current.log), [radio verification](/tmp/moc-fix-verify.6sfoso/r7-final-radio-names.log)

All workspace builds, final lint, and seven historical migration rehearsals passed. The fresh PostgreSQL suite recorded 2,243 passing tests, 21 skipped tests, and one failure in a mocked SQL whitespace assertion. After that fixture was corrected, all 15 storage handler tests and the separate caption lifecycle test passed. A separate auth run passed 13 tests. The production Console auth-admission case surfaced a profile freshness regression on window focus, which is queued with the new panel’s findings. [Workspace build](/tmp/moc-fix-verify.6sfoso/r7-integrated-build.log), [final Console build](/tmp/moc-fix-verify.6sfoso/r7-final-console-exact.log), [lint](/tmp/moc-fix-verify.6sfoso/r7-final-integrated-lint.log), [database suite](/tmp/moc-fix-verify.6sfoso/r7-exact-db/tests.log), [profile comparison](/tmp/moc-session-focus.avgG5d/exact.log)

## Completed R8 independent review

Cedar, Linwood, and Harbor reviewed isolated copies of the same source digest `18c4a5cadbc272f7c8d091f1a5363e1e3aacd3d2cb4cb8dc676ddfce9f6456f7` without earlier reports or ratings. They weighted code and design equally. Each required changes.

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Cedar | 8.2 | 7.2 | 7.70 | Changes required |
| Linwood | 8.0 | 7.0 | 7.50 | Changes required |
| Harbor | 7.0 | 6.5 | 6.75 | Changes required |
| Panel | 7.73 | 6.90 | 7.32 | Changes required |

The overall mean is 7.316666666666667. The reviewers exercised production Chromium with synthetic records and separately verified normal workflows in local PostgreSQL. The larger width range exposed hidden actions in five Console detail surfaces. Two reviewers independently reproduced the caption recovery fault, and the profile refresh issue also reproduced in a separate comparison of the current and earlier Console builds. [Split layout evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.hg4mxur9/one/output/playwright/cedar-sweep-992-equipment.png), [caption recovery](/tmp/moc-harbor.1r3O1eFH/broadcast/output/playwright/broadcast-caption-failure-phone.png), [profile comparison](/tmp/moc-session-focus.avgG5d/exact.log)

| Area | Findings | Demonstrated failure |
| --- | --- | --- |
| Concurrent edits | Q224 | Console Request and public tracking accept a second save after loading a newer version without showing the conflicting saved field, so a teammate’s value can be overwritten without an informed choice. |
| Shared layout | Q225, Q227 | Expanded navigation leaves too little space for two fixed minimum pane widths. Controls are clipped in Equipment, Checklists, Broadcast, Streams, and Messages. Long equipment names also push header text out of view on a wide desktop. |
| Keyboard flow and mobile navigation | Q226, Q228, Q233 | An ordinary tracking miss and a Work source retry leave keyboard focus on the document. Phone navigation closes the drawer and routes to a default before the visitor can choose another destination. |
| Broadcast recovery | Q229, Q231 | Switching media type after a failed upload leaves the previous attempt incompatible with the new kind. A failed caption track still appears enabled and never retries when toggled. |
| Session lifecycle | Q230, Q234 | Ordinary focus checks the existing session without refreshing profile details. A lost reply after a committed sign-out shows an incorrect signed-in message until the next check. |
| Collection feedback and filtering | Q232, Q235 | An initial failure can expose duplicate Retry actions. A filter that excludes existing records can look like an unused workspace. An active booking status appears selected in Calendar while Calendar displays excluded records. |

### R8 repair verification

The shared split panel now uses the available content width. The 992px production replay kept actions reachable in all five affected views and retained the split layout in all three wider Work views. Equipment also passed expanded and collapsed navigation checks from 768px to 1440px, plus a 390px drawer check for an existing draft. Long Equipment and Broadcast headings and Venue titles fit. [Eight-route replay](/tmp/moc-split-routes-prod.log), [Venue replay](/tmp/moc-split-venue-prod.log), [Equipment Save](/Users/Craig/Developer/Projects/moc-console/output/playwright/shared-equipment-detail-992.png)

Console Request, Equipment and Booking editors and the three public Tracking forms now compare conflicting fields before another save. The checks covered two conflicting fields, focus after each choice, another change at a later exact revision, and automatic preservation of disjoint edits. Inline Broadcast Title and Description also show both values. An independent Broadcast creation check established that a lost request could otherwise publish audio while the form showed video. The original draft now remains visible while the user decides whether to retry that save. [Console conflict](/tmp/moc-edit-conflicts-browser), [public conflicts](/tmp/moc-edit-conflicts-request-browser.log), [interrupted creation reproduction](/tmp/moc-broadcast-unsent-baseline.log:14)

An actual signed-in profile edit in one tab appeared in the other when it regained focus. An actual database-backed sign-out followed by a lost HTTP response was reconciled without waiting for focus. The final assembled Console passed maintained sign-out, auth-admission, and Work recovery cases. The mobile navigation checks covered touch, keyboard, three role levels, and desktop preview behavior. [Live session proof](/tmp/moc-session-check.WYfdwW/r8/exact-live.log), [Console auth](/tmp/moc-fix-verify.6sfoso/r8-final-console-access.log), [Work recovery](/tmp/moc-fix-verify.6sfoso/r8-final-console-work.log), [phone navigation](/Users/Craig/Developer/Projects/moc-console/output/playwright/console-navigation-production-390.png)

Both Broadcast checks passed on the final viewer build. The caption test recovered an actual timed cue after a synthetic 503 without reloading or restarting the video. The compiled Request view check kept Search at 70.9px during a held lookup and announced two separate misses. All 11 final Console collection scenarios passed, including one applicable Retry on initial and cached failures, filtered empty states, status in Calendar, and per-occurrence Venue filtering. [Broadcast](/tmp/moc-fix-verify.6sfoso/r8-final-broadcast-browser.log), [Request views](/tmp/moc-feedback-request-production.log), [final collection checks](/Users/Craig/Developer/Projects/moc-console/output/quality/collection-final-production-browser.log:15)

All 22 maintained Console browser cases, all seven Request cases, both Broadcast cases, the shared property matrix, and 18 whole-view Console checks passed across their final compiled runs. Workspace lint and builds passed. The configured local test run recorded 2,261 passing tests, 21 skips, and one failure because a test React mock lacked `useId`. All four tests in the corrected fixture passed on rerun. The separate auth suite passed all 13 tests. [Console forms](/tmp/moc-fix-verify.6sfoso/r8-final-console-forms.log), [Console Broadcast editor](/tmp/moc-r8-broadcast-maintained-retry.log:14), [whole views](/tmp/moc-fix-verify.6sfoso/r8-final-console-whole-view.log), [test run](/tmp/moc-fix-verify.6sfoso/r8-exact-db/tests.log), [fixture rerun](/tmp/moc-fix-verify.6sfoso/r8-time-fixture-rerun.log), [auth tests](/tmp/moc-fix-verify.6sfoso/r8-integrated-auth.log)

## Completed R9 independent review

Fir, Coast, and Mesa assessed copies of the same source digest `749e596781633ad53c8ddac7c182b3436cc5f0346e8d6f60dd6e9b50a6ff1a85`. Earlier findings, scores, and the target were withheld. Each reviewer weighted code and design equally and required changes.

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Fir | 8.0 | 7.4 | 7.70 | Changes required |
| Coast | 7.3 | 7.6 | 7.45 | Changes required |
| Mesa | 7.8 | 7.4 | 7.60 | Changes required |
| Panel | 7.70 | 7.47 | 7.58 | Changes required |

The exact overall mean is 7.583333333333333. The reviewers verified code and ordinary workflows on compiled Chromium, local PostgreSQL, and synthetic media and provider responses. Fir confirmed responsive Equipment filter controls from 320px to 1440px. Mesa confirmed the Work day preview restores focus after its exit transition and that Chromium allows manual receipt code selection when clipboard access is denied. These passed controls help bound the remaining issues. [Delivery proof](/tmp/moc-coast.zubfZG/notification/evidence.log), [Work navigation](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n9f4mw33/one/output/playwright/fir-work-820.png), [calendar evidence](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.n9f4mw33/three/output/quality/mesa-console-extra.log)

| Area | Findings | Demonstrated failure |
| --- | --- | --- |
| Notification destinations | Q237 | A dispatcher can claim YouTube and Zoom creation events before the user-selected destination is recorded. A lost YouTube write response also recovers the stream without the destination. Synthetic deliveries went to the default group. |
| Request keyboard navigation | Q238, Q239, Q241 | A late tracking result interrupts typing for a different code. Successful deletion and four Home route transitions drop focus. Destination routes keep the generic page title. |
| Public draft recovery | Q242 | After recovering an earlier receipt, revised details remain tied to the consumed submission ID. Home and Continue can repeatedly return the earlier receipt. |
| Work collections and calendar | Q240, Q243, Q245 | Work offers individual records but omits normal navigation to three collections and archived requests. Enabled past event text measured 2.05:1 in light mode and 2.46:1 in dark mode across three views. The older architecture notes also describe outdated navigation. |
| Broadcast continuity | Q244 | A failing item after natural advancement stops unattended playback even when the following track is ready. Manual playback recovery passed. |

## R9 repair verification

| Area | Verified result |
| --- | --- |
| Notification destinations | Creation receipts preserve the selected routes, and the local record and outbox event commit together. Focused local PostgreSQL and provider checks passed, as did a fresh bootstrap, two contract replays, and all seven maintained migration rehearsals. Receipts created before the repair have no record of the selected route. Sync defers adoption once a pending receipt contains the matching provider record ID. [Provider checks](/tmp/moc-provider-creation.Ly1kwn/canonical-tests.log), [membership rehearsal](/tmp/moc-fix-verify.6sfoso/r9-rehearsal-membership-integrity.log) |
| Request keyboard navigation | Compiled Chromium passed at 320px, 390px, and 1440px. All four Home links update the title and focus the destination. Tracking preserves pending input, successful deletion returns focus to it, and cancel restores focus to the opener. [Browser results](/tmp/moc-r9-request-keyboard/compiled-views-integrated.log) |
| Public draft recovery | Phone and desktop fixture runs passed for Request, Equipment, and Venue. The revised draft can open the confirmed record or start another draft with a new submission ID. Starting another waits for explicit submission. [Browser results](/tmp/moc-coast.zubfZG/q242-recovery.log) |
| Work collections and calendar | Compiled checks passed at 320px, 390px, 820px, and 1440px. Work opens all three collections, and keyboard focus moves into the destination. The new path also revealed that Requests List omitted fetched archived results. The Archived filter now displays them. Enabled past calendar entries reached 4.75:1 contrast in light mode and 5.15:1 in dark mode on the standard test event. [Work browser results](/tmp/moc-fix-verify.6sfoso/r9-work-collections-browser.log), [calendar results](/Users/Craig/Developer/Projects/moc-console/output/quality/q240-work-calendar-production.log) |
| Broadcast continuity | Compiled phone and desktop checks played the next available item after a failed track. The player bounded the search when every item failed and honored manual playback controls. A captioned video also continued in native fullscreen. [Playback results](/tmp/moc-r9-broadcast.UX64kd/broadcast-quality.log), [caption results](/tmp/moc-r9-broadcast.UX64kd/broadcast-captions.log) |

The compiled fixtures passed all 22 Console checks, seven Request checks, both Broadcast checks, the shared property controls, and 18 whole-view layout cases in light and dark mode. Builds, lint, and the whitespace check passed. Disposable PostgreSQL passed 2,270 tests with 21 skipped. The separate auth run passed all 13 tests. [Whole-view results](/tmp/moc-fix-verify.6sfoso/r9-final-whole-view-browser.log), [Request results](/tmp/moc-fix-verify.6sfoso/r9-final-request-exact-browser.log), [PostgreSQL and auth results](/tmp/moc-fix-verify.6sfoso/r9-integrated-database.log)

## R10 independent review and follow-up discovery

| Reviewer | Code quality | Product and interface design | Overall | Verdict |
| --- | --- | --- | --- | --- |
| Fern | 8.2 | 7.8 | 8.00 | Changes required |
| Dune | 8.2 | 8.1 | 8.15 | Changes required |
| Lark | 8.1 | 7.9 | 8.00 | Changes required |
| Panel | 8.17 | 7.93 | 8.05 | Changes required |

The reviewers received independent copies of the same frozen source and compiled apps with prior findings and grades omitted. Dune confirmed a public request reached PostgreSQL and appeared in Console with attributed activity, a lost cross-tab reply recovered the same receipt and single record, and an explicit stale-save retry retained both staff edits. Fern examined Console layouts in both themes at 390px, 900px, and 1440px. Lark verified ordinary playback, captions recovery, and keyboard transport controls. Two additional reviewers tested Scheduled Messages, Telegram Mini App, and Console media management without contributing grades. [Live API and PostgreSQL proof](/tmp/moc-dune.yqhITY/postgres-evidence.log), [Console layout matrix](/tmp/moc-fern.XIuG7m/console-matrix.png), [Scheduled Messages evidence](/tmp/moc-oriole.AVR4el/scheduled.log)

| Area | Findings | Demonstrated failure |
| --- | --- | --- |
| Console collection links | Q249, Q251 | Phone detail and Back navigation leave focus on the document body and discard Equipment and Request filters. A cold Equipment link also depends on the full inventory read even when its specific record is available. |
| Settings and workspace switching | Q247, Q250, Q047 extension | Leaving Settings drops an unsaved workspace name. A guarded workspace switch announces success before approval. Focusing an untouched archive field and tabbing away can overwrite another administrator's newer setting. |
| Request feedback and permissions | Q238 extension, Q253, Q254 | An outdated failed lookup can announce that the current tracking code has no match. Receipt Copy gives no announced success and the clipboard fallback says Shared. A custom role cannot remove assignees but sees an enabled control. |
| Broadcast and shared focus | Q248, Q252 | A touch on Next exits native fullscreen at 480×320. Successful player retry and failed Console dialog Save can leave keyboard focus on the document body. |
| Auth outage responses | Q209 extension | A temporary session-service outage becomes 400, 401, or 500 on several direct routes. The primary platform endpoint correctly returns 503. |
| Scheduled Messages and Mini App | Q255, Q256, Q257, Q260 | Valid primary RSVP is rejected because message ID types differ. An ambiguous resend closes a confirmed original and strands its follow-up. Manual Send now can post a newer revision than staff confirmed. A late checkout response can replace a newer return status on screen. |
| Media recovery and activity | Q167 extension, Q258, Q259, Q261, Q262 | Quote retry loses revised text and banner. The UI accepts FLAC that storage rejects. A playlist retry keeps a file dismissed in the modal without showing the saved queue. A title-only broadcast save creates false media activity. A damaged JPEG stalls the avatar cropper without feedback. |

## R10 repair verification

| Area | Verified result |
| --- | --- |
| Collection navigation | The compiled Console retained filters and restored usable focus across Equipment, Requests, Equipment bookings, and Venue bookings at 390px and 1440px. Direct Equipment links and Retry used a keyed read even when the inventory list was unavailable. [Collection browser results](/tmp/moc-q249-final.fC8L5e/console-collection-states.log), [Equipment browser results](/Users/Craig/Developer/Projects/moc-console/output/quality/q251-console-equipment-detail.log) |
| Workspace settings and permission controls | A dirty workspace name survives Cancel, failed Save, and pending navigation. The workspace toast follows the committed switch. Untouched archive fields and reselected date and time values no longer issue writes. The assignee picker passed five role configurations, and the new creator notification case passed with one delivery across retries. [Settings browser results](/tmp/moc-settings-navigation.H9zLbT/settings-only-rerun.log), [Autosave browser results](/tmp/moc-settings-blur.pQI60A/browser-shared.log), [Creator notification results](/tmp/moc-assignees.QtLGk0/q263-tests.log) |
| Request and recovery focus | Stale success, miss, and error responses no longer announce results for another code. The receipt reports actual clipboard and share outcomes with an inline error. The shared Console dialog retains keyboard focus while Save is pending and after failure. The Telegram Mini App prevents a delayed scan from replacing a later return on screen. [Request browser results](/tmp/moc-request-feedback.HihhDr/canonical-request-quality.log), [Dialog browser results](/Users/Craig/Developer/Projects/moc-console/output/quality/q252-equipment-focus-compiled.log), [Mini App browser results](/tmp/moc-q256.rE5Dsd/fixed-browser.log) |
| Scheduled Messages and auth | Fresh and upgraded PostgreSQL accepted matching RSVP IDs, preserved the confirmed original after an ambiguous resend, and fenced a stale Send now confirmation before a provider call. The auth replay distinguished dependency 503s from expired-session 401s across 19 direct API routes. Both new SQL migrations passed a combined fresh build and two contract replays. [Scheduled results](/tmp/moc-scheduled-integrity.OpGeud/fresh-proof.log), [Auth response results](/tmp/moc-fix-verify.6sfoso/r10-auth-availability-repaired.log) |
| Media management and player | Compiled checks verified deliberate quote edits after a lost reply, playlist retry with permission loss and restoration, and replacement of a damaged avatar. PostgreSQL showed one title activity entry for a title-only Broadcast update. Real local FLAC and WAV uploads retained their measured duration. At 480×320 and 568×320 fullscreen touch controls remained separate and captions were visible with the playlist open. [Quote browser results](/tmp/moc-q167.Vvmc1d/result.json), [Playlist recovery](/tmp/moc-q259/recovery-browser-final.log), [Playlist activity](/tmp/moc-q261.1SuJP0/after.log), [Upload duration](/tmp/moc-q258.CyppTQ/duration-persisted.log), [Fullscreen browser results](/tmp/moc-broadcast-q248.qDpNKv/broadcast-final-compact.log) |

## Verification before R5

| Workstream | Result and evidence |
| --- | --- |
| Workspace build and lint | The workspace build and the subsequent Console production build passed. Node loaded all three shared utility entry points directly. [Workspace build](/tmp/moc-fix-verify.6sfoso/current-repair-build.log), [Console build](/tmp/moc-fix-verify.6sfoso/repair-focus-build.log), [lint](/tmp/moc-fix-verify.6sfoso/final-repair-lint.log), [Node imports](/tmp/moc-fix-verify.6sfoso/plain-node-utilities.log) |
| Local database | The repaired batch passed 2,130 tests in the standard PostgreSQL suite. Separate fixtures passed 13 auth tests, two legacy import tests, and six legacy notification review tests. [Database suite](/tmp/moc-fix-verify.6sfoso/final-repair-db.log), [legacy import](/tmp/moc-fix-verify.6sfoso/final-repair-import.log), [notification review](/tmp/moc-fix-verify.6sfoso/destination-rehearsal.log) |
| Migration rehearsals | All seven maintained PostgreSQL rehearsals passed, including the previously failing historical paths. [Item discussion](/tmp/moc-fix-verify.6sfoso/final-rehearsal-item-discussion.log), [notification attribution](/tmp/moc-fix-verify.6sfoso/final-rehearsal-notification-attribution.log), [scheduled messages](/tmp/moc-fix-verify.6sfoso/final-rehearsal-scheduled-v2.log) |
| Maintained production browser checks | All 17 Console checks, four Request checks, Broadcast playback, and the shared property-control matrix passed. [Console](/tmp/moc-fix-verify.6sfoso/final-repair-console-browser.log), [Request](/tmp/moc-fix-verify.6sfoso/final-repair-request-browser.log), [Broadcast](/tmp/moc-fix-verify.6sfoso/final-repair-broadcast-browser.log), [property controls](/tmp/moc-fix-verify.6sfoso/final-repair-property-controls-browser.log) |
| Broadcast persistence and media | Exact versions reject stale updates. Creation retries retain the attempt and upload identity. Collaborative deletion queues reference-checked cleanup. [49 focused tests](/tmp/moc-broadcast-repair/focused-all.log) |
| Checklists and Mini App | Failed drafts survive workspace switching. An older acknowledgement preserves newer server data. Mini App saves isolate failures to the affected item. [Repair receipt](/tmp/checklist-repair-receipt.json), [Console browser](/tmp/moc-fix-verify.6sfoso/final-case-console-checklists.log), [Request browser](/tmp/moc-fix-verify.6sfoso/final-repair-request-browser.log) |
| OAuth | The repair pins consent to its originating workspace and authenticated session and orders disconnect, revocation and connection replacement. [Integration receipt](/Users/Craig/Developer/Projects/moc-console/output/quality/oauth-lifecycle-receipt.json), [production browser](/tmp/moc-fix-verify.6sfoso/final-case-console-oauth-lifecycle.log) |
| YouTube and Zoom | Provider metadata, recurrence, creation identity and uncertain outcomes have focused API, PostgreSQL and provider-fixture coverage. [YouTube receipt](/tmp/moc-fix-verify.6sfoso/youtube-contract-repair-receipt.md), [Zoom receipt](/tmp/moc-fix-verify.6sfoso/zoom-repair-receipt.json) |
| Form and inline-editor recovery | The scoped failures retain their drafts and provide reachable retry in production browser checks. [Form owner receipt](/Users/Craig/Developer/Projects/moc-console/output/playwright/non-broadcast-form-source.receipt.json), [inline editor tests](/tmp/moc-fix-verify.6sfoso/repair-focus-tests.log) |
| Cache publication and selection | Stale data and outdated mutation responses use shared authority checks. Production Settings and Checklists exercise ordinary workspace switching with the subscribed lifecycle state. [Cache receipt](/tmp/moc-cache-repair.20261119/receipt.md), [Telegram production browser](/tmp/moc-fix-verify.6sfoso/final-case-console-telegram-review.log) |

The production build reviewed in R5 passed 18 whole-view layout checks across Request, Equipment, and Booking at 1440px, 390px, and 320px in both themes. The checks covered alignment, content containment, control sizes, and native date and time colors. They applied the dark theme explicitly. Separate R5 probes identified the missing automatic Console system theme. Broadcast and shared surface checks also passed at those widths. The browser checks use Chromium and isolated API fixtures. [Whole views](/tmp/moc-fix-verify.6sfoso/final-case-whole-view-repaired.log), [Broadcast recovery](/tmp/moc-fix-verify.6sfoso/final-case-console-broadcast-recovery.log), [shared surfaces](/tmp/moc-fix-verify.6sfoso/final-case-console-shared-surfaces.log)

Production Settings and Checklists exposed a workspace switch stall when compiled hooks captured mutable cache state on first render. The hooks now subscribe to the current lifecycle state. Production Broadcast checks found the phone drawer could also reclaim focus when an inline editor swapped its input and trigger. Focus now moves during the layout commit, while ordinary Tab and pointer movement retain their destinations. [Settings](/tmp/moc-fix-verify.6sfoso/final-case-console-oauth-lifecycle.log), [Checklists](/tmp/moc-fix-verify.6sfoso/final-case-console-checklists.log), [Broadcast](/tmp/moc-fix-verify.6sfoso/final-case-console-broadcast-recovery.log)

### Migration manifest before R5

The shared contract introduced an ordered upgrade path for fresh bootstrap and historical rehearsals. This phase recorded fifteen forward files alongside the existing baseline prerequisites. Later phases added to the manifest. [Current contract](/Users/Craig/Developer/Projects/moc-console/neon/database/current-contract.sql)

1. [booking-equipment.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/booking-equipment.sql)
2. [equipment-versions.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/equipment-versions.sql)
3. [public-submission-receipts.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/public-submission-receipts.sql)
4. [workspace-manager-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/workspace-manager-integrity.sql)
5. [request-assignee-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/request-assignee-integrity.sql)
6. [public-submission-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/public-submission-integrity.sql)
7. [entity-creation-receipts.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/entity-creation-receipts.sql)
8. [scheduled-message-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/scheduled-message-integrity.sql)
9. [notification-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/notification-integrity.sql)
10. [zoom-meeting-recurrence.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/zoom-meeting-recurrence.sql)
11. [broadcast-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/broadcast-integrity.sql)
12. [notification-destination-integrity.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/notification-destination-integrity.sql)
13. [integration-oauth-lifecycle.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/integration-oauth-lifecycle.sql)

14. [youtube-metadata-recovery.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/youtube-metadata-recovery.sql)
15. [provider-create-attempts.sql](/Users/Craig/Developer/Projects/moc-console/neon/database/provider-create-attempts.sql)

The configured local suites and historical rehearsals use the upgraded contract. The destination migration preserves notifications whose original route identity was lost. Workspace managers can review the current destination on the Telegram page before resuming eligible work. Known sent and uncertain delivery outcomes receive separate handling. [Legacy-destination rehearsal](/tmp/moc-fix-verify.6sfoso/destination-rehearsal.log)

## Recorded R4 verification

These receipts supersede the earlier batch index for the checks they cover. The assignee, mobile Scan, contextual rich-text label, and native dark-input corrections retain their earlier local verification. Fresh review and follow-up probes established additional open gaps on unchanged source.

| Gate | Recorded result | Evidence |
| --- | --- | --- |
| Workspace production build | Passed. The subsequent Console-only responsive assignee refinement also built successfully. | [Workspace build](/tmp/moc-fix-verify.6sfoso/accepted-build.log), [final Console refinement build](/tmp/moc-fix-verify.6sfoso/assignee-console-build.log) |
| Workspace lint | Passed across the configured workspaces. | [Lint log](/tmp/moc-fix-verify.6sfoso/accepted-lint.log) |
| Fresh local UTF8 PostgreSQL suite | Main run passed 1,887 tests with 15 skipped, across 311 passing and four skipped files. The separately configured auth run passed 13 tests. | [Final database log](/tmp/moc-fix-verify.6sfoso/accepted-final-database.log) |
| Legacy import parity | Two tests passed after actual local import and content verification. The separately configured runs cover all 315 files and record 1,902 distinct passing tests. | [Import verification log](/tmp/moc-fix-verify.6sfoso/accepted-import-check.log) |
| Forward SQL migrations | All nine bootstrapped successfully and were replayed twice against local PostgreSQL. Fresh review also found three legacy-upgrade rehearsal commands with missing current dependencies, tracked as Q131. | [Migration replay log](/tmp/moc-fix-verify.6sfoso/verified-migration-replay.log) |
| Request production browsers | All three maintained quality, views, and protocol gates passed. | [Request browser log](/tmp/moc-fix-verify.6sfoso/accepted-request-browser.log) |
| Broadcast production browser | The maintained Broadcast gate passed. | [Broadcast browser log](/tmp/moc-fix-verify.6sfoso/accepted-broadcast-browser.log) |
| Shared property controls | The maintained property-control gate passed. | [Property-control browser log](/tmp/moc-fix-verify.6sfoso/accepted-property-controls-browser.log) |
| Console production browsers | All 13 maintained gates passed in the sequential run, including scheduled-message semantics. The recorded run completed in 507 seconds. | [Console browser log](/tmp/moc-fix-verify.6sfoso/accepted-console-browser.log) |
| Profile retry and drafts | Desktop and phone checks passed for inline save failure, normal pointer retry, retained drafts, and Save/Discard recovery. | [Profile receipt](/Users/Craig/Developer/Projects/moc-console/output/playwright/profile-drafts.receipt.json) |
| Final shared surfaces | Six light/dark and desktop/phone combinations passed, including assignee bounds, text alignment, minimum control sizes, and native-input color scheme. | [Shared-surface log](/tmp/moc-fix-verify.6sfoso/final-assignee-shared-surfaces.log), [assignee measurements](/tmp/moc-fix-verify.6sfoso/final-assignee-measurements.log) |
| Whole-view layout | Eighteen normal views, four dirty-header views, and four three-assignee views passed. Latest Request phone, dark Booking, and desktop Equipment captures were also visually inspected. | [Normal-view measurements](/tmp/moc-whole-view-cohesion-final.json), [dirty-header measurements](/tmp/moc-whole-view-dirty-header-final.json), [three-assignee measurements](/tmp/moc-whole-view-three-assignees-final.json) |
| Fresh independent review | Completed with CHANGES from all three reviewers. Combined acceptance is reopened. | Individual reports and exact aggregate are recorded below. |

Focused worker totals elsewhere describe overlapping slices. The main suite, separate auth suite, and import parity results are listed individually so their configured scope remains clear. External-provider and deployment limits remain part of acceptance.

## Completed R4 independent review

Flint, Birch, and Slate inspected identical isolated source snapshots with prior reports, this catalog, and review conversation excluded. The source remained unchanged during their review. Each reviewer weighted code quality and product/interface design equally. The panel weights the three reviewer means equally.

| Reviewer | Code quality | Product/interface design | Reviewer mean | Verdict and report |
| --- | --- | --- | --- | --- |
| Flint | 7.5 | 8.0 | 7.75 | CHANGES in [Flint's report](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/report.md) |
| Birch | 8.0 | 8.5 | 8.25 | CHANGES in [Birch's report](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/review.txt) |
| Slate | 7.5 | 8.0 | 7.75 | CHANGES in [Slate's report](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/audit-report.json) |
| Panel | 7.6667 | 8.1667 | 7.916666666666667 | Changes required |

The independent reports reproduced material defects beyond the maintained gates. Follow-up audits confirmed and extended the version, OAuth, provider, cache, and recovery boundaries. The review and follow-ups establish Q117–Q149 and the named runtime-proof aliases below. Their repair dispositions are stated separately. Discovery assertions that passed demonstrate the reported defect or a named control. Combined local verification and the subsequent R5 review are recorded above.

The new work is grouped into the existing families where their underlying contract matches. New families cover OAuth ownership and fencing, uploader-independent media cleanup, Telegram Mini App mutations, provider hydration and canonical persistence, secret projections, pagination, and migration rehearsal dependencies. Each affected entry distinguishes earlier verified behavior from the newly open consequence.

## Shared UI and responsive behavior

### UI-01 — Detail text exceeds the available width or hides meaningful content

Source IDs include Q014, Q055 / HUD-DETAIL-02, Q066 / HUD-DETAIL-03. The reported priority is P2.

Long requested-equipment labels and free text escaped phone layouts. Request and Checklist full-page headers also lacked a shrinkable text region. A Checklist heading measured 546px on a 320px viewport. Checklist section and task labels were reduced to unreadable ellipses without a full-text path. The correction belongs in the shared header and inline-text contracts, with wrapping enabled in detail contexts and row alignment allowed to grow.

Q014 was previously verified. The additional shared header and detail-text corrections are implemented and locally verified in the shared-surface and consumer-UI batches. Supporting evidence includes the central inventory, [Header](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/display/header.tsx), [InlineEditableText](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/inline-editable-text.tsx).

### UI-02 — Public flow headings and review content fail at narrow and intermediate widths

Source IDs include Q016 / R3-01, Q076 / HUP-PUB03, Q103 / HUP-PUB05. The reported priority is P2.

Valid long titles overflowed public review, tracking, and confirmation pages. An unbroken 120-character confirmation title created a 1,656px heading on a 320px viewport. Separately, the flow header's fixed side columns left only 105px for the center at 481px, while the narrower stacked layout worked. Bound and wrap the content region, and use the existing stacked header composition at the width where its columns stop fitting.

The correction is implemented. The Request quality and view browser gates passed. The public-view batch covers confirmation, intermediate widths, review, and tracking. The combined local gates have passed. Supporting evidence includes the central inventory, [FlowHeader](/Users/Craig/Developer/Projects/moc-console/apps/request/src/features/components/flow-header.tsx), [tracking result](/Users/Craig/Developer/Projects/moc-console/apps/request/src/features/components/tracking-result.tsx).

### UI-03 — Mobile drawers and selection sheets make controls unreachable

Source IDs include Q023 / BM-04, Q064 / HUI Select height. The reported priority is P2.

Filter sheets clipped pointer and keyboard controls, and reopening could restore an unsuitable snap. The timezone Select also rendered a full-height list inside a 55% sheet without a usable scroll area. UTC remained below the 844px viewport and attempts to scroll did not move the list. Forward the drawer's intended snap consistently and size the Select popup from the actual visible height using existing overlay patterns.

The correction is implemented and locally verified. The filter-drawer correction and shared property/Select batch have focused evidence. The shared property and sequential Console gates have passed. Supporting evidence includes the central inventory, [Drawer](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/overlays/drawer.tsx), [Select](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/select.tsx).

### UI-04 — Metadata values jump horizontally when they become controls

Source IDs include Q039 / HUI-HUD-01 and the later Q113 production finding. The reported priority is P2, design consistency.

Static values and editable controls in shared metadata rows used different insets. Equipment values began at x915 while Category, Status, and Location controls began at x928. The same 13px mismatch appeared in Request and Booking details. Establish one shared content inset for text, ghost inputs, and selects through the existing shared primitives. The later production pass found Request assignee names overflowing or clipping at 390px and 320px. Their unmarked ghost button also placed values about 10px away from the shared axis. Keep assignee names within the available column and align the picker trigger through the shared ghost-control contract.

The original metadata correction is implemented. Q113 is implemented and locally verified. The final six-view shared-surface matrix and 390px/320px measurements confirmed containment, value alignment, and first-line vertical alignment. Final verification is recorded in the [shared-surface matrix](/tmp/moc-fix-verify.6sfoso/final-assignee-shared-surfaces.log) and [assignee measurements](/tmp/moc-fix-verify.6sfoso/final-assignee-measurements.log). The initial rendered reference is [the 390px Request view](/Users/Craig/Developer/Projects/moc-console/output/playwright/whole-view-cohesion/request-light-390-top.png). Supporting evidence includes rendered measurements in the central inventory, [MetaRow](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/display/meta-row.tsx).

### UI-05 — Top-bar actions clip or lose their visible label on phones

Source IDs include Q065 / HUI dirty TopBar, HUI09, and the later Q114 production finding. The reported priority is P2.

A dirty Request at 320px produced a 360px action bar with More actions outside the viewport. The shared responsive label rule also hid text-only Remove local record actions for old Streams and Meetings, leaving an empty 26px button. Compose actions to fit the available width, using existing overflow behavior where needed, and hide a label only when a recognizable icon remains. The later Booking production view also exposed a 42×44px Scan control after its label was hidden. The existing icon-control contract requires a 44px minimum width. Preserve that minimum in the shared TopBar composition.

The original action-layout correction is implemented. The Q114 minimum-width correction is implemented and locally verified by the final [shared-surface checks](/tmp/moc-fix-verify.6sfoso/final-assignee-shared-surfaces.log) and [whole-view measurements](/tmp/moc-whole-view-cohesion-final.json). Supporting evidence includes the central inventory and saturation observations, [TopBar](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/topbar.tsx).

### UI-06 — Visible labels fail to name or activate controls

Source IDs include Q049 / HUI03, Q096 / HUI07, later HUI07 form-association observation. The reported priority is P2–P3.

Active inline editors for Request titles, descriptions, and section labels had unnamed textboxes. Filter components already rendered an outer label, but six filter families nested FormLabel inside it. Clicking the visible Camera text did not toggle its control. Equipment and Checklist create labels also lacked native input association even where an ARIA name existed. Give inline editors explicit semantic names, remove nested labels, and connect visible form labels to their inputs through the shared primitives.

The correction is implemented in the shared-property and consumer-UI batches. The focused and combined local checks have passed. Supporting evidence includes the central inventory, [InlineEditableText](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/inline-editable-text.tsx), [FormLabel](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/form-label.tsx). The reused HUI07 identifier describes two distinct observations, both retained here.

### UI-07 — Wizard progression leaves focus on the previous step

Source IDs include Q017 / R3-04. The reported priority is P2.

After advancing a public wizard, focus could remain on the old step's control. The new content needed an explicit focus target. Use the shared step-focus behavior and focusable region so keyboard and assistive-technology users can continue from the start of the new step.

The correction is implemented. The Request browser gates passed. The combined local gates have passed. Supporting evidence includes the central inventory, [public flow validation tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/public-flow-validation.test.ts), [Request browser check](/Users/Craig/Developer/Projects/moc-console/test/scripts/request-quality.browser-test.js).

### UI-08 — Data-load failures look like empty choices or empty collections

Source IDs include Q042 / HARCH-03, Q046 / HCON-04, and HUPPUB07 / HUP-PUB07. Q111 / HUD stream options extends the same recovery contract to provider choices. The reported priority is P2.

The member picker dropped its load error and retry action, showing No members found. Checklist and template initial 503 responses also appeared as ordinary empty collections. On public Venue forms, catalog failure feedback sat about 1,400px below the dependent fields while their dropdowns looked ready but empty. Category/Playlist provider-option failures also appeared as misleading empty/None choices after a toast, with no inline Retry. Carry the existing error and retry state to the place where the user needs that data, preserving loaded values during a refresh failure.

The correction is implemented and locally verified. Member-picker, public-catalog, provider-options, and Checklist collection recovery now carry the relevant error/retry state. The final Checklist and sequential Console gates have passed. Supporting evidence includes the central inventory, Console browser receipt `hcon-batch1.result.txt` embedded in the Console inventory, [member picker](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/assignees/use-member-picker.ts), [Checklist screen hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/checklists/use-checklists-screen.ts).

### UI-09 — Duplicate error presentations obscure the same recovery action

Source IDs include Q080 / HUP-PUB04, HUC006. The reported priority is P2–P3.

Broadcast initial failure showed both a central empty-state retry and a persistent bottom retry notification. Item Discussion used the same duplicate pattern for Comments and Activity. On a 320px screen, the notification covered Close in an actual hit test. Use one contextual initial-load error with retry and busy feedback. Reserve refresh notifications for cases that retain useful content.

The correction is implemented in the shared-surface and Broadcast batches. The focused and combined local checks have passed. Supporting evidence includes the central inventory and saturation hit-test observation, [ItemComments](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/item-discussion/item-comments.tsx), [activity list](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/item-discussion/item-activity-list.tsx).

### UI-10 — Checklist detail controls cannot complete their advertised action

Source IDs include HCON13 / HCON-13, HCON14 / HCON-14. The reported priority is P2.

Clearing an optional description produced no write because the inline editor did not allow an empty value. The old description returned. Add item on a collapsed section targeted a hidden input without expanding the section, leaving no visible editor. Apply the existing empty-value contract to optional descriptions and expand the target section before requesting its input focus.

The correction is implemented and locally verified. Current source allows empty optional descriptions and expands a section when its add control is requested. Supporting evidence includes [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), receipt `hcon-batch5.result.txt`, [Checklist content](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/checklists/checklist-content.tsx), [section row](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/checklists/section-row.tsx).

### UI-11 — Reduced opacity makes small semantic text fail contrast

Source IDs include HUC005. The reported priority is P2, accessibility.

Applying 80% opacity to 12px text on the semantic purple background reduced measured dark-theme contrast from 5.22:1 to 3.88:1 in Overview, Work, agenda, and calendar time labels. Preserve the accessible foreground tokens at full opacity for small text.

The correction is implemented. The targeted consumer-UI browser check passed. The final sequential Console gate has passed. Supporting evidence includes the central inventory saturation observation, [Schedule event row](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/schedule/schedule-event-row.tsx).

### UI-12 — A profile failure notification blocks normal retry

The original report is Q112, found during integrated production inspection. The reported priority is P2. Q132 / HREC01 is the open cross-feature extension at P2.

A failed phone Profile save displayed a toast over the normal Retry interaction. The pointer check timed out, confirming that the user could retain the draft yet still be prevented from retrying through the visible control. The correction reuses the existing save-feedback behavior and renders the failure in Modal.FooterAlert.

The final recovery handoff records eleven affected surfaces across twenty non-touch blocked flow/width observations and one repeated Venue touch observation. They cover Venue creation/cancellation, Profile photo crop upload, Stream/Meeting edit, Broadcast creation/upload/Add files, Message Template save, Member type creation, and Invitation Resend/Revoke. Held 503 responses produced notifications over the retry control. Broadcast per-file errors were already present in some affected flows, and the observed defect concerns blocked normal retry. Normal pointer retries timed out and request attempts stayed at one. Move actionable failure feedback into the affected form/footer using the existing shared feedback contract, preserving draft and upload identity.

Daily Quote creation, Workspace edit, Profile text save, Checklist creation, member-role/preference retry, and notification configuration supplied passing recovery controls. Message Template Restore default also stayed disabled during its pending save. The finding classification follows the actual control hit test and retry outcome in each flow.

Q112 Profile text-save recovery remains locally verified. The repair passed production recovery checks for the affected forms, Broadcast and the shared option picker. The checks exercised visible retry controls with ordinary mouse and emulated touch input. Supporting evidence includes the [profile production receipt](/Users/Craig/Developer/Projects/moc-console/output/playwright/profile-drafts.receipt.json) and [phone inline-failure view](/Users/Craig/Developer/Projects/moc-console/output/playwright/profile-inline-failure-phone.png). The final [recovery inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/inventory.md) and [structured evidence](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/inventory.json) also preserve the five Q141 newer-input-loss surfaces and passing controls. Fresh evidence includes [Venue/photo failures](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/venue-photo-errors.result.txt), [Stream/Meeting failures](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/stream-meeting-errors.result.txt), [Broadcast failures](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/broadcast-errors.result.txt), [template failure and Quote/Workspace controls](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/settings-quote-errors.result.txt), and [remaining passing retry controls](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/last-inline-controls.result.txt).

### UI-13 — Contextual rich-text labels stop at the wrapper

The original report is Q115, found during integrated production inspection. The confirmed priority is P3, contextual naming and API consistency.

The scheduled Message body supplied its contextual label to RichTextEditorContent, which applied it to the wrapper. The actual ProseMirror textbox retained its existing generic Rich text editor name. The editor already provided the textbox role and multiline semantics. Forward the contextual label through the editor root state to Tiptap attributes so the editable surface receives the supplied name. VariableTextEditor template labels use the same forwarding contract.

The correction is implemented and locally verified. The final maintained scheduled-message browser gate passed its Message body semantic assertion. Supporting evidence includes the [shared editor content](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/rich-text-editor/rich-text-editor-content.tsx), [editor hook](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/rich-text-editor/use-rich-text-editor.ts), and [completed Console browser gate](/tmp/moc-fix-verify.6sfoso/accepted-console-browser.log).

### UI-14 — Forced light color scheme obscures native dark inputs

The original report is Q116, found during integrated production inspection. The reported priority is P2.

Native Request and Booking date/time glyphs appeared almost black on dark surfaces. Computed colorScheme remained light because an unlayered Console html rule overrode the shared dark-theme rule. The correction removes the forced Console declaration and retains shared theme authority.

The source correction is implemented and locally verified. The [final shared-surface matrix](/tmp/moc-fix-verify.6sfoso/final-assignee-shared-surfaces.log) asserted the computed color scheme on the actual date/time inputs in light and dark themes. Supporting evidence includes the [390px dark Booking view](/Users/Craig/Developer/Projects/moc-console/output/playwright/whole-view-cohesion/booking-dark-390-top.png), [320px lower Booking view](/Users/Craig/Developer/Projects/moc-console/output/playwright/whole-view-cohesion/booking-dark-320-bottom.png), and [Console CSS](/Users/Craig/Developer/Projects/moc-console/apps/console/src/app.css).

## Navigation, drafts, and editor lifetimes

### NAV-01 — Unsaved-work protection loses navigation continuations

Source IDs include Q043 / HCON-01, Q044 / HCON-02, Q094 / HCON-09, HCON20 / HCON-20. The reported priority is P1–P2.

Changing Equipment or Booking selection could replace a dirty editor without a prompt. Dirty Open full page could ask for Save or Discard but then only close the drawer, losing the requested destination. Request's router blocker could stop navigation without rendering a continuation dialog. Workspace switching could mutate the workspace before the dirty Request guard resolved, destroying the original editing context. One shared guard must retain and resolve selection, close, route, full-page, and scope-change continuations before replacing the editor or workspace.

The correction is implemented. The targeted editor-guard production check passed for navigation, selection, and workspace continuations. The final sequential Console gate has passed. Supporting evidence includes [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), including `hcon-guard-recheck.result.txt`, `hcon-batch4-current.result.txt`, and `hcon-workspace-current.result.txt`, [drawer guard](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-drawer-editor-guard.ts), [navigation guard](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-unsaved-navigation-guard.ts).

### NAV-02 — A responsive layout change remounts a dirty editor

Source IDs include Q095 / HCON-10. The reported priority is P1.

Changing from a 1440px split panel to a 390px layout reset an unsaved Equipment Location without a prompt. The shared desktop/mobile branch changed editor identity, so ordinary resizing could lose work. Keep the editor's state owner above the responsive branch or retain a stable mounted host for the composed content.

The correction is implemented and locally verified. The Console hunter recorded a later passing retained-host recheck. Supporting evidence includes [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), [SplitPanel](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/layout/split-panel.tsx).

### DRAFT-01 — Creation clears drafts too early or lets an old completion affect a new form

Source IDs include Q021 / BM-02, Q045 / HCON-03. The reported priority is P2.

Equipment and Checklist template creation cleared input before persistence completed. Checklist run creation rejected a 503 without actionable feedback. A completion from a dismissed form could also close a newly reopened form and discard its newer input. Reuse the shared asynchronous submission contract for pending state, retained errors and drafts, duplicate-submit protection, and per-open completion ownership.

The correction is implemented through the shared creation contract, including scoped drafts, retained errors, and per-open completion ownership. Targeted create and Checklist browser checks passed. The final sequential Console gate has passed. Supporting evidence includes the central inventory, Console receipts `hcon-batch1.result.txt` and `hcon-batch2.result.txt`, [create submission hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-create-submission.ts), [Checklist run creation](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/checklists/use-create-checklist-run.ts).

### DRAFT-02 — Refreshed inline values overwrite active input

Source IDs include Q025 / contract sweep. The reported priority is P2. Fresh reports Q121 and Q122 reopen async save and focus completion at P2 and P3.

The shared inline editor replaced a dirty draft when its external value refreshed. Preserve active input, cancel to the latest external value deliberately, and prevent duplicate commits or old completions from terminating a newer edit.

A failed Broadcast inline title/description commit closes the editor and loses the attempted text because its feature callback starts an asynchronous save without returning its outcome to the shared editor. Separately, Escape replaces the focused input with its display control and leaves focus on BODY. Give inline saves an explicit asynchronous completion contract, retain failed input with retry, and restore trigger focus for keyboard commit/cancel while preserving intentional Tab or pointer destinations.

The earlier refresh protection remains verified. Q121/Q122 shared inline outcome and focus corrections are now frozen with the shared UI slice, which reports 63 focused tests. Their integrated Broadcast and keyboard browser acceptance remains pending. Supporting evidence includes the central inventory, [inline editing hook](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/hooks/use-inline-editable-text.ts), [hook tests](/Users/Craig/Developer/Projects/moc-console/test/packages/ui/src/hooks/use-inline-editable-text.test.ts). Fresh evidence includes [Flint inline retry and focus results](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/broadcast-retry-rerun.log) and [Birch failed-edit receipt](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/broadcast-edit-final.log).

### DRAFT-03 — Profile and workspace refreshes publish stale values over newer intent

Source IDs include Q024 / contract sweep, Q062 / HARCH-04, Q093 / HAUTH-11. The reported priority is P2. Q141 / HREC03 adds a confirmed P2 pending-input lifetime gap.

Profile refresh, photo, and visibility operations could replace dirty text. Late completions could affect a newer form. A workspace-name save also allowed the user to type a new value, then refreshed the submitted older value over it. At the auth-provider boundary, a held initial same-user read could overwrite a successful save refresh with the old profile. Preserve dirty fields by revision/lifetime and sequence all reads that publish the same profile through one request generation.

Meeting, Stream, Profile, and Venue inline-rename fields remain editable after Save captures input A. A user can then type newer input B before A succeeds. Completion closes or resets the form, and reopening shows A with B lost. Invitation submission similarly clears a newer second email after the first email completes. Preserve input generations through completion or lock the relevant controls while that captured submission is pending. Close/reset only when the current draft still matches the completed submission.

The earlier refresh and profile-read ordering corrections retain their passing evidence. Q141 remains in the active lifetime/recovery repair across five surfaces, including Profile and Venue rename. Current integration acceptance is pending. Supporting evidence includes the central inventory and auth findings, [profile settings hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/account/use-profile-settings.ts), [auth provider](/Users/Craig/Developer/Projects/moc-console/apps/console/src/lib/auth-context.tsx), [workspace settings test](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/screens/workspace-settings.test.ts). Fresh evidence includes [Meeting/Stream/invitation results](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/pending-new-drafts.result.txt) and [Profile/Venue pending-input results](/Users/Craig/Developer/Projects/moc-console/output/playwright/hrec/second-pass-lifetimes.result.txt).

### DRAFT-04 — Zoom edits lose active drafts and alter untouched recurrence

Source IDs include Q026 / CEDAR-02, Q027 / CEDAR-03. The reported priority is P2.

Meeting refresh wiped dirty input. A title edit also reconstructed recurrence with a default interval and omitted provider recurrence details, changing unrelated scheduling intent. Rebase refreshed fields around dirty fields, reset only for true identity/open changes, and omit unchanged recurrence groups from provider updates while retaining the existing interval and end policy.

The correction is implemented and locally verified. The frozen Streams receipt confirms dirty-field retention and omission of unchanged recurrence groups, including the final synchronization compatibility correction. Supporting evidence includes the central and domain inventories, [meeting form hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/streams/use-meeting-form.ts), [Zoom mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-zoom.ts).

### DRAFT-05 — Divergent browser tabs overwrite each other's durable form draft

Source IDs include Q061 / HPUB-06. The reported priority is P2.

Tab A changed the title while Tab B retained the old title and changed requester. B then wrote its full snapshot to storage. Reloading A lost its newer title. Detect a foreign divergent draft revision, isolate tab ownership, or present an explicit conflict. A blind whole-snapshot overwrite must not silently merge unrelated intent.

The correction is implemented and the Request protocol browser gate passed. The combined local gates have passed. Supporting evidence includes the central inventory, [draft-storage tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/data/submission-draft-storage.test.ts).

### DRAFT-06 — Natural incomplete public input is rejected as an invalid saved draft

Source IDs include Q090 / HPUB08, Q091 / HPUB09. The reported priority is P2–P3.

Venue recurrence input naturally produced intermediate values such as an unset end or an empty weekly selection, but the durable-draft validator rejected them. Home hid the draft and reopening replaced the form. A date chosen before its time was complete also remained only inside the date/time control and disappeared on navigation. Store valid intermediate editing shapes. Final submission validation should enforce completeness.

The correction is implemented and the Request protocol browser gate passed. The combined local gates have passed. Supporting evidence includes the central inventory, [DateTimeFields](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/date-time-fields.tsx), [draft-storage tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/data/submission-draft-storage.test.ts).

### DRAFT-07 — Catalog changes hide or silently replace the user's saved choice

Source IDs include Q092 / HPUB10, Q104 / HPUB11, HPUB12. The reported priority is P2.

A resumed Request category missing from the current catalog was silently replaced by the first category and could be submitted with different intent. Existing custom requested-equipment labels, such as Tripod, were retained in the payload but absent from the picker, so they could not be removed. After a tracking conflict refresh, newly loaded equipment could remain hidden behind stale disclosure state and then be saved unseen. Preserve unavailable selections visibly, allow their explicit removal or replacement, and reconcile disclosure with refreshed values without undoing a deliberate clear.

The correction is implemented and the Request view/protocol browser gates passed. The combined local gates have passed. Supporting evidence includes the central inventory, [equipment-picker tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/use-booking-equipment-picker.test.ts), [tracking editor tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/use-tracking-editor.test.ts).

## Writes, cache authority, and durable creation

### WRITE-01 — Concurrent detail edits need full-precision conflict detection and recoverable drafts

Source IDs include Q008, Q012, Q013. The reported priority is P1–P2. Q117 and Q137 are open timestamp-contract extensions at P2. Q137 has a bounded public-SDK scope.

Request, Equipment, and Booking saves needed full-precision compare-and-swap checks and dirty-field conflict recovery. Public tracking editors also needed to refresh/rebase within the editor while retaining drafts. Console save and guard errors needed visible, retryable actions usable with normal pointer and touch interaction. Keep the conflict token precise, preserve intended edits, and make recovery possible without abandoning the form.

Broadcast API reads and equality checks convert PostgreSQL timestamps through JavaScript Date milliseconds. An expected .123456Z version is accepted against .123999Z and overwrites a newer Broadcast title. Separately, the public legacy provider-record SDK projects .400695Z as .400Z, so a fresh read immediately fails a versioned update with 409. That legacy operation has no in-tree consumer. Retain exact database versions through projections, SDK transport, and comparison at each boundary.

The earlier Request, Equipment, Booking, and tracking corrections remain verified. The Broadcast backend and provider SDK tests cover both repaired version projections, including stale Broadcast saves and fresh provider updates. Its consequence stays limited to the public API/SDK contract. Supporting evidence includes the central inventory, [editable store](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-editable-store.ts), [tracking editor tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/use-tracking-editor.test.ts), [editor-guard browser checks](/Users/Craig/Developer/Projects/moc-console/test/scripts/console-editor-guards.browser-test.js). Fresh evidence includes [Birch Broadcast version probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/broadcast-version.test.ts) and [exact-version controls](/tmp/moc-version-contract.l3crjd/cas-controls.log).

### WRITE-02 — Existing Request save takes the create path

Source IDs include Q005. The reported priority is P1–P2.

Saving an existing Request needed update permission and an actual UPDATE, preserving category and timestamps. Treating it like creation could demand the wrong capability or overwrite established record metadata. Keep creation and existing-record mutation explicit at the API boundary.

The correction was verified before the later repair waves. Supporting evidence includes the central inventory, [Request platform operations](/Users/Craig/Developer/Projects/moc-console/apps/api/server/platform/requests.ts), [Request API tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/requests.test.ts).

### WRITE-03 — Checklist optimistic updates need ordered persistence and unload protection

Source IDs include Q007, HCON18 / HCON-18. The reported priority is P1–P2. Q140 / SLATE-3 is a confirmed open P2 workspace-retention extension.

Checklist edits needed semantic optimistic updates, serialized writes, version/conflict/retry handling, and read-only capabilities. A later browser probe also found that two checked items could be visible while only the first write was durable. Reloading had no before-unload warning and lost the queued second edit. Expose pending and failed autosave state to the existing unsaved-work protection, in addition to preserving ordered persistence.

A Checklist save failure retains checked input, error, and Retry while the current workspace stays mounted. Switching A→B→A resets the pending map, losing the edit and its recovery state without a document reload. Retain unresolved entries per account/workspace or route the scope change through explicit Save/Discard/Cancel handling before dropping them.

The Q140 workspace-retention correction is implemented and frozen. The Checklist receipt records 34 focused and 28 PostgreSQL tests, including queue retention and canonical publication semantics. The configured database suites and production Console checks passed. Supporting evidence includes the central inventory, [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), receipt `hcon-checklist-reload.result.txt`, [Checklist content hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/checklists/use-checklist-content.ts). Fresh evidence includes [Slate workspace-switch log](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/checklist-switch.log).

### WRITE-04 — Kanban completion and rollback outlive their initiating view

Source IDs include Q022 / BM-03, HCON19 / HCON-19. The reported priority is P2. Q138, Q139, ROLE-ORDER, MEMBER-TYPE-ORDER, and SETTINGS-UNMOUNTED-COMMIT extend the open ordering/lifetime contract at P2.

Out-of-order status saves and rollback could restore the wrong state. A later failure after a view unmounted left the shared cache showing Booked while the server still said Available. That branch performed no recovery read and showed no error. Order writes per entity and reconcile the captured workspace/entity cache even when the initiating component is gone.

A held committed Viewer role reply resolves after a completed Editor change and changes the visible role back to Viewer while the server remains Editor. Member type has the same runtime ordering failure. In Telegram, a failed optimistic disable released after navigation leaves the fresh shared cache disabled while the server remains active. A settings autosave that commits before unmount can also skip cache settlement when its held reply arrives, leaving the old timezone apparently fresh. Order unversioned per-entity intent, fence obsolete publication, and settle or invalidate captured caches after same-scope view unmount while suppressing obsolete UI effects.

The earlier Kanban ordering and post-unmount settlement correction remains verified. The cache repair applies shared authority, ordered mutations, and workspace-scoped settlement to the member, Telegram, and settings cases. Supporting evidence includes the central inventory, Console receipt `hcon-kanban-unmount.result.txt`, [shared Kanban hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-kanban-status-change.ts). Fresh evidence includes [member/Telegram production results](/tmp/moc-cache-audit.20261118/members-telegram-browser.log), [runtime ordering evidence](/tmp/moc-cache-audit.20261118/saturation-runtime.log), and [settings lifetime evidence](/tmp/moc-cache-audit.20261118/lifetime-runtime.log).

### WRITE-05 — Late save responses undo newer lifecycle operations in the client

Source IDs include Q101 / HCON-12, Q102 / HCON-08. The reported priority is P2.

A Request save held after server commit could resolve after Archive and replace the displayed Archived state with Not Started. The same ordering family could repopulate a deleted Request as an editable client ghost even though the database had no row. Coordinate Save with Archive/Delete, reject stale response publication, and retain deletion authority through scoped cache publication.

The correction is implemented in the frozen cache/lifecycle batch. The focused and combined local checks have passed. Supporting evidence includes [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), receipts `hcon-archive-race.result.txt` and `hcon-delete-race.result.txt`, [Request detail hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/requests/use-request-detail.ts), [editable store](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-editable-store.ts).

### WRITE-06 — Full-snapshot autosaves overwrite fields outside the user's edit

Source IDs include Q029 / contract sweep, Q047 / HAUTH-04. The reported priority is P2.

Saving quote text or imagery could restore a stale active flag after another actor deactivated it. Archive automation autosaves sent stale sibling values. Edits intended as 10 and 20 days produced requests `[10,7]` and `[7,20]`, leaving the server at 7/20 while the UI showed 10/20. Send only changed fields, or serialize against the latest pending intent. Keep each write scoped to its captured field intent.

The correction is implemented and locally verified. Quote field-intent tests and the field-specific settings persistence batch cover the demonstrated stale-snapshot cases. Supporting evidence includes the central inventory and auth findings, [Daily Quotes hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/daily-quotes/use-daily-quotes.ts), [settings autosave tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/screens/settings-autosave.test.ts).

### WRITE-07 — Telegram Mini App checkbox rollback erases an independent success

Source IDs include Q125, Birch-B3, and Flint-4. The reported priority is P2.

The Mini App permits different Checklist items to save concurrently, then replaces the full detail from a response or an old rollback snapshot. Holding a failing Camera toggle while Sound saves successfully causes the late Camera failure to display Sound unchecked even though the server retains Sound checked. This is a separate implementation from the Console's serialized queue. Order its mutations or merge item-scoped acknowledgements/rollbacks around newer intent, with authoritative recovery after failure.

The Mini App correction is implemented and frozen with the Checklist slice. Server writes are serialized while independent checkbox intent remains visible, and a failed item refreshes canonical authority. The 34 focused and 28 PostgreSQL tests are slice evidence. The production Request gate passed all four failure-order and pointer retry cases. Supporting evidence includes [Birch's Mini App production retry log](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/mini-race-retry.log), [Flint's independent Mini App log](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/miniapp-race-final.log), and the [Mini App toggle hook](/Users/Craig/Developer/Projects/moc-console/apps/request/src/features/telegram/use-checklist-toggle.ts).

### CACHE-01 — Collection refresh timestamps and merge order defeat entity authority

Source IDs include HARCH07, HARCH08, HCON22 / HCON-22. The reported priority is P2. Q120 and Q133 reopen this family at P2, alongside the named cache runtime proofs below.

Updating unrelated record B advanced the collection timestamp, allowing stale record A from that collection to replace a newer detail result, including an authoritative deleted/null result. Request active/archive partitions also always let the archived copy win. A newer active A at 12:00 lost to an older archived A at 10:00. Reconcile per entity and record version, preserve tombstones, and derive partition membership from the authoritative row.

Venue approval committed before cancellation can publish its held older reply after the cancelled row and restore Approved in the collection/drawer. Q120 has two independent production-browser receipts. PostgreSQL timestamps with raw ±HH offsets, such as +02, also fall outside the cache parser, collapsing distinct microseconds to equality and allowing stale Venue publication.

Additional current-source proofs expose the same authority contract in row, bulk, and direct cache writers. RESURRECT-streams and RESURRECT-zoom-meetings insert removed rows into a list before a detail guard rejects them. BULK-streams and BULK-zoom-meetings replace newer lists with older snapshots. REQUEST-INVALIDATED-EQUAL prefers invalidated optimistic detail over a fresh equal-version server row. QUOTE-STALE-RESPONSE, BROADCAST-STALE-RESPONSE, and CHECKLIST-STALE-RESPONSE publish older full rows over newer reads. VENUE-CATALOG-STALE-SIBLING restores an old name after a newer rename. CONNECTION-RESURRECT republishes a disconnected connection as a local reauthentication ghost. LINK-OLD-SESSION patches an old session's request link into a newly seeded session cache through a direct service writer.

Apply entity version/tombstone authority before every list and detail publication, define how invalidation and canonical equal-version reads settle optimistic state, and scope direct cache writers to the captured session generation. Preserve the demonstrated no-partial-collection behavior and working strictly-older/tombstone guards.

The earlier Request/Equipment/Booking guards remain effective for strictly older rows and tombstones. The shared cache repair covers version precision, row and collection authority, removed records, and late completions. The current cache receipt records the focused regression suite. The Stream deletion ghost also has a normal-control browser reproduction. The source-only siblings and bounded render-time notification observation remain separated in the cache report. Supporting evidence includes mounted React/TanStack Query proof in the central inventory, Console receipt `hcon-request-cache-order.result.txt`, [workspace detail hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/hooks/use-workspace-detail.ts), [Request provider](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/requests/request-provider.tsx). Fresh evidence includes [independent Venue browser receipt](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/venue-race.log), [second Venue browser receipt](/tmp/moc-cache-audit.20261118/venue-browser.log), [cache precision proof](/tmp/moc-version-contract.l3crjd/cache-precision-proof.log), [Stream deletion ghost](/tmp/moc-cache-audit.20261118/stream-browser.log), and the [cache extension report](/tmp/moc-cache-audit.20261118/report.md).

### CACHE-02 — Assignee changes leave the Assigned request cache stale

Source IDs include Q041 / HARCH-02. The reported priority is P2.

Assignment mutation refreshed request-assignees but left the `requests:assigned:<user>` family untouched. The Assigned view therefore retained old membership until focus or remount. Invalidate or reconcile every affected cache family using the existing request-cache contract.

The correction is implemented in the frozen assignment/cache batch. The focused and combined local checks have passed. Supporting evidence includes source caller/cache-family trace in the central inventory, [assignee hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/requests/use-request-assignees.ts), [assignment-cache tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/data/request-assignment-cache.test.ts).

### CREATE-01 — Ambiguous creation retries create another durable entity

Source IDs include Q002, Q078 / HCON-06, HCON15 / HCON-15, Q106 / HSCHED-17. The reported priority is P1–P2. Q126 / Flint-2 / Birch-B1 is the open Broadcast creation extension at P2.

One reviewed creation attempt needs a durable identity across lost replies and failed readback. Public submissions required receipt replay. Checklist run creation could commit a run, fail its get-by-ID read, and create a second run on Retry. Equipment could commit before a 503, then retry with a new random ID, hit a serial conflict, and remain absent from the visible list. Scheduled creation committed before a separate snapshot read and had no stable retry identity, allowing duplicate schedules and queued Send now messages. Keep the original creation key until success is confirmed and replay or reconcile that result.

Broadcast creation still generates a fresh UUID and slug inside each call. When the first real create commits but its reply and recovery read are unavailable, an unchanged retry uploads again and creates a second public Broadcast. Retain one attempt ID, slug, upload identity, and durable receipt through uncertainty, using the existing receipt/reconciliation patterns.

The earlier receipt-backed flows remain verified. Q126 Broadcast backend and UI corrections are frozen in their focused slices, with 49 backend and 63 shared UI tests reported. The production Broadcast editor gate passed the committed-create retry case across desktop and phone layouts. Supporting evidence includes the central and domain inventories, Console receipts `hcon-batch2.result.txt` and `hcon-batch5.result.txt`, [public receipt integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/public-submission-receipts.integration.test.ts), [entity creation integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/entity-creation.integration.test.ts). Fresh evidence includes [Flint real create probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/broadcast-create-probe.json) and [Birch production retry log](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/two/output/audit/broadcast-create-retry.log).

### CREATE-02 — Provider creation loses checkpoints across uncertain outcomes

Source IDs include Q148 / CREATE-LIFETIME-01 at P1 and Q149 / CREATE-LIFETIME-02 at P2. Both were demonstrated on the immutable R4 source through actual role/API/PostgreSQL commits and controlled provider transport.

Q148 occurs after provider IDs are known and the local insert commits. Losing the insert reply and failing its recovery GET makes the service treat persistence as absent and delete the accepted YouTube broadcast/ingestion resources or Zoom meeting. The durable database row remains broken. An ordinary retry then creates another provider resource and database row. Preserve present, definitively rejected, and unknown persistence states, retain the same local/provider IDs and payload, and resume idempotent confirmation without destructive compensation for an unknown result.

Q149 occurs when a provider POST accepts creation but returns a typed timeout without the new ID. An ordinary retry creates another broadcast or meeting. Losing the ingestion POST reply can leave an unknown ingestion orphan after the known Broadcast is cleaned up. Keep durable attempt progress and expose unresolved provider outcomes for documented reconciliation or explicit review/adoption/new-attempt handling. The evidence establishes no undocumented provider idempotency guarantee, and a journal alone cannot establish exactly-once creation for an unknown-ID result.

The YouTube and Zoom repairs share a durable attempt journal. The provider fixtures verify replay after uncertain local persistence, and the production forms verify that an unknown provider outcome requires review before another creation request. The immutable discovery set contains twelve scenarios with passing acknowledged-commit, successful-readback, definite-rejection, and known-bind cleanup controls. Supporting evidence includes the [create-lifetime findings](/tmp/moc-provider-create.P8hbjm/findings.md), [twelve scenario results](/tmp/moc-provider-create.P8hbjm/results.json), [actual probe](/tmp/moc-provider-create.P8hbjm/probe.mjs), and current [attempt-journal migration](/Users/Craig/Developer/Projects/moc-console/neon/database/provider-create-attempts.sql).

## API integrity, storage, and booking allocation

### STORE-01 — Upload cleanup can delete data that still has a durable reference

Source IDs include Q001, Q030 / HAPI-001, Q056 / HAPI-004. The reported priority is P1–P2.

Broadcast attachment/deletion needed atomic reference locking and ambiguous-save reconciliation. Later probes found orphan cleanup comparing unprefixed S3 keys with bucket-prefixed database staging keys, deleting an active two-hour-old chunk from a still-valid upload. Retrying an identical chunk also reused its deterministic key, then deleted the already referenced good object after a transient database failure. Use a canonical bucket/key representation, recheck references under the correct lock, and defer destructive cleanup when persistence is ambiguous.

Q001 was previously verified. The storage cleanup and identical-chunk retry extensions are implemented and locally verified in the frozen API/storage batch. Supporting evidence includes [orphan-cleanup reproduction](/tmp/moc-hapi/repro.mjs), [chunk-retry reproduction](/tmp/moc-hapi/retry-repro.mjs), [finalize worker](/Users/Craig/Developer/Projects/moc-console/packages/backend/src/storage/finalize-worker.ts), [upload service](/Users/Craig/Developer/Projects/moc-console/packages/backend/src/storage/upload-service.ts).

### STORE-02 — Artwork ownership and metadata retries need explicit lifetimes

Source IDs include Q011. The reported priority is P2.

Artwork references needed counting and release semantics that retained the active item's cover while cleaning up unused artwork. Metadata retrieval also needed retry behavior with recoverable handling of transient failures. Keep ownership tied to the active/queued consumers and make failed metadata fetches recoverable.

The correction was verified before the later repair waves. Supporting evidence includes the central inventory, [metadata hook](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/features/use-broadcast-metadata.ts), [metadata tests](/Users/Craig/Developer/Projects/moc-console/test/apps/broadcast/src/features/use-broadcast-metadata.test.ts).

### STORE-03 — Valid binary metadata is rejected by incorrect byte-boundary assumptions

Source IDs include Q052 / HPUB-02, Q060 / HPUB-05. The reported priority is P2.

ID3 APIC parsing treated a UTF-16 description terminator as one byte and prepended a NUL to the image. The UTF-16 cover had naturalWidth 0 while the ASCII equivalent loaded. Separately, `storage.readRange` rejected a valid short-file 206 clipped at EOF because it demanded the originally requested ending byte. Use encoding-aware aligned terminators for APIC and validate range responses against their declared actual extent and byte count.

The correction is implemented in the Broadcast media and public protocol batches. The focused and combined local checks have passed. Supporting evidence includes the central inventory, [ID3 parser](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/features/id3-tag.ts), [ID3 tests](/Users/Craig/Developer/Projects/moc-console/test/apps/broadcast/src/features/id3-tag.test.ts), [SDK storage tests](/Users/Craig/Developer/Projects/moc-console/test/packages/sdk/storage.test.ts).

### STORE-04 — Authorized Broadcast deletion cannot clean another member's media

Source IDs include Q119 and SLATE-4. The reported priority is P2.

A workspace administrator can delete a Broadcast created by another administrator, but the required media removal then returns 404 because the storage handler and object policy require the original uploader. The Broadcast disappears while its object metadata and media remain orphaned. The update cleanup path also suppresses this failure. Perform durable reference-checked cleanup through the authorized Broadcast mutation, independent of the original uploader, while retaining active-reference, cross-workspace, and private-object protections.

The Q119 backend cleanup correction is implemented and frozen in the 49-test Broadcast slice. The local integration suite verifies cross-admin cleanup, reference protection, and cleanup retry. Supporting evidence includes [Slate's storage probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/storage-probe.log), the [storage handler](/Users/Craig/Developer/Projects/moc-console/apps/api/server/storage/handler.ts), and [storage policy](/Users/Craig/Developer/Projects/moc-console/neon/database/storage.sql).

### API-01 — Public text and body limits disagree across UI, transport, and database

Source IDs include Q003, Q058 / HPUB-03, Q059 / HPUB-04. The reported priority is P2.

Public submission errors needed inline alerts and server-aligned field limits. A valid maximum Request tracking edit was 34,284 bytes, exceeding the handler's 32 KiB cap. UI and SQL counted Unicode code points while the API counted UTF-16 units, so a 100-emoji title accepted by the UI failed at the API. Align field counting and bound the transport budget for the allowed worst-case UTF-8 and JSON-escaped payload, with equivalent create and tracking behavior.

Q003 was previously verified. The body-budget and Unicode extensions are implemented and locally verified. The final protocol slice records 142 tests, including 11 on a dedicated UTF8 PostgreSQL database. Supporting evidence includes the central inventory, [public handler](/Users/Craig/Developer/Projects/moc-console/apps/api/server/public-submissions/handler.ts), [public handler tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/public-submissions/handler.test.ts).

### API-02 — Concurrent first assignment creates duplicate person entries

Source IDs include Q031 / HAPI-002. The reported priority is P2.

Two first-time addAssignee calls for the same Request and user, with different duties, both succeeded and created duplicate person entries. Serialize the read/upsert on the Request and enforce one user entry per Request while preserving the intended duty update.

The correction is implemented in the frozen API/membership-integrity batch. The focused and combined local checks have passed. Supporting evidence includes real PostgreSQL 18 reproduction in the central inventory, [Request platform operations](/Users/Craig/Developer/Projects/moc-console/apps/api/server/platform/requests.ts), [assignee integrity integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/request-assignee-integrity.integration.test.ts).

### API-03 — Requested equipment and allocations need one consistent availability contract

Source IDs include Q006, Q009. The reported priority is P1–P2.

Requested gear needed to be visible to staff and carried through the allocation workflow and notification counts. Reactivating bookings and legacy allocation paths also needed availability locks and ordered dates so competing or invalid allocations could not be accepted. Resolve availability under the database lock and retain the requested-equipment context in staff workflows.

The correction was verified before the later repair waves. Supporting evidence includes the central inventory, [booking-allocation integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/booking-allocation.integration.test.ts), [equipment/venue booking integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/equipment-venue-bookings.integration.test.ts).

### API-04 — Public deletion bypasses the rejected-submission lock

Source IDs include Q051 / HPUB-01. The reported priority is P2.

A rejected future Venue submission could still be deleted using its tracking code, despite the Changes closed UI and update guard. The delete function excluded cancelled records but not rejected ones. An actual `moc_public` call removed the rejected row. Apply the same closed-state rule at the durable delete boundary and ship it as a forward migration.

The correction is implemented in the public/API integrity batch. The forward migration bootstrapped and replayed successfully with the nine-migration set. Supporting evidence includes PostgreSQL proof in the central inventory, [public submission integrity migration](/Users/Craig/Developer/Projects/moc-console/neon/database/public-submission-integrity.sql), [public platform tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/public.test.ts).

## Authentication and permissions

### AUTH-07 — A verification note contained a plaintext account credential

A fresh reviewer found a login and a reference to locally saved authenticated browser state in the tracked design-system notes. The working copy now directs verification to the isolated test guide. The password value was checked against tracked and nonignored working files without authentication attempts. Git history still contains the old note. Current credential validity is unknown. [Design system verification](/Users/Craig/Developer/Projects/moc-console/docs/design-system-agent-notes.md)

### AUTH-01 — Failed logout leaves session state inconsistent

Source IDs include Q015 / CEDAR-01. The reported priority is P2.

A failed sign-out left the interface in a partial signed-out state and needed to restore a coherent session and workspace gate. The correction uses the provider and shared sign-out action so consumers receive consistent recovery behavior.

The correction is implemented and locally verified. The inventory records 31 focused tests and a production-browser check for this slice. Supporting evidence includes the central inventory, [sign-out hook tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/hooks/use-sign-out.test.ts), [sign-out browser check](/Users/Craig/Developer/Projects/moc-console/test/scripts/console-signout.browser-test.js).

### AUTH-02 — Concurrent demotions remove every workspace manager

Source IDs include Q032 / HAPI-003 / HAUTH-01. The reported priority is P1.

Two managers each observed the other manager before demoting themselves, then both transactions committed and left no manager. Serialize manager-removal operations per workspace and recheck the invariant under that lock. Fixing only fresh bootstrap SQL is insufficient for an installed database.

The correction is implemented in the frozen membership/API batch, including a forward manager-integrity migration. The focused and combined local checks have passed. Supporting evidence includes independently reproduced local PostgreSQL transactions in the central and auth inventories, [manager integrity migration](/Users/Craig/Developer/Projects/moc-console/neon/database/workspace-manager-integrity.sql), [manager integrity integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/workspace-manager-integrity.integration.test.ts).

### AUTH-03 — Viewer interfaces advertise mutations that the API rejects

Source IDs include Q063 / HARCH-05 / HCON-11. The reported priority is P2.

Viewer sessions received enabled Request, Equipment, Checklist, and Venue mutation entry points, including editable fields, status controls, Add, Save, and Delete. Server rejection prevented the durable mutation but left a misleading and failing workflow. Derive capabilities once per feature and apply them to every mutation entry point and hook action using the existing Booking gating pattern.

The correction is implemented in the role/capability batch. The historical enabled-control recheck predates the frozen correction and remains useful reproduction evidence. Supporting evidence includes [Console inventory](/Users/Craig/Developer/Projects/moc-console/output/playwright/hcon-inventory.json), receipt `hcon-batch4-current.result.txt`, [Equipment editor](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/equipment/use-equipment-editor.ts), [Venue clock/permission tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/features/venues/venue-clock-permissions.test.tsx).

### AUTH-04 — An already signed-in user cannot accept a new workspace invitation

Source IDs include HAUTH12 / HAUTH-12. The reported priority is P2.

An authenticated member of workspace A followed an invitation email for B and was redirected to Overview without consuming the invitation. Admission happened only during session creation, so refresh retained the old directory until manual sign-out and reauthentication. Add an idempotent authenticated invitation-admission path for the verified current identity before refreshing the workspace directory.

The correction is implemented. The auth receipt records 67 focused tests, 13 actual local auth-flow tests, and seven additional PostgreSQL auth-boundary tests. The auth-admission production browser check also passed. The final sequential Console gate has passed. Supporting evidence includes actual local auth handler and PostgreSQL proof in the [saturation receipt](/tmp/moc-hauth-saturation.DqwSq5/saturation-receipt.json) and [invitation result](/tmp/moc-hauth-saturation.DqwSq5/existing-session-invitation.json), [application entry](/Users/Craig/Developer/Projects/moc-console/apps/console/src/App.tsx), [admission browser check](/Users/Craig/Developer/Projects/moc-console/test/scripts/console-auth-admission.browser-test.js).

### AUTH-05 — OAuth callbacks lose their initiating actor, workspace, or provider

Source IDs include Q118, its actor extension, Q127 / HOAUTH01, Flint-1, and SLATE-2. The master inventory tracks these at P2. Flint assigns P1 to the wrong-workspace consequence.

A Connect attempt started in workspace A completes against the workspace selected when its callback returns. Selecting B in another tab therefore attaches the grant to B. A matching state also remains usable after the initiating Alice session changes to Bob, recording Alice's grant as connected by Bob. An abandoned Zoom pending flag can consume a valid YouTube callback first and strip its code/state when that unrelated Zoom attempt rejects it. Bind the pending attempt to the verified actor/session, workspace, provider, and generation, consume only its matching callback, and reauthorize that captured scope at exchange.

These findings are confirmed for both providers. The current OAuth integration and production-browser checks passed for both providers. Supporting evidence includes [Flint's OAuth scope probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/oauth-scope-probe.json), [Slate's production OAuth flow](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/oauth-workspace.log), and [OAuth boundary results](/tmp/moc-oauth-audit.jgbxEc/oauth-boundaries.json).

### AUTH-06 — Late OAuth operations undo a newer connection decision

Source IDs include Q128 / HOAUTH02. The reported priority is P1–P2.

A held provider exchange can finish after a successful disconnect and reconnect the workspace. A held older revoke can finish after a replacement exchange and delete the new connection. Zoom's stale revoke can also clean up replacement meetings. The current operations lack a persisted generation/CAS contract around provider awaits. Capture the provider/workspace operation generation, retain a disconnected tombstone, and condition final connection writes and dependent cleanup on current ownership.

The lifecycle integration tests cover connection generations and delayed revocation for both providers. Supporting evidence includes the actual handler/store fixtures in [OAuth boundary results](/tmp/moc-oauth-audit.jgbxEc/oauth-boundaries.json) and [their execution log](/tmp/moc-oauth-audit.jgbxEc/oauth-boundaries.log), plus the [OAuth connection store](/Users/Craig/Developer/Projects/moc-console/apps/api/server/integration-oauth-store.ts).

### AUTH-07 — Read-only stream responses disclose encoder credentials

Source IDs include Q145 / PC09. The reported priority is P1.

An actual Viewer role with can_read enabled and can_create disabled receives streamKey and ingestionUrl from the normal stream API operation. The UI requires can_create before revealing those fields, so the server projection bypasses the intended capability boundary. Legacy provider-record responses expose the same fields. Enforce secret authorization in every list/get projection or expose setup secrets through a separately authorized operation, retaining the normal data needed by permitted readers.

The finding is confirmed through real role/RLS/API execution. The current YouTube contract check verifies viewer redaction, update-only edit behavior, and authorized encoder access. Supporting evidence includes [PC09 in the final provider boundary receipt](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json), [stream projections](/Users/Craig/Developer/Projects/moc-console/apps/api/server/platform/streams.ts), and [legacy provider-record projections](/Users/Craig/Developer/Projects/moc-console/apps/api/server/provider-records.ts).

## Notifications and recipient lifecycle

### NOTIFY-01 — Durable claims need atomic eligibility and fenced completion

Source IDs include Q010, Q048 / HAUTH-05, Q069 / HAUTH-07. The reported priority is P1–P2.

Claims must recheck `next_attempt_at` atomically, and every completion must belong to the current lease. An expired delivery worker's late 429 could change a newly reclaimed row back to pending. The newer worker then sent successfully but updated zero rows, enabling a duplicate retry. Telegram webhook complete/fail had the same missing-generation problem. Return a claim token and require it on all success, failure, and progress writes, checking the affected-row result.

Q010 was previously verified. Delivery and webhook fencing are implemented and locally verified. Supporting evidence includes local PostgreSQL/fake-HTTP proof in auth findings, [notification worker receipt](/tmp/moc-notifications.B38Syz/receipt.json), [delivery store](/Users/Craig/Developer/Projects/moc-console/apps/api/server/notifications/delivery-store.ts), [queue claim integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/notifications/queue-claims.integration.test.ts).

### NOTIFY-02 — Failed follow-up edits and cleanup are acknowledged as complete

Source IDs include Q033 / HAUTH-02, Q034 / HAUTH-03. The reported priority is P1–P2.

A retryable follow-up edit/reply failure was swallowed, so the outbox marked the event dispatched. Deletion also tombstoned the original after both the actual delete and safe fallback edit failed. The live original was excluded from all future repairs. Persist progress and retry state, propagate retryable failures, and mark remote cleanup complete only after a safe confirmed outcome.

The correction is implemented and locally verified. Supporting evidence includes injected-I/O reproductions in auth findings and the [notification worker receipt](/tmp/moc-notifications.B38Syz/receipt.json), [follow-ups](/Users/Craig/Developer/Projects/moc-console/apps/api/server/notifications/follow-ups.ts), [durable notification integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/notifications/durable-notifications.integration.test.ts).

### NOTIFY-03 — Delivery authority persists after recipient removal or unlinking

Source IDs include Q070 / HAUTH-06, Q071 / HAUTH-08, Q072 / HAUTH-09. The reported priority is P1–P2, privacy. Q124 / Flint-3 / SLATE-1 is the open group-destination extension at P2.

Persisted DM routes joined users without requiring current workspace membership, so removed members received future private titles. Queued DMs also kept sending to a stored chat after Telegram unlink. Unlinking left outstanding bearer link tokens usable, permitting a previously issued token to attach another Telegram account without a new Console action. Recheck current membership/read access and current chat binding before delivery, cancel stale destinations, and revoke outstanding link tokens in the unlink transaction.

A queued group announcement that received a retryable provider failure still sends after an administrator disables that registered group. Delivery eligibility validates current DM membership/link state but omits the equivalent current group registration, active/removed state, and topic/route constraints. Revalidate the group destination at delivery/retry and reconcile a send that races with revocation using an explicit cancel/pause policy. Repair tests also exposed PostgreSQL bigint topic IDs arriving as strings and being omitted from outbound Telegram requests. The frozen correction normalizes exact safe integers and isolates malformed legacy jobs so the next valid destination can still send.

Q124 is implemented and frozen with 142 tests across 19 files. Destination checks, late-send cleanup, exact safe-integer topic transport, and malformed-job isolation have focused coverage. The current migration and production Telegram gates passed, including review and resume for older records with missing provenance. Supporting evidence includes actual local PostgreSQL and fake-Telegram proof in auth findings, [notification worker receipt](/tmp/moc-notifications.B38Syz/receipt.json), [delivery eligibility](/Users/Craig/Developer/Projects/moc-console/apps/api/server/notifications/delivery-eligibility.ts), [unlink integrity integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/telegram-unlink-integrity.integration.test.ts). Fresh evidence includes [Flint notification probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/notification-probe.json) and [Slate delivery probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/delivery-probe.log).

### NOTIFY-04 — A queued creation announcement outlives deletion of its entity

Source IDs include Q089 / HAUTH-10. The reported priority is P1–P2, privacy.

A creation send received 429. The requester then deleted the entity. Deletion saw no sent original and completed, but the original queued delivery later retried and posted the deleted private title. Cancel pending entity deliveries transactionally, check entity eligibility before sending, and clean up a late success that races with deletion.

The correction is implemented and locally verified. Supporting evidence includes [late-delete result](/tmp/moc-hauth.G7isiV/late-delete.json), [notification worker receipt](/tmp/moc-notifications.B38Syz/receipt.json), [delivery cleanup](/Users/Craig/Developer/Projects/moc-console/apps/api/server/notifications/delivery-cleanup.ts).

## Scheduling and calendar semantics

### SCHED-01 — Occurrence-only follow-up edits change the series and reopen with the wrong value

Source IDs include Q035 / HSCHED-01, Q088 / HSCHED-14. The reported priority is P1–P2.

Changing This message from a 60-minute to a 120-minute delay wrote an unbounded series change. Three later occurrences all moved to 120 minutes, while the primary revision stayed at 1. Reopening the editor still showed the schedule master's obsolete 60-minute value. Store occurrence-specific intent, update only its eligible child, advance the relevant edit revision, and initialize the editor from the selected occurrence's effective value.

The correction is implemented in the frozen scheduled-message batch. The focused and combined local checks have passed. Supporting evidence includes real PostgreSQL and view-model probes in the domain catalog, [scheduled integrity migration](/Users/Craig/Developer/Projects/moc-console/neon/database/scheduled-message-integrity.sql), [view model](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/scheduled-messages/scheduled-message-view-model.ts).

### SCHED-02 — Scheduled deletion loses cleanup retry and validates a stale pre-lock revision

Source IDs include Q036 / HSCHED-02, Q085 / HSCHED-11. The reported priority is P1–P2.

After initial cancellation, Retry excluded cancelled occurrences, returned no targets, and reported success while failed Telegram cleanup remained failed. Separately, deletion compared its expected revision with a snapshot read before acquiring the row lock, accepting revision 1 after a competing editor committed revision 2. Include cancelled targets that still require cleanup, requeue their existing delete identity, and validate the selected row freshly under its lock.

The correction is implemented in the frozen scheduled-message batch. The focused and combined local checks have passed. Supporting evidence includes independent current-revision retry and two-client lock-wait PostgreSQL proofs in the domain catalog, [scheduled-message handler](/Users/Craig/Developer/Projects/moc-console/apps/api/server/scheduled-messages/handler.ts), [scheduled integrity integration tests](/Users/Craig/Developer/Projects/moc-console/test/neon/scheduled-integrity.integration.test.ts).

### SCHED-03 — Minute-precision scheduling is backed by an hourly dispatch boundary

Source IDs include Q037 / HSCHED-03, Q108 / HSCHED-03 extension. The reported priority is P2.

Send now creation queued a delivery without invoking the synchronization used by manual occurrence Send. Automatic preparation ran hourly, so a 10:05 message or minute-based follow-up could first dispatch at 11:00. Synchronize the created Send now occurrence and configure due-work dispatch at a cadence consistent with the UI's accepted precision, preserving idempotent claims.

The correction is implemented in the frozen scheduled-message batch. This status covers local source/configuration. Deployed scheduling cadence remains unverified. Supporting evidence includes source/control-flow and local queue-state proof in the domain catalog, [handler](/Users/Craig/Developer/Projects/moc-console/apps/api/server/scheduled-messages/handler.ts), [Neon configuration](/Users/Craig/Developer/Projects/moc-console/neon/config.ts), [scheduled function](/Users/Craig/Developer/Projects/moc-console/neon/functions/scheduled-messages.ts). No deployed cron or hour-long live dispatch experiment was performed.

### SCHED-04 — Date-only filters exclude valid local calendar boundaries

Source IDs include Q020 / BM-01. The reported priority is P2.

Date filters excluded items later on the selected end day and could shift the start date through UTC conversion. Reuse one local-calendar predicate for Request, Stream, and Zoom date filtering, with an inclusive selected end day and explicit daylight-saving behavior.

The correction is implemented and locally verified. The inventory records 24 focused tests including DST and a desktop-browser check. The later maintained date-filter browser gate also passed. Supporting evidence includes [calendar range utility](/Users/Craig/Developer/Projects/moc-console/packages/utils/src/calendar-date-range.ts), [calendar date-filter tests](/Users/Craig/Developer/Projects/moc-console/test/packages/utils/src/calendar-date-filter.test.ts), [date-filter browser check](/Users/Craig/Developer/Projects/moc-console/test/scripts/console-date-filters.browser-test.js).

### SCHED-05 — Time-derived views freeze or omit events that still overlap today

Source IDs include Q038 / HSCHED-04, Q040 / HARCH-01, HSCHED-16. The reported priority is P2.

Agenda filtered venue bookings only by start date, omitting an overnight/multi-day booking still in progress. Venue booking phases could freeze when polling returned unchanged data. Mounted Schedule memos also kept yesterday's completed row and Today label after 23:59 became 00:01. Feed the shared clock/day key into time-dependent derivations, preserve explicitly selected dates, and include events whose effective interval still overlaps the relevant day.

The correction is implemented in the time-derived-state and scheduling batches. The focused and combined local checks have passed. Supporting evidence includes the central and domain inventories, [schedule events](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/schedule/schedule-events.ts), [Schedule hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/schedule/use-schedule.ts), [Venue provider](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/venues/venue-bookings-provider.tsx).

### SCHED-06 — A crashed in-flight resend becomes eligible to send again

Source IDs include Q073 / HSCHED-09. The reported priority is P1.

An in-flight resend retained the occurrence's sent state. After a crash, lease recovery only quarantined sending occurrences, so generic claims retried the resend and could duplicate the remote post. Track send/resend operation uncertainty explicitly and quarantine an unknown remote outcome before generic reclaim.

The correction is implemented and locally verified. Supporting evidence includes real PostgreSQL crash/expiry proof in the central/domain inventories, [notification worker receipt](/tmp/moc-notifications.B38Syz/receipt.json), [scheduled delivery](/Users/Craig/Developer/Projects/moc-console/apps/api/server/scheduled-messages/delivery.ts).

### SCHED-07 — Attendance creation accepts a message the preview already knows cannot send

Source IDs include Q107 / HSCHED-18. The reported priority is P2.

A 2,900-character body plus 40 named attendees exceeded Telegram's rendered text limit. Preview reported that error, but creation remained enabled and the API validated the body without the initial rendered roster, persisting a deterministically terminal delivery failure. Gate review/create on the complete preview and validate the initial rendered message server-side while keeping the draft available for correction.

The correction is implemented in the frozen scheduled-message batch. The focused and combined local checks have passed. Supporting evidence includes provider/pure-function probe in the domain catalog, [scheduled payload](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/scheduled-messages/scheduled-message-payload.ts), [payload tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/features/scheduled-messages/scheduled-message-payload.test.ts).

### SCHED-08 — Independent attendee responses conflict through one shared occurrence revision

Source IDs include Q109 / HSCHED-19. The reported priority is P2.

Two members began valid RSVP flows from the same unchanged message. A's answer incremented the occurrence revision, causing B's answer to fail with Message changed despite unchanged content and group choices. Separate editable content/group revision from other attendees' response updates, or validate the meaningful response contract without rejecting independent roster activity.

The correction is implemented in the frozen scheduled-message batch. The focused and combined local checks have passed. Supporting evidence includes two-member PostgreSQL proof in the domain catalog, [attendance flow](/Users/Craig/Developer/Projects/moc-console/apps/api/server/scheduled-messages/attendance-flow.ts), [scheduled integrity integration tests](/Users/Craig/Developer/Projects/moc-console/test/neon/scheduled-integrity.integration.test.ts).

## Provider integration

### PROVIDER-01 — Sparse synchronization erases saved provider metadata

Source IDs include Q057 / HSCHED-07 and HSCHED-08. The reported priority is P1.

Normal YouTube sync omitted stream credentials, category, tags, and playlist, but the platform upsert replaced them with null or an empty array. Zoom's sparse sync similarly reset stored recurrence. Real local platform operations confirmed the YouTube values disappearing. Apply defaults only on insert, preserve fields absent from an update payload, and use consistent sparse-row semantics in Console and server sync.

The correction is implemented and locally verified. The final Streams receipt confirms optional-field preservation plus explicit insert-only/versioned sync intent. Legacy omitted metadata remains compatible. Supporting evidence includes the domain catalog, [stream platform operations](/Users/Craig/Developer/Projects/moc-console/apps/api/server/platform/streams.ts), [sync integration tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/platform/streams-sync.integration.test.ts).

### PROVIDER-02 — YouTube full-part edits overwrite concurrent untouched fields

Source IDs include Q028 / contract sweep. The reported priority is P2. PC12 is a confirmed open P2 manifestation at the video-metadata endpoint.

YouTube updates sent stale full-part snapshots that included untouched fields, allowing unrelated concurrent provider changes to be overwritten. Preserve sibling values, compare locally relevant versions, use provider conditional updates where supported, and patch local persistence by intent. Empty tag clearing must remain distinguishable from an omitted untouched tag field.

The video metadata helper reads a snippet, copies untouched title/description/category siblings, and performs videos.update without a provider conditional version. A concurrent provider title change between GET and PUT is overwritten by a tag-only local edit. Extend the existing conditional and field-intent contract to this endpoint and re-read/reject stale edited fields deliberately.

The earlier liveBroadcast If-Match correction remains verified. The YouTube contract fixture verifies conditional video-metadata updates and actionable provider conflict handling. PC13 remains a disproved hypothesis and passing control. Supporting evidence includes the central and domain inventories, [stream mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-streams.ts), [provider edit integrity tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/data/provider-edit-integrity.test.ts). Fresh evidence includes [provider contract findings](/tmp/moc-provider-contract.J9VcmN/findings.md), [metadata race results](/tmp/moc-provider-contract.J9VcmN/pass-three.json), and [final provider boundary results](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json).

### PROVIDER-03 — Playlist editing reports success without changing provider membership

Source IDs include Q054 / HSCHED-06. The reported priority is P2.

Changing Playlist, including selecting None, updated local `playlist_id` but made no `/playlistItems` mutation. Console therefore reported success while YouTube retained the old membership. Perform the intended add/remove/move operation and persist its confirmed outcome with idempotent membership retry semantics.

The correction is implemented and locally verified. The final Streams receipt includes provider playlist operations and retry coverage. Supporting evidence includes provider-fixture request capture in the domain catalog, [stream mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-streams.ts), [playlist membership tests](/Users/Craig/Developer/Projects/moc-console/test/apps/console/src/data/youtube-playlist-membership.test.ts).

### PROVIDER-04 — Zoom recurrence defaults and type mapping change meeting intent

Source IDs include Q053 / HSCHED-05, Q086 / HSCHED-12. The reported priority is P1–P2.

Recurring create omitted both end count and end date, invoking the provider's documented one-occurrence default despite the continuing Repeat UI. Sync also mapped type 3, recurring without fixed time, to scheduled. Only type 8 was recognized as recurring. Send an intentional end policy, preserve it on unrelated edits, and map existing provider types 1/2/3/8 to the corresponding domain enum in both sync paths.

The correction is implemented in the final Streams batch. The focused and combined local checks have passed. Supporting evidence includes provider fixture and mapper probes in the domain catalog, [Zoom mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-zoom.ts), [Zoom sync](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/zoom-meeting-sync.ts). The end-policy consequence derives from the official provider contract cited by the domain hunter, no live meeting was created.

### PROVIDER-05 — Authorization and error typing prevent recovery UI

Source IDs include Q074 / HSCHED-10, Q105 / HSCHED-15. The reported priority is P2.

Zoom requested list-meetings permission but used direct get-meeting reconciliation requiring the separate granular read scope. Existing grants therefore needed a reconnect path. YouTube create cleanup also replaced a typed `reauth_required` error with plain Error, dropping status and needsConnection so consumers missed the reconnect state. Request/configure the capabilities actually used and preserve structured provider errors across cleanup.

The correction is implemented and locally verified. The final Streams receipt covers typed failure preservation and the required Zoom grant. Zoom Marketplace configuration and existing-user reconnection remain external requirements. Supporting evidence includes source/official-contract trace and injected structured 401 probe in the domain catalog, [Zoom OAuth hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/streams/use-zoom-oauth.ts), [provider error type](/Users/Craig/Developer/Projects/moc-console/apps/console/src/lib/provider-request-error.ts), [provider-failure API tests](/Users/Craig/Developer/Projects/moc-console/test/apps/api/server/provider-failure.test.ts).

### PROVIDER-06 — Thumbnail selection accepts files the provider proxy rejects

Source IDs include Q087 / HSCHED-13. The reported priority is P2.

The UI and blob-fetch path accepted and advertised images up to 10 MiB, but the upload proxy rejected decoded thumbnails above 2 MiB. A 3 MiB image appeared ready yet could not be applied, potentially after the stream itself had been created. Align provider-bound validation/copy with the actual cap or transform images below the cap before treating them as ready. Distinguish any larger preset-storage allowance explicitly.

The correction is implemented in the final Streams batch, with provider-bound thumbnail limits aligned. The focused and combined local checks have passed. Supporting evidence includes byte-identical file/proxy probe in the domain catalog, [thumbnail field](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/streams/stream-thumbnail-field.tsx), [blob-fetch utility](/Users/Craig/Developer/Projects/moc-console/packages/utils/src/blob-fetch.ts), [YouTube proxy](/Users/Craig/Developer/Projects/moc-console/apps/api/server/routes/youtube-proxy.ts).

### PROVIDER-07 — Incomplete provider snapshots become authoritative editable records

Source IDs include Q123 / Flint-5, Q130 / PC01, Q134 / PC02, Q136 / PC04, Q142 / PC05, and Q123's PC10 finite-series extension. Q130 is confirmed at P1–P2 after actual API persistence and worker-role proofs. The other tracked facets are P2.

Zoom adoption omits recurrence, settings, and passcode. An external recurring meeting becomes recurrenceType none and loses later Overview occurrences. Provider waiting-room/mute false, continuous-chat true, and an external passcode become local defaults true/true/false/null. Normal list sync also overwrites a complete 750-character agenda with the provider's 250-character summary in both Console and cron paths. Full detail verification of an existing finite series discards its end policy, so Overview invents dates beyond the provider's last occurrence.

New external YouTube adoption similarly presents unhydrated tags/category/setup as empty values. Adding one tag can replace an existing provider tag that the editor never displayed. Changing a broadcast binding from ingestion stream A to B also retains A's key/address beside B's ID. Hydrate authoritative editable fields and identity-dependent setup before publishing them as known. Model recurrence termination, distinguish unknown/summary data from complete fields, and invalidate or hydrate credentials when their binding changes. Preserve the working omitted-field and stale-version protections for unchanged identities.

The provider fixtures verify canonical YouTube metadata and Zoom meeting details after adoption, including full agendas and finite recurrence. The current local bootstrap includes the recurrence schema. Supporting evidence includes [first provider/API results](/tmp/moc-provider-contract.J9VcmN/pass-one.json), [final boundary results](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json), [the field-contract handoff](/tmp/moc-provider-contract.J9VcmN/findings.md), [Console Zoom mapping](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/zoom-meeting-sync.ts), and [worker meeting mapping](/Users/Craig/Developer/Projects/moc-console/apps/api/server/streams/meeting-row.ts).

### PROVIDER-08 — Saved local provider intent disagrees with the confirmed result

Source IDs include Q135 / PC03, Q143 / PC06, Q144 / PC07, and Q146 / PC11. The reported priority is P2.

Selecting Category None persists local null while the provider retains category 22. Empty start time sends the provider a resolved current time while local storage retains null, omitting the new stream from Overview. Switching weekly days 2,4 to monthly sends monthly day 2 while storing 2,4, which produces no local occurrence. Blank weekly/monthly day defaults also differ between provider and Overview. During stream creation, a metadata PUT 503 is swallowed while requested tags/category are persisted as applied and the operation reports success.

Resolve supported provider semantics before submission, normalize recurrence fields by type, and persist the canonical confirmed result. Keep durable creation identity when a secondary step partially fails, and expose recoverable partial state for unapplied metadata. A success response must represent the confirmed provider outcome.

The current provider fixtures verify canonical persistence, partial-success recovery, and explicit warning states. Supporting evidence includes [canonical-field and partial-failure results](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json), [stream mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-streams.ts), [Zoom mutations](/Users/Craig/Developer/Projects/moc-console/apps/console/src/data/mutate-zoom.ts), and [Overview recurrence projection](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/overview/overview-meeting-occurrences.ts).

### PROVIDER-09 — Channel replacement retains data owned by the previous connection

Source IDs include Q129 / SLATE-5 and its PC08 preset extension. The reported priority is P2.

The runtime YouTube connection store replaces the channel without retiring its old unfinished Streams and pending announcements, bypassing the existing schema routine's retirement invariant. The old records remain actionable until later sync removes them. Channel replacement also retains the previous channel's playlist preset, seeding a foreign channel-specific destination into the next creation form. Compare the locked old/new provider identity within replacement, retire unfinished old-channel resources and pending announcements, preserve completed history, and clear or revalidate provider-scoped defaults. Same-channel token refresh should preserve valid defaults.

The retained rows, notifications, and preset are confirmed. The current connection-lifecycle suite verifies retirement of old unfinished rows and reset of the old playlist preset. A later private-playlist rejection remains an inferred external consequence. Supporting evidence includes [Slate's replacement probe](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/youtube-replacement-probe.log), [PC08 in the final boundary receipt](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json), and the [runtime OAuth store](/Users/Craig/Developer/Projects/moc-console/apps/api/server/integration-oauth-store.ts).

### PROVIDER-10 — Playlist options stop after the first provider page

Source IDs include Q147 / PC14. The reported priority is P2.

The channel-playlist helper requests maxResults 50 once and discards nextPageToken. A fixture with 51 playlists returns only 50 options and makes the last valid playlist unreachable as a new selection. Follow provider pagination using the existing repository pattern and retain the resource's current error/retry behavior. The separately paginated playlist-membership lookup remains a passed control.

The YouTube contract fixture verifies that the option list includes subsequent playlist pages. Supporting evidence includes [PC14 provider calls/results](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json) and the [YouTube option helper](/Users/Craig/Developer/Projects/moc-console/apps/console/src/lib/youtube-api.ts).

## Public forms and broadcast playback

### PUBLIC-01 — Read-only tracking summaries omit submitted information

Source IDs include Q018 / R3-02. Related candidate Q097. The reported priority is P2.

Tracking summary omitted requested equipment and free text that staff or the requester needed to inspect. The correction reuses the shared submitted-details summary. A later visual observation also identified missing Who/What/When/Where/Why/How/flow and Venue event details. The current implementation renders the shared Request details summary and Venue Event row, preserving the additional submitted information in the read view.

The correction is implemented and the Request view browser gate passed. Current tracking source renders the Request details summary and Venue Event row. Q097 was initially a candidate extension and is retained here as addressed. The combined local gates have passed. Supporting evidence includes the central inventory, [Request details summary](/Users/Craig/Developer/Projects/moc-console/apps/request/src/features/components/request-details-summary.tsx), [requested equipment summary](/Users/Craig/Developer/Projects/moc-console/apps/request/src/features/components/requested-equipment-summary.tsx), [tracking-result tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/components/tracking-result.test.tsx).

### PUBLIC-02 — Booking date validation and picker calendars disagree with the intended date

Source IDs include Q019 / R3-03, Q077 / HPUB07, HUP-PUB08 selected-month observation. The reported priority is P2.

Past Booking/Venue dates passed form steps and failed later with an opaque API error. Venue-day disabling used the visitor's browser zone and could disagree with the venue/workspace day, disabling a still-future New York date for an Auckland visitor. The shared DateSlotPicker also opened the current month when editing a selected date in another month. Editing 15 December displayed November while showing December times. Validate dates at the first and final steps, derive the calendar day in the booking's zone, and initialize controlled month navigation from the selected value while preserving deliberate browsing.

Q019 and the venue-timezone/selected-month extensions are implemented and locally verified in the public protocol and view batches. Supporting evidence includes the central inventory, [DateSlotPicker](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/date-slot-picker.tsx), [calendar navigation hook](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/form/use-date-slot-picker-calendar.ts), [date-slot calendar tests](/Users/Craig/Developer/Projects/moc-console/test/packages/ui/src/hooks/use-date-slot-picker-calendar.test.ts). The central inventory uses **HUP-PUB02** for Broadcast title visibility and **HUP-PUB08** for the selected-month finding, these must remain separate.

### PUBLIC-03 — Playback promises and queue mutations can restart or strand media

Source IDs include Q004. The reported priority is P2.

Broadcast playback needed to cancel a pending play attempt, handle removal of a paused item, and recover from media failure on Retry. Tie asynchronous play completion to the current attempt/item and keep active/paused state coherent when the queue changes.

The correction was verified before the later repair waves. Supporting evidence includes the central inventory, [playback hook](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/features/use-broadcast-playback.ts), [playback tests](/Users/Craig/Developer/Projects/moc-console/test/apps/broadcast/src/features/use-broadcast-playback.test.ts).

### PUBLIC-04 — Truncated recording titles conceal which recording is selected

Source IDs include Q075 / HUP-PUB02. The reported priority is P2.

Queue and active-recording titles could share the same truncated prefix with no full-text path usable by touch. A listener could not distinguish recordings reliably. Wrap meaningful titles or expose their full text through the existing accessible primitives without relying on hover alone.

The correction is implemented and the Broadcast production browser gate passed. The combined local gates have passed. Supporting evidence includes the central inventory, [queue item](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/features/broadcast-queue-item.tsx), [now playing](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/features/broadcast-now-playing.tsx).

## Verification tooling

### VERIFY-01 — Legacy migration rehearsals omit dependencies required by current fixtures

Source IDs include Q131, Flint-8, and SLATE-6. The reported priority is P2.

Three maintained upgrade rehearsals fail after applying older migration subsets and then invoking current fixtures. Item Discussion lacks equipment.updated_at and entity_creation_receipts. Notification Attribution and scheduled-v2 lack claim_token, and the scheduled render bridge calls obsolete claim/completion signatures. Fresh bootstrap and replay of the nine forward files passed separately. Update each rehearsal's current-contract stage in dependency order while preserving its historical parity and idempotence assertions.

The Q131 dependency and claim-bridge changes are implemented through the shared current-contract entrypoint. Fresh bootstrap, all seven maintained rehearsals, and the current configured database suites passed. Supporting evidence includes [Slate's migration results](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/three/output/audit-slate/migration-results.json), [Flint's scheduled-v2 failure](/var/folders/ts/b7d_z89x13j42qk22hrzy9pc0000gn/T/moc-inspection.3c_g73ii/one/output/audit/scheduled-v2-integration.log), and the maintained [Item Discussion](/Users/Craig/Developer/Projects/moc-console/test/scripts/item-discussion.integration.sh), [Notification Attribution](/Users/Craig/Developer/Projects/moc-console/test/scripts/notification-attribution.integration.sh), and [scheduled-v2](/Users/Craig/Developer/Projects/moc-console/test/scripts/scheduled-v2.integration.sh) rehearsals.

## Lower-priority confirmed issues

These observations remain part of the catalog even when their correction can share a nearby implementation. Their consequences concern smaller usability and maintenance issues.

| Aliases | Finding and smallest useful correction | Status and evidence |
| --- | --- | --- |
| Q079 / HCON-07 | Archived Booking renders the raw enum `archived` because the current value is absent from status items. Include the readable current label independently of selectable transition actions. The confirmed issue concerns display of the existing archived state. | Implemented and locally verified. Current items include the readable archived value. Console `hcon-batch2.result.txt`. [status Select](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/equipment/booking-status-select.tsx). |
| Q081 / HUP-PUB05 | Broadcast empty, missing, and error whole pages use only h2. Use the existing EmptyState heading-level API to provide the page h1. This HUP-PUB05 label was also used for Q103's responsive header observation. Those are separate evidence items. | Implemented and locally verified. Current whole-page empty/error states specify h1. Central inventory. [Broadcast screen](/Users/Craig/Developer/Projects/moc-console/apps/broadcast/src/screens/public-broadcast-screen.tsx). |
| Q082 / HARCH06 | Telegram copy feedback duplicates the shared hook and an old timer can clear a newer copy result. Reuse the shared copy-feedback lifetime. | Implemented and locally verified. Current source uses the shared copy-feedback hook. Central inventory. [Telegram linking hook](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/account/use-telegram-link.ts). |
| Q084 | `request-share-utils.ts` was 161 lines, above the repository's 150-line utility limit. Split coherent pure responsibilities using existing patterns. | Implemented. Screenshot orchestration is 111 lines and DOM cloning is a separate 47-line utility. The integrated local checks have passed. [Request share utility](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/requests/request-share-utils.ts), [DOM clone utility](/Users/Craig/Developer/Projects/moc-console/apps/console/src/utils/clone-element.ts). |
| Q098 | Tracking lookup 503 fallback says the submission could not be updated, misdescribing the action. Use context-appropriate lookup failure copy in the shared fallback path. | Implemented and locally verified. Current SDK fallback distinguishes load, delete, and update. Central inventory. [tracking lookup tests](/Users/Craig/Developer/Projects/moc-console/test/apps/request/src/features/use-tracking-lookup.test.ts). |
| HCON16 / HCON-16 | Opening allocated Equipment from a Booking loses the source context. Back then goes to the Equipment list and loses the return path to the originating Booking. Pass the existing detail-link navigation state. | Implemented and locally verified. Current row supplies detail-return state. Console `hcon-batch6.result.txt`. [Booking item row](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/equipment/booking-item-row.tsx). |
| HCON17 / HCON-17 | Equipment/Booking sort-only changes do not expose Reset because active-filter detection ignores sort. Include the existing non-default sort in reset availability. | Implemented and locally verified. Current active-filter predicates include sort field/direction. Console `hcon-batch6.result.txt`. [Equipment filters](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/equipment/use-equipment-filters.ts), [Booking filters](/Users/Craig/Developer/Projects/moc-console/apps/console/src/features/equipment/use-booking-filters.ts). |
| HUC007 | Notification-template disclosure chevrons wrap to a new left-aligned line on phones because the shared trailing slot becomes full-width. Compose the existing compact trailing slot with automatic basis and right alignment. | Implemented and locally verified. Current template row composes the compact trailing slot. Central inventory. [ListItemCard](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/display/list-item-card.tsx). |
| HUPPUB06 | A long URL in Alert overflows its text column at 320px. Add long-token wrapping to the shared alert text contract. | Implemented and locally verified. Current shared Alert wraps long tokens. Central inventory. [Alert](/Users/Craig/Developer/Projects/moc-console/packages/ui/src/components/feedback/alert.tsx). |

## Candidates and bounded observations

Some early candidates now have corrective source or a worker receipt. The entries below preserve the original evidence and describe the later correction separately.

| Aliases | Current evidence and required decision |
| --- | --- |
| Q050 / HCON-05 | A historical source candidate suggested that a versioned Checklist save could insert after deletion. The current update-only path and dedicated PostgreSQL integration fixture explicitly reject deleted runs and templates. Current deleted-row protection passed the configured PostgreSQL checks. The historical finding remains source-based. The discovery handoff contained the source trace, with the independent pre-fix PostgreSQL proof still requested. |
| Q067 / HUC001 | The initial Venue catalog overlap observation required a production-CSS recheck. The final six-view consumer matrix explicitly exercised the 320px rename controls and passed. The corrective disposition is locally verified. Supporting evidence is the [accepted consumer gate](/tmp/moc-fix-verify.6sfoso/accepted-console-browser.log). |
| Q068 / HUC002 | The initial Daily Quote Escape-focus observation required a frozen-source keyboard check. The final six-view consumer matrix explicitly verified opener focus after Escape and passed. The corrective disposition is locally verified. Supporting evidence is the [accepted consumer gate](/tmp/moc-fix-verify.6sfoso/accepted-console-browser.log). |
| Q083 / HARCH unused modules | Import-graph review identified MemberSearchPicker, StepIndicator, ItemActionsMenu, DataTable, the DocEditor file tree, NameDescriptionDialog, and Placeholder as potentially unreachable. Confirm dynamic entry points and any intended package API before removing them. Its current disposition is a cleanup candidate. |
| Q097 | Initially an unclassified tracking-summary extension. Current source and the public-view receipt now cover the Request details summary and Venue Event row. The implemented extension passed the Request view gate under PUBLIC-01. |
| Q099 / HUC003 | The initial route-flow candidate concerned no-group recovery linking to an ignored settings tab. Current composer source links directly to the Telegram route. The final consumer browser gate followed the recovery link to Telegram and passed. |
| Q100 | Tracking Edit/Cancel replacements left focus on BODY without immediate focus/announcement. Enter then Tab reached the expected field/action, so any remaining improvement is an announcement/focus-consistency issue. The earlier keyboard-blocker interpretation is withdrawn below. |
| Q110 / HUC004 | The initial P3 visual-label candidate concerned adjacent Role and Member type selectors both displaying Member. Both had correct ARIA names. Current UserCard composes visible Role and Member type FormField labels. The implemented labels passed the final consumer matrix. |
| Q111 / HUD stream options | Initially required frozen-source confirmation. The final Streams receipt explicitly records Category/Playlist option error recovery. The final Streams receipt and focused tests verify the implemented option recovery under UI-08. The combined production browser gates also passed, while provider failures remained fixture-controlled. |
| HCON-21 | One ArrowDown reorder produced an unchanged save and an Item moved announcement. The probe demonstrated only that single unchanged reorder attempt. Review keyboard semantics and no-op feedback without upgrading this bounded observation to a general keyboard blocker. |

## Withdrawn claims and deduplication decisions

- The worker SQL quote-escaping concern was withdrawn after actual readTracked-to-upsert controls returned exact ISO microseconds for both providers. Serialized probe output caused the apparent escaping. The [worker version control](/tmp/moc-version-contract.l3crjd/worker-version-proof.log) is a passing control.
- PC13's proposed partial title/tags retry conflict was disproved. Existing already-desired-value handling allowed the unchanged retry to converge. The [provider boundary receipt](/tmp/moc-provider-contract.J9VcmN/boundary-pass.json) records this passing control, along with topic-only Zoom omission and sparse exact-version controls.
- REQUEST-RENDER-NOTIFY reproduced synchronous Request-cache notifications during real React child rendering. The cache audit used production React and did not independently emit the development warning. The exact warning remains a bounded observation, detailed in the [cache report](/tmp/moc-cache-audit.20261118/report.md).
- The initial Q115 interpretation was corrected after source inspection confirmed the existing textbox role, multiline semantics, and generic accessible name. The confirmed P3 finding concerns forwarding the supplied contextual name to the editable surface.
- The claim that Tracking Edit/Cancel blocks keyboard navigation was withdrawn after Enter then Tab reached the correct field/action. Q100 retains only the narrower focus/announcement observation.
- The Streams/Scheduling hunter withdrew already repaired Zoom update-type omission and YouTube empty-tag/stale-field observations from its new-finding count. Their underlying edit contracts remain traceable through Q026–Q028 and DRAFT-04 / PROVIDER-02.
- Q032, HAPI-003, and HAUTH-01 identify the same last-manager race. Q063, HARCH-05, and HCON-11 are one missing-capability family. HARCH08 and HCON-22 are one active/archive authority failure. Q057 includes the two provider-specific sparse-sync consequences documented as HSCHED-07/08.
- Public, Equipment, Checklist, and scheduled-message ambiguous creation share CREATE-01, while their distinct durable boundaries and demonstrated outcomes remain listed. Notification lease fencing and crashed resend recovery remain separate because an unknown remote send outcome needs its own recovery policy.
- Historical failing receipts and later passing slice rechecks are retained together. Each receipt applies to the source and workflow it exercised.

## Outstanding acceptance work

The current source still needs a fresh blind panel. The last completed score applies to the earlier reviewed snapshot. Hosted migrations, provider calls and physical device operation remain outside the local verification.
