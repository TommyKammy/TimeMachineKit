import { normalizeRuns, sliceRuns } from "@nobita-editor/core";
import type { createEditor } from "@nobita-editor/element/lite";
export const composerBlocks = ["paragraph", "bulleted"] as const;
type Editor = ReturnType<typeof createEditor>;
/** Bind the same input policy to both composers for this editor's lifetime. */
export function installComposerInput(
  root: ShadowRoot,
  signal: AbortSignal,
  getEditor: () => Editor | null,
  isLocked: () => boolean,
  setComposing: (active: boolean) => void,
): void {
  let composing = false;
  const capture = { capture: true, signal };
  // Nobita handles native input and shadow selections, including composed ranges.
  const body = root.querySelector<HTMLElement>('[role="textbox"][aria-multiline="true"]');
  if (body) {
    const previous = body.tabIndex;
    body.tabIndex = 0;
    body.addEventListener("focus", () => {
      const editor = getEditor();
      if (editor && !editor.store.selection) editor.focus();
    }, { signal });
    signal.addEventListener("abort", () => { body.tabIndex = previous; }, { once: true });
  }
  const block = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  root.addEventListener("drop", block, capture);
  root.addEventListener("paste", (event) => {
    block(event);
    const editor = getEditor();
    if (!editor || editor.readonly || isLocked()) return;
    const text = (event as ClipboardEvent).clipboardData?.getData("text/plain").replace(/\r\n?/g, "\n");
    const selection = editor.getSelection() ?? editor.store.selection;
    if (!text || !selection) return;

    // Typing runs Markdown shortcuts and native paste can import blocks.
    // Replace the flat composer range in one undoable plain-text edit.
    const blocks = editor.doc.blocks.slice();
    let { anchor, focus } = selection;
    let i = blocks.findIndex(b => b.id === anchor.blockId);
    let j = blocks.findIndex(b => b.id === focus.blockId);
    if (i < 0 || j < 0 || blocks.some(b => b.children.length)) return;
    if (i > j || (i === j && anchor.offset > focus.offset)) {
      [i, j] = [j, i];
      [anchor, focus] = [focus, anchor];
    }
    const first = blocks[i]!;
    const runs = normalizeRuns([
      ...sliceRuns(first.text, 0, anchor.offset),
      { text },
      ...sliceRuns(blocks[j]!.text, focus.offset, Infinity),
    ]);
    blocks.splice(i, j - i + 1, { ...first, text: runs });
    const point = { blockId: first.id, offset: anchor.offset + text.length };
    editor.store.update(doc => ({ ...doc, blocks }), { selection: { anchor: point, focus: point } });
    editor.focusBlock(point.blockId, point.offset);
  }, capture);
  const composition = (event: Event) => {
    composing = event.type === "compositionstart";
    setComposing(composing);
  };
  root.addEventListener("compositionstart", composition, capture);
  root.addEventListener("compositionend", composition, capture);
  root.addEventListener("keydown", (event) => {
    if (!(event instanceof KeyboardEvent) || event.key !== "Tab" ||
        event.ctrlKey || event.metaKey || composing || event.isComposing || event.keyCode === 229) return;
    const target = event.composedPath()[0];
    if (target instanceof Node && root.contains(target)) event.stopPropagation();
  }, capture);
}
