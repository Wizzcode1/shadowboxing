import { createWithDelegateFallback } from './delegate-fallback';

type Delegate = 'GPU' | 'CPU';
const DELEGATES: readonly Delegate[] = ['GPU', 'CPU'];

describe('createWithDelegateFallback', () => {
  it('uses the first delegate when it works', async () => {
    const create = vi.fn(async (delegate: Delegate) => `landmarker-${delegate}`);
    const onFailure = vi.fn();

    const result = await createWithDelegateFallback(DELEGATES, create, onFailure);

    expect(result).toEqual({ delegate: 'GPU', value: 'landmarker-GPU' });
    expect(create).toHaveBeenCalledExactlyOnceWith('GPU');
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('falls back to CPU and reports the GPU failure', async () => {
    const gpuError = new Error('WebGL unavailable');
    const create = vi.fn(async (delegate: Delegate) => {
      if (delegate === 'GPU') {
        throw gpuError;
      }
      return `landmarker-${delegate}`;
    });
    const onFailure = vi.fn();

    const result = await createWithDelegateFallback(DELEGATES, create, onFailure);

    expect(result).toEqual({ delegate: 'CPU', value: 'landmarker-CPU' });
    expect(onFailure).toHaveBeenCalledExactlyOnceWith('GPU', gpuError, 'CPU');
  });

  it('rethrows the last error when every delegate fails', async () => {
    const cpuError = new Error('CPU failed');
    const create = vi.fn(async (delegate: Delegate) => {
      throw delegate === 'CPU' ? cpuError : new Error('GPU failed');
    });
    const onFailure = vi.fn();

    await expect(createWithDelegateFallback(DELEGATES, create, onFailure)).rejects.toBe(cpuError);
    expect(onFailure).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenLastCalledWith('CPU', cpuError, undefined);
  });
});
