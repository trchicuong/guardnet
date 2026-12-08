import { detectClickFixCommand, type RuntimeThreatKind } from '../core/detectors/runtime-guard';

function emitRuntimeAlert(kind: RuntimeThreatKind, evidence: string): void {
  try {
    window.dispatchEvent(
      new CustomEvent('guardnet:runtime-alert', {
        detail: JSON.stringify({ kind, evidence }),
      }),
    );
  } catch {
    // Ignore dispatch errors in restricted contexts
  }
}

function userSelectionMatches(text: string): boolean {
  try {
    const selected = window.getSelection()?.toString().trim() ?? '';
    if (!selected) return false;
    return selected.includes(text.trim()) || text.trim().includes(selected);
  } catch {
    return false;
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    // Intercept ClickFix / Fake CAPTCHA clipboard command injection without monkey-patching fetch/XHR
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      const origWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text: string): Promise<void> => {
        const clickfix = detectClickFixCommand(text);
        if (clickfix.matched && !userSelectionMatches(text)) {
          emitRuntimeAlert('clickfix_clipboard', clickfix.indicator);
          return Promise.reject(new Error('GuardNet blocked suspicious clipboard payload'));
        }
        return origWriteText(text);
      };
    }

    // Catch copy-event clipboard hijacking (e.clipboardData.setData with shell payload)
    document.addEventListener(
      'copy',
      (e: ClipboardEvent) => {
        const selected = window.getSelection()?.toString().trim() ?? '';
        if (selected.length >= 12) return;
        const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
        const candidate = active && 'value' in active ? String(active.value ?? '') : '';
        if (!candidate) return;
        const clickfix = detectClickFixCommand(candidate);
        if (clickfix.matched) {
          e.preventDefault();
          e.stopImmediatePropagation();
          emitRuntimeAlert('clickfix_clipboard', clickfix.indicator);
        }
      },
      true,
    );
  },
});
