export type SaveResult = 'saved' | 'downloaded' | 'cancelled';

interface WritableLike {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
}

interface FileHandleLike {
  createWritable(): Promise<WritableLike>;
}

export interface SaveEnvironment {
  /** File System Access API; absent in browsers without it. */
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileHandleLike>;
  /** Fallback: hands the file to the browser's download mechanism. */
  download: (bytes: Uint8Array<ArrayBuffer>, fileName: string) => void;
}

function isAbortError(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === 'AbortError';
}

/** Saves through `showSaveFilePicker` when available, otherwise downloads the file. */
export async function saveRecording(
  bytes: Uint8Array<ArrayBuffer>,
  fileName: string,
  env: SaveEnvironment,
): Promise<SaveResult> {
  if (env.showSaveFilePicker) {
    try {
      const handle = await env.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: 'sbx-pose recording', accept: { 'application/gzip': ['.gz'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return 'saved';
    } catch (error) {
      if (isAbortError(error)) {
        return 'cancelled';
      }
      console.warn('[Recorder] File System Access save failed, downloading instead', error);
    }
  }
  env.download(bytes, fileName);
  return 'downloaded';
}

export function browserSaveEnvironment(): SaveEnvironment {
  const picker = (window as { showSaveFilePicker?: SaveEnvironment['showSaveFilePicker'] })
    .showSaveFilePicker;
  return {
    showSaveFilePicker: picker?.bind(window),
    download: (bytes, fileName) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  };
}
