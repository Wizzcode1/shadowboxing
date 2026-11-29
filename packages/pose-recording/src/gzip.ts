async function transform(
  input: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const writer = stream.writable.getWriter();
  const writing = writer.write(input).then(() => writer.close());
  // Errors surface through the reader; avoid an unhandled rejection on the write side.
  writing.catch(() => undefined);

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    length += value.length;
  }
  await writing;

  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export function gzip(text: string): Promise<Uint8Array<ArrayBuffer>> {
  return transform(new TextEncoder().encode(text), new CompressionStream('gzip'));
}

export async function gunzip(bytes: Uint8Array): Promise<string> {
  const decompressed = await transform(new Uint8Array(bytes), new DecompressionStream('gzip'));
  return new TextDecoder().decode(decompressed);
}

/** True when the bytes start with the gzip magic number. */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
