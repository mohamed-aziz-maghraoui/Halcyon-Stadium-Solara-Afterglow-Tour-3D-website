import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  OVERVIEW_CAMERA,
  PRICE_BAND_MAP,
  STADIUM_DIMS,
  getClayShotPresets,
  ovalPoint,
  seededRandom,
} from '../data/stadiumData';
import type {
  CameraTarget,
  HoveredSectionInfo,
  PriceBandId,
  RenderMode,
  StadiumSeat,
  StadiumSection,
} from '../types/stadium';
import {
  createCityFacadeTexture,
  createCityGroundTexture,
  createConcreteTexture,
  createFasciaLabelTexture,
  createFloorTexture,
  createStageScreenController,
} from './textures';

export interface StadiumSceneCallbacks {
  onHoverSection: (info: HoveredSectionInfo | null) => void;
  onSelectSection: (section: StadiumSection) => void;
  onSelectSeat: (section: StadiumSection, seat: StadiumSeat) => void;
  onWebGLContextLost?: () => void;
}

export interface StadiumSceneHandle {
  setMode: (mode: RenderMode) => void;
  setActiveFilterBand: (band: PriceBandId | null) => void;
  setSelectedSectionId: (sectionId: string | null) => void;
  setSelectedSeatIds: (seatIds: string[]) => void;
  setBookedSeatIds: (seatIds: string[]) => void;
  setCameraTarget: (target: CameraTarget, immediate?: boolean) => void;
  exportCurrentPng: (filename: string, width?: number, height?: number) => void;
  exportAllClayShots: (
    onProgress?: (current: number, total: number, label: string) => void,
  ) => Promise<void>;
  dispose: () => void;
}

// Reusable math scratch objects (zero allocations inside render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorTmp = new THREE.Color();
const _dummy = new THREE.Object3D();

/** Detect software WebGL (SwiftShader / llvmpipe / WARP) via renderer string */
function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Build an exact curved oval wedge riser geometry matching one section's angular bounds */
function buildSectionRiserGeometry(
  section: StadiumSection,
  segments = 14,
  thickness = 3.2,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const innerRx = section.innerRx - 0.6;
  const innerRz = section.innerRz - 0.6;
  const outerRx = section.outerRx + 0.6;
  const outerRz = section.outerRz + 0.6;
  const yInner = section.baseY - 0.35;
  const yOuter = section.topY - 0.15;

  // Build stepped top rows for architectural crispness
  const rows = Math.max(section.rows, 4);
  const stride = segments + 1;

  for (let r = 0; r <= rows; r++) {
    const rt = r / rows;
    const rx = innerRx + (outerRx - innerRx) * rt;
    const rz = innerRz + (outerRz - innerRz) * rt;
    const y = yInner + (yOuter - yInner) * rt;

    for (let s = 0; s <= segments; s++) {
      const st = s / segments;
      const angle = section.angleStart + (section.angleEnd - section.angleStart) * st;
      const pt = ovalPoint(rx, rz, angle);
      positions.push(pt.x, y, pt.z);
      uvs.push(st, rt);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Front/upward normal winding
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Front inner lip skirt dropping down so there is no floating edge
  const skirtBaseIdx = positions.length / 3;
  for (let s = 0; s <= segments; s++) {
    const st = s / segments;
    const angle = section.angleStart + (section.angleEnd - section.angleStart) * st;
    const pt = ovalPoint(innerRx, innerRz, angle);
    positions.push(pt.x, yInner, pt.z);
    uvs.push(st, 0);
    positions.push(pt.x, yInner - thickness, pt.z);
    uvs.push(st, 1);
  }
  for (let s = 0; s < segments; s++) {
    const i0 = skirtBaseIdx + s * 2;
    indices.push(i0, i0 + 1, i0 + 2);
    indices.push(i0 + 2, i0 + 1, i0 + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a continuous oval ring ribbon (used for roof halo, outer shell, fascia) */
function buildOvalRingGeometry(
  innerRx: number,
  innerRz: number,
  outerRx: number,
  outerRz: number,
  yInner: number,
  yOuter: number,
  segments = 96,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = t * Math.PI * 2;
    const pi = ovalPoint(innerRx, innerRz, a);
    const po = ovalPoint(outerRx, outerRz, a);

    positions.push(pi.x, yInner, pi.z);
    uvs.push(t * 8, 0);
    positions.push(po.x, yOuter, po.z);
    uvs.push(t * 8, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a vertical curved oval wall shell */
function buildOvalWallGeometry(
  rx: number,
  rz: number,
  yBottom: number,
  yTop: number,
  segments = 96,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = t * Math.PI * 2;
    const p = ovalPoint(rx, rz, a);
    positions.push(p.x, yBottom, p.z);
    uvs.push(t * 10, 0);
    positions.push(p.x, yTop, p.z);
    uvs.push(t * 10, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function mountStadiumScene(
  container: HTMLDivElement,
  sections: StadiumSection[],
  initialMode: RenderMode,
  callbacks: StadiumSceneCallbacks,
): StadiumSceneHandle {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);

  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    callbacks.onWebGLContextLost?.();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

  const scene = new THREE.Scene();
  const fogColorLive = new THREE.Color('#080a12');
  const fogColorClay = new THREE.Color('#111118');
  scene.background = fogColorLive.clone();
  scene.fog = new THREE.FogExp2(fogColorLive.getHex(), 0.0029);

  // Procedural Studio Environment Map for crisp metal & glass reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    OVERVIEW_CAMERA.fov ?? 46,
    (container.clientWidth || 1280) / (container.clientHeight || 720),
    0.5,
    950,
  );
  camera.position.set(...OVERVIEW_CAMERA.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 12;
  controls.maxDistance = 260;
  controls.target.set(...OVERVIEW_CAMERA.lookAt);
  controls.update();

  // State tracked inside scene controller
  let renderMode: RenderMode = initialMode;
  let hoveredSectionId: string | null = null;
  let selectedSectionId: string | null = null;
  let activeFilterBand: PriceBandId | null = null;
  let selectedSeatIds = new Set<string>();
  let bookedSeatIds = new Set<string>();
  let pointerDownPos = { x: 0, y: 0 };

  // Camera transition state (time-based ease-out works reliably at any frame rate)
  let camTransition: {
    startTime: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromLook: THREE.Vector3;
    toLook: THREE.Vector3;
    fromFov: number;
    toFov: number;
  } | null = null;

  controls.addEventListener('start', () => {
    camTransition = null;
  });

  // Procedural textures
  const mainScreen = createStageScreenController(false);
  const sideScreen = createStageScreenController(true);
  const concreteTex = createConcreteTexture(4, 2);
  const floorTex = createFloorTexture();
  const cityGroundTex = createCityGroundTexture();
  const cityFacadeTex = createCityFacadeTexture();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  concreteTex.anisotropy = maxAniso;
  floorTex.anisotropy = maxAniso;
  cityGroundTex.anisotropy = maxAniso;

  // Disposable registry
  const disposables: { dispose: () => void }[] = [
    mainScreen,
    sideScreen,
    concreteTex,
    floorTex,
    cityGroundTex,
    cityFacadeTex,
    envTex,
  ];

  function track<T extends { dispose: () => void }>(item: T): T {
    disposables.push(item);
    return item;
  }

  // --- LIGHTING RIG ---
  const hemiLight = new THREE.HemisphereLight(0x8fa8ff, 0x261d18, 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffdfba, 1.35);
  keyLight.position.set(70, 125, 85);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 320;
    const d = 105;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6da4ff, 0.55);
  rimLight.position.set(-85, 65, -95);
  scene.add(rimLight);

  // Stage glow bounce lights (warm rose + cool cyan concert wash)
  const stageWarmLight = new THREE.PointLight(0xff7aa8, 120, 110, 1.6);
  stageWarmLight.position.set(0, 14, STADIUM_DIMS.stageZ + 12);
  scene.add(stageWarmLight);

  const stageCoolLight = new THREE.PointLight(0x38bdf8, 85, 95, 1.6);
  stageCoolLight.position.set(-18, 16, STADIUM_DIMS.stageZ + 16);
  scene.add(stageCoolLight);

  const skyboxLight = new THREE.PointLight(0xffd296, 26, 24, 1.6);
  skyboxLight.position.set(0, 19.2, 62.5);
  scene.add(skyboxLight);

  // --- NIGHT CITY GROUND & BUILDINGS ---
  const cityGroup = new THREE.Group();
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cityGroundTex,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  const groundGeo = track(new THREE.PlaneGeometry(760, 760));
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.15;
  groundMesh.receiveShadow = true;
  cityGroup.add(groundMesh);

  // Surrounding city blocks with glowing warm windows
  const cityBuildCount = 130;
  const cityBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const cityBuildMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cityFacadeTex,
      emissive: 0x3a2614,
      emissiveMap: cityFacadeTex,
      emissiveIntensity: 0.72,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );
  const cityInst = new THREE.InstancedMesh(cityBoxGeo, cityBuildMat, cityBuildCount);
  let cityIdx = 0;
  for (let i = 0; i < cityBuildCount; i++) {
    const angle = (i / cityBuildCount) * Math.PI * 2 + seededRandom(i * 11) * 0.28;
    const dist = 136 + seededRandom(i * 19) * 145;
    const bx = Math.cos(angle) * dist * 1.12;
    const bz = Math.sin(angle) * dist * 1.18;
    const bw = 11 + seededRandom(i * 23) * 16;
    const bd = 11 + seededRandom(i * 29) * 16;
    const bh = 5 + Math.pow(seededRandom(i * 37), 1.9) * 20;

    _dummy.position.set(bx, bh * 0.5 - 0.15, bz);
    _dummy.rotation.set(0, seededRandom(i * 41) * Math.PI, 0);
    _dummy.scale.set(bw, bh, bd);
    _dummy.updateMatrix();
    cityInst.setMatrixAt(cityIdx++, _dummy.matrix);
  }
  cityInst.instanceMatrix.needsUpdate = true;
  cityInst.computeBoundingSphere();
  cityGroup.add(cityInst);
  scene.add(cityGroup);

  // --- STADIUM FLOOR & CONCERT PITCH ---
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  const floorGeo = track(new THREE.CircleGeometry(1, 72));
  floorGeo.scale(STADIUM_DIMS.floorRx + 2.5, STADIUM_DIMS.floorRz + 2.5, 1);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0.04;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // --- STADIUM BOWL SHELL, FASCIA & ROOF HALO ---
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concreteTex,
      roughness: 0.88,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  const outerWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222531,
      roughness: 0.72,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
  );

  // Outer vertical stadium skin
  const outerWallGeo = track(
    buildOvalWallGeometry(
      STADIUM_DIMS.upperOuterRx + 2.4,
      STADIUM_DIMS.upperOuterRz + 2.4,
      -0.2,
      STADIUM_DIMS.roofY - 1.2,
      84,
    ),
  );
  const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
  scene.add(outerWall);

  // Structural architectural ribs around exterior perimeter
  const ribCount = 40;
  const ribGeo = track(new THREE.BoxGeometry(1.1, STADIUM_DIMS.roofY + 0.4, 3.6));
  const ribMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x353949,
      roughness: 0.55,
      metalness: 0.45,
    }),
  );
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const p = ovalPoint(STADIUM_DIMS.upperOuterRx + 3.1, STADIUM_DIMS.upperOuterRz + 3.1, a);
    _dummy.position.set(p.x, STADIUM_DIMS.roofY * 0.5 - 0.1, p.z);
    _dummy.rotation.set(0, -a + Math.PI / 2, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    ribInst.setMatrixAt(i, _dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  scene.add(ribInst);

  // Mid-tier concourse fascia LED strip between lower & upper tiers
  const midFasciaGeo = track(
    buildOvalWallGeometry(
      STADIUM_DIMS.upperInnerRx - 0.5,
      STADIUM_DIMS.upperInnerRz - 0.5,
      STADIUM_DIMS.lowerTopY + 0.2,
      STADIUM_DIMS.upperBaseY - 0.2,
      72,
    ),
  );
  const midFasciaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151822,
      roughness: 0.65,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  const midFascia = new THREE.Mesh(midFasciaGeo, midFasciaMat);
  scene.add(midFascia);

  // Cantilevered Roof Ring Canopy
  const roofGeo = track(
    buildOvalRingGeometry(
      STADIUM_DIMS.roofInnerRx,
      STADIUM_DIMS.roofInnerRz,
      STADIUM_DIMS.roofOuterRx,
      STADIUM_DIMS.roofOuterRz,
      STADIUM_DIMS.roofY,
      STADIUM_DIMS.roofY - 2.6,
      88,
    ),
  );
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262934,
      roughness: 0.62,
      metalness: 0.42,
      side: THREE.DoubleSide,
    }),
  );
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  scene.add(roofMesh);

  // Iconic Luminous Roof Halo Ring (signature visual from the Halcyon Stadium PDF!)
  const haloPoints: THREE.Vector3[] = [];
  const haloSegs = 96;
  for (let i = 0; i <= haloSegs; i++) {
    const a = (i / haloSegs) * Math.PI * 2;
    const p = ovalPoint(STADIUM_DIMS.roofInnerRx + 0.4, STADIUM_DIMS.roofInnerRz + 0.4, a);
    haloPoints.push(new THREE.Vector3(p.x, STADIUM_DIMS.roofY - 0.15, p.z));
  }
  const haloCurve = new THREE.CatmullRomCurve3(haloPoints, true);
  const haloGeo = track(new THREE.TubeGeometry(haloCurve, 128, 0.34, 8, true));
  const haloMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xdce8ff,
    }),
  );
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  scene.add(haloMesh);

  // Outer subtle accent rim on top of outer stadium roof
  const outerHaloPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= haloSegs; i++) {
    const a = (i / haloSegs) * Math.PI * 2;
    const p = ovalPoint(STADIUM_DIMS.roofOuterRx - 0.6, STADIUM_DIMS.roofOuterRz - 0.6, a);
    outerHaloPoints.push(new THREE.Vector3(p.x, STADIUM_DIMS.roofY - 2.35, p.z));
  }
  const outerHaloCurve = new THREE.CatmullRomCurve3(outerHaloPoints, true);
  const outerHaloGeo = track(new THREE.TubeGeometry(outerHaloCurve, 128, 0.18, 6, true));
  const outerHaloMat = track(new THREE.MeshBasicMaterial({ color: 0x7b95c4 }));
  scene.add(new THREE.Mesh(outerHaloGeo, outerHaloMat));

  // Architectural radial roof truss ribs spanning from inner halo to outer shell
  const trussCount = 40;
  const trussGeo = track(new THREE.BoxGeometry(1, 0.42, 0.36));
  const trussMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4254,
      roughness: 0.42,
      metalness: 0.68,
    }),
  );
  const trussInst = new THREE.InstancedMesh(trussGeo, trussMat, trussCount);
  for (let i = 0; i < trussCount; i++) {
    const a = (i / trussCount) * Math.PI * 2;
    const pIn = ovalPoint(STADIUM_DIMS.roofInnerRx + 0.6, STADIUM_DIMS.roofInnerRz + 0.6, a);
    const pOut = ovalPoint(STADIUM_DIMS.roofOuterRx - 0.5, STADIUM_DIMS.roofOuterRz - 0.5, a);
    const dx = pOut.x - pIn.x;
    const dz = pOut.z - pIn.z;
    const len = Math.hypot(dx, dz);
    const dy = -2.35;
    _dummy.position.set((pIn.x + pOut.x) * 0.5, STADIUM_DIMS.roofY + 0.12 + dy * 0.5, (pIn.z + pOut.z) * 0.5);
    _dummy.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(dy, len));
    _dummy.scale.set(len, 1, 1);
    _dummy.updateMatrix();
    trussInst.setMatrixAt(i, _dummy.matrix);
  }
  trussInst.instanceMatrix.needsUpdate = true;
  trussInst.computeBoundingSphere();
  scene.add(trussInst);

  // --- SECTION RISERS (EXACT RAYCAST HOVER & CLICK TARGETS!) ---
  const riserGroup = new THREE.Group();
  const riserMeshes: THREE.Mesh[] = [];
  const riserMatBySection = new Map<string, THREE.MeshStandardMaterial>();
  const sectionById = new Map<string, StadiumSection>();

  for (const section of sections) {
    sectionById.set(section.id, section);
    const riserGeo = track(buildSectionRiserGeometry(section));
    const riserMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x262933,
        map: concreteTex,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.9,
        metalness: 0.06,
      }),
    );
    const mesh = new THREE.Mesh(riserGeo, riserMat);
    mesh.userData = { sectionId: section.id };
    mesh.receiveShadow = true;
    riserMeshes.push(mesh);
    riserMatBySection.set(section.id, riserMat);
    riserGroup.add(mesh);

    // Small numbered fascia marker on front edge of section, aligned tangent to oval curve
    // Skip 208 because the Glass VIP Skybox sits directly across its front fascia
    if (section.number !== '208') {
      const labelTex = track(createFasciaLabelTexture(section.number));
      const labelMat = track(
        new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          opacity: 0.92,
        }),
      );
      const labelGeo = track(new THREE.PlaneGeometry(3.8, 1.35));
      const inset = section.tier === 'upper' ? 1.25 : 1.08;
      const lp = ovalPoint(section.innerRx - inset, section.innerRz - inset, section.angleCenter);
      const labelY = section.tier === 'upper' ? section.baseY - 1.05 : section.baseY - 0.72;
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(lp.x, labelY, lp.z);
      // Outward ellipse normal is (cos/rx, sin/rz), so face strictly inward toward the arena bowl
      const nx = Math.cos(section.angleCenter) / section.innerRx;
      const nz = Math.sin(section.angleCenter) / section.innerRz;
      labelMesh.lookAt(lp.x - nx * 20, labelY, lp.z - nz * 20);
      riserGroup.add(labelMesh);
    }
  }
  scene.add(riserGroup);

  // --- INSTANCED SCULPTED ARENA SEATS (ALL EMPTY & OPEN) ---
  const allSeats: { seat: StadiumSeat; section: StadiumSection; index: number }[] = [];
  for (const section of sections) {
    for (const seat of section.seats) {
      allSeats.push({ seat, section, index: allSeats.length });
    }
  }

  // Build real 3-part contoured arena chair (pedestal base + cushion + reclined backrest)
  const seatBaseGeo = new THREE.BoxGeometry(0.46, 0.34, 0.44);
  seatBaseGeo.translate(0, 0.17, 0);
  const seatPanGeo = new THREE.BoxGeometry(0.92, 0.14, 0.62);
  seatPanGeo.translate(0, 0.39, 0.08);
  const seatBackGeo = new THREE.BoxGeometry(0.92, 0.68, 0.14);
  seatBackGeo.rotateX(-0.14);
  seatBackGeo.translate(0, 0.72, -0.24);

  const mergedSeat = mergeGeometries([seatBaseGeo, seatPanGeo, seatBackGeo], false);
  seatBaseGeo.dispose();
  seatPanGeo.dispose();
  seatBackGeo.dispose();
  const seatGeo = track(mergedSeat ?? new THREE.BoxGeometry(0.92, 0.78, 0.66));

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.18,
    }),
  );
  const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, allSeats.length);
  seatInst.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  for (let i = 0; i < allSeats.length; i++) {
    const { seat } = allSeats[i];
    _dummy.position.set(seat.x, seat.y, seat.z);
    _dummy.rotation.set(0, seat.facingAngle, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    seatInst.setMatrixAt(i, _dummy.matrix);
    seatInst.setColorAt(i, _colorTmp.setHex(0x3a4152));
  }
  seatInst.instanceMatrix.needsUpdate = true;
  if (seatInst.instanceColor) seatInst.instanceColor.needsUpdate = true;
  seatInst.computeBoundingSphere();
  scene.add(seatInst);

  // Subtle architectural floor aisle cross-lines on the empty arena floor
  const floorCrossGroup = new THREE.Group();
  const floorLineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x2c3244,
      transparent: true,
      opacity: 0.55,
    }),
  );
  const centerFloorLine = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.18, STADIUM_DIMS.floorRz * 1.45)),
    floorLineMat,
  );
  centerFloorLine.rotation.x = -Math.PI / 2;
  centerFloorLine.position.set(0, 0.08, 12);
  floorCrossGroup.add(centerFloorLine);

  const crossFloorLine = new THREE.Mesh(
    track(new THREE.PlaneGeometry(STADIUM_DIMS.floorRx * 1.75, 0.18)),
    floorLineMat,
  );
  crossFloorLine.rotation.x = -Math.PI / 2;
  crossFloorLine.position.set(0, 0.08, 12);
  floorCrossGroup.add(crossFloorLine);

  const floorRingGeo = track(new THREE.RingGeometry(STADIUM_DIMS.floorRx - 1.6, STADIUM_DIMS.floorRx - 1.35, 72));
  floorRingGeo.scale(1, (STADIUM_DIMS.floorRz - 1.6) / (STADIUM_DIMS.floorRx - 1.6), 1);
  const floorRing = new THREE.Mesh(floorRingGeo, floorLineMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.09;
  floorCrossGroup.add(floorRing);
  scene.add(floorCrossGroup);

  // --- HERO STAGE ASSEMBLY (COMPOSITE MULTI-PART GROUP) ---
  const stageGroup = new THREE.Group();
  stageGroup.position.set(0, 0, STADIUM_DIMS.stageZ);

  const stageSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2028,
      roughness: 0.45,
      metalness: 0.78,
    }),
  );
  const stageDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14151c,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );

  // Main elevated stage platform
  const deckGeo = track(
    new THREE.BoxGeometry(STADIUM_DIMS.stageWidth, STADIUM_DIMS.stageHeight, STADIUM_DIMS.stageDepth),
  );
  const deck = new THREE.Mesh(deckGeo, stageDeckMat);
  deck.position.y = STADIUM_DIMS.stageHeight * 0.5;
  deck.receiveShadow = true;
  stageGroup.add(deck);

  // Sleek illuminated stage apron edge strip
  const apronGeo = track(new THREE.BoxGeometry(STADIUM_DIMS.stageWidth + 0.25, 0.14, 0.2));
  const apronMat = track(new THREE.MeshBasicMaterial({ color: 0xf4cfa0 }));
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(0, STADIUM_DIMS.stageHeight - 0.08, STADIUM_DIMS.stageDepth * 0.5 + 0.08);
  stageGroup.add(apron);

  // Obsidian thrust catwalk framed by twin champagne-gold edge LED strips
  const catwalkGeo = track(new THREE.BoxGeometry(4.6, 2.2, 26));
  const catwalk = new THREE.Mesh(catwalkGeo, stageDeckMat);
  catwalk.position.set(0, 1.1, STADIUM_DIMS.stageDepth * 0.5 + 13);
  stageGroup.add(catwalk);

  const edgeStripGeo = track(new THREE.BoxGeometry(0.14, 0.09, 26));
  const edgeStripMat = track(new THREE.MeshBasicMaterial({ color: 0xf5d7a8 }));
  for (const sx of [-2.26, 2.26]) {
    const strip = new THREE.Mesh(edgeStripGeo, edgeStripMat);
    strip.position.set(sx, 2.22, STADIUM_DIMS.stageDepth * 0.5 + 13);
    stageGroup.add(strip);
  }

  const bStageGeo = track(new THREE.CylinderGeometry(4.4, 4.7, 2.2, 4));
  const bStage = new THREE.Mesh(bStageGeo, stageDeckMat);
  bStage.rotation.y = Math.PI / 4;
  bStage.position.set(0, 1.1, STADIUM_DIMS.stageDepth * 0.5 + 26.5);
  stageGroup.add(bStage);

  // Slender perimeter rim around diamond B-stage
  const bStageRimGeo = track(new THREE.RingGeometry(4.25, 4.46, 4));
  const bStageRim = new THREE.Mesh(
    bStageRimGeo,
    track(new THREE.MeshBasicMaterial({ color: 0xf4b6c2, side: THREE.DoubleSide })),
  );
  bStageRim.rotation.x = -Math.PI / 2;
  bStageRim.rotation.z = Math.PI / 4;
  bStageRim.position.set(0, 2.24, STADIUM_DIMS.stageDepth * 0.5 + 26.5);
  stageGroup.add(bStageRim);

  // Giant Steel Rigging Gantry (4 corner towers + roof truss)
  const towerGeo = track(new THREE.BoxGeometry(2.1, 22, 2.1));
  const towerPositions: [number, number][] = [
    [-16.8, -5.2],
    [16.8, -5.2],
    [-16.8, 5.2],
    [16.8, 5.2],
  ];
  for (const [tx, tz] of towerPositions) {
    const t = new THREE.Mesh(towerGeo, stageSteelMat);
    t.position.set(tx, 11 + STADIUM_DIMS.stageHeight - 1, tz);
    stageGroup.add(t);
  }
  const topCanopy = new THREE.Mesh(
    track(new THREE.BoxGeometry(36.8, 2.4, 13.8)),
    stageSteelMat,
  );
  topCanopy.position.set(0, 23.2, 0);
  stageGroup.add(topCanopy);

  // Giant Central LED Screen
  const mainScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: mainScreen.texture,
    }),
  );
  const mainScreenMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(29.5, 16.5)),
    mainScreenMat,
  );
  mainScreenMesh.position.set(0, 12.2, -3.5);
  stageGroup.add(mainScreenMesh);

  // Two angled Side IMAG LED Screens
  const sideScreenMat = track(
    new THREE.MeshBasicMaterial({
      map: sideScreen.texture,
    }),
  );
  const sideScreenGeo = track(new THREE.PlaneGeometry(9.6, 8.8));
  const leftScreen = new THREE.Mesh(sideScreenGeo, sideScreenMat);
  leftScreen.position.set(-22.2, 13.0, 2.4);
  leftScreen.rotation.y = 0.42;
  stageGroup.add(leftScreen);

  const rightScreen = new THREE.Mesh(sideScreenGeo, sideScreenMat);
  rightScreen.position.set(22.2, 13.0, 2.4);
  rightScreen.rotation.y = -0.42;
  stageGroup.add(rightScreen);

  // Line-Array Speaker Stacks
  const speakerGeo = track(new THREE.BoxGeometry(1.5, 7.6, 1.3));
  for (const sx of [-15.2, 15.2]) {
    const spk = new THREE.Mesh(speakerGeo, stageSteelMat);
    spk.position.set(sx, 14.5, 4.8);
    spk.rotation.x = 0.14;
    stageGroup.add(spk);
  }

  scene.add(stageGroup);

  // Front-of-House Mixing Tent on the standing floor (visible from aerial shot)
  const fohGroup = new THREE.Group();
  fohGroup.position.set(0, 0.05, 25);
  const fohBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(9.2, 1.8, 6.2)),
    track(new THREE.MeshStandardMaterial({ color: 0x1a1d26, roughness: 0.72, metalness: 0.3 })),
  );
  fohBase.position.y = 0.9;
  fohGroup.add(fohBase);
  const fohCanopy = new THREE.Mesh(
    track(new THREE.ConeGeometry(7.35, 2.2, 4)),
    track(new THREE.MeshStandardMaterial({ color: 0x262b38, roughness: 0.76, metalness: 0.16 })),
  );
  fohCanopy.rotation.y = Math.PI / 4;
  fohCanopy.position.y = 3.72;
  fohGroup.add(fohCanopy);
  for (const [px, pz] of [
    [-4.1, -2.6],
    [4.1, -2.6],
    [-4.1, 2.6],
    [4.1, 2.6],
  ]) {
    const post = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.11, 2.65, 6)),
      stageSteelMat,
    );
    post.position.set(px, 1.32, pz);
    fohGroup.add(post);
  }
  scene.add(fohGroup);

  // --- SWEEPING VOLUMETRIC SKY LIGHT BEAMS (Soft Fresnel Shader) ---
  const beamsGroup = new THREE.Group();
  const beamConfigs = [
    { x: -14.5, z: STADIUM_DIMS.stageZ - 2.5, color: 0x22d3ee, baseRotZ: 0.52, baseRotX: -0.24 },
    { x: -10.2, z: STADIUM_DIMS.stageZ - 2.0, color: 0x818cf8, baseRotZ: 0.34, baseRotX: -0.2 },
    { x: -5.8, z: STADIUM_DIMS.stageZ - 1.5, color: 0xf43f5e, baseRotZ: 0.17, baseRotX: -0.18 },
    { x: -1.8, z: STADIUM_DIMS.stageZ - 1.5, color: 0xf59e0b, baseRotZ: 0.05, baseRotX: -0.24 },
    { x: 1.8, z: STADIUM_DIMS.stageZ - 1.5, color: 0xf472b6, baseRotZ: -0.05, baseRotX: -0.22 },
    { x: 5.8, z: STADIUM_DIMS.stageZ - 1.5, color: 0x38bdf8, baseRotZ: -0.18, baseRotX: -0.18 },
    { x: 10.2, z: STADIUM_DIMS.stageZ - 2.0, color: 0xa78bfa, baseRotZ: -0.35, baseRotX: -0.21 },
    { x: 14.5, z: STADIUM_DIMS.stageZ - 2.5, color: 0xf43f5e, baseRotZ: -0.52, baseRotX: -0.24 },
  ];
  const beamGeo = track(new THREE.CylinderGeometry(8.5, 1.35, 108, 24, 1, true));
  beamGeo.translate(0, 54, 0);
  const beamObjects: {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    cfg: (typeof beamConfigs)[number];
    phase: number;
  }[] = [];

  for (let i = 0; i < beamConfigs.length; i++) {
    const cfg = beamConfigs[i];
    const mat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(cfg.color) },
          uOpacity: { value: 0.28 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPosition.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            float fresnel = abs(dot(normalize(vNormalView), normalize(vViewPos)));
            float edgeFade = pow(fresnel, 1.9);
            float bottomFade = smoothstep(0.0, 0.08, vUv.y);
            float topFade = 1.0 - smoothstep(0.18, 1.0, vUv.y);
            float alpha = uOpacity * edgeFade * bottomFade * topFade;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(beamGeo, mat);
    mesh.position.set(cfg.x, 22.8, cfg.z);
    mesh.rotation.set(cfg.baseRotX, 0, cfg.baseRotZ);
    beamsGroup.add(mesh);
    beamObjects.push({ mesh, mat, cfg, phase: i * 0.9 });
  }
  scene.add(beamsGroup);

  // --- GLASS VIP SKYBOX (UNDER UPPER TIER, FACING STAGE AT +Z) ---
  const skyboxGroup = new THREE.Group();
  skyboxGroup.position.set(0, 15.6, 62.6);

  const suiteShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x19181e,
      roughness: 0.72,
      metalness: 0.25,
    }),
  );
  const suiteBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a55b,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdceeff,
      roughness: 0.06,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.88,
      thickness: 0.4,
      transparent: true,
      opacity: isSoftwareGl ? 0.16 : 0.92,
      depthWrite: false,
      clearcoat: 1,
    }),
  );

  // Suite floor deck
  const suiteFloor = new THREE.Mesh(
    track(new THREE.BoxGeometry(15.5, 0.5, 9.0)),
    track(new THREE.MeshStandardMaterial({ color: 0x262120, roughness: 0.45, metalness: 0.18 })),
  );
  suiteFloor.position.y = 0;
  skyboxGroup.add(suiteFloor);

  // Ceiling soffit & warm recessed downlight strips
  const suiteCeiling = new THREE.Mesh(track(new THREE.BoxGeometry(15.8, 0.45, 9.2)), suiteShellMat);
  suiteCeiling.position.y = 4.6;
  skyboxGroup.add(suiteCeiling);

  const soffitLightStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(12.4, 0.06, 0.12)),
    track(new THREE.MeshBasicMaterial({ color: 0xd9b984 })),
  );
  soffitLightStrip.position.set(0, 4.35, -1.9);
  skyboxGroup.add(soffitLightStrip);

  // Side walls & back wall
  const sideWallGeo = track(new THREE.BoxGeometry(0.4, 4.6, 9.0));
  const leftWall = new THREE.Mesh(sideWallGeo, suiteShellMat);
  leftWall.position.set(-7.6, 2.3, 0);
  skyboxGroup.add(leftWall);
  const rightWall = new THREE.Mesh(sideWallGeo, suiteShellMat);
  rightWall.position.set(7.6, 2.3, 0);
  skyboxGroup.add(rightWall);
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(15.6, 4.6, 0.45)), suiteShellMat);
  backWall.position.set(0, 2.3, 4.3);
  skyboxGroup.add(backWall);

  // Low panoramic front glass balustrade + slim brass handrail (unobstructed stage sightline)
  const frontGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(14.8, 1.15)), glassMat);
  frontGlass.position.set(0, 0.85, -3.55);
  frontGlass.renderOrder = 10;
  skyboxGroup.add(frontGlass);

  const brassRail = new THREE.Mesh(track(new THREE.BoxGeometry(15.0, 0.09, 0.16)), suiteBrassMat);
  brassRail.position.set(0, 1.46, -3.55);
  skyboxGroup.add(brassRail);

  // Slim vertical glass mullions framing the left/right edges of the VIP view
  for (const mx of [-4.6, 4.6]) {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 4.6, 0.2)), suiteShellMat);
    mullion.position.set(mx, 2.3, -3.55);
    skyboxGroup.add(mullion);
  }

  // Lounge sofa & marble table inside suite positioned in foreground framing
  const sofaMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b282a, roughness: 0.82, metalness: 0.06 }),
  );
  const sofaSeat = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.65, 1.5)), sofaMat);
  sofaSeat.position.set(-2.9, 0.58, -1.65);
  skyboxGroup.add(sofaSeat);
  const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 1.0, 0.36)), sofaMat);
  sofaBack.position.set(-2.9, 1.05, -0.95);
  skyboxGroup.add(sofaBack);

  const tableTop = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.82, 0.82, 0.08, 24)),
    track(new THREE.MeshStandardMaterial({ color: 0xede6da, roughness: 0.2, metalness: 0.1 })),
  );
  tableTop.position.set(2.35, 1.48, -1.65);
  skyboxGroup.add(tableTop);
  const tableLeg = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.09, 0.22, 1.24, 16)),
    suiteBrassMat,
  );
  tableLeg.position.set(2.35, 0.86, -1.65);
  skyboxGroup.add(tableLeg);

  // Two refined multi-part champagne flutes on the foreground marble table
  const fluteGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1,
    }),
  );
  const champagneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeed18e,
      emissive: 0x704e18,
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  for (const gx of [2.14, 2.56]) {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.06, 0.014, 14)), fluteGlassMat);
    base.position.set(gx, 1.528, -1.65);
    skyboxGroup.add(base);
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8)), fluteGlassMat);
    stem.position.set(gx, 1.615, -1.65);
    skyboxGroup.add(stem);
    const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.028, 0.21, 14)), fluteGlassMat);
    bowl.position.set(gx, 1.8, -1.65);
    skyboxGroup.add(bowl);
    const liquid = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.024, 0.12, 12)), champagneMat);
    liquid.position.set(gx, 1.76, -1.65);
    skyboxGroup.add(liquid);
  }

  scene.add(skyboxGroup);

  // --- RECOLOR SEATS & RISERS FOR HOVER / FILTER / SELECTION / MODE ---
  function updateVisualHighlights() {
    const isClay = renderMode === 'clay';

    // Update sky, fog, lighting & atmosphere
    const targetBg = isClay ? fogColorClay : fogColorLive;
    (scene.background as THREE.Color).copy(targetBg);
    (scene.fog as THREE.FogExp2).color.copy(targetBg);
    (scene.fog as THREE.FogExp2).density = isClay ? 0.0022 : 0.0029;

    cityGroup.visible = !isClay;
    floorCrossGroup.visible = !isClay;
    haloMat.color.setHex(isClay ? 0xc2c5d4 : 0xdce8ff);
    outerHaloMat.color.setHex(isClay ? 0x5c6072 : 0x7b95c4);
    roofMat.color.setHex(isClay ? 0x2d2c36 : 0x222633);
    outerWallMat.color.setHex(isClay ? 0x22222c : 0x1c202c);
    hemiLight.intensity = isClay ? 0.95 : 0.78;
    keyLight.intensity = isClay ? 1.05 : 1.4;
    stageWarmLight.intensity = isClay ? 50 : 115;
    stageCoolLight.intensity = isClay ? 34 : 80;

    for (const b of beamObjects) {
      b.mat.uniforms.uOpacity.value = isClay ? 0.12 : 0.26;
    }

    // Update section riser highlight glow
    for (const section of sections) {
      const mat = riserMatBySection.get(section.id);
      if (!mat) continue;
      const band = PRICE_BAND_MAP[section.priceBand];
      const isHovered = hoveredSectionId === section.id;
      const isSelected = selectedSectionId === section.id;
      const matchesFilter = activeFilterBand === section.priceBand;

      if (isHovered || isSelected) {
        mat.color.set(isClay ? 0x353340 : 0x2a2e3b);
        mat.emissive.set(isClay ? band.clayColor : band.color);
        mat.emissiveIntensity = isHovered ? 0.28 : 0.16;
      } else if (matchesFilter) {
        mat.color.set(0x2b2f3d);
        mat.emissive.set(band.color);
        mat.emissiveIntensity = 0.2;
      } else {
        mat.color.set(isClay ? 0x272630 : 0x1f232e);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    // Update every empty sculpted seat cleanly (calm architectural slate idle, bright jewel on hover/filter)
    for (let i = 0; i < allSeats.length; i++) {
      const { seat, section } = allSeats[i];
      const band = PRICE_BAND_MAP[section.priceBand];
      const isHovered = hoveredSectionId === section.id;
      const isSectionSelected = selectedSectionId === section.id;
      const isSeatSelected = selectedSeatIds.has(seat.id);
      const isSeatBooked = bookedSeatIds.has(seat.id);
      const matchesFilter = activeFilterBand === section.priceBand;

      if (isSeatBooked) {
        _colorTmp.setHex(0x211e22);
      } else if (isSeatSelected) {
        _colorTmp.setHex(0xfbe8b5);
      } else if (isHovered || isSectionSelected || matchesFilter) {
        _colorTmp.set(isClay ? band.clayColor : band.color);
      } else {
        _colorTmp.set(isClay ? 0x454354 : 0x3d4354);
        if (!isClay) {
          _colorTmp.lerp(new THREE.Color(band.color), 0.16);
        }
      }

      seatInst.setColorAt(i, _colorTmp);
    }
    if (seatInst.instanceColor) seatInst.instanceColor.needsUpdate = true;
  }

  // Apply initial visual mode
  updateVisualHighlights();

  // --- RAYCASTING FOR EXACT SECTION & SEAT PICKING ---
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let lastRaycastTime = 0;

  function setPointerFromEvent(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function handlePointerMove(e: PointerEvent) {
    const now = performance.now();
    if (now - lastRaycastTime < 45) return;
    lastRaycastTime = now;

    setPointerFromEvent(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(riserMeshes, false);

    if (hits.length > 0) {
      const secId = hits[0].object.userData.sectionId as string;
      const section = sectionById.get(secId);
      if (section) {
        renderer.domElement.style.cursor = 'pointer';
        if (hoveredSectionId !== section.id) {
          hoveredSectionId = section.id;
          updateVisualHighlights();
        }
        callbacks.onHoverSection({
          section,
          clientX: e.clientX,
          clientY: e.clientY,
        });
        return;
      }
    }

    if (hoveredSectionId !== null) {
      hoveredSectionId = null;
      updateVisualHighlights();
    }
    renderer.domElement.style.cursor = 'grab';
    callbacks.onHoverSection(null);
  }

  function handlePointerDown(e: PointerEvent) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  function handlePointerUp(e: PointerEvent) {
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist > 6) return; // Ignore orbit drags

    setPointerFromEvent(e);
    raycaster.setFromCamera(pointerNdc, camera);

    // If zoomed into a section, allow clicking an exact 3D seat!
    if (selectedSectionId) {
      const seatHits = raycaster.intersectObject(seatInst, false);
      if (seatHits.length > 0 && seatHits[0].instanceId !== undefined) {
        const entry = allSeats[seatHits[0].instanceId];
        if (
          entry &&
          entry.section.id === selectedSectionId &&
          entry.seat.isFree &&
          !bookedSeatIds.has(entry.seat.id)
        ) {
          callbacks.onSelectSeat(entry.section, entry.seat);
          return;
        }
      }
    }

    const riserHits = raycaster.intersectObjects(riserMeshes, false);
    if (riserHits.length > 0) {
      const secId = riserHits[0].object.userData.sectionId as string;
      const section = sectionById.get(secId);
      if (section) {
        callbacks.onSelectSection(section);
      }
    }
  }

  function handlePointerLeave() {
    if (hoveredSectionId !== null) {
      hoveredSectionId = null;
      updateVisualHighlights();
    }
    callbacks.onHoverSection(null);
  }

  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('pointerdown', handlePointerDown);
  renderer.domElement.addEventListener('pointerup', handlePointerUp);
  renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

  // --- RESIZE HANDLING ---
  function handleResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', handleResize);

  // --- RENDER LOOP (SOFTWARE-WEBGL PACED WITH afterDraw) ---
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  let screenDrawTimer = 0;
  const clockStart = performance.now();

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  function tick() {
    if (disposed) return;

    const now = performance.now();
    const dt = Math.min(0.08, (now - lastTime) * 0.001);
    lastTime = now;
    const elapsed = (now - clockStart) * 0.001;

    // Time-based cubic ease-out camera transition (arrives crisply at any FPS)
    if (camTransition) {
      const elapsedMs = now - camTransition.startTime;
      const rawT = Math.min(1, elapsedMs / camTransition.duration);
      const eased = 1 - Math.pow(1 - rawT, 3);
      camera.position.lerpVectors(camTransition.fromPos, camTransition.toPos, eased);
      controls.target.lerpVectors(camTransition.fromLook, camTransition.toLook, eased);
      camera.fov = THREE.MathUtils.lerp(camTransition.fromFov, camTransition.toFov, eased);
      camera.updateProjectionMatrix();
      if (rawT >= 1) {
        camTransition = null;
      }
    }

    // Subtle sweeping light beams
    for (const b of beamObjects) {
      b.mesh.rotation.z = b.cfg.baseRotZ + Math.sin(elapsed * 0.45 + b.phase) * 0.14;
      b.mesh.rotation.x = b.cfg.baseRotX + Math.cos(elapsed * 0.38 + b.phase) * 0.08;
    }

    // Update animated LED stage screens periodically (keeps software WebGL super snappy!)
    screenDrawTimer += dt;
    if (screenDrawTimer >= (isSoftwareGl ? 0.35 : 0.06)) {
      screenDrawTimer = 0;
      const isClay = renderMode === 'clay';
      mainScreen.draw(elapsed, isClay);
      sideScreen.draw(elapsed, isClay);
    }

    controls.update();
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  // Initial pre-warm & launch
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  tick();

  // --- EXPORT HIGH-RES PNG (2560x1440 matching Step 03 of the Halcyon Stadium guide) ---
  function exportCurrentPng(filename: string, width = 2560, height = 1440) {
    const prevW = container.clientWidth || 1280;
    const prevH = container.clientHeight || 720;
    const prevPR = renderer.getPixelRatio();
    const prevAspect = camera.aspect;

    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    // Restore viewport size
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevW, prevH, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  async function exportAllClayShots(
    onProgress?: (current: number, total: number, label: string) => void,
  ) {
    const presets = getClayShotPresets(sections);
    const savedPos = camera.position.clone();
    const savedTarget = controls.target.clone();
    const savedFov = camera.fov;
    const savedMode = renderMode;

    if (savedMode !== 'clay') {
      renderMode = 'clay';
      updateVisualHighlights();
    }
    const nowElapsed = (performance.now() - clockStart) * 0.001;
    mainScreen.draw(nowElapsed, true);
    sideScreen.draw(nowElapsed, true);

    for (let i = 0; i < presets.length; i++) {
      const p = presets[i];
      onProgress?.(i + 1, presets.length, p.label);
      camera.position.set(...p.camera.position);
      controls.target.set(...p.camera.lookAt);
      camera.fov = p.camera.fov ?? 52;
      camera.updateProjectionMatrix();
      controls.update();
      exportCurrentPng(p.filename, 2560, 1440);
      await new Promise((res) => setTimeout(res, 180));
    }

    camera.position.copy(savedPos);
    controls.target.copy(savedTarget);
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
    controls.update();
    if (savedMode !== renderMode) {
      renderMode = savedMode;
      mainScreen.draw(nowElapsed, savedMode === 'clay');
      sideScreen.draw(nowElapsed, savedMode === 'clay');
      updateVisualHighlights();
    }
  }

  return {
    setMode(mode: RenderMode) {
      if (renderMode === mode) return;
      renderMode = mode;
      mainScreen.draw((performance.now() - clockStart) * 0.001, mode === 'clay');
      sideScreen.draw((performance.now() - clockStart) * 0.001, mode === 'clay');
      updateVisualHighlights();
    },
    setActiveFilterBand(band: PriceBandId | null) {
      activeFilterBand = band;
      updateVisualHighlights();
    },
    setSelectedSectionId(sectionId: string | null) {
      selectedSectionId = sectionId;
      updateVisualHighlights();
    },
    setSelectedSeatIds(seatIds: string[]) {
      selectedSeatIds = new Set(seatIds);
      updateVisualHighlights();
    },
    setBookedSeatIds(seatIds: string[]) {
      bookedSeatIds = new Set(seatIds);
      updateVisualHighlights();
    },
    setCameraTarget(target: CameraTarget, immediate = false) {
      _vec3A.set(...target.position);
      _vec3B.set(...target.lookAt);
      const nextFov = target.fov ?? camera.fov;
      if (immediate) {
        camTransition = null;
        camera.position.copy(_vec3A);
        controls.target.copy(_vec3B);
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
        controls.update();
      } else {
        camTransition = {
          startTime: performance.now(),
          duration: 850,
          fromPos: camera.position.clone(),
          toPos: _vec3A.clone(),
          fromLook: controls.target.clone(),
          toLook: _vec3B.clone(),
          fromFov: camera.fov,
          toFov: nextFov,
        };
      }
    },
    exportCurrentPng,
    exportAllClayShots,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
    },
  };
}
