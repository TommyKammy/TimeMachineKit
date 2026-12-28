import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string): string =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@timemachinekit/element/bookmark',
        replacement: fromRoot('./packages/element/src/bookmark.ts'),
      },
      {
        find: '@timemachinekit/element/navigation',
        replacement: fromRoot('./packages/element/src/navigation.ts'),
      },
      {
        find: '@timemachinekit/core/controller/bookmark',
        replacement: fromRoot('./packages/core/src/controller/bookmark.ts'),
      },
      {
        find: '@timemachinekit/element/history',
        replacement: fromRoot('./packages/element/src/history.ts'),
      },
      {
        find: '@timemachinekit/core/controller/history',
        replacement: fromRoot('./packages/core/src/controller/history.ts'),
      },
      {
        find: '@timemachinekit/core/controller/activity-summary',
        replacement: fromRoot('./packages/core/src/controller/activity-summary.ts'),
      },
      {
        find: '@timemachinekit/core/controller',
        replacement: fromRoot('./packages/core/src/controller/index.ts'),
      },
      {
        find: '@timemachinekit/core',
        replacement: fromRoot('./packages/core/src/index.ts'),
      },
      {
        find: '@timemachinekit/element',
        replacement: fromRoot('./packages/element/src/index.ts'),
      },
    ],
  },
  test: {
    environment: 'node',
    include: [
      'packages/**/test/**/*.test.ts',
      'test/**/*.test.ts',
    ],
  },
});
