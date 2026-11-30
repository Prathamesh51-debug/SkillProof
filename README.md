<p align="center">
  <img src="assets/readme/skillproof-banner.svg" alt="SkillProof — understand your code, practise your reasoning, choose where AI runs" width="100%" />
</p>

<p align="center">
  <a href="https://skillproof-ec9cb.web.app"><strong>Try SkillProof</strong></a> ·
  <a href="https://youtu.be/jkSTov_cDMc"><strong>Watch the demo</strong></a> ·
  <a href="#try-the-hosted-demo">Quick start</a> ·
  <a href="#the-complete-learning-workflow">Learning workflow</a> ·
  <a href="#local-and-cloud-ai">Local and cloud AI</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

<p align="center">
  <img alt="Firebase AI Logic" src="https://img.shields.io/badge/Firebase-AI_Logic-FFCA28?style=flat-square&amp;logo=firebase&amp;logoColor=FFCA28&amp;labelColor=342b35" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&amp;logo=react&amp;labelColor=342b35" />
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&amp;logo=typescript&amp;labelColor=342b35" />
  <img alt="IndexedDB local storage" src="https://img.shields.io/badge/Storage-IndexedDB-CDB5DF?style=flat-square&amp;labelColor=342b35" />
  <a href="LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/badge/License-Apache_2.0-A8D1BD?style=flat-square&amp;labelColor=342b35" /></a>
</p>

# Understand the project. Then explain it yourself.

SkillProof helps developers learn unfamiliar code through source-linked lessons, practice questions and feedback on their reasoning. Bring a few files from your project, choose what you want to understand, and follow the explanation back to the original lines.

Firebase AI Logic powers two explicit modes: **On this device** runs tutoring locally, while **Cloud with approval** sends only requests you review and approve. Source snapshots and learning history are saved in your browser.

Built for **BuildHybridAI 2026** to make project understanding an active learning process. Imported code is studied as text; assessments are advisory.

## Try the hosted demo

No account, installation or personal API key is needed for hosted cloud tutoring.

1. [Open SkillProof](https://skillproof-ec9cb.web.app) in desktop Chrome.
2. Choose **Try demo project**, name the session and select **Create learning session**.
3. Select **Cloud with approval**, then **Generate lesson**. Inspect the payload, choose **Approve this payload**, and **Send approved request**.
4. Open a source citation to see the original highlighted code.
5. Switch to **Practice**, generate a question, write an answer and request feedback. Each cloud operation requires fresh approval.
6. Open **History** to revisit the session, or reload and resume it from the home screen.

To keep inference local, choose **On this device** after checking model availability. Compatible Chrome hardware and an initial model download are required. See [local and cloud AI](#local-and-cloud-ai) for the processing and privacy boundaries.

## Why SkillProof

A generated explanation can feel clear while leaving important gaps in your understanding. SkillProof connects reading and practice in one workflow:

- **Find the evidence.** Open a citation in the original source with line numbers and highlighted text.
- **Test your reasoning.** Answer a question about actual behavior, branch order, boundaries or a hypothetical change.
- **Get specific feedback.** Review the explanation of what your answer supports and what needs another look.
- **Keep control.** Choose the files, the learning focus and where inference happens.
- **Return to your work.** Resume saved sessions and review earlier lessons and answers.

The learning loop is simple: **read an explanation → inspect the source → answer a question → review feedback → revisit the concept**. Saved practice and explicit inference controls keep that loop in one workspace.

## The complete learning workflow

![The learning workflow: choose source, set a goal, learn, inspect original code, practise, and revisit the saved record](assets/readme/learning-workflow.svg)

### 1. Choose what to study

Start with **Try demo project**, or choose your own project folder or individual source files. Folder discovery checks paths and sizes before reading contents. Common dependency folders, build output, hidden files, lockfiles and credential filenames are excluded.

Files in the picker start **unchecked**. Choose the files to include, then select **Read selected source files** and inspect their contents. Selecting a folder does not upload its contents to a server. The bundled demo loads through its own explicit button.

### 2. Set your learning goal

Name the project and describe what you want to understand: the selected project as a whole, a particular feature, language behavior, or a specific concept. Configure the question target, difficulty and styles, then create a session.

The app saves a source snapshot. It does not watch your filesystem; reimport to learn from later code changes.

### 3. Learn from the selected code

In **Learn**, move through three perspectives:

- **Project overview:** what the supplied code does and where to start reading.
- **Feature flow:** how a selected feature moves through the available functions and conditions.
- **Code details:** why important lines, branches and edge cases behave as they do.

Add a focus such as “explain why verification happens before urgency.” Each generated lesson includes source evidence and identifies context that remains unknown. Open a citation to inspect the original highlighted lines. Source coverage shows the excerpts used.

### 4. Explain your reasoning

Switch to **Practice**, inspect the question and its source, and answer in your own words. Questions can ask you to predict behavior, explain an implementation, or reason about an explicitly hypothetical change.

For example, a Python learner might say that division by zero “returns a ValueError.” Feedback can point out the distinction between **raising an exception** and **returning a value**, then suggest what to examine next.

### 5. Review feedback and follow up

Request an answer review, inspect the advisory assessment and guide the next question. Earlier questions, submitted answers and recent feedback help shape follow-ups. Exact duplicate questions are rejected; semantic repetition can still occur.

Question generation and answer review record their inference modes separately. A cloud question does not imply that its assessment also ran in the cloud.

### 6. Resume, review and export

Use **History** to revisit saved lessons and practice exchanges. Return to the home screen to resume a saved project. Learning preferences and backup/export controls are collapsed below the active workspace.

Download a private learning record or tutor backup when needed. Backup restoration validates its contents before replacement and requires new cloud approval. Browser records belong to the same browser profile and origin; they do not automatically synchronize across devices.

## Local and cloud AI

**Running the website locally and running AI locally are different things.** A localhost session can still use cloud inference if you explicitly select it. The AI mode determines where generation runs.

### On this device

SkillProof calls Firebase AI Logic with `InferenceMode.ONLY_ON_DEVICE`. Inference uses the model made available by a compatible desktop Chrome installation, rather than sending the selected code for cloud inference.

- Choose **On this device** for lessons, questions and answer reviews.
- The browser must support the relevant model and may require an initial download.
- Initial application/model setup needs connectivity; after preparation, supported device tutoring can operate offline.
- Requests are bounded to **16,000 payload characters**, including their context.
- Successful responses are checked for `InferenceSource.ON_DEVICE` and display an `ON_DEVICE` receipt.
- If the model is unavailable or a request fails, the app does **not** automatically send it to the cloud.

This runs an existing model; SkillProof does not train or fine-tune a model on your project. Browser eligibility, memory, speed and model availability vary by device. An offline-ready page alone is not proof that local AI inference is available.

### Cloud with approval

SkillProof uses `InferenceMode.ONLY_IN_CLOUD` with the Gemini Developer API backend through Firebase AI Logic. The configured cloud model is `gemini-3.5-flash-lite`.

Every cloud operation follows the same boundary:

1. Prepare the current user payload from bounded source excerpts, the learning goal, relevant context and the current answer when applicable.
2. Display **Exact cloud payload** before inference starts.
3. Wait for **Approve this payload**, then **Send approved request**.
4. Obtain Firebase App Check attestation and recheck that approval still applies to the current state.
5. Send the approved payload with the operation's fixed tutoring instructions.
6. Validate the returned schema, source references and inference source before saving the result.

Changing relevant inputs, changing mode, navigating or revoking approval invalidates the pending request. Stale or cancelled results are discarded. Approval is not permission to upload an entire folder or silently authorize future requests.

Cloud mode needs internet access, configured Firebase AI Logic, App Check and available service quota. Payloads are bounded to **180,000 characters**, including context. Successful responses display an `IN_CLOUD` receipt.

### The hybrid architecture

![SkillProof architecture: selected code stays in a local session, then follows either device inference or explicitly approved cloud inference before validation and local saving](assets/readme/hybrid-architecture.svg)

Both modes serve the same lesson and practice workflow. The learner selects the inference path; the app never automatically falls back between modes. The diagram describes the implemented data flow, not a generated map of the imported repository.

## See the product

The screenshots below come from the actual hosted application using synthetic example code. The saved lesson and feedback screenshots show genuine cloud responses from a production App Check acceptance run; they are not design mockups. Model output and timing vary.

![SkillProof's actual project-selection introduction and Prism illustration](assets/readme/project-home.png)

<details>
<summary><strong>Source-linked lesson and highlighted original code</strong></summary>

![A genuine hosted lesson with validated citations and the original Python source open](assets/readme/source-linked-lesson.png)

</details>

<details>
<summary><strong>Practice question, learner answer and advisory feedback</strong></summary>

![A genuine hosted question and answer assessment about verification branch priority](assets/readme/practice-feedback.png)

</details>

<details>
<summary><strong>Review the cloud payload before approving</strong></summary>

![The hosted app's exact cloud payload preview awaiting explicit approval](assets/readme/cloud-approval.png)

</details>

## Privacy and data boundaries

- **Local records:** selected source snapshots, lessons and learning history are stored with Dexie in IndexedDB.
- **Manual selection:** folder discovery does not automatically read every eligible file.
- **Bounded context:** the full saved project and full history are not automatically included in every inference request. Coverage information describes the selected excerpts.
- **Cloud consent:** cloud requests require current, explicit payload approval; switching modes never provides blanket permission.
- **Source validation:** structured outputs are schema-checked, and quoted source spans must match the selected text at valid UTF-16 boundaries.
- **Recovery:** backups are private exports, limited to 32 MB and validated before atomic replacement. Restored sessions get fresh identities and no reusable approval.
- **Browser storage:** records stay in that browser profile and origin; they are not a synchronized cloud backup. Clearing site data removes them, so export a backup first.

Filename exclusions cannot detect every secret embedded inside otherwise ordinary code. Inspect selected source and the cloud preview before sending sensitive content. App Check protects access to the service; it does not replace user consent or source inspection.

## Authored JavaScript practice

Alongside learning from your files, **Practice projects** includes three controlled exercises:

- **Shopping cart:** quantities, discounts, coupons and shipping boundaries.
- **Room scheduler:** half-open overlaps, room-specific conflicts and opening hours.
- **Orders dashboard:** paid-only revenue, grouping and filtered averages.

Nine authored tasks span practice, independent transfer and delayed retention. Learners explain the original behavior, make a prediction, edit code and run checked cases. In-app coaching is disabled during the independent challenge. A retention task opens 24 hours after the transfer pass.

Only these authored JavaScript tasks use the bounded runner: a disposable worker inside an opaque-origin sandboxed iframe, restrictive CSP and a parent-enforced timeout. **Imported repositories are never executed, compiled or installed.**

## Run locally

Requirements: **Node.js 24.12 or newer**, npm, and installed desktop Google Chrome for the browser tests.

```bash
git clone https://github.com/Prathamesh51-debug/SkillProof.git
cd SkillProof
npm ci
npm run dev
```

Open **http://127.0.0.1:5195**. Demo loading, source selection, saved-session management and the authored non-AI exercises do not need Firebase configuration. Actual AI generation requires the configuration below.

For a production-shell preview:

```bash
npm run build
npm run preview
```

Open **http://127.0.0.1:5196** once online and wait for **offline ready** before testing an offline reload. Different ports are different browser origins and have separate local records.

## Configure Firebase AI Logic

The hosted demo already has its production configuration. A local checkout or fork needs its own configuration; no personal credentials are required to try the hosted cloud demo.

### Firebase Web configuration

1. Register a Firebase Web app in your project.
2. Enable Firebase AI Logic with the Gemini Developer API backend.
3. Copy `.env.example` to an ignored `.env.local` and fill in your Web app values:

```dotenv
VITE_FIREBASE_API_KEY=YOUR_PUBLIC_WEB_API_KEY
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_WEB_APP_ID
VITE_APPCHECK_SITE_KEY=YOUR_REGISTERED_PUBLIC_SITE_KEY
VITE_APPCHECK_LOCAL_DEBUG=false
```

Firebase Web identifiers and a reCAPTCHA site key are public configuration values. Service-account keys, App Check debug tokens and local environment files must stay out of Git. Restart Vite after changing configuration.

### Device setup

Use an eligible desktop Chrome installation, follow the [Firebase hybrid Web setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started), and allow the model's initial download. Check availability, select **On this device**, then make an actual request and inspect its `ON_DEVICE` receipt. Availability alone does not establish successful inference.

### Cloud setup and App Check

For production, register the Web app with a compatible App Check provider, configure the allowed Hosting domains and keep enforcement enabled. SkillProof uses the Firebase SDK's reCAPTCHA Enterprise provider. See [Firebase App Check for AI Logic](https://firebase.google.com/docs/ai-logic/app-check).

For localhost development only, set `VITE_APPCHECK_LOCAL_DEBUG=true`, restart Vite, and attempt a cloud request. Privately register the SDK-generated debug token in Firebase Console under **App Check → Apps → Manage debug tokens**. The SDK displays its development token in the browser console; keep it out of chat, recordings and Git. Debug mode is restricted to development on localhost and is not a production setup.

Implementation entry points: [mode and model configuration](src/ai/config.ts), [Firebase adapters](src/ai/firebase.ts), [approval lifecycle](src/ai/consent.ts), and [source context validation](src/tutor/context.ts).

## Testing your session

1. Choose **Try demo project** and create a learning session.
2. Select an available inference mode and generate a project overview. For cloud mode, inspect, approve and send the payload.
3. Open a citation and compare the highlighted text with the original source.
4. Generate a practice question, submit an answer and inspect its advisory assessment and separate inference receipt.
5. Open **History**, reload and resume the saved session.
6. Preview a cloud request, revoke approval and confirm that it cannot be sent under that revoked grant.
7. Download a synthetic tutor backup, restore it and confirm that the next cloud request requires fresh approval.

To test offline device tutoring, first make a successful device request while online. Set the application tab offline in Chrome DevTools, make another focused request and check for `ON_DEVICE`. Restore networking afterward. This tests tab-level offline behavior; it is not a claim that every browser supports local AI.

## Automated checks and runtime evidence

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run format:check
```

The last verified application snapshot passed **115 unit tests and 38 browser tests**, plus lint, types, formatting and production build. Playwright uses installed Google Chrome. Browser storage, source imports and authored runner behavior are real; automated inference tests use controlled model/backend fixtures.

Separate genuine hosted checks observed:

- Production reCAPTCHA Enterprise App Check and seven `IN_CLOUD` operations covering lessons, questions, assessment, follow-up and an independent TypeScript import. A request without an App Check token was rejected.
- `ON_DEVICE` lessons, questions and assessment in a compatible, already model-enabled Chrome profile.
- A device follow-up and assessment while the application tab was offline, with no requests recorded in that interval.
- Citation navigation, consent revocation, saved-session resume, backup recovery and offline-shell reopening.

A fresh Chrome profile also reported its device model unavailable. Device results above were collected separately from the latest layout-only release. These observations establish particular successful runs, not universal hardware support, zero failures, semantic correctness or improved learner outcomes. Detailed private receipts are excluded from Git.

## Deployment

The live application is served by Firebase Hosting as static files; there is no continuously running application server to wake up. Cloud inference still depends on network access, App Check and provider availability/quota.

Validate a configured production release without publishing:

```bash
npm run release:build
npm run hosting:verify
```

The existing site uses the dedicated `skillproof` target in Firebase project `threadmark-ec9cb`. A fork must configure its own Firebase project and Hosting target. For this existing site, deployment is explicitly target-scoped:

```bash
npm run firebase -- deploy --only hosting:skillproof --project threadmark-ec9cb
```

The release check validates production settings and offline asset hashes. Hosting verification uses a local emulator. Save unfinished work and reopen old tabs to load a new offline shell; clearing site data would erase local sessions.

## Troubleshooting

<details>
<summary><strong>On-device AI is unavailable or still downloading</strong></summary>

Check model availability in Settings and let the initial download finish while online. An offline-ready application shell does not mean the browser model is ready. If the browser or hardware is ineligible, explicitly choose **Cloud with approval**. The app never switches modes for you.

</details>

<details>
<summary><strong>A cloud request fails or browser verification is rejected</strong></summary>

Copy any unfinished answer, check connectivity, reload, and review and approve the request again. If the failure continues, contact the app owner. Local developers should verify their Firebase configuration and privately registered debug token; production deployments should verify the site key and allowed domains while keeping App Check enforcement enabled.

</details>

<details>
<summary><strong>A folder is too large or the import button is disabled</strong></summary>

Select at least one supported file and keep the selection within the displayed limits. Use the source-path filter, deselect unnecessary files or choose a smaller feature folder. Dependencies and generated output are excluded, but the remaining source can still exceed the budget. Each file must be selected explicitly.

</details>

<details>
<summary><strong>A saved session is missing on another browser or port</strong></summary>

Open the same browser profile and application origin used to create it. The hosted site, localhost development server and preview server have separate IndexedDB records. Use the private tutor backup to move records between them; restoration replaces the destination tutor records, so back those up first.

</details>

## Code map

```text
src/
  tutor/          Source import, guided lessons, practice, history and recovery
  ai/             Firebase adapters, mode configuration and request consent
  curriculum.ts   Authored JavaScript projects and checked task definitions
  runner.ts       Bounded exercise runner and validated result handling
  store.ts        Authored-exercise IndexedDB persistence
  service-worker.js
e2e/              Browser regression scenarios
examples/         Synthetic source for tutoring demonstrations
assets/readme/    Project diagrams and actual product screenshots
scripts/          Firebase, production release and Hosting verification helpers
```

## Current limits

- Source import: **100 files**, **40,000 characters per file**, **120,000 total**.
- Inference context: **16,000 characters on device**, **180,000 in cloud**, including request context.
- Up to **100 questions per tutor session**; context is excerpt-based, not an exhaustive whole-repository map.
- AI feedback is advisory. Exact quote validation does not prove an explanation or citation is semantically relevant.
- No imported-project execution, dependency installation, compiler verification or automatic code repair.
- The authored runner is browser containment, not a hardened multi-tenant execution service or a hard memory quota.
- External assistance and device-clock changes cannot be detected. Results are practice records, not hiring assessments or proficiency certificates.
- Learning gains and retention benefits have not been measured against existing alternatives.

## Technology and license

React 19, TypeScript 6, Vite 8, Firebase AI Logic, the Gemini Developer API, Firebase App Check, Firebase Hosting, Dexie/IndexedDB, Zod, Vitest and Playwright.

Released under [Apache License 2.0](LICENSE). Selected Firebase, local-storage and offline-shell patterns were adapted from Threadmark, retaining its license. Synthetic examples contain no customer records. No private research databases, credentials or learner records are included.
