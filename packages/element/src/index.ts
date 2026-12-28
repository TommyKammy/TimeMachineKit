/**
 * `@timemachinekit/element` — browser entry point.
 *
 * Importing this module has no side effects: no custom element is registered,
 * no DOM is created until `createTimeline()` is called. Registering
 * `<timeline-kit>` requires the explicit `@timemachinekit/element/define` import.
 *
 * The dependency direction is element -> core/controller only. The pure
 * `@timemachinekit/core` entry never imports this package.
 *
 * Node import guarantees are intentionally limited to core and controller; the
 * element entry is verified in a real browser (see `test:browser`).
 */

export * from './contract.js';
export { createTimeline } from './create-timeline.js';
