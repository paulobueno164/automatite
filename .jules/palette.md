## 2026-06-17 - Independent feedback for multiple copy buttons
**Learning:** When a UI component contains multiple copy-to-clipboard actions (e.g., Form URL and Webhook URL), using a single boolean state for 'copied' creates confusing feedback where all buttons show 'Copied!' simultaneously. Using a union type state like `'form' | 'webhook' | null` ensures precise visual feedback for the specific action taken.
**Action:** Always use distinct or union states for transient UI feedback when multiple similar actions coexist in the same context.

## 2026-07-06 - Standardizing destructive action confirmations
**Learning:** Destructive actions in management lists (like revoking API keys) benefit significantly from simple browser-native confirmation dialogs. This low-cost addition prevents irreversible accidental data loss without the complexity of a custom modal system.
**Action:** Use `window.confirm` for destructive actions in simple management interfaces to ensure user intent.
