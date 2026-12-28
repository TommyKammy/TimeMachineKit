import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// The test server intentionally serves the workspace root so specs can import
// `/packages/element/src/index.ts` and fixtures directly, the same way the
// design's embedding entry is consumed.
const root = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root,
  appType: 'mpa',
  logLevel: 'warn',
  resolve: {
    alias: [
      {
        find: '@timemachinekit/element/bookmark',
        replacement: `${root}/packages/element/src/bookmark.ts`,
      },
      {
        find: '@timemachinekit/element/navigation',
        replacement: `${root}/packages/element/src/navigation.ts`,
      },
      {
        find: '@timemachinekit/core/controller/bookmark',
        replacement: `${root}/packages/core/src/controller/bookmark.ts`,
      },
      {
        find: '@timemachinekit/core/controller/history',
        replacement: `${root}/packages/core/src/controller/history.ts`,
      },
      {
        find: '@timemachinekit/core/controller/activity-summary',
        replacement: `${root}/packages/core/src/controller/activity-summary.ts`,
      },
      {
        find: '@timemachinekit/element/history',
        replacement: `${root}/packages/element/src/history.ts`,
      },
      {
        find: '@timemachinekit/core/controller',
        replacement: `${root}/packages/core/src/controller/index.ts`,
      },
      {
        find: '@timemachinekit/core/v2/search',
        replacement: `${root}/packages/core/src/v2/search/index.ts`,
      },
      {
        find: '@timemachinekit/core',
        replacement: `${root}/packages/core/src/index.ts`,
      },
      {
        find: '@timemachinekit/element/locales/ja',
        replacement: `${root}/packages/element/src/locales/ja.ts`,
      },
      {
        find: '@timemachinekit/element/define',
        replacement: `${root}/packages/element/src/define.ts`,
      },
      {
        find: '@timemachinekit/element',
        replacement: `${root}/packages/element/src/index.ts`,
      },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    fs: {
      strict: true,
    },
  },
});
