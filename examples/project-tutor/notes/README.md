# Synthetic Python learning example

The adjacent support_workflow.py is an original, fictional support-ticket routing example released under the repository's Apache 2.0 license. It has no external framework dependency and contains no customer records or credentials. SkillProof imports it as text; no installation or execution is needed.

## Import

Choose the Python file directly, or select examples/project-tutor as a folder and exclude notes under Advanced import options. Explicitly check the Python file, choose Read selected source files, and create a learning session. Small folders and single-file uploads also start unchecked.

## Suggested learning goal

Understand conditional routing and branch priority. Predict the selected route, explain why the first matching branch wins, and reason about a hypothetical rule change.

## Check your reasoning

- The bundled EXAMPLE follows the verification branch before urgency or attempt count is considered.
- A verified, non-urgent ticket with two attempts routes to a human before the billing category is considered.
- With verified identity, no urgency and one attempt, a billing ticket follows the billing route; an unknown category reaches knowledge.
- Moving urgency above verification would change behavior for an unverified urgent ticket. That is a hypothetical variation, not the current implementation.

Model wording and advisory assessments vary. Compare cited text with the source rather than treating a generated explanation as execution evidence. See the [main project guide](../../../README.md) for local/cloud modes, approval, testing and backup recovery.
