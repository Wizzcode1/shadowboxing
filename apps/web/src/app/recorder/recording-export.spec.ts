import { saveRecording, type SaveEnvironment } from './recording-export';

const BYTES = new Uint8Array([1, 2, 3]);

describe('saveRecording', () => {
  it('downloads the file when the File System Access API is unavailable', async () => {
    const download = vi.fn();
    const result = await saveRecording(BYTES, 'a.pose.jsonl.gz', { download });
    expect(result).toBe('downloaded');
    expect(download).toHaveBeenCalledWith(BYTES, 'a.pose.jsonl.gz');
  });

  it('writes through the picker when available', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const download = vi.fn();
    const showSaveFilePicker = vi.fn().mockResolvedValue({
      createWritable: () => Promise.resolve({ write, close }),
    });
    const result = await saveRecording(BYTES, 'a.pose.jsonl.gz', { showSaveFilePicker, download });
    expect(result).toBe('saved');
    expect(showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: 'a.pose.jsonl.gz' }),
    );
    expect(write).toHaveBeenCalledWith(BYTES);
    expect(close).toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  });

  it('does nothing more when the user cancels the picker', async () => {
    const download = vi.fn();
    const showSaveFilePicker = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    const result = await saveRecording(BYTES, 'a.pose.jsonl.gz', { showSaveFilePicker, download });
    expect(result).toBe('cancelled');
    expect(download).not.toHaveBeenCalled();
  });

  it('falls back to the download when the picker fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const download = vi.fn();
    const env: SaveEnvironment = {
      showSaveFilePicker: vi
        .fn()
        .mockRejectedValue(Object.assign(new Error('blocked'), { name: 'SecurityError' })),
      download,
    };
    expect(await saveRecording(BYTES, 'a.pose.jsonl.gz', env)).toBe('downloaded');
    expect(download).toHaveBeenCalledOnce();
  });
});
