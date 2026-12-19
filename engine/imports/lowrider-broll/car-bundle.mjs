// imports/lowrider-broll/full/lowriderCarModel.ts
import * as THREE from "three";
var TIRE_RADIUS = 0.355;
var FRONT_AXLE_Z = -1.52;
var REAR_AXLE_Z = 1.46;
var HALF_TRACK = 0.91;
function catmull1D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function sampleStationArray(pts, z) {
  if (z <= pts[0][0]) return pts[0][1];
  if (z >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (z >= pts[i][0] && z <= pts[i + 1][0]) {
      idx = i;
      break;
    }
  }
  const i0 = Math.max(0, idx - 1);
  const i1 = idx;
  const i2 = Math.min(pts.length - 1, idx + 1);
  const i3 = Math.min(pts.length - 1, idx + 2);
  const span = Math.max(1e-4, pts[i2][0] - pts[i1][0]);
  const t = THREE.MathUtils.clamp((z - pts[i1][0]) / span, 0, 1);
  return catmull1D(pts[i0][1], pts[i1][1], pts[i2][1], pts[i3][1], t);
}
function wheelArchCutout(z, axleZ, archRadius) {
  const dz = z - axleZ;
  if (Math.abs(dz) >= archRadius) return 0;
  const normalized = dz / archRadius;
  return Math.sqrt(Math.max(0, 1 - normalized * normalized)) * archRadius;
}
function buildSculptedBodyShellGeo() {
  const halfWidthPts = [
    [-2.58, 0.84],
    [-2.42, 0.92],
    [-2.05, 0.99],
    [-1.52, 1.035],
    // front haunch flare
    [-0.95, 0.985],
    [0, 0.975],
    // crisp Coke-bottle waist
    [0.92, 1.015],
    [1.46, 1.045],
    // muscular rear quarter flare
    [2.12, 0.995],
    [2.44, 0.93],
    [2.56, 0.86]
  ];
  const beltYpts = [
    [-2.58, 0.62],
    [-2.42, 0.72],
    [-1.85, 0.81],
    [-1.52, 0.835],
    // front fender crest
    [-0.86, 0.81],
    [0, 0.805],
    [0.86, 0.855],
    // lowrider rear hip kick-up
    [1.46, 0.875],
    [2.18, 0.84],
    [2.48, 0.8],
    [2.56, 0.72]
  ];
  const centerTopYPts = [
    [-2.58, 0.61],
    [-2.42, 0.71],
    [-1.65, 0.835],
    // hood power-dome crown
    [-0.86, 0.855],
    // cowl
    [-0.42, 1.08],
    // windshield rake
    [0.05, 1.245],
    // roof front header
    [0.52, 1.24],
    // roof crown
    [1.06, 1.05],
    // swept fastback C-pillar
    [1.48, 0.875],
    // trunk deck
    [2.28, 0.835],
    [2.56, 0.72]
  ];
  const roofHalfWidthPts = [
    [-2.58, 0.45],
    [-0.86, 0.72],
    [-0.38, 0.68],
    [0.05, 0.64],
    [0.55, 0.635],
    [1.06, 0.685],
    [1.48, 0.75],
    [2.56, 0.62]
  ];
  const zCoords = [];
  const N_Z = 56;
  for (let i = 0; i <= N_Z; i++) {
    const u = i / N_Z;
    zCoords.push(THREE.MathUtils.lerp(-2.58, 2.56, u));
  }
  const N_RING = 28;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz < zCoords.length; iz++) {
    const z = zCoords[iz];
    const uZ = (z + 2.58) / 5.14;
    const hw = sampleStationArray(halfWidthPts, z);
    const yBelt = sampleStationArray(beltYpts, z);
    const yTop = sampleStationArray(centerTopYPts, z);
    const rhw = sampleStationArray(roofHalfWidthPts, z);
    const cutF = wheelArchCutout(z, FRONT_AXLE_Z, 0.435);
    const cutR = wheelArchCutout(z, REAR_AXLE_Z, 0.425);
    const archHeight = Math.max(cutF, cutR);
    const archBlend = THREE.MathUtils.clamp(archHeight / 0.42, 0, 1);
    const rockerBase = 0.145 + (z < -2.28 ? (-2.28 - z) * 0.45 : 0) + (z > 2.3 ? (z - 2.3) * 0.35 : 0);
    const sideBottomY = Math.max(rockerBase, 0.345 + archHeight * 0.92 - (1 - archBlend) * 0.2);
    const endPinch = z < -2.46 ? THREE.MathUtils.lerp(1, 0.9, Math.pow(THREE.MathUtils.clamp((-2.46 - z) / 0.12, 0, 1), 1.6)) : z > 2.44 ? THREE.MathUtils.lerp(1, 0.92, Math.pow(THREE.MathUtils.clamp((z - 2.44) / 0.12, 0, 1), 1.6)) : 1;
    const halfProfile = [
      [0, rockerBase],
      [hw * 0.62 * endPinch, rockerBase + 0.01],
      [hw * 0.88 * endPinch, sideBottomY],
      [hw * 0.96 * endPinch, THREE.MathUtils.lerp(sideBottomY, yBelt, 0.34)],
      [hw * 1 * endPinch, THREE.MathUtils.lerp(sideBottomY, yBelt, 0.72)],
      // flared fender cheek
      [hw * 0.975 * endPinch, yBelt],
      // crisp shoulder crease
      [THREE.MathUtils.lerp(hw * 0.92, rhw, 0.35) * endPinch, THREE.MathUtils.lerp(yBelt, yTop, 0.32)],
      [rhw * endPinch, THREE.MathUtils.lerp(yBelt, yTop, 0.84)],
      [rhw * 0.64 * endPinch, THREE.MathUtils.lerp(yBelt, yTop, 0.96)],
      [0, yTop]
    ];
    const loop = [];
    for (let k = 0; k < halfProfile.length; k++) loop.push(halfProfile[k]);
    for (let k = halfProfile.length - 2; k >= 1; k--) {
      loop.push([-halfProfile[k][0], halfProfile[k][1]]);
    }
    for (let ir = 0; ir <= loop.length; ir++) {
      const pt = loop[ir % loop.length];
      positions.push(pt[0], pt[1], z);
      uvs.push(uZ * 3, ir / loop.length);
    }
  }
  const ringStride = 19;
  void N_RING;
  for (let iz = 0; iz < zCoords.length - 1; iz++) {
    for (let ir = 0; ir < ringStride - 1; ir++) {
      const a = iz * ringStride + ir;
      const b = a + 1;
      const c = (iz + 1) * ringStride + ir;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }
  const addEndCap = (ringStartVert, zCapOffset, outwardPlusZ) => {
    const capRingStart = positions.length / 3;
    let minY = Infinity;
    let maxY = -Infinity;
    let zRing = 0;
    for (let ir = 0; ir < ringStride; ir++) {
      const src = (ringStartVert + ir) * 3;
      const vx = positions[src];
      const vy = positions[src + 1];
      const vz = positions[src + 2];
      zRing = vz;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
      positions.push(vx, vy, vz);
      uvs.push(0.5 + vx * 0.45, 0.5 + (vy - 0.45) * 0.6);
    }
    const centerIdx = positions.length / 3;
    const cy = 0.5 * (minY + maxY);
    positions.push(0, cy, zRing + zCapOffset);
    uvs.push(0.5, 0.5);
    for (let ir = 0; ir < ringStride - 1; ir++) {
      const vA = capRingStart + ir;
      const vB = capRingStart + ir + 1;
      if (outwardPlusZ) {
        indices.push(centerIdx, vA, vB);
      } else {
        indices.push(centerIdx, vB, vA);
      }
    }
  };
  addEndCap(0, -0.018, false);
  addEndCap((zCoords.length - 1) * ringStride, 0.018, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function buildSculptedGlassCanopyGeo() {
  const stations = [
    { z: -0.82, yBot: 0.855, yTop: 0.865, hwBot: 0.72, hwTop: 0.66 },
    { z: -0.45, yBot: 0.85, yTop: 1.075, hwBot: 0.74, hwTop: 0.61 },
    { z: -0.02, yBot: 0.84, yTop: 1.225, hwBot: 0.74, hwTop: 0.585 },
    { z: 0.54, yBot: 0.855, yTop: 1.22, hwBot: 0.745, hwTop: 0.585 },
    { z: 1.04, yBot: 0.875, yTop: 1.04, hwBot: 0.75, hwTop: 0.625 },
    { z: 1.42, yBot: 0.875, yTop: 0.89, hwBot: 0.72, hwTop: 0.64 }
  ];
  const positions = [];
  const uvs = [];
  const indices = [];
  const ringPts = 9;
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const u = i / (stations.length - 1);
    const prof = [
      [-s.hwBot, s.yBot],
      [-THREE.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
      [-s.hwTop, s.yTop - 0.015],
      [-s.hwTop * 0.5, s.yTop],
      [0, s.yTop + 8e-3],
      [s.hwTop * 0.5, s.yTop],
      [s.hwTop, s.yTop - 0.015],
      [THREE.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
      [s.hwBot, s.yBot]
    ];
    for (let k = 0; k < ringPts; k++) {
      positions.push(prof[k][0], prof[k][1], s.z);
      uvs.push(u, k / (ringPts - 1));
    }
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let k = 0; k < ringPts - 1; k++) {
      const a = i * ringPts + k;
      const b = a + 1;
      const c = (i + 1) * ringPts + k;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function buildWrapBumperGeo(isRear) {
  const zTip = isRear ? 2.615 : -2.635;
  const zCorner = isRear ? 2.48 : -2.51;
  const zWrap = isRear ? 2.24 : -2.26;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.96, 0.34, zWrap),
    new THREE.Vector3(-0.92, 0.34, zCorner),
    new THREE.Vector3(-0.48, 0.33, zTip),
    new THREE.Vector3(0, 0.33, isRear ? 2.63 : -2.65),
    new THREE.Vector3(0.48, 0.33, zTip),
    new THREE.Vector3(0.92, 0.34, zCorner),
    new THREE.Vector3(0.96, 0.34, zWrap)
  ]);
  const geo = new THREE.TubeGeometry(curve, 36, 0.058, 14, false);
  geo.scale(1, 1.38, 1);
  return geo;
}
function buildTireGeo() {
  const rOut = TIRE_RADIUS;
  const rRim = 0.224;
  const hw = 0.13;
  const pts = [
    new THREE.Vector2(rRim, -hw * 0.86),
    new THREE.Vector2(rRim + 0.042, -hw * 0.96),
    new THREE.Vector2(rOut - 0.045, -hw * 1.03),
    new THREE.Vector2(rOut - 0.012, -hw * 0.84),
    new THREE.Vector2(rOut, -hw * 0.56),
    new THREE.Vector2(rOut - 2e-3, -hw * 0.2),
    new THREE.Vector2(rOut, 0),
    new THREE.Vector2(rOut - 2e-3, hw * 0.2),
    new THREE.Vector2(rOut, hw * 0.56),
    new THREE.Vector2(rOut - 0.012, hw * 0.84),
    new THREE.Vector2(rOut - 0.045, hw * 1.03),
    new THREE.Vector2(rRim + 0.042, hw * 0.96),
    new THREE.Vector2(rRim, hw * 0.86)
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildDeepDishRimGeo() {
  const rRim = 0.228;
  const hw = 0.118;
  const pts = [
    new THREE.Vector2(0.052, -0.028),
    new THREE.Vector2(0.115, -0.048),
    new THREE.Vector2(0.168, -0.012),
    new THREE.Vector2(0.194, 0.048),
    new THREE.Vector2(rRim - 0.018, hw * 0.82),
    new THREE.Vector2(rRim - 6e-3, hw * 0.96),
    new THREE.Vector2(rRim + 8e-3, hw * 0.98),
    new THREE.Vector2(rRim + 8e-3, hw * 0.72),
    new THREE.Vector2(rRim - 0.016, -hw * 0.84),
    new THREE.Vector2(0.056, -hw * 0.84)
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildSeatShellGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0);
  shape.quadraticCurveTo(-0.24, 0.12, -0.18, 0.18);
  shape.lineTo(-0.15, 0.62);
  shape.quadraticCurveTo(-0.12, 0.74, 0, 0.74);
  shape.quadraticCurveTo(0.12, 0.74, 0.15, 0.62);
  shape.lineTo(0.18, 0.18);
  shape.quadraticCurveTo(0.24, 0.12, 0.22, 0);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 16
  });
}
function getVariantPaintConfig(variant) {
  switch (variant) {
    case "satin-crimson":
      return {
        color: 3867658,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        roughness: 0.28,
        metalness: 0.58,
        rimAccent: 11537176
      };
    case "gunmetal":
      return {
        color: 1711654,
        clearcoat: 1,
        clearcoatRoughness: 0.045,
        roughness: 0.18,
        metalness: 0.82,
        rimAccent: 9374998
      };
    case "midnight-chrome":
      return {
        color: 1053464,
        clearcoat: 1,
        clearcoatRoughness: 0.035,
        roughness: 0.14,
        metalness: 0.9,
        rimAccent: 10161431
      };
    case "obsidian":
    default:
      return {
        color: 395018,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        roughness: 0.14,
        metalness: 0.74,
        rimAccent: 10750742
      };
  }
}
function createHeroCar(opts) {
  const variant = opts.variant ?? "obsidian";
  const wheelStyle = opts.wheelStyle ?? (variant === "obsidian" ? "wire-whitewall" : variant === "satin-crimson" ? "wire-whitewall" : "deep-dish");
  const tex = opts.textures;
  const paintCfg = getVariantPaintConfig(variant);
  const geosToDispose = [];
  const matsToDispose = [];
  const trackG = (g) => {
    geosToDispose.push(g);
    return g;
  };
  const trackM = (m) => {
    matsToDispose.push(m);
    return m;
  };
  const bodyPaintMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: paintCfg.color,
      metalness: paintCfg.metalness,
      roughness: paintCfg.roughness,
      clearcoat: paintCfg.clearcoat,
      clearcoatRoughness: Math.max(0.02, paintCfg.clearcoatRoughness * 0.85),
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE.Vector2(0.36, 0.36),
      envMapIntensity: 2.15,
      // Body panels are SOLID closed manifold — FrontSide only, always depth-writing.
      transparent: false,
      opacity: 1,
      depthWrite: true,
      side: THREE.FrontSide
    })
  );
  const chromeMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 15397110,
      metalness: 1,
      roughness: 0.045,
      clearcoat: 1,
      clearcoatRoughness: 0.025,
      envMapIntensity: 2.55
    })
  );
  const goldTrimMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 15251770,
      metalness: 1,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 2.15
    })
  );
  const darkTrimMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 526604,
      metalness: 0.42,
      roughness: 0.52,
      envMapIntensity: 0.95
    })
  );
  const glassMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 329482,
      metalness: 0.18,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE.Vector2(0.42, 0.42),
      ior: 1.52,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      envMapIntensity: 2.4
    })
  );
  const tireMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 1447964,
      bumpMap: tex.tireTreadBump,
      bumpScale: 0.028,
      roughness: 0.68,
      metalness: 0.06,
      clearcoat: 0.36,
      clearcoatRoughness: 0.24
    })
  );
  const sidewallMat = trackM(
    new THREE.MeshPhysicalMaterial({
      map: wheelStyle === "wire-whitewall" ? tex.tireWhitewallAlbedo : tex.tireBlackwallAlbedo,
      roughness: 0.58,
      metalness: 0.06,
      clearcoat: 0.32,
      clearcoatRoughness: 0.22
    })
  );
  const rotorMat = trackM(
    new THREE.MeshStandardMaterial({
      map: tex.brakeDiscMap,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.4
    })
  );
  const caliperMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: paintCfg.rimAccent,
      roughness: 0.28,
      metalness: 0.4,
      clearcoat: 0.9
    })
  );
  const headlightMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 16775404,
      emissive: new THREE.Color(16773588),
      emissiveIntensity: 3.4,
      roughness: 0.1
    })
  );
  const taillightMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 6423820,
      emissive: new THREE.Color(13634844),
      emissiveIntensity: 2.4,
      roughness: 0.16
    })
  );
  const underglowMat = trackM(
    new THREE.MeshBasicMaterial({
      color: 9373716,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    })
  );
  const root = new THREE.Group();
  root.name = `HeroLowrider_${variant}`;
  const bodyTilt = new THREE.Group();
  bodyTilt.name = "LowriderBodyTilt";
  root.add(bodyTilt);
  const bodyGeo = trackG(buildSculptedBodyShellGeo());
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.name = "SculptedLowriderShell";
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);
  const chassisPanGeo = trackG(new THREE.CylinderGeometry(0.84, 0.88, 4.92, 18));
  chassisPanGeo.rotateX(Math.PI * 0.5);
  chassisPanGeo.scale(1, 0.09, 1);
  const chassisPan = new THREE.Mesh(chassisPanGeo, darkTrimMat);
  chassisPan.position.set(0, 0.22, -0.01);
  bodyTilt.add(chassisPan);
  const rearAxleGeo = trackG(new THREE.CylinderGeometry(0.042, 0.042, 1.56, 12));
  rearAxleGeo.rotateZ(Math.PI * 0.5);
  const rearAxle = new THREE.Mesh(rearAxleGeo, darkTrimMat);
  rearAxle.position.set(0, 0.28, REAR_AXLE_Z);
  const diffPumpkin = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.115, 14, 10)), darkTrimMat);
  diffPumpkin.position.set(0, 0.27, REAR_AXLE_Z + 0.02);
  bodyTilt.add(rearAxle, diffPumpkin);
  const mufflerGeo = trackG(new THREE.CapsuleGeometry(0.068, 0.42, 6, 12));
  mufflerGeo.rotateX(Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const muf = new THREE.Mesh(mufflerGeo, darkTrimMat);
    muf.position.set(side * 0.56, 0.21, 2.08);
    bodyTilt.add(muf);
  }
  const glassGeo = trackG(buildSculptedGlassCanopyGeo());
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.name = "LowriderGreenhouseGlass";
  bodyTilt.add(glassMesh);
  for (const side of [-1, 1]) {
    const pillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.85, -0.84),
      new THREE.Vector3(side * 0.61, 1.12, -0.34),
      new THREE.Vector3(side * 0.59, 1.245, 0.08),
      new THREE.Vector3(side * 0.59, 1.235, 0.56),
      new THREE.Vector3(side * 0.66, 1.02, 1.12),
      new THREE.Vector3(side * 0.74, 0.87, 1.44)
    ]);
    const pillarMesh = new THREE.Mesh(trackG(new THREE.TubeGeometry(pillarCurve, 28, 0.032, 10, false)), bodyPaintMat);
    bodyTilt.add(pillarMesh);
    const trimMesh = new THREE.Mesh(trackG(new THREE.TubeGeometry(pillarCurve, 28, 0.015, 8, false)), chromeMat);
    trimMesh.position.x = side * 0.018;
    bodyTilt.add(trimMesh);
    const spearCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.94, 0.76, -2.38),
      new THREE.Vector3(side * 1.015, 0.795, -1.48),
      new THREE.Vector3(side * 0.975, 0.79, 0),
      new THREE.Vector3(side * 1.025, 0.83, 1.46),
      new THREE.Vector3(side * 0.95, 0.8, 2.38)
    ]);
    const spearMesh = new THREE.Mesh(trackG(new THREE.TubeGeometry(spearCurve, 32, 0.017, 10, false)), chromeMat);
    const pinMesh = new THREE.Mesh(trackG(new THREE.TubeGeometry(spearCurve, 32, 6e-3, 8, false)), variant === "obsidian" ? goldTrimMat : chromeMat);
    pinMesh.position.y = -0.024;
    bodyTilt.add(spearMesh, pinMesh);
    const rockerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.985, 0.255, -0.96),
      new THREE.Vector3(side * 0.995, 0.252, 0),
      new THREE.Vector3(side * 0.995, 0.255, 0.96)
    ]);
    bodyTilt.add(new THREE.Mesh(trackG(new THREE.TubeGeometry(rockerCurve, 18, 0.016, 10, false)), chromeMat));
    for (const archZ of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
      const archPts = [];
      for (let a = 0; a <= 12; a++) {
        const ang = Math.PI * (0.08 + a / 12 * 0.84);
        const rArch = 0.425;
        const ay = 0.34 + Math.sin(ang) * rArch;
        const az = archZ - Math.cos(ang) * rArch;
        const ax = side * (1.005 + Math.sin(ang) * 0.018);
        archPts.push(new THREE.Vector3(ax, ay, az));
      }
      const archCurve = new THREE.CatmullRomCurve3(archPts);
      bodyTilt.add(new THREE.Mesh(trackG(new THREE.TubeGeometry(archCurve, 18, 0.012, 8, false)), chromeMat));
    }
    const doorSeamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.97, 0.25, -0.52),
      new THREE.Vector3(side * 0.99, 0.54, -0.56),
      new THREE.Vector3(side * 0.98, 0.81, -0.54)
    ]);
    bodyTilt.add(new THREE.Mesh(trackG(new THREE.TubeGeometry(doorSeamCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const doorRearCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.98, 0.25, 0.56),
      new THREE.Vector3(side * 1, 0.55, 0.58),
      new THREE.Vector3(side * 0.99, 0.82, 0.56)
    ]);
    bodyTilt.add(new THREE.Mesh(trackG(new THREE.TubeGeometry(doorRearCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const handleGeo = trackG(new THREE.CapsuleGeometry(0.014, 0.13, 6, 10));
    handleGeo.rotateX(Math.PI * 0.5);
    const handle = new THREE.Mesh(handleGeo, chromeMat);
    handle.position.set(side * 0.985, 0.77, 0.36);
    const keyLock = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10)), chromeMat);
    keyLock.rotation.z = Math.PI * 0.5;
    keyLock.position.set(side * 0.988, 0.72, 0.44);
    bodyTilt.add(handle, keyLock);
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.85, 0.875, -0.62);
    const stalk = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.018, 0.12, 10)), bodyPaintMat);
    stalk.rotation.z = side * -1.15;
    stalk.position.set(side * 0.05, 0.02, 0);
    const capGeo = trackG(new THREE.SphereGeometry(0.056, 16, 12));
    capGeo.scale(1.25, 0.72, 0.85);
    const cap = new THREE.Mesh(capGeo, chromeMat);
    cap.position.set(side * 0.11, 0.05, 0.01);
    mirrorGroup.add(stalk, cap);
    bodyTilt.add(mirrorGroup);
  }
  const hoodSpearCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.775, -2.52),
    new THREE.Vector3(0, 0.842, -1.92),
    new THREE.Vector3(0, 0.872, -1.25),
    new THREE.Vector3(0, 0.88, -0.96)
  ]);
  bodyTilt.add(new THREE.Mesh(trackG(new THREE.TubeGeometry(hoodSpearCurve, 18, 0.011, 8, false)), chromeMat));
  const hoodCrest = new THREE.Mesh(trackG(new THREE.OctahedronGeometry(0.028, 1)), goldTrimMat);
  hoodCrest.scale.set(0.9, 0.55, 1.8);
  hoodCrest.position.set(0, 0.79, -2.47);
  bodyTilt.add(hoodCrest);
  for (const vx of [-0.26, 0.26]) {
    const louver = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.016, 0.22, 6, 10)), darkTrimMat);
    louver.rotation.z = Math.PI * 0.5;
    louver.scale.set(1, 1, 0.45);
    louver.position.set(vx, 0.882, -0.96);
    bodyTilt.add(louver);
  }
  const interior = new THREE.Group();
  bodyTilt.add(interior);
  const seatGeo = trackG(buildSeatShellGeo());
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE.Mesh(seatGeo, darkTrimMat);
    seat.rotation.y = Math.PI;
    seat.position.set(sx, 0.28, 0.32);
    interior.add(seat);
  }
  const col = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.026, 0.032, 0.36, 12)), chromeMat);
  col.rotation.x = Math.PI * 0.34;
  col.position.set(-0.34, 0.7, -0.44);
  const wheelRim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.15, 0.018, 10, 28)), chromeMat);
  wheelRim.rotation.x = Math.PI * 0.34;
  wheelRim.position.set(-0.34, 0.77, -0.28);
  interior.add(col, wheelRim);
  const dashGeo = trackG(new THREE.CapsuleGeometry(0.04, 0.32, 6, 12));
  dashGeo.rotateZ(Math.PI * 0.5);
  const dashGlow = new THREE.Mesh(
    dashGeo,
    trackM(new THREE.MeshBasicMaterial({ color: 11538462 }))
  );
  dashGlow.position.set(-0.34, 0.76, -0.58);
  interior.add(dashGlow);
  const frontBumper = new THREE.Mesh(trackG(buildWrapBumperGeo(false)), chromeMat);
  frontBumper.name = "FrontChromeBumper";
  const rearBumper = new THREE.Mesh(trackG(buildWrapBumperGeo(true)), chromeMat);
  rearBumper.name = "RearChromeBumper";
  bodyTilt.add(frontBumper, rearBumper);
  for (const gx of [-0.46, 0.46]) {
    const fg = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    fg.position.set(gx, 0.35, -2.63);
    const rg = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    rg.position.set(gx, 0.35, 2.61);
    bodyTilt.add(fg, rg);
  }
  const grilleBack = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 20)), darkTrimMat);
  grilleBack.rotation.x = Math.PI * 0.5;
  grilleBack.scale.set(1, 1, 0.22);
  grilleBack.position.set(0, 0.49, -2.596);
  bodyTilt.add(grilleBack);
  const grilleRing = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.455, 0.012, 8, 28)), chromeMat);
  grilleRing.scale.set(1, 0.36, 1);
  grilleRing.position.set(0, 0.49, -2.608);
  bodyTilt.add(grilleRing);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.86, 10)), chromeMat);
    slat.rotation.z = Math.PI * 0.5;
    slat.position.set(0, 0.425 + s * 0.032, -2.612);
    bodyTilt.add(slat);
  }
  for (const gx of [-0.3, -0.15, 0, 0.15, 0.3]) {
    const vBar = new THREE.Mesh(trackG(new THREE.CylinderGeometry(8e-3, 8e-3, 0.145, 8)), chromeMat);
    vBar.position.set(gx, 0.49, -2.605);
    bodyTilt.add(vBar);
  }
  const grilleCrest = new THREE.Mesh(trackG(new THREE.OctahedronGeometry(0.034, 1)), goldTrimMat);
  grilleCrest.scale.set(1.1, 0.85, 0.45);
  grilleCrest.position.set(0, 0.495, -2.624);
  bodyTilt.add(grilleCrest);
  const headlightSpots = [];
  for (const side of [-1, 1]) {
    const headSpecs = [
      { dx: 0.59, zBez: -2.612, zLens: -2.62 },
      { dx: 0.725, zBez: -2.594, zLens: -2.602 }
    ];
    for (const hs of headSpecs) {
      const bezel = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.054, 0.013, 12, 26)), chromeMat);
      bezel.position.set(side * hs.dx, 0.555, hs.zBez);
      const innerCup = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.044, 0.032, 0.025, 16, 1, true)), chromeMat);
      innerCup.rotation.x = Math.PI * 0.5;
      innerCup.position.set(side * hs.dx, 0.555, hs.zBez);
      const lens = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.042, 16, 12)), headlightMat);
      lens.scale.set(1, 1, 0.42);
      lens.position.set(side * hs.dx, 0.555, hs.zLens);
      const visor = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.056, 8e-3, 8, 14, Math.PI)), chromeMat);
      visor.position.set(side * hs.dx, 0.562, hs.zLens - 6e-3);
      bodyTilt.add(bezel, innerCup, lens, visor);
    }
    const fogBezel = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.036, 8e-3, 8, 18)), chromeMat);
    fogBezel.scale.set(1.4, 0.72, 1);
    fogBezel.position.set(side * 0.68, 0.34, -2.585);
    const fogLens = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.028, 12, 10)), headlightMat);
    fogLens.scale.set(1.35, 0.65, 0.45);
    fogLens.position.set(side * 0.68, 0.34, -2.592);
    bodyTilt.add(fogBezel, fogLens);
    if (opts.enableSpotLights) {
      const spot = new THREE.SpotLight(16773852, 11.5, 62, 0.36, 0.72, 1.2);
      spot.position.set(side * 0.66, 0.56, -2.74);
      spot.target.position.set(side * 0.95, 0.1, -29);
      bodyTilt.add(spot, spot.target);
      headlightSpots.push(spot);
    }
  }
  const rearValence = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.068, 1.48, 6, 14)), darkTrimMat);
  rearValence.rotation.z = Math.PI * 0.5;
  rearValence.scale.set(1, 1, 0.32);
  rearValence.position.set(0, 0.56, 2.565);
  bodyTilt.add(rearValence);
  const plateFrame = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.052, 0.24, 6, 12)), chromeMat);
  plateFrame.rotation.z = Math.PI * 0.5;
  plateFrame.scale.set(1, 1, 0.28);
  plateFrame.position.set(0, 0.43, 2.578);
  const plateInner = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.042, 0.22, 6, 12)), darkTrimMat);
  plateInner.rotation.z = Math.PI * 0.5;
  plateInner.scale.set(1, 1, 0.28);
  plateInner.position.set(0, 0.43, 2.583);
  bodyTilt.add(plateFrame, plateInner);
  const brakeLights = [taillightMat];
  for (const side of [-1, 1]) {
    for (const dx of [0.54, 0.65, 0.76]) {
      const tBezel = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.046, 0.011, 10, 22)), chromeMat);
      tBezel.position.set(side * dx, 0.56, 2.576);
      const tLens = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.04, 14, 12)), taillightMat);
      tLens.scale.set(1.1, 0.82, 0.45);
      tLens.position.set(side * dx, 0.56, 2.582);
      bodyTilt.add(tBezel, tLens);
    }
    for (const exOff of [-0.055, 0.055]) {
      const pipe = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.026, 0.028, 0.28, 14)), chromeMat);
      pipe.rotation.x = Math.PI * 0.5;
      pipe.position.set(side * 0.56 + exOff, 0.2, 2.5);
      const bore = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12)), darkTrimMat);
      bore.rotation.x = Math.PI * 0.5;
      bore.position.set(side * 0.56 + exOff, 0.2, 2.63);
      bodyTilt.add(pipe, bore);
    }
  }
  const tailBar = new THREE.Mesh(
    trackG(new THREE.CapsuleGeometry(0.015, 0.74, 6, 14)),
    taillightMat
  );
  tailBar.rotation.z = Math.PI * 0.5;
  tailBar.position.set(0, 0.56, 2.586);
  const trunkCrest = new THREE.Mesh(trackG(new THREE.OctahedronGeometry(0.036, 1)), goldTrimMat);
  trunkCrest.scale.set(1.25, 0.85, 0.38);
  trunkCrest.position.set(0, 0.68, 2.555);
  bodyTilt.add(tailBar, trunkCrest);
  for (const bx of [-0.26, 0.26]) {
    const revBezel = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.026, 6e-3, 8, 16)), chromeMat);
    revBezel.position.set(bx, 0.43, 2.58);
    const revLens = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.02, 10, 10)), headlightMat);
    revLens.scale.set(1.1, 0.75, 0.4);
    revLens.position.set(bx, 0.43, 2.584);
    bodyTilt.add(revBezel, revLens);
  }
  const antennaPivot = new THREE.Group();
  antennaPivot.position.set(-0.84, 0.85, 2.04);
  const antBase = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.018, 0.03, 10)), chromeMat);
  const antWhipGeo = trackG(new THREE.CylinderGeometry(22e-4, 45e-4, 0.68, 6));
  antWhipGeo.translate(0, 0.34, 0);
  const antWhip = new THREE.Mesh(antWhipGeo, chromeMat);
  const antTip = new THREE.Mesh(trackG(new THREE.SphereGeometry(65e-4, 8, 8)), chromeMat);
  antTip.position.y = 0.68;
  antennaPivot.add(antBase, antWhip, antTip);
  bodyTilt.add(antennaPivot);
  const underGlowPlane = new THREE.Mesh(trackG(new THREE.PlaneGeometry(1.75, 4.15)), underglowMat);
  underGlowPlane.rotation.x = -Math.PI * 0.5;
  underGlowPlane.position.set(0, 0.02, 0);
  root.add(underGlowPlane);
  let underglowLight = null;
  if (opts.enableUnderglowLight) {
    underglowLight = new THREE.PointLight(9176850, 0.55, 4.6, 2);
    underglowLight.position.set(0, 0.14, 0);
    root.add(underglowLight);
  }
  const tireGeo = trackG(buildTireGeo());
  const rimGeo = trackG(buildDeepDishRimGeo());
  const sidewallGeo = trackG(new THREE.RingGeometry(0.224, TIRE_RADIUS - 0.014, 48, 2));
  const tireBeadRingGeo = trackG(new THREE.TorusGeometry(0.227, 55e-4, 8, 44));
  tireBeadRingGeo.rotateY(Math.PI * 0.5);
  const rimLipStepGeo = trackG(new THREE.TorusGeometry(0.221, 7e-3, 10, 44));
  rimLipStepGeo.rotateY(Math.PI * 0.5);
  const goldAccentRingGeo = trackG(new THREE.TorusGeometry(0.184, 45e-4, 8, 36));
  goldAccentRingGeo.rotateY(Math.PI * 0.5);
  const innerDrumGeo = trackG(new THREE.CylinderGeometry(0.214, 0.214, 0.145, 32, 1, true));
  innerDrumGeo.rotateZ(Math.PI * 0.5);
  const rotorGeo = trackG(new THREE.CylinderGeometry(0.184, 0.184, 0.024, 32));
  rotorGeo.rotateZ(Math.PI * 0.5);
  const rotorHatGeo = trackG(new THREE.CylinderGeometry(0.088, 0.098, 0.038, 22));
  rotorHatGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = trackG(new THREE.CylinderGeometry(36e-4, 36e-4, 0.172, 6));
  const rivetGeo = trackG(new THREE.SphereGeometry(55e-4, 8, 6));
  const knockOffGeo = trackG(new THREE.CapsuleGeometry(0.013, 0.125, 6, 10));
  const hubCapGeo = trackG(new THREE.CylinderGeometry(0.056, 0.072, 0.068, 22));
  hubCapGeo.rotateZ(Math.PI * 0.5);
  const hexNutGeo = trackG(new THREE.CylinderGeometry(0.044, 0.048, 0.022, 6));
  hexNutGeo.rotateZ(Math.PI * 0.5);
  const caliperShape = new THREE.Shape();
  caliperShape.moveTo(0, -0.068);
  caliperShape.quadraticCurveTo(0.078, -0.066, 0.082, 0);
  caliperShape.quadraticCurveTo(0.078, 0.066, 0, 0.068);
  caliperShape.closePath();
  const caliperGeo = trackG(
    new THREE.ExtrudeGeometry(caliperShape, { depth: 0.052, bevelEnabled: true, bevelThickness: 9e-3, bevelSize: 7e-3, bevelSegments: 2 })
  );
  const buildWheelRig = (side, axleZ) => {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(side * HALF_TRACK, TIRE_RADIUS, axleZ);
    root.add(steerGroup);
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    caliper.position.set(-side * 0.036, 0.018, -0.145);
    steerGroup.add(caliper);
    const spinGroup = new THREE.Group();
    spinGroup.name = `WheelSpin_${side < 0 ? "L" : "R"}_${axleZ < 0 ? "F" : "R"}`;
    steerGroup.add(spinGroup);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    spinGroup.add(tireMesh);
    const outerSide = new THREE.Mesh(sidewallGeo, sidewallMat);
    outerSide.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    outerSide.position.x = side * 0.118;
    const innerSide = new THREE.Mesh(sidewallGeo, sidewallMat);
    innerSide.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    innerSide.position.x = -side * 0.118;
    const beadRing = new THREE.Mesh(tireBeadRingGeo, chromeMat);
    beadRing.position.x = side * 0.118;
    spinGroup.add(outerSide, innerSide, beadRing);
    const rimMesh = new THREE.Mesh(rimGeo, chromeMat);
    if (side < 0) rimMesh.rotation.y = Math.PI;
    const innerDrum = new THREE.Mesh(innerDrumGeo, darkTrimMat);
    innerDrum.position.x = -side * 0.018;
    const lipStep = new THREE.Mesh(rimLipStepGeo, chromeMat);
    lipStep.position.x = side * 0.095;
    const goldRing = new THREE.Mesh(goldAccentRingGeo, goldTrimMat);
    goldRing.position.x = side * 0.042;
    spinGroup.add(rimMesh, innerDrum, lipStep, goldRing);
    const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
    rotorMesh.position.x = -side * 0.032;
    const rotorHat = new THREE.Mesh(rotorHatGeo, goldTrimMat);
    rotorHat.position.x = -side * 0.022;
    spinGroup.add(rotorMesh, rotorHat);
    const hub = new THREE.Mesh(hubCapGeo, chromeMat);
    hub.position.x = side * 0.068;
    const hexNut = new THREE.Mesh(hexNutGeo, goldTrimMat);
    hexNut.position.x = side * 0.102;
    const spinner = new THREE.Mesh(knockOffGeo, chromeMat);
    spinner.position.x = side * 0.114;
    const spinnerBar2 = new THREE.Mesh(knockOffGeo, goldTrimMat);
    spinnerBar2.rotation.x = Math.PI * 0.33;
    spinnerBar2.position.x = side * 0.112;
    spinGroup.add(hub, hexNut, spinner, spinnerBar2);
    for (let rIdx = 0; rIdx < 20; rIdx++) {
      const ra = rIdx / 20 * Math.PI * 2;
      const rivet = new THREE.Mesh(rivetGeo, rIdx % 2 === 0 ? chromeMat : goldTrimMat);
      rivet.position.set(side * 0.064, Math.cos(ra) * 0.194, Math.sin(ra) * 0.194);
      spinGroup.add(rivet);
    }
    if (wheelStyle === "wire-whitewall") {
      const numPairs = 36;
      for (let i = 0; i < numPairs; i++) {
        const ang = i / numPairs * Math.PI * 2;
        const rMid = 0.132;
        const spokeOut = new THREE.Mesh(spokeGeo, chromeMat);
        spokeOut.position.set(side * 0.044, Math.cos(ang + 0.14) * rMid, Math.sin(ang + 0.14) * rMid);
        spokeOut.rotation.x = ang + 0.3;
        spokeOut.rotation.z = side * -0.24;
        const spokeIn = new THREE.Mesh(spokeGeo, chromeMat);
        spokeIn.position.set(side * 0.02, Math.cos(ang - 0.14) * rMid, Math.sin(ang - 0.14) * rMid);
        spokeIn.rotation.x = ang - 0.3;
        spokeIn.rotation.z = side * 0.28;
        spinGroup.add(spokeOut, spokeIn);
      }
    } else {
      const numSpokes = 10;
      const splitBladeGeo = trackG(new THREE.CapsuleGeometry(0.011, 0.148, 6, 8));
      const pocketRibGeo = trackG(new THREE.CapsuleGeometry(0.014, 0.136, 4, 6));
      for (let i = 0; i < numSpokes; i++) {
        const ang = i / numSpokes * Math.PI * 2;
        const blade = new THREE.Mesh(splitBladeGeo, chromeMat);
        blade.position.set(side * 0.052, Math.cos(ang) * 0.128, Math.sin(ang) * 0.128);
        blade.rotation.x = ang + (i % 2 === 0 ? 0.13 : -0.13);
        const pocket = new THREE.Mesh(pocketRibGeo, darkTrimMat);
        pocket.position.set(side * 0.036, Math.cos(ang) * 0.126, Math.sin(ang) * 0.126);
        pocket.rotation.x = ang + (i % 2 === 0 ? 0.13 : -0.13);
        spinGroup.add(blade, pocket);
      }
    }
    return { steerGroup, spinGroup };
  };
  const wFL = buildWheelRig(-1, FRONT_AXLE_Z);
  const wFR = buildWheelRig(1, FRONT_AXLE_Z);
  const wRL = buildWheelRig(-1, REAR_AXLE_Z);
  const wRR = buildWheelRig(1, REAR_AXLE_Z);
  const updateVisuals = (state) => {
    root.rotation.y = state.yawRad ?? 0;
    const pitchDrop = Math.abs(Math.sin(state.pitchRad)) * 2.52;
    const rollDrop = Math.abs(Math.sin(state.rollRad)) * 1.01;
    const minSafeHeave = pitchDrop + rollDrop - 0.122;
    bodyTilt.position.y = Math.max(state.heave, minSafeHeave);
    bodyTilt.rotation.x = state.pitchRad;
    bodyTilt.rotation.z = state.rollRad;
    const speedBend = THREE.MathUtils.clamp(state.speedMps / 54 * 0.52, 0.06, 0.68);
    antennaPivot.rotation.x = speedBend + state.pitchRad * 1.4;
    antennaPivot.rotation.z = -(state.windCross ?? 0) * 0.42 - state.rollRad * 2.2;
    wFL.steerGroup.rotation.y = state.steerAngleRad;
    wFR.steerGroup.rotation.y = state.steerAngleRad;
    const spinRad = -(state.distanceTraveled / TIRE_RADIUS);
    wFL.spinGroup.rotation.x = spinRad;
    wFR.spinGroup.rotation.x = spinRad;
    wRL.spinGroup.rotation.x = spinRad;
    wRR.spinGroup.rotation.x = spinRad;
    taillightMat.emissiveIntensity = 1.9 + THREE.MathUtils.clamp(state.brakeAmount, 0, 1) * 4.4;
    const headOn = state.headlightsOn !== false;
    headlightMat.emissiveIntensity = headOn ? 4.2 : 0.2;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = headOn ? 10.5 : 0;
    }
    const glowBoost = state.underglowBoost ?? 1;
    underglowMat.opacity = THREE.MathUtils.clamp(0.11 * glowBoost, 0.02, 0.22);
    if (underglowLight) {
      underglowLight.intensity = 0.55 * glowBoost;
    }
  };
  return {
    root,
    bodyTilt,
    steerFL: wFL.steerGroup,
    steerFR: wFR.steerGroup,
    wheelFL: wFL.spinGroup,
    wheelFR: wFR.spinGroup,
    wheelRL: wRL.spinGroup,
    wheelRR: wRR.spinGroup,
    headlightSpots,
    brakeLights,
    underglowLight,
    tireRadius: TIRE_RADIUS,
    variant,
    updateVisuals,
    dispose: () => {
      for (const g of geosToDispose) g.dispose();
      for (const m of matsToDispose) m.dispose();
    }
  };
}

// imports/lowrider-broll/full/lowriderTextures.ts
import * as THREE2 from "three";
function createOffscreenCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return [canvas, ctx];
}
function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let x = Math.imul(s ^ s >>> 15, 1 | s);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
function createRainBeadNormalMap(maxAniso) {
  const size = 256;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 128;
    d[i + 1] = 128;
    d[i + 2] = 255;
    d[i + 3] = 255;
  }
  const rand = seededRand(8821);
  for (let b = 0; b < 520; b++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const isHero = b < 190;
    const r = isHero ? 2.2 + rand() * 3.8 : 0.9 + rand() * 1.4;
    const rInt = Math.ceil(r);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const distSq = dx * dx + dy * dy;
        if (distSq > r * r) continue;
        const px = (Math.round(cx + dx) % size + size) % size;
        const py = (Math.round(cy + dy) % size + size) % size;
        const nx = dx / r;
        const ny = dy / r;
        const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
        const idx = (py * size + px) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.78 + 0.5) * 255)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.78 + 0.5) * 255)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE2.CanvasTexture(cv);
  tex.colorSpace = THREE2.NoColorSpace;
  tex.wrapS = THREE2.RepeatWrapping;
  tex.wrapT = THREE2.RepeatWrapping;
  tex.repeat.set(7, 4);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createTireTreadBump(maxAniso) {
  const w = 512;
  const h = 256;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  ctx.fillStyle = "#a8a8a8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#222222";
  for (const gx of [108, 198, 314, 404]) {
    ctx.fillRect(gx - 8, 0, 16, h);
  }
  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = 7;
  for (let y = -32; y < h + 32; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(192, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, y);
    ctx.lineTo(w - 192, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(212, y + 8);
    ctx.lineTo(300, y - 6);
    ctx.stroke();
  }
  const tex = new THREE2.CanvasTexture(cv);
  tex.colorSpace = THREE2.NoColorSpace;
  tex.wrapS = THREE2.RepeatWrapping;
  tex.wrapT = THREE2.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createTireSidewallTexture(maxAniso, whitewall) {
  const size = 512;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.fillStyle = "#121317";
  ctx.fillRect(0, 0, size, size);
  for (let r = 135; r <= 245; r += 6) {
    ctx.strokeStyle = r % 12 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (whitewall) {
    ctx.strokeStyle = "#eceef2";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 174, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#1a1c22";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 162, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 186, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE2.CanvasTexture(cv);
  tex.colorSpace = THREE2.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createBrakeDiscTexture(maxAniso) {
  const size = 256;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.fillStyle = "#5a6069";
  ctx.fillRect(0, 0, size, size);
  for (let r = 46; r < 118; r += 2) {
    ctx.strokeStyle = r % 4 === 0 ? "rgba(220,226,235,0.25)" : "rgba(30,33,38,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#14161a";
  for (let a = 0; a < 16; a++) {
    const ang = a / 16 * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const rr = 64 + k * 19;
      const th = ang + k * 0.11;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE2.CanvasTexture(cv);
  tex.colorSpace = THREE2.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createWetAsphaltBundle(maxAniso) {
  const size = 1024;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const [rcv, rctx] = createOffscreenCanvas(size, size);
  const [ncv, nctx] = createOffscreenCanvas(size, size);
  const rand = seededRand(4027);
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#626262";
  rctx.fillRect(0, 0, size, size);
  for (const wx of [185, 325, 695, 835]) {
    const g = ctx.createLinearGradient(wx - 48, 0, wx + 48, 0);
    g.addColorStop(0, "rgba(3,4,6,0)");
    g.addColorStop(0.5, "rgba(11,13,18,0.82)");
    g.addColorStop(1, "rgba(3,4,6,0)");
    ctx.fillStyle = g;
    ctx.fillRect(wx - 48, 0, 96, size);
    const rg = rctx.createLinearGradient(wx - 55, 0, wx + 55, 0);
    rg.addColorStop(0, "rgba(98,98,98,0)");
    rg.addColorStop(0.5, "rgba(10,10,10,0.95)");
    rg.addColorStop(1, "rgba(98,98,98,0)");
    rctx.fillStyle = rg;
    rctx.fillRect(wx - 55, 0, 110, size);
  }
  for (let p = 0; p < 28; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const rx = 38 + rand() * 88;
    const ry = 70 + rand() * 140;
    const pg = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    pg.addColorStop(0, "#070707");
    pg.addColorStop(0.65, "#181818");
    pg.addColorStop(1, "rgba(98,98,98,0)");
    rctx.fillStyle = pg;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    rctx.fill();
  }
  for (let i = 0; i < 11e3; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.52;
    ctx.fillStyle = bright ? "rgba(255,255,255,0.022)" : "rgba(0,0,0,0.28)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = "#5c4114";
  ctx.fillRect(498, 0, 10, size);
  ctx.fillRect(516, 0, 10, size);
  ctx.fillStyle = "rgba(130,138,150,0.34)";
  for (const lx of [254, 766]) {
    for (let y = 32; y < size; y += 170) {
      ctx.fillRect(lx, y, 8, 84);
    }
  }
  ctx.fillStyle = "rgba(110,10,18,0.52)";
  ctx.fillRect(16, 0, 8, size);
  ctx.fillRect(size - 24, 0, 8, size);
  const nImg = nctx.createImageData(size, size);
  const nd = nImg.data;
  for (let i = 0; i < nd.length; i += 4) {
    const g = (rand() - 0.5) * 30;
    nd[i] = Math.max(0, Math.min(255, Math.round(128 + g)));
    nd[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (rand() - 0.5) * 30)));
    nd[i + 2] = 248;
    nd[i + 3] = 255;
  }
  nctx.putImageData(nImg, 0, 0);
  const map = new THREE2.CanvasTexture(cv);
  map.colorSpace = THREE2.SRGBColorSpace;
  map.wrapS = THREE2.RepeatWrapping;
  map.wrapT = THREE2.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = maxAniso;
  const roughness = new THREE2.CanvasTexture(rcv);
  roughness.colorSpace = THREE2.NoColorSpace;
  roughness.wrapS = THREE2.RepeatWrapping;
  roughness.wrapT = THREE2.RepeatWrapping;
  roughness.repeat.set(1, 2);
  roughness.anisotropy = maxAniso;
  const normal = new THREE2.CanvasTexture(ncv);
  normal.colorSpace = THREE2.NoColorSpace;
  normal.wrapS = THREE2.RepeatWrapping;
  normal.wrapT = THREE2.RepeatWrapping;
  normal.repeat.set(4, 8);
  normal.anisotropy = maxAniso;
  return { map, roughness, normal };
}
function createSkyscraperFacade(maxAniso, seed, glassStyle) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = glassStyle ? "#030406" : "#050608";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = glassStyle ? "#222222" : "#909090";
  rctx.fillRect(0, 0, w, h);
  const cols = glassStyle ? 10 : 8;
  const rows = 24;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    const isGround = r >= rows - 2;
    for (let c = 0; c < cols; c++) {
      const padX = glassStyle ? 3 : 7;
      const padY = glassStyle ? 5 : 8;
      const wx = c * cw + padX;
      const wy = r * ch + padY;
      const ww = cw - padX * 2;
      const wh = ch - padY * 2;
      rctx.fillStyle = "#141414";
      rctx.fillRect(wx, wy, ww, wh);
      const roll = rand();
      const lit = isGround ? roll > 0.72 : roll > 0.86;
      if (lit) {
        let winHex = "#384658";
        if (isGround) {
          winHex = roll > 0.88 ? "#6e0a12" : "#586272";
        } else if (roll > 0.96) {
          winHex = "#720b14";
        } else if (roll > 0.91) {
          winHex = "#745e3e";
        } else {
          winHex = "#3b485a";
        }
        ctx.fillStyle = winHex;
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = winHex;
        ectx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = "rgba(2,3,5,0.55)";
        ctx.fillRect(wx + ww * 0.48, wy, 2, wh);
        ectx.fillStyle = "rgba(0,0,0,0.6)";
        ectx.fillRect(wx + ww * 0.48, wy, 2, wh);
      } else {
        ctx.fillStyle = "#05070b";
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
    ctx.fillStyle = "#020203";
    ctx.fillRect(0, r * ch, w, 5);
    rctx.fillStyle = "#707070";
    rctx.fillRect(0, r * ch, w, 5);
  }
  const map = new THREE2.CanvasTexture(cv);
  map.colorSpace = THREE2.SRGBColorSpace;
  map.wrapS = THREE2.RepeatWrapping;
  map.wrapT = THREE2.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE2.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE2.SRGBColorSpace;
  emissiveMap.wrapS = THREE2.RepeatWrapping;
  emissiveMap.wrapT = THREE2.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE2.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE2.NoColorSpace;
  roughnessMap.wrapS = THREE2.RepeatWrapping;
  roughnessMap.wrapT = THREE2.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function drawComputerScreenFrame(ctx, w, h, timeSec) {
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#380910";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.fillStyle = "#7c0a14";
  ctx.fillRect(36, 36, w - 72, 62);
  ctx.fillStyle = "#f4f6fa";
  ctx.font = 'bold 28px "IBM Plex Mono", monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RAINDROPS IN THE NIGHT // UNIT 01", 54, 68);
  const pulseOn = Math.sin(timeSec * 3) > 0;
  ctx.fillStyle = pulseOn ? "#ff3848" : "#7a121c";
  ctx.beginPath();
  ctx.arc(w - 72, 67, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e5e8f0";
  ctx.font = 'bold 18px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("REC", w - 92, 68);
  ctx.fillStyle = "#090b10";
  ctx.fillRect(48, 122, w - 96, 390);
  ctx.strokeStyle = "#242934";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 122, w - 96, 390);
  ctx.strokeStyle = "rgba(180, 18, 30, 0.14)";
  ctx.lineWidth = 1;
  for (let gx = 48; gx < w - 48; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 122);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }
  for (let gy = 122; gy < 512; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(48, gy);
    ctx.lineTo(w - 48, gy);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#e4e8f2";
  ctx.font = 'bold 58px "IBM Plex Mono", monospace';
  ctx.fillText("RAINDROPS IN THE NIGHT", w * 0.5, 250);
  ctx.fillStyle = "#c81422";
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.fillText("SIGNAL LOCKED \xB7 99.0 BPM \xB7 TITLE FEED ACTIVE", w * 0.5, 312);
  ctx.strokeStyle = "#d41624";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 84; x <= w - 84; x += 6) {
    const u = (x - 84) / (w - 168);
    const env = Math.sin(u * Math.PI);
    const y = 422 + Math.sin(u * 26 + timeSec * 5.2) * 28 * env + Math.cos(u * 62 - timeSec * 8.4) * 11 * env;
    if (x === 84) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#0e1117";
  ctx.fillRect(48, 536, w - 96, 176);
  ctx.strokeStyle = "#380910";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 536, w - 96, 176);
  ctx.textAlign = "left";
  ctx.fillStyle = "#9aa4b6";
  ctx.font = '20px "IBM Plex Mono", monospace';
  ctx.fillText("> ROUTE: SOUTH CORRIDOR EXPRESSWAY -> INTRO SEQUENCE", 74, 578);
  ctx.fillStyle = "#d6dce8";
  ctx.fillText("> CONVOY: OBSIDIAN / SATIN CRIMSON / GUNMETAL FORMATION", 74, 622);
  ctx.fillStyle = "#c81624";
  ctx.fillText(`> FRAME CLOCK: ${timeSec.toFixed(2)}s  |  STATUS: READY`, 74, 666);
  ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
}
function createBrutalistConcreteFacade(maxAniso, seed) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = "#07080b";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#a8a8a8";
  rctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? "#0c0e13" : "#040507";
    ctx.fillRect(x, 0, 8, h);
  }
  for (let s = 0; s < 140; s++) {
    const sx = rand() * w;
    const sy = rand() * h;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(sx, sy, 3 + rand() * 8, 40 + rand() * 140);
  }
  const rows = 28;
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    const ry = r * (h / rows);
    ctx.fillStyle = "#111319";
    ctx.fillRect(0, ry, w, 7);
    rctx.fillStyle = "#4a4a4a";
    rctx.fillRect(0, ry, w, 7);
    for (let c = 0; c < cols; c++) {
      const wx = c * (w / cols) + 12;
      const wy = ry + 11;
      const ww = w / cols - 24;
      const wh = 12;
      const lit = rand() > 0.89;
      if (lit) {
        const col = rand() > 0.72 ? "#6e0b13" : "#4a5668";
        ctx.fillStyle = col;
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = col;
        ectx.fillRect(wx, wy, ww, wh);
      } else {
        ctx.fillStyle = "#030406";
        ctx.fillRect(wx, wy, ww, wh);
      }
      rctx.fillStyle = "#1c1c1c";
      rctx.fillRect(wx, wy, ww, wh);
    }
  }
  const map = new THREE2.CanvasTexture(cv);
  map.colorSpace = THREE2.SRGBColorSpace;
  map.wrapS = THREE2.RepeatWrapping;
  map.wrapT = THREE2.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE2.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE2.SRGBColorSpace;
  emissiveMap.wrapS = THREE2.RepeatWrapping;
  emissiveMap.wrapT = THREE2.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE2.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE2.NoColorSpace;
  roughnessMap.wrapS = THREE2.RepeatWrapping;
  roughnessMap.wrapT = THREE2.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function createIndustrialSteelFacade(maxAniso, seed) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#383838";
  rctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 12) {
    ctx.fillStyle = x / 12 % 2 === 0 ? "#090b0f" : "#020203";
    ctx.fillRect(x, 0, 5, h);
    rctx.fillStyle = x / 12 % 2 === 0 ? "#242424" : "#585858";
    rctx.fillRect(x, 0, 5, h);
  }
  for (let y = 0; y < h; y += 64) {
    ctx.fillStyle = "#12151c";
    ctx.fillRect(0, y, w, 4);
    for (let x = 8; x < w; x += 32) {
      if (rand() > 0.85) {
        const vent = rand() > 0.5 ? "#5c0810" : "#354050";
        ctx.fillStyle = vent;
        ctx.fillRect(x, y + 18, 22, 16);
        ectx.fillStyle = vent;
        ectx.fillRect(x, y + 18, 22, 16);
      }
    }
  }
  const map = new THREE2.CanvasTexture(cv);
  map.colorSpace = THREE2.SRGBColorSpace;
  map.wrapS = THREE2.RepeatWrapping;
  map.wrapT = THREE2.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE2.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE2.SRGBColorSpace;
  emissiveMap.wrapS = THREE2.RepeatWrapping;
  emissiveMap.wrapT = THREE2.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE2.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE2.NoColorSpace;
  roughnessMap.wrapS = THREE2.RepeatWrapping;
  roughnessMap.wrapT = THREE2.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function createLowriderSharedTextures(maxAniso) {
  const rainBeadNormal = createRainBeadNormalMap(maxAniso);
  const tireTreadBump = createTireTreadBump(maxAniso);
  const tireWhitewallAlbedo = createTireSidewallTexture(maxAniso, true);
  const tireBlackwallAlbedo = createTireSidewallTexture(maxAniso, false);
  const brakeDiscMap = createBrakeDiscTexture(maxAniso);
  const asphalt = createWetAsphaltBundle(maxAniso);
  const facadeGlass = createSkyscraperFacade(maxAniso, 9123, true);
  const facadeLoft = createSkyscraperFacade(maxAniso, 4719, false);
  const facadeRibbedConcrete = createBrutalistConcreteFacade(maxAniso, 6103);
  const facadeIndustrialSteel = createIndustrialSteelFacade(maxAniso, 7451);
  const [computerScreenCanvas, computerScreenCtx] = createOffscreenCanvas(1024, 768);
  drawComputerScreenFrame(computerScreenCtx, 1024, 768, 0);
  const computerScreen = new THREE2.CanvasTexture(computerScreenCanvas);
  computerScreen.colorSpace = THREE2.SRGBColorSpace;
  computerScreen.anisotropy = maxAniso;
  computerScreen.minFilter = THREE2.LinearMipmapLinearFilter;
  computerScreen.magFilter = THREE2.LinearFilter;
  computerScreen.needsUpdate = true;
  const allTex = [
    rainBeadNormal,
    tireTreadBump,
    tireWhitewallAlbedo,
    tireBlackwallAlbedo,
    brakeDiscMap,
    asphalt.map,
    asphalt.roughness,
    asphalt.normal,
    facadeGlass.map,
    facadeGlass.emissiveMap,
    facadeGlass.roughnessMap,
    facadeLoft.map,
    facadeLoft.emissiveMap,
    facadeLoft.roughnessMap,
    facadeRibbedConcrete.map,
    facadeRibbedConcrete.emissiveMap,
    facadeRibbedConcrete.roughnessMap,
    facadeIndustrialSteel.map,
    facadeIndustrialSteel.emissiveMap,
    facadeIndustrialSteel.roughnessMap,
    computerScreen
  ];
  return {
    rainBeadNormal,
    tireTreadBump,
    tireWhitewallAlbedo,
    tireBlackwallAlbedo,
    brakeDiscMap,
    wetAsphaltMap: asphalt.map,
    wetAsphaltRoughness: asphalt.roughness,
    wetAsphaltNormal: asphalt.normal,
    facadeGlass,
    facadeLoft,
    facadeRibbedConcrete,
    facadeIndustrialSteel,
    computerScreen,
    computerScreenCanvas,
    computerScreenCtx,
    dispose: () => {
      for (const t of allTex) t.dispose();
    }
  };
}
export {
  createHeroCar,
  createLowriderSharedTextures
};
