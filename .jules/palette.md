## 2026-06-17 - Independent feedback for multiple copy buttons
**Learning:** When a UI component contains multiple copy-to-clipboard actions (e.g., Form URL and Webhook URL), using a single boolean state for 'copied' creates confusing feedback where all buttons show 'Copied!' simultaneously. Using a union type state like `'form' | 'webhook' | null` ensures precise visual feedback for the specific action taken.
**Action:** Always use distinct or union states for transient UI feedback when multiple similar actions coexist in the same context.

## 2026-07-03 - Accessible association and contextual feedback
**Learning:** Explicitly associating labels with inputs via `htmlFor` and `id` is crucial for both accessibility (screen readers) and robust automated testing (e.g., Playwright's `get_by_label`). Additionally, contextualizing loading states (e.g., "Entrando..." vs "Criando conta...") combined with visual cues like spinners significantly improves the perceived responsiveness of authentication flows.
**Action:** Always ensure label-input association and provide context-specific feedback for async actions in core user flows.
