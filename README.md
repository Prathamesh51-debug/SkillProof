# SkillProof

**Make the skill yours.** Learn from your selected source code with guided AI lessons and adaptive practice questions. Use private device-only tutoring or approve individual cloud requests. SkillProof also includes a JavaScript practice workbench with executable checks.

[Open the live demo](https://skillproof-ec9cb.web.app). No account, installation or personal API key is needed for cloud tutoring. Choose **Try demo project**, create a learning session, then select **Cloud tutoring with approval** under **AI mode**. Review the payload, approve it, and send. Device-only tutoring requires a compatible Chrome profile with its model available.

Start with a small project, explain its original behavior, predict a result, repair an implementation and run authored checks. Optional Firebase coaching offers contextual hints. A different challenge disables in-app assistance, and a retention task opens 24 hours after a successful transfer attempt.

## Run locally

Use Node.js **24.12 or newer**, npm and desktop Chrome. The project was also exercised on the installed Node 24.11.1, which produced Firebase engine warnings; use the supported version for a fresh setup.

```powershell
cd D:\SkillProof
npm ci
npm run dev
```

Open **http://127.0.0.1:5195**. The page opens **Learn my code**. Use **Practice projects** for the three authored projects, executable checks and local learning records. These tools work without Firebase configuration.

For a local offline preview:

```powershell
npm run build
npm run preview
```

Open **http://127.0.0.1:5196** once online and wait for **offline ready**. Reload that same origin offline. Browser storage belongs to its origin: port 5195 and port 5196 have separate sessions.

## What is included

The header's **Dark / Light** button changes appearance across all screens and remembers your preference. The initial appearance follows your system.

**Learn my code** opens on the home page. Select **Try demo project** to load a small, bundled Python support-ticket workflow, or choose a project folder or individual source files. The grouped **Included files** view lets you select files and preview their contents. Choose a learning goal and **Create learning session**. Loading a demo, previewing source and saving a session work locally without Firebase.

In **Learn**, start with **Project overview**, follow a feature under **Feature flow**, then inspect conditions and edge cases under **Code details**. Add an optional focus such as “explain verification priority in simpler terms.” Every generated lesson cites exact source quotes. Open a citation to see the original file with line numbers and highlighted evidence. **Source coverage** shows the excerpts used. Lessons point out context that remains unknown.

Open **Practice** for questions about the project and advisory AI feedback on your answers. Set the question target, difficulty and styles in the learning settings, and edit the outline in **Practice settings** before generating the first question. Answer the question you receive, review the feedback and guide the next question if needed. Changed learning settings create a fresh session and preserve earlier records. Saved sessions resume with their lessons, selected source and practice history.

Lesson generation, questions and answer reviews support Firebase device-only tutoring or explicitly approved cloud requests. Import limits are 100 files, 40,000 source characters per file and 120,000 total. Device requests allow 16,000 characters of payload and cloud requests allow 180,000, including history. Requests include bounded source excerpts and recent context, with counts showing what was left out. Full source and history stay local. Inspect the selected code and exact payload for embedded secrets before approving cloud. Reimport to use source changes. **Download tutor backup** preserves tutor sessions separately from the authored-exercise backup in Settings.

Folder discovery scans filenames and sizes first. It skips dependency folders, caches, build output, hidden files, common credential filenames and lockfiles. No uploaded files are preselected or read automatically, even for a small folder or a single file. Check the files yourself using the path filter and paged source picker, then select **Read selected source files**. **Select visible files** explicitly selects only the current page. Additional folder exclusions are under **Advanced import options**. Actual character limits apply after reading.

- Shopping cart: quantities, per-line discounts, coupon boundaries and shipping rules.
- Room scheduler: half-open overlap, room-specific conflicts and opening hours.
- Orders dashboard: paid-only revenue, grouping and filtered averages.
- Nine authored challenges with checked reference solutions and 5–6 cases each.
- Automatic IndexedDB draft saving, revision-bound test results, assistance and checked-prediction history.
- Browser-contained JavaScript execution with network/storage isolation and a deadline.
- Device-only hints and explicitly approved cloud coaching using the Firebase AI Logic SDK.
- Independent transfer tasks, delayed retests, Markdown learning records and JSON backup/restore.
- Offline production application shell and responsive keyboard-accessible screens.

## Configure actual Firebase coaching

1. Copy `.env.example` to ignored `.env.local`.
2. Add a Firebase Web app’s `apiKey`, `projectId` and `appId`. These Web configuration fields are public application identifiers, not a service-account credential.
3. Enable Firebase AI Logic with the Gemini Developer API in that project.
4. For local development set `VITE_APPCHECK_LOCAL_DEBUG=true`. Restart Vite and request cloud coaching once. Privately register the SDK-generated App Check debug token in Firebase Console → App Check → Apps → Manage debug tokens. Never put the token in chat, logs, a screenshot or Git. The Firebase SDK itself exposes its initial debug token in the development browser console; application code does not log it.
5. For device hints use supported **desktop Chrome 139+**, enable the model as described in Firebase’s guide, and allow its initial download. Settings includes an availability check. That check alone does not prove inference works.
6. Open a practice project and choose **Get a device hint**. A successful result reports `ON_DEVICE`. For cloud coaching choose **Review cloud payload**, inspect the JSON, **Approve this payload**, then **Get cloud coaching**. A successful result reports `IN_CLOUD`.

Private hints use `ONLY_ON_DEVICE`; failures never silently send the draft to cloud. Cloud hints use `ONLY_IN_CLOUD` with App Check and `gemini-3.5-flash-lite`. The exact current user payload is approved; the fixed coaching instruction is in `src/ai/firebase.ts`. Edits, revocation, cross-tab changes, reset and navigation invalidate pending responses. Only selected current practice content is sent, not the entire learning history.

[Firebase hybrid setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Inference configuration](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options) · [App Check](https://firebase.google.com/docs/ai-logic/app-check)

## Manual acceptance test

### Guided project tutor

1. On **Learn my code**, select **Try demo project**, preview `support_workflow.py` and create a learning session.
2. With Firebase configured, generate a **Project overview** on device. Open a citation and check the highlighted lines against the original source. Select **Feature flow** and **Code details** to try different teaching stages.
3. In cloud mode, preview the exact current lesson payload. Approve and revoke it, then preview it again before approving and sending.
4. Switch to **Practice**, generate a question and review an answer. Refresh and resume the session to check that the lesson, citation and reviewed answer are saved.

### Authored exercises

1. Start the shopping cart. Explain why the original function ignores quantity. Predict its actual result, **500**.
2. Run the starter: some checks fail. Open a written hint or request configured AI coaching; assistance is recorded.
3. Repair the implementation and run checks. You can reveal the practice reference solution if needed; that is also recorded as assistance.
4. Select **Start independent challenge**. Coaching and solution controls disappear. Implement the new coupon rule and pass its checks.
5. Select **Schedule retention check**. It stays locked for 24 hours. The automated test uses an explicitly simulated clock; no actual learner-retention outcome is claimed.
6. Visit Progress and export a report. Initial wrong predictions remain recorded after corrections.
7. Edit a draft, navigate away and return; it should persist. Editing code hides the old passing result.
8. In Settings download a backup, restore it and reopen the project. Restore replaces local sessions; export first if you want to preserve current work.

## Verification

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run format:check
```

Playwright uses installed Google Chrome. Browser execution and IndexedDB are real. Coaching tests run the actual Firebase adapter against a controlled Chrome-model fixture and intercepted Firebase/App Check responses. They do **not** establish genuine model access or coaching quality. See runtime status.

## Boundaries

The project tutor reads selected source as text. Lessons and assessments are advisory and cover the supplied excerpts. Learner dependencies and execution are outside the tutor workflow. It supports at most 100 questions per session; exact repeated questions are rejected, while semantic paraphrases can still occur. Assessment labels are AI advice, and question/assessment inference modes are recorded separately. Backups are private data, bounded to 32 MB, and replace only their own tutor or authored-exercise store. Restore creates fresh tutor identities to reject stale writes from other tabs.

The authored JavaScript workbench executes only its controlled exercises. It stores the full current session and up to 200 attempts, refusing further history rather than discarding milestones silently.

The worker/iframe runner provides browser containment and interruption, not a hardened multi-tenant execution service or a hard memory quota. Test cases and authored solutions can be inspected in client code. External help and device-clock changes cannot be detected. Results are self-directed practice records, not certificates, hiring decisions or proof of general mastery. AI feedback can be wrong, and an explanation-length check does not verify understanding.

Effectiveness versus ordinary exercises plus an existing assistant remains untested. The pilot protocol describes an honest way to measure it.

## Delivery

The app is deployed at [skillproof-ec9cb.web.app](https://skillproof-ec9cb.web.app), using the dedicated `skillproof` Hosting target in project `threadmark-ec9cb`. Genuine hosted cloud tutoring, production App Check, backup/restore, offline reload and authored challenges have been tested. `npm run release:build` validates production settings and records release asset hashes; `npm run hosting:verify` checks the local Hosting emulator. Future deployments require authorization and must use the dedicated `hosting:skillproof` target. See the delivery guide for recording steps and exact runtime evidence.

Design · Implementation plan · Progress and review · Demo and submission

Apache 2.0. Selected Firebase/local-storage/offline patterns were adapted from Threadmark, retaining its license. No private research records, databases or credentials are included.
