/**
 * Explicit custom element registration side effect.
 *
 * Importing this module registers `<timeline-kit>` once. Importing
 * `@timemachinekit/element` (the plain entry) never registers anything.
 *
 * Browser-only: in an environment without `customElements` this module does
 * nothing instead of throwing. Node import guarantees apply only to
 * `@timemachinekit/core` and `@timemachinekit/core/controller`.
 */

import { TIMELINE_ELEMENT_TAG } from './contract.js';
import { createTimelineElementClass } from './custom-element.js';

const registry: CustomElementRegistry | undefined =
  typeof customElements === 'undefined' ? undefined : customElements;

if (registry && registry.get(TIMELINE_ELEMENT_TAG) === undefined) {
  registry.define(TIMELINE_ELEMENT_TAG, createTimelineElementClass());
}
