import { CameraService } from './camera.service';

interface FakeTrack {
  stop: ReturnType<typeof vi.fn>;
  getSettings: () => MediaTrackSettings;
  addEventListener: (type: string, listener: () => void) => void;
  end: () => void;
}

function makeStream(deviceId: string): { stream: MediaStream; track: FakeTrack } {
  const listeners: (() => void)[] = [];
  const track: FakeTrack = {
    stop: vi.fn(),
    getSettings: () => ({ deviceId }),
    addEventListener: (_type, listener) => listeners.push(listener),
    end: () => listeners.forEach((listener) => listener()),
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return { stream: stream as unknown as MediaStream, track };
}

function domError(name: string): Error {
  return Object.assign(new Error(name), { name });
}

describe('CameraService', () => {
  const getUserMedia = vi.fn<(constraints: MediaStreamConstraints) => Promise<MediaStream>>();
  const enumerateDevices = vi.fn<() => Promise<Partial<MediaDeviceInfo>[]>>();

  beforeEach(() => {
    getUserMedia.mockReset();
    enumerateDevices.mockReset().mockResolvedValue([
      { kind: 'videoinput', deviceId: 'cam-1', label: 'Laptop camera' },
      { kind: 'audioinput', deviceId: 'mic-1', label: 'Microphone' },
      { kind: 'videoinput', deviceId: 'cam-2', label: '' },
    ]);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia, enumerateDevices, addEventListener: vi.fn() },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
    vi.restoreAllMocks();
  });

  it('starts idle without a stream', () => {
    const camera = new CameraService();

    expect(camera.state()).toBe('idle');
    expect(camera.stream()).toBeNull();
    expect(camera.devices()).toEqual([]);
  });

  it('requests 1280x720 at 30 FPS without audio and becomes active', async () => {
    const { stream } = makeStream('cam-1');
    getUserMedia.mockResolvedValue(stream);
    const camera = new CameraService();

    const started = camera.start();
    expect(camera.state()).toBe('requesting');
    await started;

    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: false,
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    });
    expect(camera.state()).toBe('active');
    expect(camera.stream()).toBe(stream);
    expect(camera.selectedDeviceId()).toBe('cam-1');
  });

  it('lists video inputs once access is granted', async () => {
    getUserMedia.mockResolvedValue(makeStream('cam-1').stream);
    const camera = new CameraService();

    await camera.start();

    expect(camera.devices()).toEqual([
      { deviceId: 'cam-1', label: 'Laptop camera' },
      { deviceId: 'cam-2', label: 'Kamera 2' },
    ]);
  });

  it('reports denied permission and allows a retry', async () => {
    getUserMedia.mockRejectedValueOnce(domError('NotAllowedError'));
    const camera = new CameraService();

    await camera.start();
    expect(camera.state()).toBe('denied');
    expect(camera.stream()).toBeNull();

    getUserMedia.mockResolvedValue(makeStream('cam-1').stream);
    await camera.start();
    expect(camera.state()).toBe('active');
  });

  it('reports other failures as error', async () => {
    getUserMedia.mockRejectedValue(domError('NotFoundError'));
    const camera = new CameraService();

    await camera.start();

    expect(camera.state()).toBe('error');
  });

  it('switches to the selected device and releases the previous stream', async () => {
    const first = makeStream('cam-1');
    const second = makeStream('cam-2');
    getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    const camera = new CameraService();

    await camera.start();
    await camera.start('cam-2');

    expect(getUserMedia).toHaveBeenLastCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ deviceId: { exact: 'cam-2' } }),
      }),
    );
    expect(first.track.stop).toHaveBeenCalledOnce();
    expect(camera.stream()).toBe(second.stream);
    expect(camera.selectedDeviceId()).toBe('cam-2');
  });

  it('discards a stream that arrives after a newer request', async () => {
    const stale = makeStream('cam-1');
    const current = makeStream('cam-2');
    let resolveStale!: (stream: MediaStream) => void;
    getUserMedia
      .mockReturnValueOnce(new Promise((resolve) => (resolveStale = resolve)))
      .mockResolvedValueOnce(current.stream);
    const camera = new CameraService();

    const staleStart = camera.start('cam-1');
    await camera.start('cam-2');
    resolveStale(stale.stream);
    await staleStart;

    expect(stale.track.stop).toHaveBeenCalledOnce();
    expect(camera.stream()).toBe(current.stream);
    expect(camera.state()).toBe('active');
  });

  it('stops the tracks and returns to idle on stop', async () => {
    const { stream, track } = makeStream('cam-1');
    getUserMedia.mockResolvedValue(stream);
    const camera = new CameraService();
    await camera.start();

    camera.stop();

    expect(track.stop).toHaveBeenCalledOnce();
    expect(camera.stream()).toBeNull();
    expect(camera.state()).toBe('idle');
  });

  it('reports an error when the camera stream ends unexpectedly', async () => {
    const { stream, track } = makeStream('cam-1');
    getUserMedia.mockResolvedValue(stream);
    const camera = new CameraService();
    await camera.start();

    track.end();

    expect(camera.state()).toBe('error');
    expect(camera.stream()).toBeNull();
  });
});
