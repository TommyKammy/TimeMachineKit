import type { RichSubmissionTransport } from '../src/index.js';

export const missingReceipts: RichSubmissionTransport = {
  // @ts-expect-error Committed submissions require a receipt.
  submit: async () => ({status: 'committed' as const}),
  // @ts-expect-error Lookups have the same receipt requirement.
  lookup: async () => ({status: 'committed' as const}),
};
