export default `#version 300 es
precision highp float;
precision highp int;

#define MAX_BANDS 24
#define MAX_STOPS 8
#define PI 3.14159265
#define TAU 6.2831853
#define STREAK_ROWS 64.0

uniform vec2 uRes;
uniform float uTime;
uniform float uFlowTime;
uniform uint uSeed;

uniform int uBandCount;
uniform vec4 uBandGeom[MAX_BANDS];   // left, width, hue span, alpha
uniform vec4 uBandColor[MAX_BANDS];  // hue (deg), saturation, lightness, -
uniform vec4 uBandProf[MAX_BANDS];   // top, middle, bottom, middle position
uniform float uSoftness;
uniform float uIntensity;

uniform vec3 uBgTop;
uniform vec3 uBgBottom;

uniform float uStreakStrength;
uniform float uStreakSize;
uniform float uStreakContrast;
uniform float uStreakLength;
uniform float uVignette;

uniform int uGradMode;
uniform float uGradMix;
uniform float uGradOffset;
uniform int uStopCount;
uniform vec4 uStops[MAX_STOPS];      // rgb, position

out vec4 outColor;

float hashU(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  x ^= x >> 16u;
  return float(x) / 4294967295.0;
}

float hashCol(float col, uint k) {
  return hashU(uint(int(col) + 65536) * 16u + k + uSeed * 1048576u);
}

vec3 hsl2rgb(float h, float s, float l) {
  vec3 k = mod(vec3(0.0, 8.0, 4.0) + h / 30.0, 12.0);
  float a = s * min(l, 1.0 - l);
  return l - a * clamp(min(k - 3.0, 9.0 - k), -1.0, 1.0);
}

vec3 sampleGradient(float t) {
  // Triangle wrap keeps the animated gradient seamless
  float x = t + uGradOffset;
  t = 1.0 - abs(mod(x, 2.0) - 1.0);
  vec3 c = uStops[0].rgb;
  for (int i = 1; i < MAX_STOPS; i++) {
    if (i >= uStopCount) break;
    float p0 = uStops[i - 1].w;
    float p1 = uStops[i].w;
    c = mix(c, uStops[i].rgb, clamp((t - p0) / max(p1 - p0, 1e-4), 0.0, 1.0));
  }
  return c;
}

float streak(float col, float y) {
  float r0 = hashCol(col, 0u);
  float fi = floor(col / 6.0);
  float ff = fract(col / 6.0);
  ff = ff * ff * (3.0 - 2.0 * ff);
  float cluster = mix(hashCol(fi * 6.0, 9u), hashCol(fi * 6.0 + 6.0, 9u), ff);
  float base = clamp(0.35 * r0 + 0.65 * (0.25 + 0.6 * cluster), 0.05, 1.0);

  float freq = mix(0.02, 0.22, hashCol(col, 1u)) / uStreakLength;
  float phase = hashCol(col, 2u) * TAU;
  float speed = mix(0.3, 2.0, hashCol(col, 3u));
  float phase2 = hashCol(col, 4u) * TAU;
  float flow = mix(0.5, 1.5, hashCol(col, 5u));

  float pulse = 0.7 + 0.3 * sin(uTime * speed + phase2);
  float v = base * pulse * (0.55 + 0.45 * sin(y * STREAK_ROWS * freq + phase - uFlowTime * flow));
  return pow(clamp(v, 0.0, 1.0), uStreakContrast);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = vec2(frag.x / uRes.x, 1.0 - frag.y / uRes.y);

  vec3 col = mix(uBgTop, uBgBottom, uv.y);
  vec3 light = vec3(0.0);

  for (int i = 0; i < MAX_BANDS; i++) {
    if (i >= uBandCount) break;
    vec4 g = uBandGeom[i];
    float u = (uv.x - g.x) / g.y;
    if (u <= 0.0 || u >= 1.0) continue;

    float env = pow(sin(PI * u), uSoftness);
    vec4 bc = uBandColor[i];
    vec3 rgb = hsl2rgb(mod(bc.x + g.z * u, 360.0), bc.y, bc.z);

    if (uGradMode > 0) {
      float gt = uGradMode == 1 ? uv.x : (uGradMode == 2 ? uv.y : u);
      vec3 gc = sampleGradient(gt) * (bc.z * 2.0);
      rgb = mix(rgb, gc, uGradMix);
    }

    vec4 p = uBandProf[i];
    float prof = uv.y < p.w
      ? mix(p.x, p.y, uv.y / p.w)
      : mix(p.y, p.z, (uv.y - p.w) / (1.0 - p.w));

    light += rgb * (g.w * env * prof);
  }

  col = min(col + light * uIntensity, vec3(1.0));

  // Fine vertical streaks, linearly interpolated between neighbour columns
  if (uStreakStrength > 0.0) {
    float cx = frag.x / uStreakSize - 0.5;
    float c0 = floor(cx);
    float v = mix(streak(c0, uv.y), streak(c0 + 1.0, uv.y), cx - c0);
    // Scaled so the average stays close to 1: gaps get darker, streak cores brighter
    col *= mix(1.0, v * 1.8, uStreakStrength);
  }

  // Vignette
  float r = length(uRes) * 0.5;
  float d = length(frag - uRes * 0.5);
  col *= 1.0 - uVignette * clamp((d - 0.3 * r) / (0.7 * r), 0.0, 1.0);

  outColor = vec4(min(col, vec3(1.0)), 1.0);
}`;
