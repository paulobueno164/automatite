## 2026-06-17 - Independent feedback for multiple copy buttons
**Learning:** When a UI component contains multiple copy-to-clipboard actions (e.g., Form URL and Webhook URL), using a single boolean state for 'copied' creates confusing feedback where all buttons show 'Copied!' simultaneously. Using a union type state like `'form' | 'webhook' | null` ensures precise visual feedback for the specific action taken.
**Action:** Always use distinct or union states for transient UI feedback when multiple similar actions coexist in the same context.

## 2026-06-18 - Accessibility as a foundation for robust testing
**Learning:** Associating labels with inputs via `htmlFor` and `id` is not just for screen readers; it also makes frontend verification significantly more robust by allowing Playwright to use the stable `page.get_by_label()` locator instead of relying on brittle implementation details like class names or DOM structure.
**Action:** Always implement explicit label-input associations in forms to ensure they are both accessible and easily testable.
