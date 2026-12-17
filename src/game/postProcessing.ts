import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GRAPHICS_PRESET_CONFIGS, type SolarAtmosphereSample } from './rendering';
import type { GraphicsPreset } from './types';

// Single-pass Cinematic Color Grading + Lightweight Depth Screen-Space AO + Optical Vignette
const CinematicGradeAoShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.25 },
    uCameraFar: { value: 620.0 },
    uAoStrength: { value: 0.0 }, // 0 = off (LOW/HIGH), >0 = depth-based screen-space AO (ULTRA)
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.04 },
    uWarmth: { value: 0.1 },
    uTintColor: { value: new THREE.Color(0xffe4bc) },
    uTintStrength: { value: 0.04 },
    uVignette: { value: 0.18 },
    uLightningFlash: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    #include <packing>

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uAoStrength;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uWarmth;
    uniform vec3 uTintColor;
    uniform float uTintStrength;
    uniform float uVignette;
    uniform float uLightningFlash;

    varying vec2 vUv;

    float readLinearDepth(vec2 coord) {
      float fragCoordZ = texture2D(tDepth, coord).x;
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
      return -viewZ;
    }

    // Fast 8-tap depth-horizon AO in linear view space (zero extra geometry passes)
    float computeDepthAo(vec2 uv) {
      float centerZ = readLinearDepth(uv);
      if (centerZ > 72.0 || centerZ <= uCameraNear + 0.05) {
        return 1.0;
      }

      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      float radiusPx = clamp(24.0 / max(centerZ, 2.2), 2.5, 11.0);
      vec2 stepUv = texel * radiusPx;

      // Interleaved Bayer-like rotation removes banding without extra blur pass
      float ang = fract(sin(dot(floor(uv * uResolution), vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
      float cs = cos(ang);
      float sn = sin(ang);
      mat2 rot = mat2(cs, -sn, sn, cs);

      float occ = 0.0;
      vec2 dirs[8];
      dirs[0] = vec2(1.0, 0.0);
      dirs[1] = vec2(-1.0, 0.0);
      dirs[2] = vec2(0.0, 1.0);
      dirs[3] = vec2(0.0, -1.0);
      dirs[4] = vec2(0.707, 0.707) * 0.62;
      dirs[5] = vec2(-0.707, 0.707) * 0.62;
      dirs[6] = vec2(0.707, -0.707) * 0.62;
      dirs[7] = vec2(-0.707, -0.707) * 0.62;

      float range = max(0.35, centerZ * 0.085);
      for (int i = 0; i < 8; i++) {
        vec2 sampleUv = clamp(uv + (rot * dirs[i]) * stepUv, vec2(0.001), vec2(0.999));
        float sampleZ = readLinearDepth(sampleUv);
        float dz = centerZ - sampleZ;
        if (dz > 0.035 && dz < range) {
          float falloff = 1.0 - smoothstep(range * 0.35, range, dz);
          occ += falloff;
        }
      }

      float distFade = 1.0 - smoothstep(38.0, 72.0, centerZ);
      float ao = 1.0 - clamp((occ / 8.0) * uAoStrength * 1.45 * distFade, 0.0, 0.52);
      return ao;
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = base.rgb;

      // 1. Optional Screen-Space Depth Ambient Occlusion (ULTRA preset)
      if (uAoStrength > 0.001) {
        float ao = computeDepthAo(vUv);
        // Apply AO strongly in shadows/midtones, softly preserving glowing emissives
        float lumPre = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float emissiveProtect = smoothstep(0.95, 2.2, lumPre);
        col *= mix(ao, 1.0, emissiveProtect);
      }

      // 2. Weather- & Time-of-Day Cinematic Color Grading (Linear Space)
      // Subtle color temperature shift (warm golden desert vs cool night/rain)
      vec3 warmBal = vec3(
        1.0 + uWarmth * 0.11,
        1.0 + uWarmth * 0.025,
        1.0 - uWarmth * 0.12
      );
      col *= warmBal;

      // Filmic S-curve contrast around mid-gray pivot
      float pivot = 0.18;
      col = max(vec3(0.0), (col - pivot) * uContrast + pivot);

      // Vibrance / Saturation calibration
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Subtle atmospheric color grade wash
      col = mix(col, col * uTintColor * 1.18, uTintStrength);

      // Lightning sky flash pulse in desert squall
      col += vec3(0.18, 0.21, 0.28) * uLightningFlash;

      // 3. Subtle optical lens vignette (never crushes HUD corners)
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.24, 0.78, r2) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(col, vec3(0.0)), base.a);
    }
  `,
};

export interface PostProcessingPipeline {
  readonly isUsingComposer: boolean;
  applyPreset: (preset: GraphicsPreset, userPostEnabled: boolean) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  updateAtmosphere: (
    atmosphere: SolarAtmosphereSample,
    lightningFlash: number,
    camera: THREE.PerspectiveCamera
  ) => void;
  render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  dispose: () => void;
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  pixelRatio: number,
  isSoftwareGl: boolean,
  initialPreset: GraphicsPreset,
  initialPostEnabled: boolean
): PostProcessingPipeline {
  // Software WebGL (headless/VDI) always renders directly without multi-pass composer to prevent stalls
  let composer: EffectComposer | null = null;
  let renderTarget1: THREE.WebGLRenderTarget | null = null;
  let depthTexture1: THREE.DepthTexture | null = null;
  let depthTexture2: THREE.DepthTexture | null = null;
  let fallbackDepthTex: THREE.DataTexture | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let gradePass: ShaderPass | null = null;
  let outputPass: OutputPass | null = null;

  let activePreset: GraphicsPreset = initialPreset;
  let postEnabled = initialPostEnabled;
  let composerActive = false;

  const canRenderHalfFloat =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  const canUseDepthTex =
    renderer.capabilities.isWebGL2 || renderer.extensions.has('WEBGL_depth_texture');

  const ensureComposer = (w: number, h: number, pr: number) => {
    if (isSoftwareGl || composer) return;

    const baseW = Math.max(2, Math.floor(w));
    const baseH = Math.max(2, Math.floor(h));
    const rtW = Math.max(2, Math.floor(baseW * pr));
    const rtH = Math.max(2, Math.floor(baseH * pr));
    const rtType = canRenderHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    // Crucial: give renderTarget1 and renderTarget2 SEPARATE DepthTexture instances.
    // WebGLRenderTarget.clone() inside EffectComposer otherwise copies depthTexture by reference,
    // causing a WebGL2 feedback loop (GL_INVALID_OPERATION -> black canvas) when ShaderPass reads tDepth!
    if (canUseDepthTex) {
      depthTexture1 = new THREE.DepthTexture(baseW, baseH);
      depthTexture1.type = THREE.UnsignedIntType;
      depthTexture2 = new THREE.DepthTexture(baseW, baseH);
      depthTexture2.type = THREE.UnsignedIntType;
    }

    fallbackDepthTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    fallbackDepthTex.needsUpdate = true;

    renderTarget1 = new THREE.WebGLRenderTarget(baseW, baseH, {
      type: rtType,
      samples: 0,
      depthBuffer: true,
      depthTexture: depthTexture1 ?? undefined,
    });
    renderTarget1.texture.name = 'EffectComposer.rt1';

    composer = new EffectComposer(renderer, renderTarget1);
    if (depthTexture2) {
      composer.renderTarget2.depthTexture = depthTexture2;
    }
    composer.setPixelRatio(pr);
    composer.setSize(baseW, baseH);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Half-resolution selective bloom for crisp headlights, brake lamps, sun & skyline glow
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(baseW * 0.5)), Math.max(2, Math.floor(baseH * 0.5))),
      0.26,
      0.42,
      0.88
    );
    composer.addPass(bloomPass);

    gradePass = new ShaderPass(CinematicGradeAoShader);
    gradePass.uniforms.tDepth.value = fallbackDepthTex;
    gradePass.uniforms.uResolution.value.set(rtW, rtH);
    const origGradeRender = gradePass.render.bind(gradePass);
    gradePass.render = (ren, writeBuf, readBuf, delta, mask) => {
      if (gradePass) {
        // Bind ONLY the read buffer's depth texture (distinct from writeBuf's depth texture!)
        // and fall back safely when depth textures aren't present.
        const readDepth = readBuf.depthTexture;
        if (readDepth && writeBuf.depthTexture !== readDepth) {
          gradePass.uniforms.tDepth.value = readDepth;
        } else {
          gradePass.uniforms.tDepth.value = fallbackDepthTex;
          gradePass.uniforms.uAoStrength.value = 0.0;
        }
      }
      origGradeRender(ren, writeBuf, readBuf, delta, mask);
    };
    composer.addPass(gradePass);

    outputPass = new OutputPass();
    composer.addPass(outputPass);
  };

  const syncPassToggles = () => {
    const cfg = GRAPHICS_PRESET_CONFIGS[activePreset];
    composerActive =
      !isSoftwareGl &&
      postEnabled &&
      (cfg.bloomEnabled || cfg.colorGradingEnabled || cfg.ssaoEnabled);

    if (composerActive && !composer) {
      ensureComposer(width, height, pixelRatio);
    }

    if (bloomPass) {
      bloomPass.enabled = composerActive && cfg.bloomEnabled;
    }
    if (gradePass) {
      gradePass.enabled = composerActive && (cfg.colorGradingEnabled || cfg.ssaoEnabled);
      gradePass.uniforms.uAoStrength.value =
        cfg.ssaoEnabled && canUseDepthTex ? cfg.ssaoStrength : 0.0;
    }
  };

  syncPassToggles();

  let curW = width;
  let curH = height;
  let curPr = pixelRatio;

  return {
    get isUsingComposer() {
      return composerActive && composer !== null;
    },

    applyPreset(preset, userPostEnabled) {
      activePreset = preset;
      postEnabled = userPostEnabled;
      if (!isSoftwareGl && userPostEnabled && !composer) {
        ensureComposer(curW, curH, curPr);
      }
      syncPassToggles();
    },

    setSize(w, h, pr) {
      curW = Math.max(2, Math.floor(w));
      curH = Math.max(2, Math.floor(h));
      curPr = pr;
      if (!composer) return;

      composer.setPixelRatio(pr);
      composer.setSize(curW, curH);

      const rtW = Math.max(2, Math.floor(curW * pr));
      const rtH = Math.max(2, Math.floor(curH * pr));
      if (bloomPass) {
        bloomPass.resolution.set(
          Math.max(2, Math.floor(curW * 0.5)),
          Math.max(2, Math.floor(curH * 0.5))
        );
      }
      if (gradePass) {
        gradePass.uniforms.uResolution.value.set(rtW, rtH);
      }
    },

    updateAtmosphere(atm, lightningFlash, cam) {
      if (!composerActive) return;
      const cfg = GRAPHICS_PRESET_CONFIGS[activePreset];

      if (bloomPass && bloomPass.enabled) {
        bloomPass.strength = atm.bloomStrength * (activePreset === 'ultra' ? 1.08 : 0.92);
        bloomPass.threshold = atm.bloomThreshold;
        bloomPass.radius = activePreset === 'ultra' ? 0.52 : 0.42;
      }

      if (gradePass && gradePass.enabled) {
        const u = gradePass.uniforms;
        u.uCameraNear.value = cam.near;
        u.uCameraFar.value = cam.far;
        u.uAoStrength.value = cfg.ssaoEnabled && canUseDepthTex ? cfg.ssaoStrength : 0.0;
        u.uSaturation.value = atm.gradeSaturation;
        u.uContrast.value = atm.gradeContrast;
        u.uWarmth.value = atm.gradeWarmth;
        (u.uTintColor.value as THREE.Color).setHex(atm.gradeTintHex);
        u.uTintStrength.value = atm.gradeTintStrength;
        u.uVignette.value = atm.vignetteStrength;
        u.uLightningFlash.value = lightningFlash;
      }
    },

    render(targetScene, targetCamera) {
      if (composerActive && composer) {
        composer.render();
      } else {
        renderer.render(targetScene, targetCamera);
      }
    },

    dispose() {
      bloomPass?.dispose();
      gradePass?.dispose();
      outputPass?.dispose();
      composer?.dispose();
      renderTarget1?.dispose();
      depthTexture1?.dispose();
      depthTexture2?.dispose();
      fallbackDepthTex?.dispose();
      composer = null;
      renderTarget1 = null;
      depthTexture1 = null;
      depthTexture2 = null;
      fallbackDepthTex = null;
      bloomPass = null;
      gradePass = null;
      outputPass = null;
    },
  };
}
