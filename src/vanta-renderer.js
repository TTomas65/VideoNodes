import * as Three from 'three';
import VantaBase from 'vanta/src/_base.js';
import { seededRandom } from './background-random.js';
import { localizedError } from './i18n.js';
import { supportsFloatTargets } from './browser-capabilities.js';
import cloudNoise from './vanta-cloud-noise.png';

// Vanta 0.5.x uses the old vertex-color constant. Three r134 expects a boolean.
const THREE = { ...Three, VertexColors: true };
const modules = {
  clouds2: () => import('vanta/src/vanta.clouds2.js'),
  fog: () => import('vanta/src/vanta.fog.js'),
  birds: () => import('vanta/src/vanta.birds.js'),
  cells: () => import('vanta/src/vanta.cells.js'),
  waves: () => import('vanta/src/vanta.waves.js'),
  net: () => import('vanta/src/vanta.net.js'),
  topology: () => import('vanta/src/vanta.topology.js'),
};
const seed = 28173;
const cache = new Map();
const gpuError = () => localizedError('A Vanta.js effekt futtatásához működő WebGL szükséges.');

function runSeeded(random, run) {
  const original = Math.random;
  Math.random = random;
  try {
    return run();
  } finally {
    Math.random = original;
  }
}

function manualSketch(P5) {
  return class extends P5 {
    constructor(sketch) {
      super((p) => {
        sketch(p);
        const setup = p.setup;
        p.setup = () => {
          p.pixelDensity(1);
          p.noiseSeed(seed);
          p.randomSeed(seed);
          p.noLoop();
          setup();
          // Vanta requests an additional resize after setup. A same-size resize would erase the trails.
          const resize = p.resizeCanvas.bind(p);
          p.resizeCanvas = (width, height) => {
            if (p.width !== width || p.height !== height) resize(width, height, true);
          };
        };
      }, document.createElement('div'));
    }
  };
}

function dispose(effect) {
  const renderer = effect.renderer;
  for (const variable of effect.gpuCompute?.variables ?? []) {
    variable.initialValueTexture.dispose();
    variable.material.dispose();
    variable.renderTargets.forEach((target) => target.dispose());
  }
  if (renderer && !effect.el.contains(renderer.domElement)) effect.el.appendChild(renderer.domElement);
  try {
    effect.destroy();
  } finally {
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}

function createEffect(name, factory, width, height, options, resources) {
  const prototype = VantaBase.prototype;
  const { animationLoop, initThree } = prototype;
  const random = seededRandom(seed);
  const el = document.createElement('div');
  // Keep the clock under the scene painter's control. The renderer is offscreen and never listens to input.
  prototype.animationLoop = () => {};
  prototype.initThree = function () {
    if (resources.p5) return;
    initThree.call(this);
    if (name === 'birds') {
      // Vanta's bird geometry sets the flock texture size. Build it before the GPU simulation.
      const buildGeometry = this.initGpgpuBirds.bind(this);
      const initCompute = this.initComputeRenderer.bind(this);
      this.initComputeRenderer = () => {
        buildGeometry();
        initCompute();
      };
      this.initGpgpuBirds = () => {};
    }
  };
  let effect;
  try {
    effect = runSeeded(random, () => factory({
      ...options, THREE, p5: resources.p5, el, minWidth: width, minHeight: height,
      mouseControls: false, touchControls: false, gyroControls: false, texturePath: undefined,
      scale: window.devicePixelRatio || 1, scaleMobile: window.devicePixelRatio || 1,
      backgroundAlpha: 1, waveSpeed: 1,
    }));
  } catch (error) {
    if (!resources.p5) throw gpuError();
    throw error;
  } finally {
    prototype.animationLoop = animationLoop;
    prototype.initThree = initThree;
  }
  if (name === 'birds') {
    delete effect.initGpgpuBirds;
    delete effect.initComputeRenderer;
  }
  window.removeEventListener('resize', effect.resize);
  const canvas = effect.getCanvasElement();
  if (effect.gpuCompute && !supportsFloatTargets(effect.renderer.getContext(), effect.renderer.capabilities.isWebGL2)) {
    dispose(effect);
    throw localizedError('A Madárraj GPU-s módjához lebegőpontos WebGL-textúrák szükségesek.');
  }
  if (!canvas || (!resources.p5 && (!effect.camera || !el.contains(canvas)))) {
    dispose(effect);
    throw gpuError();
  }
  if (resources.texture) {
    effect.uniforms.iTex = { value: resources.texture };
    const material = effect.scene.children[0].material;
    // The gallery exposes backgroundColor, which the stock opaque shader leaves unused.
    material.fragmentShader = material.fragmentShader
      .replace('uniform vec3 skyColor;', 'uniform vec3 skyColor; uniform vec3 backgroundColor;')
      .replace('vec3 out1 = skyColor - d.w;', 'vec3 out1 = skyColor - d.w + backgroundColor * (0.2 + 0.15 * clamp(-d.w, 0.0, 1.0));');
    // Clouds II applies speed in its fragment shader. Scene time supplies the speed once below.
    effect.uniforms.speed.value = 1;
  }
  if (name === 'cells') {
    const material = effect.scene.children[0].material;
    // Define cell size in terms of the frame, independent of thumbnail, preview, or export resolution.
    material.fragmentShader = material.fragmentShader.replace('uv * iResolution.xy / 1500.0',
      'uv * vec2(iResolution.x / iResolution.y, 1.0) * (1080.0 / 1500.0)');
  }
  return { effect, canvas, random, points: effect.points?.map((p) => ({ position: p.position.clone(), rate: p.r })), step: -1 };
}

function rewindBirds(entry) {
  const { effect } = entry;
  if (!effect.gpuCompute) return false;
  for (const { initialValueTexture, renderTargets } of effect.gpuCompute.variables) {
    renderTargets.forEach((target) => effect.gpuCompute.renderTexture(initialValueTexture, target));
  }
  effect.gpuCompute.currentTextureIndex = 0;
  effect.last = 0;
  entry.step = -1;
  return true;
}

function stepBirds(entry, target) {
  const { effect, random } = entry;
  const now = performance.now;
  let frameTime;
  performance.now = () => frameTime;
  try {
    runSeeded(random, () => {
      for (let frame = entry.step + 1; frame <= target; frame += 1) {
        frameTime = 1000 + frame * (1000 / 30);
        effect.mouseX = effect.mouseY = 10000;
        effect.onUpdate();
      }
    });
  } finally {
    performance.now = now;
  }
}

function surfaceSize(width, height, effect) {
  // The accumulating p5 effect uses pixel-sized particles. Keep its density consistent in previews and exports.
  const scale = Math.min(effect === 'topology' ? 640 / Math.max(width, height) : 1,
    (effect === 'clouds2' ? 960 : 1920) / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

const rgb = (value) => '#' + value.toString(16).padStart(6, '0');

export async function loadVantaEffect(name) {
  const [{ default: factory }, p5, texture] = await Promise.all([
    modules[name](),
    name === 'topology' && import('p5').then(async ({ default: P5 }) => {
      if (document.readyState !== 'complete') await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
      return manualSketch(P5);
    }),
    // Noise image used by the original Vanta Clouds II example (vantajs.com/gallery/noise.png).
    name === 'clouds2' && new THREE.TextureLoader().loadAsync(cloudNoise),
  ]);
  const resources = { p5, texture };
  const stateful = name === 'topology' || name === 'birds';
  return (ctx, width, height, options, seconds, speed) => {
    const [w, h] = surfaceSize(width, height, name);
    const time = Math.max(0, seconds) * (name === 'waves' ? 1 : speed);
    // The topology trails build up to a settled image. Bound its history for long seeks.
    const step = name === 'topology' ? 28 + Math.floor(Math.min(time, 14) * 30 + 1e-7) : Math.floor(time * 30 + 1e-7);
    const key = JSON.stringify(options);
    let entry = cache.get(ctx);
    cache.delete(ctx);
    const matches = entry?.name === name && entry.w === w && entry.h === h;
    const update = matches && (entry.effect.mode === 'shader' || name === 'waves');
    if (!matches || (!update && entry.key !== key) ||
      (stateful && step < entry.step && !(name === 'birds' && rewindBirds(entry))) ||
      entry.effect.renderer?.getContext().isContextLost()) {
      if (entry) dispose(entry.effect);
      if (cache.size >= 5) {
        const oldest = cache.keys().next().value;
        dispose(cache.get(oldest).effect);
        cache.delete(oldest);
      }
      entry = { name, w, h, key, ...createEffect(name, factory, w, h, options, resources) };
    } else if (entry.key !== key) {
      entry.effect.setOptions(options);
      entry.key = key;
    }
    cache.set(ctx, entry);
    const { effect, canvas } = entry;
    if (p5) {
      if (step > entry.step) effect.p5.redraw(step - Math.max(0, entry.step));
      ctx.fillStyle = rgb(options.backgroundColor);
      ctx.fillRect(0, 0, width, height);
    } else {
      effect.t = time * 60;
      if (effect.uniforms) {
        effect.uniforms.iTime.value = time;
        effect.uniforms.iResolution.value.set(w, h);
      }
      if (name === 'waves') {
        effect.options.waveSpeed = speed;
        effect.camera.position.copy(effect.cameraPosition).divideScalar(options.zoom);
        effect.triggerMouseMove();
        if (!entry.initialized) effect.onUpdate(); // The first Vanta update stores the undeformed geometry.
        entry.initialized = true;
      }
      if (name === 'net') {
        effect.points.forEach((point, index) => {
          const { position, rate } = entry.points[index];
          point.position.copy(position);
          point.r = rate * (1 + effect.t);
        });
      }
      if (name === 'birds') stepBirds(entry, step);
      else effect.onUpdate?.();
      effect.renderer.setClearColor(options.backgroundColor ?? 0x000000, 1);
      effect.renderer.render(effect.scene, effect.camera);
    }
    entry.step = step;
    ctx.drawImage(canvas, 0, 0, width, height);
  };
}
