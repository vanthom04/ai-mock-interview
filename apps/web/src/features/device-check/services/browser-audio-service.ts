export type AudioLevelListener = (level: number) => void;

export class BrowserAudioService {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private meterTimer: number | null = null;
  private samples: Uint8Array<ArrayBuffer> | null = null;
  private generation = 0;
  private level = 0;
  private levelListeners = new Set<() => void>();

  getLevel = () => this.level;

  subscribeLevel = (listener: () => void) => {
    this.levelListeners.add(listener);
    return () => { this.levelListeners.delete(listener); };
  };

  get active() {
    return this.stream?.active ?? false;
  }

  async start(onLevel?: AudioLevelListener): Promise<void> {
    await this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("Microphone access is unavailable.", "NotSupportedError");
    const generation = this.generation;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    if (generation !== this.generation) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      stream.getTracks().forEach((track) => track.stop());
      throw new DOMException("Web Audio is unavailable.", "NotSupportedError");
    }
    const context = new AudioContextConstructor();
    if (context.state === "suspended") await context.resume();
    if (generation !== this.generation) {
      stream.getTracks().forEach((track) => track.stop());
      await context.close();
      return;
    }
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    const samples = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    this.stream = stream;
    this.context = context;
    this.analyser = analyser;
    this.source = source;
    this.samples = samples;
    this.meterTimer = window.setInterval(() => {
      if (!this.analyser || !this.samples) return;
      this.analyser.getByteTimeDomainData(this.samples);
      let squareSum = 0;
      for (const sample of this.samples) {
        const normalized = (sample - 128) / 128;
        squareSum += normalized * normalized;
      }
      const level = Math.min(1, Math.sqrt(squareSum / this.samples.length) * 4);
      this.publishLevel(level);
      onLevel?.(level);
    }, 50);
  }

  async playTestTone(): Promise<void> {
    const ownContext = this.context === null;
    const context = this.context ?? new window.AudioContext();
    if (context.state === "suspended") await context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 440;
    gain.gain.value = 0.055;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.24);
    await new Promise((resolve) => window.setTimeout(resolve, 320));
    if (ownContext && context.state !== "closed") await context.close();
  }

  async stop(): Promise<void> {
    this.generation += 1;
    if (this.meterTimer !== null) window.clearInterval(this.meterTimer);
    this.meterTimer = null;
    this.source?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.samples = null;
    this.publishLevel(0);
    const context = this.context;
    this.context = null;
    if (context && context.state !== "closed") await context.close();
  }

  private publishLevel(level: number) {
    if (this.level === level) return;
    this.level = level;
    this.levelListeners.forEach((listener) => listener());
  }
}

export const browserAudioService = new BrowserAudioService();

export function microphoneError(error: unknown): "denied" | "unavailable" | "failed" {
  if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) return "denied";
  if (error instanceof DOMException && (error.name === "NotFoundError" || error.name === "NotSupportedError")) return "unavailable";
  return "failed";
}
