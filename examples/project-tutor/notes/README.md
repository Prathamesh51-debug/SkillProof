# Illustrative support workflow: recording inputs

This original, fictional Python source is redistributable under the repository's Apache 2.0 license. It contains no customer records or credentials. It borrows the idea of named nodes and conditional graph routing; it does **not** use LangGraph or demonstrate that framework's API. No dependency installation or execution is needed. SkillProof imports the file as untrusted text.

Use `src/support_workflow.py` alone for the smallest import. To demonstrate folder exclusions, set **Extra excluded folder names** to `notes` before choosing `examples/project-tutor` as the folder. The recording notes are then excluded before content reads; inspect the one included Python file. This tiny folder auto-imports. The paged picker, **Filter source paths**, and **Read selected source files** appear for larger selections; do not imply this fixture exercises that path. Use synthetic folder data for any separate large-folder check.

Suggested setup:

- Project name: `Illustrative support workflow`.
- Goal: `Understand conditional routing and priority in this selected Python file. Ask me to predict routes, explain the first matching branch, then transfer the rule to a hypothetical scenario.`
- Number of questions: `3`; difficulty: `adaptive`.
- Styles: `Predict behavior, explain branch priority, hypothetical routing changes`.
- Initial outline: `Verification gate`, `Escalation threshold`, `Billing fallback`.
- Initial direction: `Ask about choose_route with verified=False, urgent=True, attempts=2. Quote the verification branch exactly.`

The following are reasoning examples for the presenter, not promised model output:

- For `EXAMPLE`, the route is `verify`. The first branch returns before urgency or attempts are considered. `handle` chooses the verification node, which returns a new dictionary and the verification reply.
- If `verified=True`, `urgent=False`, `attempts=2`, and the category is billing, the route is `human`: the attempts threshold is inclusive and tested before billing.
- With verified identity, no urgency, one attempt and billing category, the route is `billing`; an unknown category instead reaches `knowledge`.
- A hypothetical rule moving the urgency branch above verification would let an unverified urgent ticket reach `human`. Identify that as a proposed variation, not the current behavior.

After the first real question, answer the question actually asked using the source. Do not paste an unrelated prepared answer. Ask the next question to challenge a point from the actual feedback, for example: `Use a different verified billing ticket with urgent=False. Probe the attempts threshold and explain why billing might not be selected.` Model wording, latency and advisory verdicts vary. A refused or invalid quote is a visible failed attempt; retry with a narrower direction and label any recording cut.

Follow [the delivery guide](../../../README.md) for genuine inference, exact cloud approval, refresh/offline recovery and tutor backup/restore. Never record a private repository, debug token, console, environment file or private backup. Do not present a scripted fixture as live inference.
