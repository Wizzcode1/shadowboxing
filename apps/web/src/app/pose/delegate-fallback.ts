export interface DelegateResult<TDelegate, TValue> {
  delegate: TDelegate;
  value: TValue;
}

/**
 * Tries `create` with each delegate in order and returns the first success.
 * `onFailure` is called for every failed delegate with the delegate tried next (if any);
 * when all fail, the last error is rethrown.
 */
export async function createWithDelegateFallback<TDelegate, TValue>(
  delegates: readonly TDelegate[],
  create: (delegate: TDelegate) => Promise<TValue>,
  onFailure: (failed: TDelegate, error: unknown, next: TDelegate | undefined) => void,
): Promise<DelegateResult<TDelegate, TValue>> {
  let lastError: unknown = new Error('No delegates to try.');
  for (const [index, delegate] of delegates.entries()) {
    try {
      return { delegate, value: await create(delegate) };
    } catch (error) {
      lastError = error;
      onFailure(delegate, error, delegates[index + 1]);
    }
  }
  throw lastError;
}
