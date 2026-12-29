import { authError, codeOf, sameScope } from "./access.js";
import { actionButton, createElement } from "./dom.js";
import { validateSubmissionStatus, type SubmissionStatus, type Audience, type ReadonlyScope } from "@timemachinekit/core";
import { adoptRootStyles } from "./styles.js";
import { createEditor, type NobitaDictionary } from "@nobita-editor/element/lite";
import { draftDoc, richDataFromDoc } from "./rich-doc.js";
import { composerBlocks, installComposerInput } from "./editor-input.js";
import { normalizeRichData, validateRichBody, type RichBody } from "@timemachinekit/core/v2/rich";

/** No Nobita object or mutable editor state crosses this interface. */
export interface ComposerHandle {
  snapshot(): RichBody | null;
  focus(): void;
  setReadonly(readonly: boolean): void;
  destroy(): void;
}
interface ComposerPresentation {
  dictionary?: NobitaDictionary;
  bodyLabel?: string;
}

export interface ComposerOptions extends ComposerPresentation {
  /** Called only for a validated immutable snapshot, by the explicit Send button. */
  onSend(body: RichBody): void | Promise<void>;
  onInvalid?(): void;
  sendLabel?: string;
  initialBody?: RichBody;
}

/** Mount in the host's composer slot. Destroy and remount on scope, audience or access changes. */
export function mountNobitaComposer(container: HTMLElement, options: ComposerOptions): ComposerHandle {
  let alive = true, composing = false, sending = false, locked = false;
  const wrapper = createElement("div");
  const surface = createElement("div");
  const button = actionButton(options.sendLabel ?? "Send");
  wrapper.append(surface, button); container.append(wrapper);
  const initial = options.initialBody ? validateRichBody(options.initialBody) : null;
  if (options.initialBody && !initial?.ok) { wrapper.remove(); throw Error("Unsupported rich body"); }
  let editor: ReturnType<typeof createEditor> | null = createEditor(surface, {
    allowedBlockTypes: composerBlocks,
    ...(initial?.ok ? {doc:draftDoc(initial.value)} : {}),
    dictionary: {...options.dictionary, ...(options.bodyLabel ? {"Document body":options.bodyLabel} : {})},
  });
  const root = editor.root;
  const title = root.querySelector<HTMLElement>(".nb-title");
  if (title) title.inert = true;
  const releaseStyles = adoptRootStyles(root, `
    .nb-title{display:none}
    :host{
      --nb-min-height:var(--tmk-composer-min-height,0px);
      --nb-page-padding-y:var(--tmk-composer-padding,8px);
      --nb-page-padding-x:var(--tmk-composer-padding,8px);
      --nb-page-padding-bottom:0px;
      --nb-tail-min-height:var(--tmk-composer-tail-height,3em)
    }`);
  const keyboardEvents = new AbortController();
  installComposerInput(root, keyboardEvents.signal, () => editor, () => locked || composing, (value) => { composing = value; });
  const snapshot = (): RichBody | null => {
    if (!alive || !editor) return null;
    try { const result = normalizeRichData(richDataFromDoc(editor.getDoc())); return result.ok ? result.value : null; } catch { return null; }
  };
  button.addEventListener("click", () => {
    if (!alive || composing || sending) return;
    const body = snapshot();
    if (!body) { options.onInvalid?.(); return; }
    sending = true; button.disabled = true;
    Promise.resolve().then(() => { if (alive) return options.onSend(body); }).finally(() => { if (alive) { sending = false; button.disabled = locked; } }).catch(() => {});
  });
  return Object.freeze({ snapshot, focus: () => { if (alive) editor?.focus(); }, setReadonly: (readonly: boolean) => { if (alive) { locked = readonly; editor?.setReadonly(readonly); button.disabled = readonly || sending; } }, destroy: () => {
    if (!alive) return; alive = false; const old = editor; editor = null;
    keyboardEvents.abort(); releaseStyles();
    old?.destroy(); wrapper.remove();
  }});
}

export { renderRichBody } from "./rich-renderer.js";

/** The host provides authorization, capability checks, IDs, transport and current scope. */
export interface RichSubmissionRequest {
  readonly submissionId: string;
  readonly audience: Audience;
  readonly body: RichBody;
}
export type RichSubmissionState =
  | { readonly status: "idle" }
  | { readonly status: "pending" | "unknown" | "committed" | "rejected" | "expired" | "CONTRACT_INVALID"; readonly request: RichSubmissionRequest };
export interface RichSubmissionTransport {
  submit(request: RichSubmissionRequest): Promise<SubmissionStatus>;
  lookup(submissionId: string): Promise<SubmissionStatus>;
}
/** One instance belongs to one scope, viewer, access generation and audience. */
export function createRichSubmissionCoordinator(options: {
  audience: Audience;
  scope: ReadonlyScope;
  newSubmissionId(): string;
  transport: RichSubmissionTransport;
  onChange?(state: RichSubmissionState): void;
  onAccessLost?(): void;
}) {
  let alive = true, busy = false;
  let state: RichSubmissionState = Object.freeze({status:"idle"});
  const publish = (next: RichSubmissionState) => { if (alive) { state = Object.freeze(next); options.onChange?.(state); } };
  const run = async (request: RichSubmissionRequest, lookup: boolean) => {
    if (!alive || busy) return;
    busy = true;
    try {
      publish({status:"pending",request});
      if (!alive) return;
      let result: SubmissionStatus;
      try {
        result = lookup ? await options.transport.lookup(request.submissionId) : await options.transport.submit(request);
      } catch (error) {
        if (!alive) return;
        if (authError(error)) {
          alive = false;
          state = Object.freeze({status:"idle"});
          options.onAccessLost?.();
        } else {
          publish({status:codeOf(error) === "CONTRACT_INVALID" ? "CONTRACT_INVALID" : "unknown",request});
        }
        return;
      }
      if (!alive) return;
      const checked = validateSubmissionStatus(result);
      if (!checked.ok || (checked.value.status === "committed" &&
          (checked.value.receipt.submissionId !== request.submissionId || !sameScope(checked.value.receipt.scope, options.scope)))) {
        publish({status:"CONTRACT_INVALID",request});
      } else {
        publish({status:checked.value.status,request});
      }
    }
    finally { busy = false; }
  };
  return Object.freeze({
    state: (): RichSubmissionState | null => alive ? state : null,
    submit: async (body: RichBody) => {
      if (!alive || busy || state.status !== "idle") return;
      const validated = normalizeRichData(body.data);
      if (!validated.ok || body.codec !== validated.value.codec || body.formatVersion !== validated.value.formatVersion || body.plainText !== validated.value.plainText) throw Error("Invalid rich body");
      const request = Object.freeze({submissionId:options.newSubmissionId(),audience:options.audience,body:validated.value});
      await run(request,false);
    },
    retry: async () => {
      if (!alive || busy || state.status !== "unknown") return;
      const request = state.request;
      await run(request,true);
      if (alive && !busy && state.status === "unknown") await run(request,false);
    },
    lookup: async () => { if (alive && !busy && (state.status === "unknown" || state.status === "pending" || state.status === "CONTRACT_INVALID")) await run(state.request,true); },
    reset: () => { if (alive && !busy && ["committed","rejected"].includes(state.status)) publish({status:"idle"}); },
    destroy: () => { alive = false; state = Object.freeze({status:"idle"}); },
  });
}


/** A single invalidation tears down both editor and submission state. */
export function mountManagedNobitaComposer(container: HTMLElement, options: ComposerPresentation & {
  scope: ReadonlyScope;
  audience: Audience;
  accessVersion: string;
  viewerKey?: string;
  newSubmissionId(): string;
  transport: RichSubmissionTransport;
  onChange?(state: RichSubmissionState): void;
  onAccessLost?(): void;
  onInvalid?(): void;
  sendLabel?: string;
  labels?: Partial<Record<RichSubmissionState["status"] | "lookup" | "retry", string>>;
}) {
  const { viewerKey, audience } = options;
  const scope = { ...options.scope, subject: { ...options.scope.subject } };
  let accessVersion = options.accessVersion;
  let revoked = false;
  let composer: ComposerHandle;
  let terminalAnnouncement = false;
  const controls = createElement("div");
  const status = createElement("span"); status.setAttribute("role", "status");
  const lookup = actionButton(options.labels?.lookup ?? "Check status");
  const retry = actionButton(options.labels?.retry ?? "Retry");
  controls.append(status,lookup,retry); container.append(controls);
  const invalidate = (notify: boolean) => { if (revoked) return; revoked = true; coordinator.destroy(); composer.destroy(); controls.remove(); if (notify) options.onAccessLost?.(); };
  const coordinator = createRichSubmissionCoordinator({...options,
    onAccessLost: () => invalidate(true),
    onChange: state => {
      if (revoked) return;
      if (state.status !== "idle" || !terminalAnnouncement) status.textContent = options.labels?.[state.status] ?? (state.status === "idle" ? "" : state.status);
      lookup.hidden = state.status !== "pending" && state.status !== "unknown" && state.status !== "CONTRACT_INVALID";
      retry.hidden = state.status !== "unknown";
      if (state.status !== "idle") terminalAnnouncement = false;
      composer.setReadonly(state.status === "pending" || state.status === "unknown" || state.status === "expired" || state.status === "CONTRACT_INVALID");
      options.onChange?.(state);
      if (revoked) return;
      if (state.status === "committed" || state.status === "rejected") {
        terminalAnnouncement = true;
        if (state.status === "committed") { const restoreFocus = document.activeElement !== null && container.contains(document.activeElement); composer.destroy(); composer = createComposer(); if (restoreFocus) composer.focus(); }
        queueMicrotask(() => { if (!revoked) coordinator.reset(); });
      }
    },
  });
  const createComposer = () => mountNobitaComposer(container, {
    ...(options.dictionary ? {dictionary:options.dictionary} : {}),
    ...(options.bodyLabel ? {bodyLabel:options.bodyLabel} : {}),
    onSend: body => coordinator.submit(body),
    ...(options.onInvalid ? {onInvalid:options.onInvalid} : {}),
    ...(options.sendLabel ? {sendLabel:options.sendLabel} : {}),
  });
  composer = createComposer();
  status.textContent = options.labels?.idle ?? ""; lookup.hidden = true; retry.hidden = true;
  lookup.addEventListener("click", () => { void coordinator.lookup(); });
  retry.addEventListener("click", () => { void coordinator.retry(); });
  return Object.freeze({
    snapshot: () => composer.snapshot(),
    focus: () => composer.focus(),
    state: coordinator.state,
    retry: coordinator.retry,
    lookup: coordinator.lookup,
    reset: coordinator.reset,
    updateAccessVersion: (version: string, access?: {
      viewerKey: string;
      scope: ReadonlyScope;
      audience: Audience;
      canPost: boolean;
    }) => {
      if (revoked || (version === accessVersion && access === undefined)) return;
      if (access?.canPost !== true || !viewerKey || access.viewerKey !== viewerKey ||
          access.audience !== audience || !access.scope?.subject || !sameScope(scope, access.scope)) {
        invalidate(true);
        return;
      }
      if (version === accessVersion) return;
      const state = coordinator.state();
      if (state?.status !== "idle" && state?.status !== "rejected") return invalidate(true);
      accessVersion = version;
    },
    destroy: () => invalidate(false),
  });
}
