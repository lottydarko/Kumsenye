import {
  ALL_BODY_PARTS,
  Animation,
  Armature,
  BODYGROUP_DEFAULT,
  BODYGROUP_DYNAMIC,
  BODYGROUP_ENGINE_1,
  BODYGROUP_ENGINE_2,
  BODYGROUP_ENGINE_3,
  BODYGROUP_KINEMATIC,
  BODYGROUP_NONE,
  BODYGROUP_STATIC,
  BODYGROUP_TRIGGER,
  BODYGROUP_USER_1,
  BODYGROUP_USER_2,
  BODYGROUP_USER_3,
  BODYGROUP_USER_4,
  BODYGROUP_USER_5,
  BODYGROUP_USER_6,
  BODYGROUP_USER_7,
  BODYGROUP_USER_8,
  BODYMASK_ALL,
  BODYMASK_NONE,
  BODYMASK_NOT_STATIC,
  BODYMASK_NOT_STATIC_KINEMATIC,
  BODYMASK_STATIC,
  BODY_PART_SLUGS,
  BaseCapturingPass,
  BodyPart,
  BodyShapeVariant,
  BoneOverlay,
  CameraFrame,
  Character,
  CharacterBundleError,
  DEFAULT_ENV_REVEAL_LOOK,
  DEFAULT_HUMANOID_RAGDOLL,
  DEFAULT_REVEAL_LOOK,
  DEFAULT_REVEAL_PRESET,
  DEFAULT_SHADER_FRAGMENT,
  DEFAULT_SHADER_FRAGMENT_WGSL,
  ENVIRONMENT_DEFAULT_LOD,
  ENVIRONMENT_PROXY_DEFAULTS,
  EngineDisposedError,
  Environment,
  JsonVfxInstance,
  JsonVfxPrefab,
  LOWER_BODY_BONE_NAMES,
  Mat4,
  MeshFlash,
  MeshLayerRenderer,
  NUM_BODY_PARTS,
  OutlineEffect,
  ParticleLayerRenderer,
  PhysicsWorld,
  PixelartEffect,
  PointLight,
  Pose,
  PostFX,
  Quat,
  Ragdoll,
  RigidBody,
  Scene,
  SceneDestroyedError,
  ShaderLayerRenderer,
  SkyLight,
  Splat,
  SplatCharacter,
  SplatClipLoader,
  SplatEngine,
  SplatMesh,
  SplatPLYLoader,
  SplatQuality,
  SplatRelight,
  SplatSOGLoader,
  SplatSPZLoader,
  SpriteLayerRenderer,
  SunLight,
  TONEMAP_ACES,
  TONEMAP_ACES2,
  TONEMAP_FILMIC,
  TONEMAP_HEJL,
  TONEMAP_LINEAR,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
  ThirdPersonCamera,
  UPPER_BODY_BONE_NAMES,
  VSplatLoader,
  Vec3,
  VfxLayerRegistry,
  VfxPool,
  VfxStage,
  WebGLSplatBackend,
  alphaFromLogits,
  assignUniform,
  beginFrameTimings,
  bodyPartLabel,
  buildBoneToGroup,
  buildProxyMesh,
  buildSourceBoneRemap,
  buildStretch,
  buildVfxQuadMesh,
  buildVfxRingMesh,
  buildVfxSphereMesh,
  buildVfxSpikeMesh,
  buildVoxelGrid,
  cachedFetch,
  classifyBone,
  clearAnimRootRotation,
  computeBoneStretch,
  createConeTwistJoint,
  createGeneric6DofJoint,
  createHingeJoint,
  createPointToPointJoint,
  decodeCharacterBundle,
  decodeSplatFile,
  decodeSpz,
  defaultLayerRegistry,
  defaultProxySettings,
  effectiveDepthWriteAlpha,
  effectiveMinPixelSize,
  evictExpired,
  extractSurface,
  getRelightPlaceholder,
  getVfxMesh,
  indexAssetCache,
  initialUniformValue,
  installFetchInterceptor,
  isCached,
  isSocketRemoval,
  loadCharacterBundle,
  loadCharacterBundleFromBytes,
  loadGlbFromUrl,
  loadSplatAsset,
  loadSplatSource,
  makeRegionMask,
  mergeSocketLoadout,
  packSplats,
  parseGaussianPly,
  playReveal,
  prewarmJsonVfxPrefabs,
  pruneSplats,
  registerPostFXWebGPUBackend,
  registerRelightWebGPUBackend,
  registerShaderLayerWebGPU,
  registerWebGPUBackend,
  registerWebGPURendererFactory,
  resolveBoneIndices,
  setAssetFetch,
  setBinFetch,
  setGlbLoader,
  setPlayCanvasLightColor,
  setShareSplatResources,
  uninstallFetchInterceptor,
  validateShaderGLSL
} from "./chunks/chunk-U6DR7UCZ.js";

// src/webgpu.ts
import { WebGPURenderer } from "three/webgpu";

// src/effects/postfx/webgpu-program.ts
import * as TSL from "three/tsl";
import {
  AddEquation,
  CustomBlending,
  DataTexture,
  LinearSRGBColorSpace,
  NoBlending,
  NoToneMapping,
  NodeMaterial,
  NormalBlending,
  OneFactor,
  QuadMesh,
  Vector2
} from "three/webgpu";
var { code, screenCoordinate, texture, sampler, uniform, wgslFn } = TSL;
var TEXTURE_DECL = /^\s*var\s+(\w+)\s*:\s*texture_2d<f32>\s*;[^\S\n]*(?:\/\/.*)?$/gm;
var SAMPLER_DECL = /^\s*var\s+(\w+)\s*:\s*sampler\s*;[^\S\n]*(?:\/\/.*)?$/gm;
var UNIFORM_DECL = /^\s*uniform\s+(\w+)\s*:\s*(\w+)\s*;[^\S\n]*(?:\/\/.*)?$/gm;
var ENTRY = /(?:@fragment\s+)?fn\s+fragmentMain\s*\(\s*input\s*:\s*FragmentInput\s*\)\s*->\s*FragmentOutput\s*\{/;
var WGSL_TYPES = {
  f32: "float",
  i32: "int",
  vec2f: "vec2",
  vec3f: "vec3",
  vec4f: "vec4"
};
var PARAM_TYPES = {
  float: "f32",
  int: "i32",
  vec2: "vec2f",
  vec3: "vec3f",
  vec4: "vec4f",
  texture: "texture_2d<f32>",
  sampler: "sampler"
};
function adaptWGSL(name, source) {
  const uniforms = [];
  let body = source.replace(TEXTURE_DECL, (_m, n) => {
    uniforms.push({ name: n, type: "texture" });
    return "";
  }).replace(SAMPLER_DECL, (_m, n) => {
    uniforms.push({ name: n, type: "sampler" });
    return "";
  }).replace(UNIFORM_DECL, (_m, n, t) => {
    const type = WGSL_TYPES[t];
    if (!type) throw new Error(`[PostFX] ${name}: unsupported WGSL uniform type '${t}' for '${n}'`);
    uniforms.push({ name: n, type });
    return "";
  });
  const entry = ENTRY.exec(body);
  if (!entry) throw new Error(`[PostFX] ${name}: no 'fn fragmentMain(input: FragmentInput) -> FragmentOutput'`);
  const prelude = body.slice(0, entry.index);
  if (/\buniform\./.test(prelude)) {
    throw new Error(`[PostFX] ${name}: uniforms can only be read inside fragmentMain; pass them to helpers as arguments`);
  }
  for (const u of uniforms) {
    if (u.type === "sampler" && !uniforms.some((t) => t.type === "texture" && `${t.name}Sampler` === u.name)) {
      throw new Error(`[PostFX] ${name}: sampler '${u.name}' must be named after its texture, as '<texture>Sampler'`);
    }
  }
  const params = uniforms.map((u) => `${u.name}: ${PARAM_TYPES[u.type]}`);
  body = body.slice(entry.index + entry[0].length).replace(/var\s+output\s*:\s*FragmentOutput\s*;/, "var output: vec4f;").replace(/\boutput\.color\b/g, "output").replace(/\buniform\.(\w+)/g, "$1").replace(/\binput\.position\b/g, "vec4f(fxFragCoord, 0.0, 1.0)").replace(/\binput\.vUv0\b/g, "vec2f(fxFragCoord.x / fxSize.x, 1.0 - fxFragCoord.y / fxSize.y)").replace(/\binput\.texUv\b/g, "(fxFragCoord / fxSize)");
  const main = `fn fxMain(${["fxFragCoord: vec2f", "fxSize: vec2f", ...params].join(", ")}) -> vec4f {${body}`;
  return { main, prelude, uniforms };
}
var PLACEHOLDER = new DataTexture(new Uint8Array(4), 1, 1);
PLACEHOLDER.needsUpdate = true;
var WebGPUPostFXProgram = class {
  _renderer;
  _material;
  _quad;
  _values = /* @__PURE__ */ new Map();
  _size;
  constructor(renderer, source) {
    this._renderer = renderer;
    const { main, prelude, uniforms } = adaptWGSL(source.name, source.wgsl);
    const includes = prelude.trim() ? [code(prelude)] : [];
    const fn = wgslFn(main, includes);
    this._size = uniform(new Vector2(1, 1));
    const args = { fxFragCoord: screenCoordinate, fxSize: this._size };
    const textures = /* @__PURE__ */ new Map();
    for (const u of uniforms) {
      if (u.type !== "texture") continue;
      const node = texture(PLACEHOLDER);
      textures.set(u.name, node);
      args[u.name] = node;
      this._values.set(u.name, node);
    }
    for (const u of uniforms) {
      if (u.type === "texture") continue;
      if (u.type === "sampler") {
        args[u.name] = sampler(textures.get(u.name.slice(0, -"Sampler".length)));
        continue;
      }
      const node = u.type === "int" ? uniform(0, "int") : uniform(initialUniformValue(u.type));
      args[u.name] = node;
      this._values.set(u.name, node);
    }
    const material = new NodeMaterial();
    material.name = source.name;
    material.fragmentNode = fn(args);
    material.depthTest = false;
    material.depthWrite = false;
    const blend = source.blend ?? "none";
    material.transparent = blend !== "none";
    material.blending = blend === "add" ? CustomBlending : blend === "alpha" ? NormalBlending : NoBlending;
    material.blendEquation = AddEquation;
    material.blendSrc = OneFactor;
    material.blendDst = OneFactor;
    material.blendSrcAlpha = OneFactor;
    material.blendDstAlpha = OneFactor;
    this._material = material;
    this._quad = new QuadMesh(material);
  }
  set(name, value) {
    const holder = this._values.get(name);
    if (!holder) return;
    assignUniform(holder, holder.isTextureNode ? value ?? PLACEHOLDER : value);
  }
  draw(target) {
    const r = this._renderer;
    const autoClear = r.autoClear;
    const colorSpace = r.outputColorSpace;
    const toneMapping = r.toneMapping;
    r.autoClear = false;
    r.setRenderTarget(target);
    if (!target) {
      r.outputColorSpace = LinearSRGBColorSpace;
      r.toneMapping = NoToneMapping;
    }
    if (target) this._size.value.set(target.width, target.height);
    else r.getDrawingBufferSize(this._size.value);
    this._quad.render(r);
    r.outputColorSpace = colorSpace;
    r.toneMapping = toneMapping;
    r.autoClear = autoClear;
  }
  dispose() {
    this._material.dispose();
  }
};
var webgpuPostFXBackend = {
  createProgram: (renderer, source) => new WebGPUPostFXProgram(renderer, source)
};

// src/effects/webgpu-register.ts
function registerEffectsWebGPU() {
  registerPostFXWebGPUBackend(webgpuPostFXBackend);
}

// src/effects/vfx/webgpu-register.ts
import * as TSL2 from "three/tsl";
import { NodeMaterial as NodeMaterial2, Vector2 as Vector22, Vector3, Vector4 } from "three/webgpu";
var {
  asin,
  atan,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cross,
  float,
  length,
  mix,
  modelWorldMatrix,
  normalize,
  normalLocal,
  positionLocal,
  sRGBTransferEOTF,
  uniform: uniform2,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  wgslFn: wgslFn2
} = TSL2;
function uniformFor(value) {
  if (typeof value === "number") return uniform2(value);
  switch (value.length) {
    case 2:
      return uniform2(new Vector22(value[0], value[1]));
    case 3:
      return uniform2(new Vector3(value[0], value[1], value[2]));
    case 4:
      return uniform2(new Vector4(value[0], value[1], value[2], value[3]));
    default:
      throw new Error(`[VFX] shader layer uniforms are float or vec2-4; got ${value.length} values`);
  }
}
function assign(node, value) {
  if (typeof value === "number") node.value = value;
  else node.value.fromArray(value);
}
function vertexStage(material, geometry) {
  if (geometry === "billboard") {
    const center = modelWorldMatrix.element(3).xyz;
    const sx = length(modelWorldMatrix.element(0).xyz);
    const sy = length(modelWorldMatrix.element(1).xyz);
    const camRight = vec3(cameraViewMatrix.element(0).x, cameraViewMatrix.element(1).x, cameraViewMatrix.element(2).x);
    const camUp = vec3(cameraViewMatrix.element(0).y, cameraViewMatrix.element(1).y, cameraViewMatrix.element(2).y);
    const worldPos = center.add(camRight.mul(positionLocal.x.mul(sx))).add(camUp.mul(positionLocal.y.mul(sy)));
    material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(worldPos, 1));
    return {
      vUv: varying(uv()),
      vLocalPos: varying(positionLocal),
      vWorldPos: varying(worldPos),
      vNormal: varying(normalize(cross(camRight, camUp)))
    };
  }
  const world = modelWorldMatrix.mul(vec4(positionLocal, 1));
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(world);
  const vNormal = varying(normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz));
  if (geometry === "sphere") {
    const d = normalize(positionLocal);
    return {
      vUv: varying(vec2(
        atan(d.z, d.x).div(6.28318530718).add(0.5),
        asin(clamp(d.y, -1, 1)).div(3.14159265359).add(0.5)
      )),
      vLocalPos: varying(positionLocal),
      vWorldPos: varying(world.xyz),
      vNormal
    };
  }
  return { vUv: varying(uv()), vLocalPos: varying(positionLocal), vWorldPos: varying(world.xyz), vNormal };
}
function wgslMaterial(layer, geometry) {
  const material = new NodeMaterial2();
  material.name = `VfxShader_${layer.id}_${geometry}`;
  const uniforms = {
    uTime: uniform2(0),
    uProgress: uniform2(0),
    uDuration: uniform2(layer.duration ?? 0),
    uOpacity: uniform2(layer.opacity ?? 1)
  };
  for (const [name, spec] of Object.entries(layer.uniforms ?? {})) {
    if (spec && spec.value != null) uniforms[name] = uniformFor(spec.value);
  }
  const outputLinear = uniform2(0);
  const source = layer.fragmentWGSL.replace(/\bfn\s+main\s*\(/, "fn vfxShaderMain(");
  const fragment = wgslFn2(source)({ ...vertexStage(material, geometry), ...uniforms });
  const color = vec4(fragment);
  material.fragmentNode = vec4(mix(color.rgb, sRGBTransferEOTF(color.rgb), float(outputLinear)), color.a);
  return {
    material,
    set(name, value) {
      const node = uniforms[name];
      if (node) assign(node, value);
    },
    beforeRender(renderer, _mesh, _camera) {
      const r = renderer;
      const target = r.getRenderTarget();
      const encodedOnOutput = target ? target.isPostProcessingRenderTarget === true : r.needsFrameBufferTarget === true;
      outputLinear.value = encodedOnOutput ? 1 : 0;
    }
  };
}
function registerVfxWebGPU() {
  registerShaderLayerWebGPU(wgslMaterial);
}

// src/relight/webgpu/backend.ts
import * as TSL3 from "three/tsl";
import {
  HalfFloatType,
  LightingModel,
  LinearFilter,
  MeshLambertNodeMaterial,
  NodeMaterial as NodeMaterial3,
  QuadMesh as QuadMesh2,
  RGBAFormat,
  RenderTarget,
  Vector3 as Vector32,
  Vector4 as Vector42
} from "three/webgpu";
var { Fn, dot, float: float2, max, normalView, normalWorld, reference, sqrt, texture: texture2, uniform: uniform3, uv: uv2, vec2: vec22, vec3: vec32, vec4: vec42 } = TSL3;
var RelightLightingModel = class extends LightingModel {
  direct({ lightDirection, lightColor, lightNode, reflectedLight }, builder) {
    let color = lightColor;
    if (lightNode.light.isPointLight) {
      const range = lightNode.cutoffDistanceNode;
      const d = lightNode.getLightVector(builder).length();
      const falloff = range.greaterThan(0).select(max(range.sub(d).div(range), 0), float2(1));
      color = lightNode.colorNode.mul(falloff);
    }
    const dotNL = normalView.dot(lightDirection).clamp();
    reflectedLight.directDiffuse.addAssign(dotNL.mul(color));
  }
};
var RelightProxyMaterial = class extends MeshLambertNodeMaterial {
  /** Marks the receivers the key light's {@link keyLightBias} applies to. */
  isRelightProxyMaterial = true;
  constructor() {
    super();
    this.name = "relight-proxy";
    this.fog = false;
    this.toneMapped = false;
  }
  // No environment light: the proxy's output is direct light only, and the
  // compose adds the ambient back. The scene's environment map stays set
  // while the proxies render, because clearing it rebuilds every material.
  setupEnvironment() {
    return null;
  }
  // Typed as the parent's return, which narrows it to Phong.
  setupLightingModel() {
    return new RelightLightingModel();
  }
};
function keyLightBias(light, proxyBias) {
  const toLightNode = uniform3(proxyBias.toLight);
  const slopeNode = uniform3(0).onRenderUpdate(() => proxyBias.slope);
  const shadow = light.shadow;
  const bias = reference("bias", "float", shadow);
  const range = reference("far", "float", shadow.camera).sub(reference("near", "float", shadow.camera));
  return Fn((builder) => {
    if (!builder.material?.isRelightProxyMaterial) return bias;
    const c = max(dot(normalWorld, toLightNode), 1e-3);
    const tan = sqrt(max(float2(1).sub(c.mul(c)), 0)).div(c);
    return dot(normalWorld, toLightNode).greaterThan(0).select(bias.sub(slopeNode.mul(tan).div(range)), bias);
  })();
}
var LUMA = [0.2126, 0.7152, 0.0722];
var WebGPURelightComposer = class {
  _lit = texture2(getRelightPlaceholder());
  _raw = texture2(getRelightPlaceholder());
  _params = uniform3(new Vector42());
  _hasRaw = uniform3(0);
  _ambient = uniform3(new Vector32());
  _lighting = new NodeMaterial3();
  _visibility = new NodeMaterial3();
  _quad = new QuadMesh2(this._lighting);
  constructor() {
    const coord = uv2();
    const params = this._params;
    const tent = (src, radius) => {
      const c = src.sample(coord);
      const t = vec22(params.x, params.y).mul(radius);
      const tap = (x, y) => src.sample(coord.add(t.mul(vec22(x, y))));
      const sum = c.mul(4).add(tap(-1, -1)).add(tap(0, -1).mul(2)).add(tap(1, -1)).add(tap(-1, 0).mul(2)).add(tap(1, 0).mul(2)).add(tap(-1, 1)).add(tap(0, 1).mul(2)).add(tap(1, 1));
      return radius.lessThanEqual(0).select(c, sum.div(16));
    };
    const luma = vec32(...LUMA);
    const lit = tent(this._lit, params.z);
    const cov = lit.a.clamp(0, 1);
    const direct = cov.greaterThan(1e-4).select(lit.rgb.div(cov), vec32(0));
    const raw = tent(this._raw, params.w);
    const rawCov = raw.a.clamp(0, 1);
    const unshadowed = rawCov.greaterThan(1e-4).select(raw.rgb.div(rawCov), vec32(0));
    const total = dot(unshadowed, luma);
    const reaching = dot(direct, luma);
    const visibility = this._hasRaw.greaterThan(0.5).and(total.greaterThan(1e-4)).select(reaching.div(total).clamp(0, 1), float2(1));
    this._lighting.name = "relight-compose-lighting";
    this._lighting.fragmentNode = vec42(direct.add(this._ambient), cov);
    this._visibility.name = "relight-compose-visibility";
    this._visibility.fragmentNode = vec42(visibility, cov, 0, 1);
    for (const material of [this._lighting, this._visibility]) {
      material.depthTest = false;
      material.depthWrite = false;
      material.toneMapped = false;
      material.fog = false;
    }
  }
  render(renderer, lit, raw, lighting, visibility, params) {
    const r = renderer;
    this._lit.value = lit;
    this._raw.value = raw ?? lit;
    this._hasRaw.value = raw ? 1 : 0;
    this._params.value.set(params.texelX, params.texelY, params.blurRadius, params.shadowBlurRadius);
    this._ambient.value.copy(params.ambient);
    this._quad.material = this._lighting;
    r.setRenderTarget(lighting);
    this._quad.render(r);
    this._quad.material = this._visibility;
    r.setRenderTarget(visibility);
    this._quad.render(r);
  }
  dispose() {
    this._lighting.dispose();
    this._visibility.dispose();
  }
};
var webgpuRelightBackend = {
  // WebGPU target rows run top-down: NDC +1 lands in row 0, which `v = 0`
  // samples, so the splat lookup's `uv = ndc * 0.5 + 0.5` reads the mirrored
  // row unless it flips.
  flipY: true,
  proxyReadsEnvironment: false,
  // The bias is taken on the key light instead (see keyLightBias).
  createProxyMaterial() {
    return new RelightProxyMaterial();
  },
  configureKeyLight(light, bias) {
    light.shadow.biasNode = keyLightBias(light, bias);
  },
  createTarget(_renderer, width, height, depth) {
    return new RenderTarget(width, height, {
      type: HalfFloatType,
      format: RGBAFormat,
      // Bilinear, not point: an animated splat's screen position drifts across
      // this texture every frame and a point read pops at texel boundaries.
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
      depthBuffer: depth,
      stencilBuffer: false
    });
  },
  createComposer() {
    return new WebGPURelightComposer();
  }
};

// src/relight/webgpu-register.ts
function registerRelightWebGPU() {
  registerRelightWebGPUBackend(webgpuRelightBackend);
}

// src/splat/webgpu/lighting.ts
import * as TSL4 from "three/tsl";
import { Vector4 as Vector43 } from "three/webgpu";
var { Fn: Fn2, If, Loop, float: float3, int, length: length2, uniform: uniform4, uniformArray } = TSL4;
var MAX_POINT_LIGHTS = 16;
var WebGPULighting = class {
  _engine;
  _sunColor;
  _sunIntensity;
  _ambient;
  _pointCount;
  _pointPosRange;
  _pointColor;
  _pointPosRangeNode;
  _pointColorNode;
  _version = -1;
  constructor(engine) {
    this._engine = engine;
    this._sunColor = uniform4(engine.lightingUniforms.uSunColor.value);
    this._ambient = uniform4(engine.lightingUniforms.uAmbientColor.value);
    this._sunIntensity = uniform4(0);
    this._pointCount = uniform4(0, "int");
    this._pointPosRange = Array.from({ length: MAX_POINT_LIGHTS }, () => new Vector43());
    this._pointColor = Array.from({ length: MAX_POINT_LIGHTS }, () => new Vector43());
    this._pointPosRangeNode = uniformArray(this._pointPosRange, "vec4");
    this._pointColorNode = uniformArray(this._pointColor, "vec4");
  }
  /**
   * Refresh the uniforms from the engine's lighting registry.
   * @returns A number that changes whenever the lighting does.
   */
  sync() {
    const engine = this._engine;
    engine.syncLighting();
    if (engine.lightingVersion === this._version) return this._version;
    this._version = engine.lightingVersion;
    this._sunIntensity.value = engine.lightingUniforms.uSunIntensity.value;
    let count = 0;
    for (const p of engine.lighting.points) {
      if (!p.enabled) continue;
      if (count === MAX_POINT_LIGHTS) break;
      this._pointPosRange[count].set(p.position.x, p.position.y, p.position.z, p.range);
      this._pointColor[count].set(p.color.r, p.color.g, p.color.b, p.intensity);
      count++;
    }
    this._pointCount.value = count;
    return this._version;
  }
  /**
   * The multiplier applied to a splat's baked colour: ambient, plus sun, plus
   * range-attenuated point lights. With no lights it is exactly 1.
   */
  litFactor(worldCenter) {
    return Fn2(() => {
      const lit = this._ambient.add(this._sunColor.mul(this._sunIntensity)).toVar();
      Loop({ start: int(0), end: this._pointCount, type: "int", condition: "<" }, ({ i }) => {
        const posRange = this._pointPosRangeNode.element(i);
        const colorInt = this._pointColorNode.element(i);
        const dist = length2(posRange.xyz.sub(worldCenter)).toVar();
        If(dist.lessThan(posRange.w), () => {
          const t = dist.div(posRange.w);
          const atten = float3(1).sub(t.mul(t)).toVar();
          lit.addAssign(colorInt.xyz.mul(colorInt.w).mul(atten.mul(atten)));
        });
      });
      return lit;
    })();
  }
};

// src/splat/webgpu/splat-mesh.ts
import * as TSL6 from "three/tsl";
import {
  BufferAttribute,
  DoubleSide,
  InstancedBufferGeometry,
  Matrix3,
  Matrix4,
  NoBlending as NoBlending2,
  NodeMaterial as NodeMaterial4,
  Quaternion,
  SRGBColorSpace,
  Sphere,
  StorageBufferAttribute as StorageBufferAttribute2,
  Vector2 as Vector23,
  Vector3 as Vector33,
  Vector4 as Vector44
} from "three/webgpu";

// src/splat/webgpu/radix-sort.ts
import * as TSL5 from "three/tsl";
import { StorageBufferAttribute } from "three/webgpu";
var { Fn: Fn3, If: If2, Loop: Loop2, atomicAdd, atomicStore, instanceIndex, storage, uint } = TSL5;
var SORT_KEY_BITS = 16;
var RADIX = 256;
var BLOCK = 256;
var GpuRadixSort = class {
  count;
  /** Write each element's key here (`uint`, low 16 bits significant) before {@link GpuRadixSort.sortNodes} run. */
  keysWrite;
  /** Element indices in ascending key order, valid after {@link GpuRadixSort.sortNodes} have run. */
  orderRead;
  /** Run before the pass that writes keys: clears both digit histograms. */
  resetNode;
  /** Run, in order, after the pass that writes keys. */
  sortNodes;
  /** Every buffer the sort allocated, for the owner to free with its nodes. */
  attributes;
  _firstHistogram;
  constructor(count) {
    this.count = count;
    const blocks = Math.max(1, Math.ceil(count / BLOCK));
    const histogramSize = blocks * RADIX;
    const keysAttribute = new StorageBufferAttribute(new Uint32Array(count), 1);
    const histogramAttributes = [
      new StorageBufferAttribute(new Uint32Array(histogramSize), 1),
      new StorageBufferAttribute(new Uint32Array(histogramSize), 1)
    ];
    const digitAttribute = new StorageBufferAttribute(new Uint32Array(RADIX), 1);
    const halfSortedAttribute = new StorageBufferAttribute(new Uint32Array(count), 1);
    const orderAttribute = new StorageBufferAttribute(new Uint32Array(count), 1);
    this.attributes = [keysAttribute, ...histogramAttributes, digitAttribute, halfSortedAttribute, orderAttribute];
    this.keysWrite = storage(keysAttribute, "uint", count);
    const keys = storage(keysAttribute, "uint", count).toReadOnly();
    this.orderRead = storage(orderAttribute, "uint", count).toReadOnly();
    this._firstHistogram = storage(histogramAttributes[0], "uint", histogramSize).toAtomic();
    const secondHistogramAtomic = storage(histogramAttributes[1], "uint", histogramSize).toAtomic();
    const digits = storage(digitAttribute, "uint", RADIX);
    const halfSortedWrite = storage(halfSortedAttribute, "uint", count);
    const halfSorted = storage(halfSortedAttribute, "uint", count).toReadOnly();
    const orderWrite = storage(orderAttribute, "uint", count);
    this.resetNode = Fn3(() => {
      atomicStore(this._firstHistogram.element(instanceIndex), uint(0));
      atomicStore(secondHistogramAtomic.element(instanceIndex), uint(0));
    })().compute(histogramSize, [256]).setName("SplatSortReset");
    const prefixBlocks = (pass) => {
      const histogram = storage(histogramAttributes[pass], "uint", histogramSize);
      return Fn3(() => {
        const sum = uint(0).toVar();
        Loop2({ start: 0, end: blocks, type: "uint", name: "b", condition: "<" }, ({ b }) => {
          const slot = b.mul(RADIX).add(instanceIndex).toVar();
          const n = histogram.element(slot).toVar();
          histogram.element(slot).assign(sum);
          sum.addAssign(n);
        });
        digits.element(instanceIndex).assign(sum);
      })().compute(RADIX, [64]).setName(`SplatSortPrefixBlocks${pass}`);
    };
    const prefixDigits = (pass) => Fn3(() => {
      const sum = uint(0).toVar();
      Loop2({ start: 0, end: RADIX, type: "uint", name: "d", condition: "<" }, ({ d }) => {
        const n = digits.element(d).toVar();
        digits.element(d).assign(sum);
        sum.addAssign(n);
      });
    })().compute(1).setName(`SplatSortPrefixDigits${pass}`);
    const scatter = (pass, input, output) => {
      const histogram = storage(histogramAttributes[pass], "uint", histogramSize);
      const digitBases = storage(digitAttribute, "uint", RADIX).toReadOnly();
      return Fn3(() => {
        const first = instanceIndex.mul(BLOCK).toVar();
        Loop2({ start: 0, end: BLOCK, type: "uint", name: "j", condition: "<" }, ({ j }) => {
          const position = first.add(j).toVar();
          If2(position.lessThan(uint(count)), () => {
            const element = (input ? input.element(position) : position).toVar();
            const key = keys.element(element).toVar();
            const digit = (pass === 0 ? key.bitAnd(uint(RADIX - 1)) : key.shiftRight(uint(8)).bitAnd(uint(RADIX - 1))).toVar();
            const slot = instanceIndex.mul(RADIX).add(digit).toVar();
            const within = histogram.element(slot).toVar();
            histogram.element(slot).assign(within.add(1));
            output.element(digitBases.element(digit).add(within)).assign(element);
          });
        });
      })().compute(blocks, [64]).setName(`SplatSortScatter${pass}`);
    };
    const secondHistogramNode = Fn3(() => {
      const element = halfSorted.element(instanceIndex).toVar();
      const digit = keys.element(element).shiftRight(uint(8)).bitAnd(uint(RADIX - 1)).toVar();
      const block = instanceIndex.div(uint(BLOCK));
      atomicAdd(secondHistogramAtomic.element(block.mul(RADIX).add(digit)), uint(1));
    })().compute(count, [256]).setName("SplatSortHistogram1");
    this.sortNodes = [
      prefixBlocks(0),
      prefixDigits(0),
      scatter(0, null, halfSortedWrite),
      secondHistogramNode,
      prefixBlocks(1),
      prefixDigits(1),
      scatter(1, halfSorted, orderWrite)
    ];
  }
  /**
   * Count `key`'s low digit for the element at `index`. Call from inside the
   * compute pass that writes the keys.
   */
  countFirstDigit(index, key) {
    const block = index.div(uint(BLOCK));
    const digit = key.bitAnd(uint(RADIX - 1));
    atomicAdd(this._firstHistogram.element(block.mul(RADIX).add(digit)), uint(1));
  }
};

// src/splat/webgpu/splat-mesh.ts
var {
  Discard,
  Fn: Fn4,
  If: If3,
  Loop: Loop3,
  clamp: clamp2,
  cos,
  cross: cross2,
  dot: dot2,
  exp,
  float: float4,
  fract,
  instanceIndex: instanceIndex2,
  int: int2,
  ivec2,
  length: length3,
  log,
  max: max2,
  min,
  mix: mix2,
  normalize: normalize2,
  positionGeometry,
  select,
  sin,
  smoothstep,
  sqrt: sqrt2,
  storage: storage2,
  texture: texture3,
  textureLoad,
  uint: uint2,
  uintBitsToFloat,
  uniform: uniform5,
  uniformArray: uniformArray2,
  unpackHalf2x16,
  uvec4,
  varyingProperty,
  vec2: vec23,
  vec3: vec33,
  vec4: vec43,
  wgslFn: wgslFn3
} = TSL6;
var SORT_BINS = 1 << SORT_KEY_BITS;
var WORKGROUP_SIZE = 256;
var MAX_VARIANT_GROUPS = 64;
var EXP4 = Math.exp(-4);
var INV_EXP4 = 1 / (1 - EXP4);
var _position = new Vector33();
var _quaternion = new Quaternion();
var _scale = new Vector33();
var _viewport = new Vector44();
var _sphere = new Sphere();
var _viewCenter = new Vector33();
var _direction = new Vector33();
var INPUT_SLOTS = 100;
var WebGPUSplatImpl = class {
  geometry;
  material;
  depthMaterial;
  /** Skinning for the sort happens in compute; the CPU never touches a splat. */
  needsCpuCenters = false;
  _host;
  _splat;
  _lighting;
  _paletteArray;
  _paletteAttribute;
  _paletteVersion = -1;
  _boneAttribute = null;
  _groupAttribute = null;
  _variantMask = new Array(MAX_VARIANT_GROUPS).fill(1);
  /** [sort reset, project] - everything that depends on the camera or the pose. */
  _projectNodes = [];
  /** The sort proper - needed only when the depth ORDER may have changed. */
  _sortNodes = [];
  /** Storage buffers the current build allocated. */
  _buffers = [];
  /** Nodes and buffers of builds since replaced, freed on the next frame. */
  _retired = [];
  /** The renderer that drew this splat, which owns its GPU buffers. */
  _renderer = null;
  // What the last compute run saw. Compared field by field each frame so an
  // unchanged splat costs a draw call and nothing else.
  _lastInputs = new Float64Array(INPUT_SLOTS).fill(NaN);
  _inputs = new Float64Array(INPUT_SLOTS);
  _lastSortDirection = new Vector33(NaN, NaN, NaN);
  _buildId = 0;
  _sortedBuildId = -1;
  _allNodes = null;
  /** Relight texture nodes, re-pointed when the binding's textures change. */
  _relightTex = null;
  _relightShadowTex = null;
  /** Cut texture nodes [offsets, pivots, rotations], re-pointed when a re-cut reallocates them. */
  _cutTex = null;
  /** True when the colour can change with no input this backend can see (a game hook). */
  _alwaysProject = false;
  /** Copies the game hook's uniform values into their nodes. */
  _syncHook = null;
  // Per-drawable uniforms, refreshed in onBeforeRender.
  _u = {
    model: uniform5(new Matrix4()),
    modelLinear: uniform5(new Matrix3()),
    modelRotation: uniform5(new Vector44(0, 0, 0, 1)),
    modelScale: uniform5(new Vector33(1, 1, 1)),
    view: uniform5(new Matrix4()),
    viewRow0: uniform5(new Vector33()),
    viewRow1: uniform5(new Vector33()),
    viewRow2: uniform5(new Vector33()),
    projection: uniform5(new Matrix4()),
    viewport: uniform5(new Vector23(1, 1)),
    minPixelSize: uniform5(0),
    // 1 / the alpha a splat's quad is allowed to end at, carried as the
    // reciprocal so the historic 1/255 cutoff arrives as exactly 255 and the
    // two expressions it feeds reduce to what they were before the cutoff was
    // a setting. See SplatQuality.quadAlphaCutoff.
    alphaCutoffScale: uniform5(255),
    // The depth write (SplatQuality.depthWriteAlpha): 1 / its alpha, which
    // its quads are cut to, and the alpha itself, which a fragment must reach.
    depthCutoffScale: uniform5(0),
    depthAlpha: uniform5(2),
    // x: far depth, y: 1 / (far - near), along the view axis.
    sortRange: uniform5(new Vector23(1, 1)),
    tint: uniform5(new Vector44(1, 1, 1, 0)),
    grade: uniform5(new Vector23(1, 1)),
    // x opacity, y reveal amount, z reveal inverse, w cut amount.
    effects: uniform5(new Vector44(1, 1, 0, 0)),
    revealBand: uniform5(new Vector44()),
    revealSketch: uniform5(new Vector44()),
    revealTint: uniform5(new Vector44()),
    relightVP: uniform5(new Matrix4()),
    relightParams: uniform5(new Vector44()),
    relightStrength: uniform5(0),
    relightTint: uniform5(new Vector33(1, 1, 1)),
    relightAmbient: uniform5(0),
    relightShadowStrength: uniform5(0),
    relightFlipY: uniform5(0),
    relightDebug: uniform5(0),
    outputLinear: uniform5(0),
    variantMask: uniformArray2(this._variantMask, "float")
  };
  constructor(host, splat, lighting) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = splat.numSplats;
    geometry.boundingSphere = new Sphere();
    const material = new NodeMaterial4();
    material.name = "SplatMaterial";
    material.transparent = true;
    material.depthTest = true;
    material.depthWrite = false;
    material.side = DoubleSide;
    material.forceSinglePass = true;
    material.premultipliedAlpha = true;
    material.fog = false;
    const depth = new NodeMaterial4();
    depth.name = "SplatDepthWrite";
    depth.transparent = true;
    depth.depthTest = true;
    depth.depthWrite = true;
    depth.colorWrite = false;
    depth.blending = NoBlending2;
    depth.side = DoubleSide;
    depth.forceSinglePass = true;
    depth.fog = false;
    this.geometry = geometry;
    this.material = material;
    this.depthMaterial = depth;
    this._host = host;
    this._splat = splat;
    this._lighting = lighting;
    this._build();
    this.syncBounds();
  }
  /** The sort runs in the same frame as the draw; the order is never stale. */
  get sortPending() {
    return false;
  }
  /** Force the next frame to re-project and re-sort even if nothing appears to have changed. */
  requestSort() {
    this._lastInputs[0] = NaN;
    this._lastSortDirection.set(NaN, NaN, NaN);
  }
  syncDefines() {
    this._build();
  }
  syncBounds() {
    this._splat.localBounds.getBoundingSphere(this.geometry.boundingSphere);
  }
  syncBoneData() {
    const attribute = this._boneAttribute;
    if (!attribute) return;
    packBoneInfluences(this._splat, attribute.array);
    attribute.needsUpdate = true;
    this.requestSort();
  }
  /** The relight textures are re-pointed every frame; a new binding only needs a rebuild when one turns on or off. */
  syncRelight() {
    this.requestSort();
  }
  syncVariantGroups() {
    const attribute = this._groupAttribute;
    const ids = this._splat.groupIds;
    if (!attribute || !ids) return;
    attribute.array.set(ids);
    attribute.needsUpdate = true;
    this.requestSort();
  }
  /**
   * (Re)create the storage buffers, compute nodes and material nodes. Runs at
   * construction, and again when a feature toggle changes the shader or the
   * palette outgrows its buffer.
   */
  _build() {
    if (this._projectNodes.length > 0) {
      this._retired.push({ nodes: [...this._projectNodes, ...this._sortNodes], buffers: this._buffers });
    }
    const buffers = [];
    this._buffers = buffers;
    const track = (attribute) => {
      buffers.push(attribute);
      return attribute;
    };
    const splat = this._splat;
    const count = splat.numSplats;
    const packed = splat.packed;
    const u = this._u;
    const lighting = this._lighting;
    const skinned = !!splat.splatWeights;
    const splatData = new Uint32Array(count * 8);
    const srcA = packed.transformA;
    const srcB = new Uint32Array(packed.transformB.buffer, packed.transformB.byteOffset, count * 2);
    const srcC = new Uint32Array(packed.color.buffer, packed.color.byteOffset, count * 2);
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      splatData[o] = srcA[i * 4];
      splatData[o + 1] = srcA[i * 4 + 1];
      splatData[o + 2] = srcA[i * 4 + 2];
      splatData[o + 3] = srcA[i * 4 + 3];
      splatData[o + 4] = srcB[i * 2];
      splatData[o + 5] = srcB[i * 2 + 1];
      splatData[o + 6] = srcC[i * 2];
      splatData[o + 7] = srcC[i * 2 + 1];
    }
    const splats = storage2(track(new StorageBufferAttribute2(splatData, 4)), "uvec4", count * 2).toReadOnly();
    this._paletteArray = splat.transformPalette.data;
    this._paletteAttribute = track(new StorageBufferAttribute2(this._paletteArray, 4));
    this._paletteVersion = -1;
    const palette = storage2(this._paletteAttribute, "vec4", this._paletteArray.length / 4).toReadOnly();
    let bones = null;
    this._boneAttribute = null;
    if (skinned) {
      this._boneAttribute = track(new StorageBufferAttribute2(packBoneInfluences(splat, new Uint32Array(count * 4)), 4));
      bones = storage2(this._boneAttribute, "uvec4", count).toReadOnly();
    }
    let groupIds = null;
    this._groupAttribute = null;
    if (splat.variantMaskEnabled && splat.groupIds) {
      if (splat.variantMask && splat.variantMask.length > MAX_VARIANT_GROUPS) {
        throw new Error(
          `WebGPUSplatBackend: ${splat.variantMask.length} variant groups requested, but this backend supports at most ${MAX_VARIANT_GROUPS}`
        );
      }
      this._groupAttribute = track(new StorageBufferAttribute2(Uint32Array.from(splat.groupIds), 1));
      groupIds = storage2(this._groupAttribute, "uint", count).toReadOnly();
    }
    const workAttribute = track(new StorageBufferAttribute2(new Float32Array(count * 12), 4));
    const workWrite = storage2(workAttribute, "vec4", count * 3);
    const sort = new GpuRadixSort(count);
    buffers.push(...sort.attributes);
    const readPaletteRows = (slot) => {
      const base = slot.mul(3).toVar();
      const r0 = palette.element(base).toVar();
      const r1 = palette.element(base.add(1)).toVar();
      const r2 = palette.element(base.add(2)).toVar();
      const empty = max2(
        length3(vec33(r0.x, r1.x, r2.x)),
        max2(length3(vec33(r0.y, r1.y, r2.y)), length3(vec33(r0.z, r1.z, r2.z)))
      ).lessThanEqual(1e-4);
      return [
        select(empty, vec43(1, 0, 0, 0), r0),
        select(empty, vec43(0, 1, 0, 0), r1),
        select(empty, vec43(0, 0, 1, 0), r2)
      ];
    };
    const quatMul = (a, b) => vec43(
      a.w.mul(b.x).add(a.x.mul(b.w)).add(a.y.mul(b.z)).sub(a.z.mul(b.y)),
      a.w.mul(b.y).sub(a.x.mul(b.z)).add(a.y.mul(b.w)).add(a.z.mul(b.x)),
      a.w.mul(b.z).add(a.x.mul(b.y)).sub(a.y.mul(b.x)).add(a.z.mul(b.w)),
      a.w.mul(b.w).sub(a.x.mul(b.x)).sub(a.y.mul(b.y)).sub(a.z.mul(b.z))
    );
    const sRGBToLinear = (c) => mix2(
      c.mul(0.9478672986).add(0.0521327014).pow(vec33(2.4)),
      c.mul(0.0773993808),
      c.lessThanEqual(vec33(0.04045))
    );
    const texWidth = packed.width;
    const splatTexel = (i) => ivec2(int2(i.mod(texWidth)), int2(i.div(texWidth)));
    const revealOn = splat.revealEnabled;
    const revealDistance = revealOn && skinned && splat.revealDistanceTexture ? texture3(splat.revealDistanceTexture) : null;
    const cutOn = splat.cutEnabled && !!groupIds && !!splat.groupOffsetsTexture;
    const cutOffsets = cutOn ? texture3(splat.groupOffsetsTexture) : null;
    const cutPivots = cutOn ? texture3(splat.groupPivotsTexture) : null;
    const cutRots = cutOn ? texture3(splat.groupRotsTexture) : null;
    this._cutTex = cutOn ? [cutOffsets, cutPivots, cutRots] : null;
    const relight = splat.relightBinding;
    this._relightTex = relight ? texture3(relight.texture) : null;
    this._relightShadowTex = relight ? texture3(relight.shadowTexture ?? relight.texture) : null;
    const relightTex = this._relightTex;
    const relightShadowTex = this._relightShadowTex;
    const hook = splat.colorModifier;
    const builtHook = hook ? buildColorHook(hook) : null;
    const hookFn = builtHook?.fn ?? null;
    this._syncHook = builtHook?.sync ?? null;
    this._alwaysProject = !!hookFn;
    const revealX = (i, reveal) => {
      const front = mix2(u.revealBand.x.negate(), u.revealBand.x.add(1), reveal);
      const d = revealDistance ? textureLoad(revealDistance, splatTexel(i)).x : float4(1);
      return front.sub(d);
    };
    const revealHot = (base) => {
      const LUMA2 = vec33(0.2126, 0.7152, 0.0722);
      const tint = u.revealTint.xyz;
      const floorLuma = max2(u.revealTint.w, 1e-4);
      const luma = dot2(base, LUMA2).toVar();
      const hot = clamp2(mix2(vec33(luma), base, 2.2).mul(1.9), 0, 1).toVar();
      hot.assign(clamp2(mix2(hot, tint.mul(max2(luma, 0.35)).mul(2), 0.3), 0, 1));
      const lift = clamp2(floorLuma.sub(dot2(hot, LUMA2)).div(floorLuma), 0, 1);
      return mix2(hot, tint, lift);
    };
    const projectNode = Fn4(() => {
      const tA = splats.element(instanceIndex2.mul(2)).toVar();
      const tB = splats.element(instanceIndex2.mul(2).add(1)).toVar();
      const modelCenter = uintBitsToFloat(tA.xyz).toVar();
      const rotXY = unpackHalf2x16(tA.w).toVar();
      const scaleXY = unpackHalf2x16(tB.x).toVar();
      const scaleZRotZ = unpackHalf2x16(tB.y).toVar();
      const packedRot = vec33(rotXY.x, rotXY.y, scaleZRotZ.y).toVar();
      const srcRotation = vec43(packedRot, sqrt2(max2(float4(0), float4(1).sub(dot2(packedRot, packedRot))))).toVar();
      const srcScale = vec33(scaleXY.x, scaleXY.y, scaleZRotZ.x).toVar();
      const row0 = vec43(1, 0, 0, 0).toVar();
      const row1 = vec43(0, 1, 0, 0).toVar();
      const row2 = vec43(0, 0, 1, 0).toVar();
      if (skinned) {
        const influences = bones.element(instanceIndex2).toVar();
        const idx = influences.bitAnd(uvec4(65535)).toVar();
        const weights = vec43(influences.shiftRight(uvec4(16))).div(65535).toVar();
        const total = weights.x.add(weights.y).add(weights.z).add(weights.w).toVar();
        If3(total.greaterThan(1e-3), () => {
          const b0 = vec43(0).toVar();
          const b1 = vec43(0).toVar();
          const b2 = vec43(0).toVar();
          for (const k of ["x", "y", "z", "w"]) {
            If3(weights[k].greaterThan(1e-3), () => {
              const [p0, p1, p2] = readPaletteRows(idx[k]);
              b0.addAssign(p0.mul(weights[k]));
              b1.addAssign(p1.mul(weights[k]));
              b2.addAssign(p2.mul(weights[k]));
            });
          }
          const inv = float4(1).div(total);
          b0.mulAssign(inv);
          b1.mulAssign(inv);
          b2.mulAssign(inv);
          const reasonable = max2(
            length3(vec33(b0.x, b1.x, b2.x)),
            max2(length3(vec33(b0.y, b1.y, b2.y)), length3(vec33(b0.z, b1.z, b2.z)))
          ).greaterThan(1e-4);
          If3(reasonable, () => {
            row0.assign(b0);
            row1.assign(b1);
            row2.assign(b2);
          });
        });
      }
      const center4 = vec43(modelCenter, 1).toVar();
      const modelDeformed = vec33(dot2(row0, center4), dot2(row1, center4), dot2(row2, center4)).toVar();
      const sortCenter = cutOn ? modelDeformed.toVar() : null;
      if (cutOn) {
        const amount = u.effects.w;
        const gid = ivec2(int2(groupIds.element(instanceIndex2)), int2(0)).toVar();
        const offS = textureLoad(cutOffsets, gid).toVar();
        const pivot = textureLoad(cutPivots, gid).xyz.toVar();
        const rot = textureLoad(cutRots, gid).toVar();
        const angle = rot.w.mul(amount).toVar();
        const v = modelDeformed.sub(pivot).toVar();
        const c2 = cos(angle), sn = sin(angle);
        const turned = v.mul(c2).add(cross2(rot.xyz, v).mul(sn)).add(rot.xyz.mul(dot2(rot.xyz, v)).mul(float4(1).sub(c2)));
        modelDeformed.assign(pivot.add(turned.mul(mix2(float4(1), offS.w, amount))).add(offS.xyz.mul(amount)));
        const half = angle.mul(0.5);
        srcRotation.assign(quatMul(vec43(rot.xyz.mul(sin(half)), cos(half)), srcRotation));
      }
      const worldCenter = u.model.mul(vec43(modelDeformed, 1)).xyz.toVar();
      const worldRotation = quatMul(u.modelRotation, srcRotation).toVar();
      If3(worldRotation.w.lessThan(0), () => {
        worldRotation.assign(worldRotation.negate());
      });
      const worldScale = u.modelScale.mul(srcScale).toVar();
      if (skinned) {
        const c0 = u.modelLinear.mul(vec33(row0.x, row1.x, row2.x)).toVar();
        const c1 = u.modelLinear.mul(vec33(row0.y, row1.y, row2.y)).toVar();
        const c2 = u.modelLinear.mul(vec33(row0.z, row1.z, row2.z)).toVar();
        const s = vec33(length3(c0), length3(c1), length3(c2)).toVar();
        If3(s.x.greaterThan(1e-5).and(s.y.greaterThan(1e-5)).and(s.z.greaterThan(1e-5)), () => {
          const x = c0.div(s.x).toVar();
          const y = c1.div(s.y).toVar();
          const z = c2.div(s.z).toVar();
          const q = vec43(0, 0, 0, 1).toVar();
          const trace = x.x.add(y.y).add(z.z).toVar();
          If3(trace.greaterThan(0), () => {
            const k = sqrt2(trace.add(1)).mul(2).toVar();
            q.assign(vec43(y.z.sub(z.y).div(k), z.x.sub(x.z).div(k), x.y.sub(y.x).div(k), k.mul(0.25)));
          }).ElseIf(x.x.greaterThan(y.y).and(x.x.greaterThan(z.z)), () => {
            const k = sqrt2(float4(1).add(x.x).sub(y.y).sub(z.z)).mul(2).toVar();
            q.assign(vec43(k.mul(0.25), y.x.add(x.y).div(k), z.x.add(x.z).div(k), y.z.sub(z.y).div(k)));
          }).ElseIf(y.y.greaterThan(z.z), () => {
            const k = sqrt2(float4(1).add(y.y).sub(x.x).sub(z.z)).mul(2).toVar();
            q.assign(vec43(y.x.add(x.y).div(k), k.mul(0.25), z.y.add(y.z).div(k), z.x.sub(x.z).div(k)));
          }).Else(() => {
            const k = sqrt2(float4(1).add(z.z).sub(x.x).sub(y.y)).mul(2).toVar();
            q.assign(vec43(z.x.add(x.z).div(k), z.y.add(y.z).div(k), k.mul(0.25), x.y.sub(y.x).div(k)));
          });
          const composed = normalize2(quatMul(q, srcRotation)).toVar();
          If3(composed.w.lessThan(0), () => {
            composed.assign(composed.negate());
          });
          worldRotation.assign(composed);
        });
        if (splat.nonRigidCovariance) {
          worldScale.mulAssign(s);
        }
      }
      if (revealOn) {
        const reveal = u.effects.y;
        const inverse = u.effects.z.greaterThan(0.5);
        const x = revealX(instanceIndex2, reveal).toVar();
        const inBand = x.greaterThanEqual(0).and(x.lessThan(u.revealBand.x));
        const m = min(worldScale.x, min(worldScale.y, worldScale.z));
        const squashed = min(worldScale, vec33(m.mul(u.revealBand.z)));
        If3(inverse, () => {
          If3(inBand, () => {
            worldScale.assign(squashed);
          });
        }).ElseIf(reveal.lessThan(1), () => {
          If3(x.lessThan(0), () => {
            worldScale.mulAssign(u.revealSketch.z);
          }).ElseIf(inBand, () => {
            worldScale.assign(squashed);
          });
        });
      }
      const ortho = u.projection.element(3).w.equal(1);
      const centerView = u.view.mul(vec43(worldCenter, 1)).toVar();
      const centerProj = u.projection.mul(centerView).toVar();
      centerProj.z.assign(clamp2(centerProj.z, float4(0), centerProj.w.abs()));
      const qx = worldRotation.x, qy = worldRotation.y, qz = worldRotation.z, qw = worldRotation.w;
      const m0 = vec33(
        float4(1).sub(qy.mul(qy).add(qz.mul(qz)).mul(2)),
        qx.mul(qy).add(qw.mul(qz)).mul(2),
        qx.mul(qz).sub(qw.mul(qy)).mul(2)
      ).mul(worldScale.x).toVar();
      const m1 = vec33(
        qx.mul(qy).sub(qw.mul(qz)).mul(2),
        float4(1).sub(qx.mul(qx).add(qz.mul(qz)).mul(2)),
        qy.mul(qz).add(qw.mul(qx)).mul(2)
      ).mul(worldScale.y).toVar();
      const m2 = vec33(
        qx.mul(qz).add(qw.mul(qy)).mul(2),
        qy.mul(qz).sub(qw.mul(qx)).mul(2),
        float4(1).sub(qx.mul(qx).add(qy.mul(qy)).mul(2))
      ).mul(worldScale.z).toVar();
      const focal = u.viewport.x.mul(u.projection.element(0).x).toVar();
      const vp = select(ortho, vec33(0, 0, 1), centerView.xyz).toVar();
      const J1 = focal.div(vp.z).toVar();
      const J2 = vp.xy.mul(J1.negate().div(vp.z)).toVar();
      const t0 = u.viewRow0.mul(J1).add(u.viewRow2.mul(J2.x)).toVar();
      const t1 = u.viewRow1.mul(J1).add(u.viewRow2.mul(J2.y)).toVar();
      const a = vec33(dot2(t0, m0), dot2(t0, m1), dot2(t0, m2)).toVar();
      const b = vec33(dot2(t1, m0), dot2(t1, m1), dot2(t1, m2)).toVar();
      const cov00 = dot2(a, a).toVar();
      const cov01 = dot2(a, b).toVar();
      const cov11 = dot2(b, b).toVar();
      const diagonal1 = cov00.add(0.3).toVar();
      const diagonal2 = cov11.add(0.3).toVar();
      const mid = diagonal1.add(diagonal2).mul(0.5).toVar();
      const radius = length3(vec23(diagonal1.sub(diagonal2).mul(0.5), cov01)).toVar();
      const lambda1 = mid.add(radius).toVar();
      const lambda2 = max2(mid.sub(radius), 0.1).toVar();
      const vmin = min(float4(1024), min(u.viewport.x, u.viewport.y)).toVar();
      const l1 = min(sqrt2(lambda1.mul(2)), vmin).mul(2).toVar();
      const l2 = min(sqrt2(lambda2.mul(2)), vmin).mul(2).toVar();
      const lmax = max2(l1, l2).toVar();
      const c = vec23(centerProj.w).div(u.viewport).toVar();
      const diagonalVector = normalize2(vec23(cov01, lambda1.sub(diagonal1))).toVar();
      const v1 = diagonalVector.mul(l1).mul(c).toVar();
      const v2 = vec23(diagonalVector.y, diagonalVector.x.negate()).mul(l2).mul(c).toVar();
      const colorRG = unpackHalf2x16(tB.z).toVar();
      const colorBA = unpackHalf2x16(tB.w).toVar();
      const rgb = vec33(colorRG.x, colorRG.y, colorBA.x).toVar();
      const alpha = colorBA.y.toVar();
      if (splat.antiAlias) {
        const detOrig = cov00.mul(cov11).sub(cov01.mul(cov01));
        const detBlur = diagonal1.mul(diagonal2).sub(cov01.mul(cov01));
        alpha.mulAssign(sqrt2(max2(detOrig.div(detBlur), 0)));
      }
      rgb.mulAssign(lighting.litFactor(worldCenter));
      If3(u.tint.w.greaterThanEqual(0), () => {
        rgb.assign(mix2(rgb, u.tint.xyz, clamp2(u.tint.w, 0, 1)));
      }).Else(() => {
        rgb.assign(mix2(rgb, rgb.mul(u.tint.xyz), min(u.tint.w.negate(), 1)));
      });
      if (relightTex) applyRelight(u, relightTex, relightShadowTex, worldCenter, rgb, alpha);
      If3(u.grade.x.notEqual(1).or(u.grade.y.notEqual(1)), () => {
        const graded = rgb.sub(0.5).mul(u.grade.x).add(0.5).toVar();
        const luma = dot2(graded, vec33(0.2126, 0.7152, 0.0722));
        rgb.assign(clamp2(mix2(vec33(luma), graded, u.grade.y), 0, 1));
      });
      if (revealOn) {
        const reveal = u.effects.y;
        const inverse = u.effects.z.greaterThan(0.5);
        If3(reveal.lessThan(1).or(inverse), () => {
          const x = revealX(instanceIndex2, reveal).toVar();
          const bandWidth = u.revealBand.x;
          const base = clamp2(rgb, 0, 1).toVar();
          const hot = revealHot(base).toVar();
          If3(inverse, () => {
            If3(x.greaterThanEqual(0), () => {
              const band = float4(1).sub(smoothstep(0, bandWidth, x));
              rgb.assign(mix2(base, hot, band));
              alpha.assign(band.mul(0.95));
            });
          }).ElseIf(x.greaterThanEqual(0), () => {
            const band = float4(1).sub(smoothstep(bandWidth.mul(u.revealBand.y), bandWidth, x)).toVar();
            rgb.assign(mix2(base, hot, band));
            alpha.assign(max2(alpha, band.mul(0.95)));
          }).Else(() => {
            const lead = u.revealSketch.x;
            const h = fract(sin(dot2(modelCenter, vec33(12.9898, 78.233, 37.719))).mul(43758.5453));
            const shown = x.greaterThanEqual(lead.negate()).and(h.lessThanEqual(u.revealSketch.y));
            rgb.assign(hot);
            alpha.assign(select(shown, smoothstep(lead.negate(), lead.mul(-0.7), x), float4(0)));
          });
        });
      }
      alpha.mulAssign(u.effects.x);
      if (hookFn) {
        const out = hookFn({
          center: worldCenter,
          modelCenter: modelDeformed,
          restCenter: modelCenter,
          splatIndex: instanceIndex2,
          color: vec43(rgb, alpha)
        }).toVar();
        rgb.assign(out.xyz);
        alpha.assign(out.w);
      }
      rgb.assign(max2(rgb, vec33(0)));
      If3(u.outputLinear.greaterThan(0.5), () => {
        rgb.assign(sRGBToLinear(rgb));
      });
      const behind = ortho.not().and(centerView.z.greaterThan(0));
      const tooSmall = lmax.lessThan(u.minPixelSize);
      const offscreen = centerProj.x.abs().sub(lmax.mul(c.x)).greaterThan(centerProj.w).or(centerProj.y.abs().sub(lmax.mul(c.y)).greaterThan(centerProj.w));
      const transparent = alpha.mul(u.alphaCutoffScale).lessThanEqual(1);
      const culled = behind.or(tooSmall).or(offscreen).or(transparent).toVar();
      if (groupIds) {
        const hidden = u.variantMask.element(groupIds.element(instanceIndex2)).lessThan(0.5);
        culled.assign(culled.or(hidden));
      }
      const slot = instanceIndex2.mul(3).toVar();
      workWrite.element(slot).assign(select(culled, vec43(0, 0, 2, 1), centerProj));
      workWrite.element(slot.add(1)).assign(select(culled, vec43(0), vec43(v1, v2)));
      workWrite.element(slot.add(2)).assign(vec43(rgb, select(culled, float4(0), alpha)));
      const depth2 = (cutOn ? u.view.mul(u.model.mul(vec43(sortCenter, 1))).z : centerView.z).negate();
      const normalized = clamp2(u.sortRange.x.sub(depth2).mul(u.sortRange.y), 0, 1);
      const key = uint2(normalized.mul(SORT_BINS - 1)).toVar();
      sort.keysWrite.element(instanceIndex2).assign(key);
      sort.countFirstDigit(instanceIndex2, key);
    })().compute(count, [WORKGROUP_SIZE]).setName("SplatProject");
    this._projectNodes = [sort.resetNode, projectNode];
    this._sortNodes = sort.sortNodes;
    this._allNodes = null;
    this._buildId++;
    const workRead = storage2(workAttribute, "vec4", count * 3).toReadOnly();
    const orderRead = sort.orderRead;
    const drawNodes = (cutoffScale, minAlpha) => {
      const gaussianUV = varyingProperty("vec2", "vGaussianUV");
      const gaussianColor = varyingProperty("vec4", "vGaussianColor");
      const vertex = Fn4(() => {
        const slot = orderRead.element(instanceIndex2).mul(3).toVar();
        const centerProj = workRead.element(slot).toVar();
        const axes = workRead.element(slot.add(1)).toVar();
        const shade = workRead.element(slot.add(2)).toVar();
        const clip = min(float4(1), sqrt2(log(max2(shade.w.mul(cutoffScale), 1))).mul(0.5)).toVar();
        const corner = positionGeometry.xy.toVar();
        const offset = axes.xy.mul(corner.x).add(axes.zw.mul(corner.y)).mul(clip);
        gaussianUV.assign(corner.mul(clip));
        gaussianColor.assign(shade);
        return centerProj.add(vec43(offset, 0, 0));
      })();
      const color = Fn4(() => {
        const A = dot2(gaussianUV, gaussianUV).toVar();
        If3(A.greaterThan(1), () => {
          Discard();
        });
        const alpha = exp(A.mul(-4)).sub(EXP4).mul(INV_EXP4).mul(gaussianColor.w).toVar();
        If3(alpha.lessThan(minAlpha), () => {
          Discard();
        });
        return vec43(gaussianColor.xyz, alpha);
      })();
      return { vertex, color };
    };
    const draw = drawNodes(u.alphaCutoffScale, 1 / 255);
    const material = this.material;
    material.vertexNode = draw.vertex;
    material.colorNode = draw.color;
    material.needsUpdate = true;
    const depthDraw = drawNodes(u.depthCutoffScale, u.depthAlpha);
    const depth = this.depthMaterial;
    depth.vertexNode = depthDraw.vertex;
    depth.colorNode = depthDraw.color;
    depth.needsUpdate = true;
  }
  beforeRender(renderer, camera) {
    if (!SplatQuality.passTimings) {
      this._prepare(renderer, camera);
      return;
    }
    beginFrameTimings(this);
    const t0 = performance.now();
    this._prepare(renderer, camera);
    const t = SplatQuality.timings;
    t.prepare += performance.now() - t0;
    t.splatsDrawn += this.geometry.instanceCount;
    t.splatsTotal += this._splat.numSplats;
  }
  /** Refresh this splat's uniforms and run whatever compute this frame needs. */
  _prepare(renderer, camera) {
    this._renderer = renderer;
    if (this._retired.length > 0) this._freeRetired();
    const splat = this._splat;
    const u = this._u;
    const palette = splat.transformPalette;
    if (palette.data !== this._paletteArray) {
      this._build();
    }
    if (palette.version !== this._paletteVersion) {
      this._paletteVersion = palette.version;
      this._paletteAttribute.needsUpdate = true;
    }
    const target = renderer.getRenderTarget();
    if (target) {
      u.viewport.value.set(target.viewport.z, target.viewport.w);
    } else {
      renderer.getViewport(_viewport);
      const pixelRatio = renderer.getPixelRatio();
      u.viewport.value.set(Math.floor(_viewport.z * pixelRatio), Math.floor(_viewport.w * pixelRatio));
    }
    const linear = target ? target.texture.colorSpace !== SRGBColorSpace : renderer.needsFrameBufferTarget === true;
    u.outputLinear.value = linear ? 1 : 0;
    const world = this._host.matrixWorld;
    u.model.value.copy(world);
    u.modelLinear.value.setFromMatrix4(world);
    world.decompose(_position, _quaternion, _scale);
    u.modelRotation.value.set(_quaternion.x, _quaternion.y, _quaternion.z, _quaternion.w);
    u.modelScale.value.copy(_scale);
    const view = camera.matrixWorldInverse;
    const ve = view.elements;
    u.view.value.copy(view);
    u.viewRow0.value.set(ve[0], ve[4], ve[8]);
    u.viewRow1.value.set(ve[1], ve[5], ve[9]);
    u.viewRow2.value.set(ve[2], ve[6], ve[10]);
    u.projection.value.copy(camera.projectionMatrix);
    u.minPixelSize.value = effectiveMinPixelSize(splat.minPixelSize);
    u.alphaCutoffScale.value = 1 / Math.max(1 / 65535, SplatQuality.quadAlphaCutoff);
    if (this.material.depthTest !== SplatQuality.depthOcclusion) {
      this.material.depthTest = SplatQuality.depthOcclusion;
      this.depthMaterial.depthTest = SplatQuality.depthOcclusion;
    }
    const depthAlpha = effectiveDepthWriteAlpha(splat.depthWriteAlpha);
    u.depthCutoffScale.value = depthAlpha > 0 ? 1 / depthAlpha : 0;
    u.depthAlpha.value = depthAlpha > 0 ? depthAlpha : 2;
    u.tint.value.copy(splat.tint);
    u.grade.value.copy(splat.grade);
    u.effects.value.copy(splat.effects);
    u.revealBand.value.copy(splat.revealBand);
    u.revealSketch.value.copy(splat.revealSketch);
    u.revealTint.value.copy(splat.revealTint);
    this._syncHook?.();
    const cut = this._cutTex;
    if (cut) {
      if (cut[0].value !== splat.groupOffsetsTexture) cut[0].value = splat.groupOffsetsTexture;
      if (cut[1].value !== splat.groupPivotsTexture) cut[1].value = splat.groupPivotsTexture;
      if (cut[2].value !== splat.groupRotsTexture) cut[2].value = splat.groupRotsTexture;
    }
    const relight = splat.relightBinding;
    if (relight) {
      u.relightVP.value.copy(relight.viewProjection);
      u.relightParams.value.copy(relight.params);
      u.relightStrength.value = relight.strength;
      u.relightTint.value.copy(relight.tint);
      u.relightAmbient.value = relight.ambient;
      u.relightShadowStrength.value = relight.shadowStrength;
      u.relightFlipY.value = relight.flipY;
      u.relightDebug.value = relight.debug;
      if (this._relightTex && relight.texture && this._relightTex.value !== relight.texture) this._relightTex.value = relight.texture;
      const shadow = relight.shadowTexture ?? relight.texture;
      if (this._relightShadowTex && shadow && this._relightShadowTex.value !== shadow) this._relightShadowTex.value = shadow;
    }
    const mask = splat.variantMask;
    if (mask) for (let i = 0; i < mask.length; i++) this._variantMask[i] = mask[i];
    _sphere.copy(this.geometry.boundingSphere).applyMatrix4(world);
    _viewCenter.copy(_sphere.center).applyMatrix4(view);
    const centerDepth = -_viewCenter.z;
    const far = centerDepth + _sphere.radius;
    const near = centerDepth - _sphere.radius;
    u.sortRange.value.set(far, 1 / Math.max(far - near, 1e-6));
    const lightingVersion = this._lighting.sync();
    const inputs = this._inputs;
    let n = 0;
    inputs.set(world.elements, n);
    n += 16;
    inputs.set(ve, n);
    n += 16;
    inputs.set(camera.projectionMatrix.elements, n);
    n += 16;
    inputs[n++] = u.viewport.value.x;
    inputs[n++] = u.viewport.value.y;
    inputs[n++] = u.outputLinear.value;
    inputs[n++] = u.minPixelSize.value;
    inputs[n++] = u.alphaCutoffScale.value;
    inputs[n++] = splat.tint.x;
    inputs[n++] = splat.tint.y;
    inputs[n++] = splat.tint.z;
    inputs[n++] = splat.tint.w;
    inputs[n++] = splat.grade.x;
    inputs[n++] = splat.grade.y;
    inputs[n++] = far;
    inputs[n++] = near;
    inputs[n++] = lightingVersion;
    inputs[n++] = palette.version;
    inputs[n++] = this._buildId;
    inputs[n++] = splat.variantMaskVersion;
    for (const v of [splat.effects, splat.revealBand, splat.revealSketch, splat.revealTint]) {
      inputs[n++] = v.x;
      inputs[n++] = v.y;
      inputs[n++] = v.z;
      inputs[n++] = v.w;
    }
    inputs[n++] = relight ? relight.version : -1;
    const last = this._lastInputs;
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (inputs[i] !== last[i]) {
        changed = true;
        break;
      }
    }
    if (!changed && !this._alwaysProject && !relight) return;
    last.set(inputs);
    const me = world.elements;
    const fx = -ve[2], fy = -ve[6], fz = -ve[10];
    _direction.set(
      me[0] * fx + me[1] * fy + me[2] * fz,
      me[4] * fx + me[5] * fy + me[6] * fz,
      me[8] * fx + me[9] * fy + me[10] * fz
    );
    const orderMayChange = !!splat.splatWeights || !_direction.equals(this._lastSortDirection) || this._sortedBuildId !== this._buildId;
    if (orderMayChange) {
      this._lastSortDirection.copy(_direction);
      this._sortedBuildId = this._buildId;
      renderer.compute(this._allNodes ??= [...this._projectNodes, ...this._sortNodes]);
    } else {
      renderer.compute(this._projectNodes);
    }
  }
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.depthMaterial.dispose();
    this._retired.push({ nodes: [...this._projectNodes, ...this._sortNodes], buffers: this._buffers });
    this._projectNodes = [];
    this._sortNodes = [];
    this._buffers = [];
    this._freeRetired();
  }
  /**
   * Dispose replaced compute nodes and free their storage buffers. three.js
   * frees a compute node's pipeline and bindings on dispose, but not the
   * buffers they read; those it only frees with a geometry they belong to.
   */
  _freeRetired() {
    const attributes = this._renderer?._attributes;
    for (const { nodes, buffers } of this._retired) {
      for (const node of nodes) node.dispose?.();
      if (attributes) for (const buffer of buffers) attributes.delete(buffer);
    }
    this._retired.length = 0;
  }
};
function packBoneInfluences(splat, out) {
  const slots = splat.boneIndicesData;
  const weights = splat.boneWeightsData;
  const n = splat.numSplats * 4;
  for (let i = 0; i < n; i++) {
    const w = Math.max(0, Math.min(65535, Math.round(weights[i] * 65535)));
    out[i] = (slots[i] & 65535 | w << 16) >>> 0;
  }
  return out;
}
function applyRelight(u, tex, shadowTex, worldCenter, rgb, alpha) {
  const strength = clamp2(u.relightStrength, 0, 1).toVar();
  const shadowStrength = clamp2(u.relightShadowStrength, 0, 1).toVar();
  const debug = u.relightDebug.greaterThan(0.5);
  const debugVis = u.relightDebug.greaterThan(1.5);
  const clipPos = u.relightVP.mul(vec43(worldCenter, 1)).toVar();
  const uv3 = clipPos.xy.div(clipPos.w).mul(0.5).add(0.5).toVar();
  If3(u.relightFlipY.greaterThan(0.5), () => {
    uv3.y.assign(float4(1).sub(uv3.y));
  });
  const active = debug.or(strength.greaterThan(0)).or(shadowStrength.greaterThan(0));
  const valid = u.relightParams.w.greaterThan(0);
  const inFront = clipPos.w.greaterThan(0);
  const inside = uv3.x.greaterThanEqual(0).and(uv3.x.lessThanEqual(1)).and(uv3.y.greaterThanEqual(0)).and(uv3.y.lessThanEqual(1));
  If3(active, () => {
    If3(valid.not(), () => {
      If3(debug, () => {
        rgb.assign(vec33(1, 0, 1));
        alpha.assign(1);
      });
    }).ElseIf(inFront.not(), () => {
      If3(debug, () => {
        rgb.assign(vec33(1, 1, 0));
        alpha.assign(1);
      });
    }).ElseIf(inside.not(), () => {
      If3(debug, () => {
        rgb.assign(vec33(1, 0, 0));
        alpha.assign(1);
      });
    }).ElseIf(debugVis, () => {
      const dv = shadowTex.sample(uv3).level(0).xy.toVar();
      rgb.assign(select(dv.y.greaterThan(0), vec33(clamp2(dv.x, 0, 1)), vec33(1, 0, 1)));
      alpha.assign(1);
    }).ElseIf(debug, () => {
      const sm = tex.sample(uv3).level(0).toVar();
      const mirrored = tex.sample(vec23(uv3.x, float4(1).sub(uv3.y))).level(0).w;
      rgb.assign(select(sm.w.greaterThan(0), sm.xyz, select(mirrored.greaterThan(0), vec33(1, 0.5, 0), vec33(0, 0, 1))));
      alpha.assign(1);
    }).Else(() => {
      If3(strength.greaterThan(0), () => {
        const sm = tex.sample(uv3).level(0).toVar();
        const mask = clamp2(sm.w, 0, 1);
        const lit = max2(sm.xyz.mul(u.relightParams.z), vec33(u.relightAmbient)).mul(u.relightTint);
        rgb.assign(mix2(rgb, rgb.mul(lit), strength.mul(mask)));
      });
      If3(shadowStrength.greaterThan(0), () => {
        const v = shadowTex.sample(uv3).level(0).xy.toVar();
        rgb.mulAssign(mix2(float4(1), clamp2(v.x, 0, 1), shadowStrength.mul(clamp2(v.y, 0, 1))));
      });
    });
  });
}
function buildColorHook(hook) {
  const uniforms = {};
  const sources = Object.entries(hook.uniforms ?? {});
  for (const [name, u] of sources) uniforms[name] = uniform5(u.value);
  const sync = () => {
    for (const [name, u] of sources) {
      const node = uniforms[name];
      const v = u.value;
      if (typeof v === "object" && v !== null && typeof node.value?.copy === "function") node.value.copy(v);
      else node.value = v;
    }
  };
  if (hook.tsl) {
    const build = hook.tsl;
    return {
      sync,
      fn: (inputs) => build({
        center: inputs.center,
        modelCenter: inputs.modelCenter,
        restCenter: inputs.restCenter,
        splatIndex: inputs.splatIndex,
        color: inputs.color,
        uniforms
      })
    };
  }
  if (hook.wgsl) {
    const fn = wgslFn3(hook.wgsl);
    return { sync, fn: (inputs) => fn({ ...inputs, ...uniforms }) };
  }
  return { sync, fn: null };
}

// src/splat/webgpu/backend.ts
var WebGPUSplatBackend = class {
  _lighting = /* @__PURE__ */ new WeakMap();
  createImpl(host, splat, engine) {
    let lighting = this._lighting.get(engine);
    if (!lighting) {
      lighting = new WebGPULighting(engine);
      this._lighting.set(engine, lighting);
    }
    return new WebGPUSplatImpl(host, splat, lighting);
  }
};

// src/webgpu.ts
registerWebGPUBackend(new WebGPUSplatBackend());
registerEffectsWebGPU();
registerVfxWebGPU();
registerRelightWebGPU();
registerWebGPURendererFactory(async (canvas, opts) => {
  const gpu = navigator.gpu;
  if (!gpu) return null;
  const renderer = new WebGPURenderer({
    canvas,
    antialias: opts.antialias ?? false,
    alpha: (opts.bgColor?.a ?? 1) < 1 || !!opts.preserveDrawingBuffer,
    powerPreference: opts.powerPreference === "low-power" ? "low-power" : "high-performance"
  });
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) {
    renderer.dispose();
    return null;
  }
  return renderer;
});
export {
  ALL_BODY_PARTS,
  Animation,
  Armature,
  BODYGROUP_DEFAULT,
  BODYGROUP_DYNAMIC,
  BODYGROUP_ENGINE_1,
  BODYGROUP_ENGINE_2,
  BODYGROUP_ENGINE_3,
  BODYGROUP_KINEMATIC,
  BODYGROUP_NONE,
  BODYGROUP_STATIC,
  BODYGROUP_TRIGGER,
  BODYGROUP_USER_1,
  BODYGROUP_USER_2,
  BODYGROUP_USER_3,
  BODYGROUP_USER_4,
  BODYGROUP_USER_5,
  BODYGROUP_USER_6,
  BODYGROUP_USER_7,
  BODYGROUP_USER_8,
  BODYMASK_ALL,
  BODYMASK_NONE,
  BODYMASK_NOT_STATIC,
  BODYMASK_NOT_STATIC_KINEMATIC,
  BODYMASK_STATIC,
  BODY_PART_SLUGS,
  BaseCapturingPass,
  BodyPart,
  BodyShapeVariant,
  BoneOverlay,
  CameraFrame,
  Character,
  CharacterBundleError,
  DEFAULT_ENV_REVEAL_LOOK,
  DEFAULT_HUMANOID_RAGDOLL,
  DEFAULT_REVEAL_LOOK,
  DEFAULT_REVEAL_PRESET,
  DEFAULT_SHADER_FRAGMENT,
  DEFAULT_SHADER_FRAGMENT_WGSL,
  ENVIRONMENT_DEFAULT_LOD,
  ENVIRONMENT_PROXY_DEFAULTS,
  EngineDisposedError,
  Environment,
  JsonVfxInstance,
  JsonVfxPrefab,
  LOWER_BODY_BONE_NAMES,
  MAX_POINT_LIGHTS,
  MAX_VARIANT_GROUPS,
  Mat4,
  MeshFlash,
  MeshLayerRenderer,
  NUM_BODY_PARTS,
  OutlineEffect,
  ParticleLayerRenderer,
  PhysicsWorld,
  PixelartEffect,
  PointLight,
  Pose,
  PostFX,
  Quat,
  Ragdoll,
  RigidBody,
  Scene,
  SceneDestroyedError,
  ShaderLayerRenderer,
  SkyLight,
  Splat,
  SplatCharacter,
  Animation as SplatClip,
  SplatClipLoader,
  SplatEngine,
  SplatMesh,
  SplatPLYLoader,
  SplatQuality,
  SplatRelight,
  SplatSOGLoader,
  SplatSPZLoader,
  SpriteLayerRenderer,
  SunLight,
  TONEMAP_ACES,
  TONEMAP_ACES2,
  TONEMAP_FILMIC,
  TONEMAP_HEJL,
  TONEMAP_LINEAR,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
  ThirdPersonCamera,
  UPPER_BODY_BONE_NAMES,
  VSplatLoader,
  Vec3,
  VfxLayerRegistry,
  VfxPool,
  VfxStage,
  WebGLSplatBackend,
  WebGPUSplatBackend,
  alphaFromLogits,
  bodyPartLabel,
  buildBoneToGroup,
  buildProxyMesh,
  buildSourceBoneRemap,
  buildStretch,
  buildVfxQuadMesh,
  buildVfxRingMesh,
  buildVfxSphereMesh,
  buildVfxSpikeMesh,
  buildVoxelGrid,
  cachedFetch,
  classifyBone,
  clearAnimRootRotation,
  computeBoneStretch,
  createConeTwistJoint,
  createGeneric6DofJoint,
  createHingeJoint,
  createPointToPointJoint,
  decodeCharacterBundle,
  decodeSplatFile,
  decodeSpz,
  defaultLayerRegistry,
  defaultProxySettings,
  evictExpired,
  extractSurface,
  getVfxMesh,
  indexAssetCache,
  installFetchInterceptor,
  isCached,
  isSocketRemoval,
  loadCharacterBundle,
  loadCharacterBundleFromBytes,
  loadGlbFromUrl,
  loadSplatAsset,
  loadSplatSource,
  makeRegionMask,
  mergeSocketLoadout,
  packSplats,
  parseGaussianPly,
  playReveal,
  prewarmJsonVfxPrefabs,
  pruneSplats,
  resolveBoneIndices,
  setAssetFetch,
  setBinFetch,
  setGlbLoader,
  setPlayCanvasLightColor,
  setShareSplatResources,
  uninstallFetchInterceptor,
  validateShaderGLSL
};
//# sourceMappingURL=webgpu.js.map
