# Raasta reliability and verification matrix

This matrix records Phase 8 audit findings and Phase 4 finalization evidence. Node tests, Playwright browser tests, live-provider checks, and manual hardware/accessibility checks are listed separately; evidence in one category does not imply another.

## Application entry and recovery

## Initial natural-language journey discovery (Phase 8.1)

Root cause found in `App.processTranscript`: initial recognition was entirely local and only accepted a narrow combination of action, address/location, and bank/account keywords. The optional AI provider was only called after the journey already existed, so natural-language initial requests could not benefit from the established provider. Non-matches all received the same generic clarification.

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Ten supported bank-address paraphrases | Intent recognizer unit tests | All map to the one stable supported journey intent. |
| Move/address without a bank, generic bank question | Intent recognizer unit tests | Remain clarification; they do not create a journey. |
| Phone change, account open/close, licence address, house search | Intent recognizer unit tests | Return unsupported; no alternate journey is invented. |
| AI schema, supported ID, confidence threshold, clarification | Frontend and API unit tests | Malformed IDs rejected; low confidence or requested clarification cannot start. |
| Missing key/provider error/malformed response | Unit tests | Deterministic clarification remains available; source is marked fallback. |
| Sensitive content | API contract tests and App source path | API rejects before provider call; App skips remote discovery for locally detected sensitive phrases. |
| Voice and typed input | Playwright simulated transcript; App source inspection | Typed and simulated speech use the task flow; real microphone/browser speech was not tested. |
| Journey switch during discovery | App source inspection | Discovery session is invalidated on new-journey and open-history actions; no mounted UI race test. |
| Live AI behavior | Controlled Groq smoke test | A non-sensitive task plan and task-aware response succeeded; this does not establish sustained availability or model accuracy. |

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Fresh app shell without a key | API no-key unit test; local app browser smoke | API returns `AI_NOT_CONFIGURED`; the deterministic bank guide and response remained usable. |
| Existing saved journey and reload | Persistence adapter tests | Partial malformed-record restoration is tested; full browser refresh/history return was not repeated in this audit. |
| Completed journey / empty state / loading / recoverable error | Source inspection | UI branches exist; no automated component tests. |
| Startup without `.env` | API process startup | Started and logged deterministic fallback mode. |
| API/browser origin error | API test helper | Provider/network failure mapping is tested; deployed CORS behavior was not browser-tested. |

## Phase 4 dynamic task experience

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Demo login and main voice-first screen | Playwright Chromium | Login navigates to the existing task-entry screen. |
| Generated task and clarification/error handling | Playwright stubs and unit tests | Valid plans open the dynamic workspace; invalid plans remain on the landing screen; clarification handling is covered by unit tests. |
| Checkpoint completion/reopen, progress, next step | Playwright Chromium and unit tests | Workspace progress and next-pending checkpoint update correctly. |
| Task-aware context and conversation isolation | Playwright Chromium and unit tests | Current checkpoint state and task identity are sent; separate task histories do not cross. |
| Delayed task-chat response after checkpoint change | Playwright delayed mock | Responses are suppressed after both completion and reopening while the request is pending. |
| Existing bank journey fallback and chatbot | Playwright stubs and local browser smoke | Bank workspace, legacy journey context, checklist progress, and deterministic response fallback remain available. |
| Real Groq output | Live smoke test | One non-sensitive generated task and one contextual response succeeded; broader provider quality is unverified. |

## Conversation, AI, and privacy boundaries

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Bounded contextual follow-up | API unit test | Latest message, recent turn, and active journey step reach the injected provider together. |
| Empty/oversized/invalid context | API unit test | Rejected before provider call. |
| No API key, provider timeout, provider rate limit, malformed output | API unit tests | Safe errors; no provider details returned; no-key avoids provider call. |
| Invalid/invented action step | Backend and frontend unit tests | Suggestion is dropped while a valid message is retained. |
| Completion, reopen, navigation proposals | Frontend unit tests | Valid proposals map to existing domain actions; invalid state/target is rejected. |
| Journey changes during pending response | Snapshot unit test and App source guard | Stale response is discarded after session switch; stale proposals are suppressed after a same-journey mutation. |
| Typed follow-up / no-key fallback | Local browser with forced provider-unavailable response | Typed question produced a visible deterministic answer and an illustrative fallback status; intentional HTTP 503s produced browser resource warnings, not application exceptions. |
| Context after switching journeys / restored conversation isolation | Source inspection | Each journey owns its conversation; pending sessions are invalidated on journey switch. No mounted-app integration test. |
| Aadhaar/PAN/passport phrase handling | Frontend/backend/persistence unit tests | Named identity-number content is filtered locally and rejected by the API boundary. |
| Long numeric strings | Context and persistence unit tests | Redacted before provider context and before local persistence. |
| Secret exposure in frontend build | Built asset scan | No server-only `GROQ_API_KEY` or key-shaped `gsk_…` string found in `dist`. Git history could not be audited because project files are untracked in the current workspace. |
| Request volume | Rate-limiter unit test | 60 requests/minute per observed address, returns `429` and `Retry-After`, recovers after window. In-memory only; not distributed. |

## Voice interaction

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Browser microphone permission granted/denied/revoked | Manual supported-browser test | Not performed; no microphone permission was requested. |
| Speech recognition, final transcript, AI/fallback response and synthesis | Manual supported-browser test | Not performed. Shared pipeline and adapter paths were inspected; no claim of live voice verification. |
| Unsupported recognition / synthesis error / empty transcript | Source inspection | Fallback and visible-text paths exist; no browser/device matrix run. |
| Cancel/stale recognition callback | Adapter source inspection | Session IDs invalidate callbacks after cancellation; no fake-browser adapter tests yet. |
| Duplicate transcript / rapid mic clicks / speaking while responding | Source inspection | No automated lifecycle simulation; requires supported-browser validation. |

## Journey actions and persistence

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Complete current step, progress changes, undo | ActionExecutor unit test | Completion increments progress; undo restores previous step and progress. |
| Navigate without completion mutation | ActionExecutor unit test | Current step changes while completion count is unchanged. |
| Clarification does not mutate state | ActionExecutor unit test | Original step statuses remain unchanged. |
| “What does undo mean?” / “Can I undo that?” | ActionRecognizer regression test | Not treated as an undo command. |
| “Did I complete this step?” / negative progress update | ActionRecognizer regression test | Questions do not trigger mutations; explicit negative progress is recognized as reopening. |
| Corrupt neighbor in localStorage | Persistence adapter unit test | Valid journey is recovered; malformed record is skipped and a valid active journey is selected. |
| Identity message in saved conversation / long number | Persistence adapter unit test | Named identity phrase removed; long numeric string redacted. |
| Storage unavailable | Persistence adapter unit test | Load returns safely and reports storage unavailable. |
| Storage quota, invalid entire envelope, version migration | Source/docs review | Error handling and migration paths exist; quota and migration behavior do not yet have dedicated tests. |
| History switch, multiple journeys, completed restoration, refresh | Manual browser test | Not repeated in this audit. Journey delete is not implemented in the prototype. |

## Responsive design and accessibility

| Scenario | Verification | Evidence / status |
| --- | --- | --- |
| Mobile portrait/landscape, tablet, desktop layouts | CSS/source inspection | Responsive breakpoints are present; no actual viewport matrix was run. |
| Keyboard labels and status updates | Source inspection | Controls use labels; voice state now has a polite status announcement. |
| Roadmap dialog focus | Source inspection | Initial focus, Escape close, Tab containment, and focus return are implemented; not tested with a screen reader. |
| Contrast, zoom, touch targets, screen-reader experience | Manual accessibility review | No automated axe/contrast tooling or assistive-technology session was available. |
| Reduced motion | CSS inspection | `prefers-reduced-motion` override exists; no OS-level motion setting test. |

## Commands run for the Phase 4 finalization gate

Run after the latest edits:

```bash
npm test
npm run check
npm run build
npm run test:e2e
git diff --check
```

All five required commands passed. The Playwright suite contains 8 tests and stubs task/chat APIs; live AI results, real microphone tests, Docker runtime, and accessibility gaps are recorded separately in `KNOWN_ISSUES.md`.
