// post-kit.js: post-processing for shorts: ink outlines, lens blur (DOF), bloom, tone mapping, plus a self-test
// that proves the effects are really running (a wrong GL backend can silently drop them).
// Post order and value ranges follow measurements published (MIT) in mromidev/claude-animated-shorts:
// ink -> lens blur -> bloom (threshold 1.0, strength 0.5, radius 0.6) -> tone map, MSAA 4, no film grain.
//
//   const post = createPost(renderer, scene, camera, { ink: true, dof: true, bloom: true });
//   // per frame, instead of renderer.render(scene, camera):
//   post.setFocus(targetWorldPosition, 'cu');   // shot size: 'cu' | 'mcu' | 'ms' | 'ws' (ws = no blur)
//   post.render();
//   // once after loading (render mode logs the result, render.mjs prints it):
//   post.selfTest();
//
// Put 2D sprites/cutouts on layer NOINK (sprite.root.traverse(o => o.layers.set(NOINK))) so their quads never
// get rectangle outlines; createPost enables that layer on the camera. The ink pass also renders an alpha-aware
// mask of NOINK objects so scenery lines behind a sprite are not drawn across it.
// Known limits: the normal pass ignores alphaTest on scenery (leaves and glass are outlined as solid blocks, which
// suits voxel worlds), and BokehPass's depth ignores sprite alpha (keep sprites in focus, or use ws shots).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const NOINK = 2;

// Lens-blur strength per shot size, as max blur in pixels at 1080 px width (CU 12-16, medium 10-12, wides none).
export const DOF_PX = { hook: 16, cu: 14, mcu: 12, ms: 10, ws: 0 };

const inkShader = {
  uniforms: {
    tDiffuse: { value: null }, tNormal: { value: null }, tDepth: { value: null }, tMask: { value: null },
    resolution: { value: new THREE.Vector2() }, cameraNear: { value: 0.1 }, cameraFar: { value: 2000 },
    inkColor: { value: new THREE.Color('#030303') }, widthNear: { value: 5.1 }, widthFar: { value: 3.3 },
    nearDist: { value: 6 }, farDist: { value: 90 }, fadeStart: { value: 150 }, fadeEnd: { value: 450 },
    depthThreshold: { value: 0.03 }, creaseCos: { value: Math.cos(THREE.MathUtils.degToRad(40)) }, scale: { value: 1 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tNormal, tDepth, tMask;
    uniform vec2 resolution; uniform float cameraNear, cameraFar;
    uniform vec3 inkColor; uniform float widthNear, widthFar, nearDist, farDist, fadeStart, fadeEnd;
    uniform float depthThreshold, creaseCos, scale;
    varying vec2 vUv;
    float viewDist(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
    vec3 nrm(vec2 uv) { return normalize(texture2D(tNormal, uv).xyz * 2.0 - 1.0); }
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float raw = texture2D(tDepth, vUv).x;
      if (raw >= 0.9999) { gl_FragColor = base; return; }
      float d = viewDist(vUv);
      float w = mix(widthNear, widthFar, smoothstep(nearDist, farDist, d)) * scale * 0.5;
      vec2 px = w / resolution;
      // Second difference of 1/z is ~0 on any plane, so grazing floors do not produce false lines.
      float iz = 1.0 / d;
      float ix1 = 1.0 / viewDist(vUv + vec2(px.x, 0.0)), ix0 = 1.0 / viewDist(vUv - vec2(px.x, 0.0));
      float iy1 = 1.0 / viewDist(vUv + vec2(0.0, px.y)), iy0 = 1.0 / viewDist(vUv - vec2(0.0, px.y));
      float d2 = max(abs(ix1 + ix0 - 2.0 * iz), abs(iy1 + iy0 - 2.0 * iz)) / iz;
      float edgeDepth = smoothstep(depthThreshold, depthThreshold * 2.0, d2);
      vec3 n = nrm(vUv);
      float c = min(min(dot(n, nrm(vUv + vec2(px.x, 0.0))), dot(n, nrm(vUv - vec2(px.x, 0.0)))),
                    min(dot(n, nrm(vUv + vec2(0.0, px.y))), dot(n, nrm(vUv - vec2(0.0, px.y)))));
      float edgeCrease = 1.0 - smoothstep(creaseCos - 0.08, creaseCos, c);
      float edge = max(edgeDepth, edgeCrease * 0.85) * (1.0 - smoothstep(fadeStart, fadeEnd, d));
      edge *= 1.0 - texture2D(tMask, vUv).r;   // no world ink across sprites in front
      gl_FragColor = vec4(mix(base.rgb, inkColor, edge), base.a);
    }`,
};

class InkPass extends Pass {
  constructor(scene, camera, width, height, options = {}) {
    super();
    this.scene = scene; this.camera = camera;
    this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
    this.target.depthTexture = new THREE.DepthTexture(width, height);
    this.target.depthTexture.type = THREE.UnsignedIntType;
    this.normalMaterial = new THREE.MeshNormalMaterial();
    this.maskTarget = new THREE.WebGLRenderTarget(width, height);
    this.depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.maskMaterials = new WeakMap();
    this.material = new THREE.ShaderMaterial({ ...inkShader, uniforms: THREE.UniformsUtils.clone(inkShader.uniforms) });
    const u = this.material.uniforms;
    u.resolution.value.set(width, height);
    u.scale.value = height / 1920;
    if (options.color) u.inkColor.value.set(options.color);
    this.quad = new FullScreenQuad(this.material);
  }
  setSize(w, h) { this.target.setSize(w, h); this.maskTarget.setSize(w, h); this.material.uniforms.resolution.value.set(w, h); this.material.uniforms.scale.value = h / 1920; }
  // White, alpha-tested copies of NOINK materials (sprite frames live in texture offset/repeat, so sharing map works).
  maskFor(mat) {
    let m = this.maskMaterials.get(mat);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: '#ffffff', alphaTest: 0.5, side: THREE.DoubleSide }); this.maskMaterials.set(mat, m); }
    if (m.map !== mat.map) { m.map = mat.map || null; m.needsUpdate = true; }
    return m;
  }
  renderMask(renderer) {
    const cam = this.camera, scene = this.scene;
    const prevMask = cam.layers.mask, prevBg = scene.background, prevAuto = renderer.autoClear, prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    scene.background = null;
    renderer.setRenderTarget(this.maskTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.autoClear = false;
    cam.layers.set(0);                      // scenery depth only, so sprites behind walls are not masked
    scene.overrideMaterial = this.depthOnly;
    renderer.render(scene, cam);
    scene.overrideMaterial = null;
    cam.layers.set(NOINK);
    const swapped = [];
    scene.traverse((o) => { if (o.isMesh && o.layers.isEnabled(NOINK) && !Array.isArray(o.material)) { swapped.push([o, o.material]); o.material = this.maskFor(o.material); } });
    renderer.render(scene, cam);
    for (const [o, m] of swapped) o.material = m;
    cam.layers.mask = prevMask;
    renderer.autoClear = prevAuto;
    renderer.setClearColor(prevClear, prevAlpha);
    scene.background = prevBg;
  }
  render(renderer, writeBuffer, readBuffer) {
    const prevOverride = this.scene.overrideMaterial, prevBg = this.scene.background;
    const hadNoInk = this.camera.layers.isEnabled(NOINK);
    this.camera.layers.disable(NOINK);
    this.scene.overrideMaterial = this.normalMaterial;
    this.scene.background = null;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = prevOverride; this.scene.background = prevBg;
    if (hadNoInk) this.camera.layers.enable(NOINK);
    this.renderMask(renderer);
    const u = this.material.uniforms;
    u.tMask.value = this.maskTarget.texture;
    u.tDiffuse.value = readBuffer.texture; u.tNormal.value = this.target.texture; u.tDepth.value = this.target.depthTexture;
    u.cameraNear.value = this.camera.near; u.cameraFar.value = this.camera.far;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export function createPost(renderer, scene, camera, { ink = true, dof = true, bloom = true, inkColor, width = 1080, height = 1920 } = {}) {
  camera.layers.enable(NOINK);
  const pr = renderer.getPixelRatio();       // 2 when render.mjs --scale 2 supersamples
  const rt = new THREE.WebGLRenderTarget(width * pr, height * pr, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));
  const passes = {};
  if (ink) composer.addPass((passes.ink = new InkPass(scene, camera, width * pr, height * pr, { color: inkColor })));
  if (dof) composer.addPass((passes.dof = new BokehPass(scene, camera, { focus: 10, aperture: 0.004, maxblur: 0 })));
  if (bloom) composer.addPass((passes.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.5, 0.6, 1.0)));
  composer.addPass(new OutputPass());

  const api = {
    composer, passes,
    // Focus on a world point (usually the lead's eyes) with blur for the shot size.
    setFocus(point, size = 'mcu') {
      if (!passes.dof) return;
      const px = DOF_PX[size] ?? 0;
      passes.dof.enabled = px > 0;
      const u = passes.dof.uniforms;
      u.focus.value = camera.position.distanceTo(point);
      u.maxblur.value = px / 1080;
      u.aperture.value = 0.0025 * (px / 12);
    },
    render() { composer.render(); },
    // Renders the current frame with and without post and logs whether the effects change the picture.
    selfTest() {
      const gl = renderer.getContext();
      const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight;
      const read = () => { const b = new Uint8Array(bw * bh * 4); gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      const plain = read();
      composer.render();
      const fx = read();
      let changed = 0;
      for (let i = 0; i < plain.length; i += 16) if (Math.abs(plain[i] - fx[i]) > 3 || Math.abs(plain[i + 1] - fx[i + 1]) > 3) changed++;
      const pct = (changed / (plain.length / 16)) * 100;
      const names = Object.keys(passes).filter((k) => passes[k].enabled !== false).join('+') || 'none';
      if (pct < 0.5) console.warn(`[FX] WARNING: ${names} changed only ${pct.toFixed(2)}% of pixels; effects may not be running`);
      else console.log(`[FX] ${names} active (${pct.toFixed(1)}% of pixels changed)`);
      return pct;
    },
  };
  return api;
}
