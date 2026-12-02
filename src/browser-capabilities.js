import { backgroundPattern } from './background-patterns';
import { activeBackgroundExtension } from './background-extension';
import { message } from './i18n';

export function supportsFloatTargets(gl, webgl2) {
  const extension = webgl2 ? gl.getExtension('EXT_color_buffer_float')
    : gl.getExtension('OES_texture_float') && gl.getExtension('WEBGL_color_buffer_float');
  return Boolean(extension && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0);
}

function webglContext(kind, strict) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const options = { failIfMajorPerformanceCaveat: strict };
  return canvas.getContext(kind, options) ?? (kind === 'webgl' ? canvas.getContext('experimental-webgl', options) : null);
}

function probeWebGl(kind) {
  let gl;
  try {
    gl = webglContext(kind, true);
    const limited = !gl;
    gl ??= webglContext(kind, false);
    if (!gl || gl.isContextLost()) return { status: 'off' };
    gl.clearColor(1, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (pixel[0] !== 255 || gl.getError() !== gl.NO_ERROR) return { status: 'off' };
    return { status: limited ? 'limited' : 'on',
      detail: limited ? 'A böngésző teljesítménykorlátot jelez a WebGL-nél.' : undefined,
      floatTextures: supportsFloatTargets(gl, kind === 'webgl2') };
  } catch {
    return { status: 'off' };
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

export const supports = (probe) => probe?.status === 'on' || probe?.status === 'limited';

export function probeBrowser() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const video = document.createElement('video');
  const canvas2d = Boolean(canvas.getContext('2d'));
  let jpeg = false;
  try {
    jpeg = canvas2d && typeof canvas.toBlob === 'function' && canvas.toDataURL('image/jpeg').startsWith('data:image/jpeg');
  } catch {
    // Privacy settings can deny image readback while permitting a Canvas 2D context.
  }
  return {
    webgl: probeWebGl('webgl'),
    webgl2: probeWebGl('webgl2'),
    webgpu: { status: 'waiting' },
    canvas2d,
    jpeg,
    wasm: globalThis.WebAssembly?.validate(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)) === true,
    worker: typeof Worker === 'function',
    audioMix: typeof AudioContext === 'function',
    audioWaveform: typeof OfflineAudioContext === 'function',
    mp4: Boolean(video.canPlayType('video/mp4; codecs="avc1.42E028"')),
    webm: Boolean(video.canPlayType('video/webm; codecs="vp9"')),
  };
}

export async function probeWebGpu() {
  if (!globalThis.isSecureContext) return { status: 'off', detail: 'A WebGPU biztonságos környezetet igényel (HTTPS vagy localhost).' };
  if (!navigator.gpu) return { status: 'off', detail: 'A böngészőben a WebGPU API nem érhető el.' };
  let expired = false;
  let timer;
  let device;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      resolve({ status: 'off', detail: 'A WebGPU próba nem válaszolt időben.' });
    }, 4000);
  });
  const run = async () => {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter || expired) return { status: 'off', detail: 'A böngésző nem adott használható WebGPU-adaptert.' };
      const requested = await adapter.requestDevice();
      if (expired) {
        requested.destroy();
        return;
      }
      device = requested;
      device.pushErrorScope('validation');
      const buffer = device.createBuffer({ size: 4, usage: GPUBufferUsage.COPY_DST });
      const encoder = device.createCommandEncoder();
      encoder.clearBuffer(buffer);
      device.queue.submit([encoder.finish()]);
      const completed = await Promise.race([
        device.lost.then(() => false),
        Promise.all([device.queue.onSubmittedWorkDone(), device.popErrorScope()]).then(([, error]) => !error),
      ]);
      buffer.destroy();
      if (completed) {
        const fallback = adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter;
        return { status: fallback ? 'limited' : 'on', shaderF16: adapter.features.has('shader-f16'), detail: fallback
          ? 'A WebGPU tartalék adapterrel fut.' : 'A WebGPU-eszköz végrehajtotta a próbaműveletet.' };
      }
    } catch {
      // An adapter may exist while the logical device or its command queue is unavailable.
    }
    return { status: 'off', detail: 'A WebGPU-eszközön a próbaművelet sikertelen.' };
  };
  try {
    return await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
    device?.destroy();
  }
}

export const vantaWebGl = (caps) => supports(caps.webgl2) ? caps.webgl2 : caps.webgl;
const unavailable = (title, ...args) => ({ blocking: true, notice: message(title, ...args) });
const canvasIssue = () => unavailable('A kártya képi megjelenítéséhez Canvas 2D szükséges.');

export function backgroundCapabilityIssue(data, caps) {
  if (!caps || data?.mode !== 'pattern' || activeBackgroundExtension(data)) return null;
  const pattern = backgroundPattern(data.pattern);
  if (pattern.family !== 'vanta' || pattern.id === 'vanta-topology') return null;
  const gl = vantaWebGl(caps);
  if (!supports(gl)) return unavailable('A(z) {0} effekt működéséhez WebGL szükséges.', message(pattern.label));
  if (pattern.id === 'vanta-birds' && !gl.floatTextures) {
    return { notice: message('A Madárraj GPU-s módjához lebegőpontos WebGL-textúrák szükségesek.') };
  }
  return gl.status === 'limited'
    ? { notice: message('A(z) {0} effekt WebGL-je korlátozott gyorsítással fut.', message(pattern.label)) }
    : null;
}

export function renderCapabilityIssue(settings, caps, audio = false) {
  if (!caps) return null;
  if (!caps.canvas2d) return canvasIssue();
  if (!caps.wasm) return unavailable('A böngészőben a videókódoláshoz WebAssembly szükséges.');
  if (!caps.worker && (settings?.format === 'mp4' || audio)) {
    return unavailable('Az MP4 és a hangsáv kódolásához Worker támogatás szükséges.');
  }
  if (settings?.format === 'mp4' && !caps.jpeg) return unavailable('Az MP4 rendereléséhez a böngészőnek JPEG képkockákat kell előállítania.');
  return null;
}

export function cardCapabilityIssue(type, data, caps, { videoFormat, renderAudio }) {
  if (!caps) return null;
  if (type === 'render') return renderCapabilityIssue(data, caps, renderAudio);
  if (type === 'audio') {
    return !caps.audioWaveform || !caps.audioMix
      ? { notice: message('A teljes hangszerkesztéshez Web Audio szükséges. A hullámforma vagy a szintmérő korlátozott lehet.') }
      : null;
  }
  if (!caps.canvas2d) return canvasIssue();
  if (type === 'background') return backgroundCapabilityIssue(data, caps);
  if (type === 'video' && videoFormat && !caps[videoFormat]) {
    return { notice: message('A böngésző nem jelzi a(z) {0} kimenet lejátszásának támogatását.', videoFormat === 'mp4' ? 'MP4 / H.264' : 'WebM / VP9') };
  }
  return null;
}
