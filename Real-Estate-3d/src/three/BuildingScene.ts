import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ApartmentUnit,
  FloorData,
  LightingPreset,
  TOWER_CONFIG,
  TowerId,
  buildFloorData,
  getFloorElevationM,
} from '../data/residences';
import { createProceduralTextures, ProceduralTextureSet } from './proceduralTextures';

export type SceneViewMode = 'exterior' | 'floor';

export interface BuildingSceneCallbacks {
  onReady?: () => void;
  onFloorHover?: (info: { towerId: TowerId; level: number } | null) => void;
  onFloorSelect?: (towerId: TowerId, level: number) => void;
  onApartmentHover?: (apt: ApartmentUnit | null) => void;
  onApartmentSelect?: (apt: ApartmentUnit) => void;
  onContextLost?: (lost: boolean) => void;
}

interface FloorMeshBundle {
  towerId: TowerId;
  level: number;
  group: THREE.Group;
  highlightBand: THREE.Mesh;
  highlightMat: THREE.MeshStandardMaterial;
  glassMesh: THREE.Mesh;
  glassMat: THREE.MeshPhysicalMaterial;
  collider: THREE.Mesh;
}

interface LightingTarget {
  bg: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  windowGlow: number;
  poolGlow: number;
  exposure: number;
}

// Module-scope reusable math objects (zero GC in render loop)
const _camTargetGoal = new THREE.Vector3();
const _camPosGoal = new THREE.Vector3();
const _vec3 = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

const TOWER_ORIGINS: Record<TowerId, THREE.Vector3> = {
  north: new THREE.Vector3(-12.5, 0, -4.5),
  south: new THREE.Vector3(13.0, 0, 4.5),
};

const FLOOR_HEIGHT = 1.12; // Scaled architectural units (1 unit ~ 3.2m)
const PODIUM_TOP_Y = 2.4;

function levelToSceneY(level: number): number {
  return PODIUM_TOP_Y + (level - 2) * FLOOR_HEIGHT;
}

const LIGHTING_PRESETS: Record<LightingPreset, LightingTarget> = {
  day: {
    bg: new THREE.Color('#C4D6E4'),
    fog: new THREE.Color('#C4D6E4'),
    sunColor: new THREE.Color('#FFF5E4'),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(48, 62, 36),
    hemiSky: new THREE.Color('#9EC5E8'),
    hemiGround: new THREE.Color('#8A7F70'),
    hemiIntensity: 0.95,
    rimColor: new THREE.Color('#D4E8FF'),
    rimIntensity: 0.55,
    windowGlow: 0.08,
    poolGlow: 0.15,
    exposure: 1.04,
  },
  sunset: {
    bg: new THREE.Color('#C9896B'),
    fog: new THREE.Color('#C9896B'),
    sunColor: new THREE.Color('#FF9B54'),
    sunIntensity: 2.45,
    sunPos: new THREE.Vector3(-56, 17, 32),
    hemiSky: new THREE.Color('#8B6B88'),
    hemiGround: new THREE.Color('#574035'),
    hemiIntensity: 0.85,
    rimColor: new THREE.Color('#FFBF86'),
    rimIntensity: 0.75,
    windowGlow: 0.95,
    poolGlow: 0.65,
    exposure: 1.08,
  },
  night: {
    bg: new THREE.Color('#0B1018'),
    fog: new THREE.Color('#0B1018'),
    sunColor: new THREE.Color('#8FB0DF'),
    sunIntensity: 0.95,
    sunPos: new THREE.Vector3(34, 48, -32),
    hemiSky: new THREE.Color('#223352'),
    hemiGround: new THREE.Color('#14171D'),
    hemiIntensity: 0.7,
    rimColor: new THREE.Color('#5A7AA8'),
    rimIntensity: 0.6,
    windowGlow: 1.75,
    poolGlow: 1.25,
    exposure: 1.14,
  },
};

export class BuildingScene {
  private container: HTMLElement;
  private callbacks: BuildingSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private pmremEnvTexture: THREE.Texture;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private podiumLights: THREE.PointLight[] = [];

  private floorBundles: FloorMeshBundle[] = [];
  private floorColliders: THREE.Object3D[] = [];
  private towerCrowns: Record<TowerId, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
  };

  private cutoutGroup: THREE.Group;
  private apartmentColliders: THREE.Mesh[] = [];
  private apartmentMeshes = new Map<string, { fill: THREE.Mesh; mat: THREE.MeshStandardMaterial; unit: ApartmentUnit }>();

  private raycaster = new THREE.Raycaster();
  private lastRaycastMs = 0;

  private hoveredFloor: { towerId: TowerId; level: number } | null = null;
  private selectedFloor: { towerId: TowerId; level: number } = { towerId: 'north', level: 10 };
  private hoveredApartmentId: string | null = null;
  private selectedApartmentId: string | null = null;
  private viewMode: SceneViewMode = 'exterior';
  private isTopDown = false;

  private currentLighting: LightingPreset = 'sunset';
  private targetLightingState: LightingTarget = LIGHTING_PRESETS.sunset;
  private lightingLerpProgress = 1;

  private cameraTransitionActive = false;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  // Shared materials updated by lighting preset
  private waterMat!: THREE.MeshPhysicalMaterial;
  private poolGlowMat!: THREE.MeshStandardMaterial;
  private skyMat!: THREE.ShaderMaterial;

  // Tracked disposables
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(container: HTMLElement, callbacks: BuildingSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS.sunset.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = LIGHTING_PRESETS.sunset.bg.clone();
    this.scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.sunset.fog.getHex(), 0.0052);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnvTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnvTexture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 600);
    this.camera.position.set(36, 26, 48);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 95;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minPolarAngle = 0.06;
    this.controls.target.set(0, 12.5, 0);
    this.controls.update();

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 3-point lighting rig + coastal hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(
      LIGHTING_PRESETS.sunset.hemiSky,
      LIGHTING_PRESETS.sunset.hemiGround,
      LIGHTING_PRESETS.sunset.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      LIGHTING_PRESETS.sunset.sunColor,
      LIGHTING_PRESETS.sunset.sunIntensity
    );
    this.sunLight.position.copy(LIGHTING_PRESETS.sunset.sunPos);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(
      LIGHTING_PRESETS.sunset.rimColor,
      LIGHTING_PRESETS.sunset.rimIntensity
    );
    this.rimLight.position.set(30, 32, -45);
    this.scene.add(this.rimLight);

    this.cutoutGroup = new THREE.Group();
    this.cutoutGroup.visible = false;
    this.scene.add(this.cutoutGroup);

    this.buildSkyDome();
    this.buildCoastalSite();
    this.buildTower('north');
    this.buildTower('south');
    this.updateFloorVisualStates();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.requestRender();
    this.callbacks.onReady?.();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildSkyDome(): void {
    const skyGeo = this.trackGeo(new THREE.SphereGeometry(280, 32, 20));
    this.skyMat = this.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color('#2B364B') },
          bottomColor: { value: LIGHTING_PRESETS.sunset.bg.clone() },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            float factor = pow(clamp(h, 0.0, 1.0), 0.55);
            gl_FragColor = vec4(mix(bottomColor, topColor, factor), 1.0);
          }
        `,
      })
    );
    const sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(sky);
  }

  private buildCoastalSite(): void {
    // Expansive Harbour Ocean Plane extending seamlessly into horizon fog
    const oceanGeo = this.trackGeo(new THREE.CircleGeometry(280, 64));
    oceanGeo.rotateX(-Math.PI / 2);
    this.waterMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#193346'),
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        normalMap: this.textures.waterNormalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
      })
    );
    const ocean = new THREE.Mesh(oceanGeo, this.waterMat);
    ocean.position.y = -0.35;
    ocean.receiveShadow = true;
    this.scene.add(ocean);

    // Coastal Granite Waterfront Peninsula / Promenade Plinth
    const peninsulaShape = new THREE.Shape();
    peninsulaShape.moveTo(-36, -24);
    peninsulaShape.lineTo(36, -24);
    peninsulaShape.quadraticCurveTo(40, 0, 34, 24);
    peninsulaShape.lineTo(-34, 24);
    peninsulaShape.quadraticCurveTo(-40, 0, -36, -24);

    const peninsulaGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(peninsulaShape, {
        depth: 0.85,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.18,
        bevelSegments: 2,
      })
    );
    peninsulaGeo.rotateX(Math.PI / 2);
    const promenadeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.podiumStoneMap,
        roughness: 0.72,
        metalness: 0.05,
        color: '#D5CEC2',
      })
    );
    const peninsula = new THREE.Mesh(peninsulaGeo, promenadeMat);
    peninsula.position.y = 0.25;
    peninsula.receiveShadow = true;
    peninsula.castShadow = true;
    this.scene.add(peninsula);

    // Sculptural Jetty Pier extending into harbour
    const jettyGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.35, 18));
    const timberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6D543E',
        roughness: 0.68,
        metalness: 0.04,
      })
    );
    const jetty = new THREE.Mesh(jettyGeo, timberMat);
    jetty.position.set(0, 0.05, 31);
    jetty.receiveShadow = true;
    jetty.castShadow = true;
    this.scene.add(jetty);

    // Landscaped Lawn Terraces
    const lawnMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3D5742',
        roughness: 0.9,
        metalness: 0.0,
      })
    );
    const lawnGeo = this.trackGeo(new THREE.BoxGeometry(22, 0.22, 11));
    const lawnWest = new THREE.Mesh(lawnGeo, lawnMat);
    lawnWest.position.set(-20, 0.36, 12);
    lawnWest.receiveShadow = true;
    this.scene.add(lawnWest);

    const lawnEast = new THREE.Mesh(lawnGeo, lawnMat);
    lawnEast.position.set(19, 0.36, -12);
    lawnEast.receiveShadow = true;
    this.scene.add(lawnEast);

    // Shared Podium Pavilion (Travertine + Bronze Colonnade + Glass Atrium)
    const podiumMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.travertineMap,
        roughnessMap: this.textures.travertineRoughnessMap,
        roughness: 0.65,
        metalness: 0.05,
        color: '#EAE3D3',
      })
    );
    const bronzeMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#B58D60',
        metalness: 0.88,
        roughness: 0.24,
        anisotropy: 0.7,
      })
    );
    const atriumGlassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#9CB8C9',
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.55 : 0.72,
        clearcoat: 1.0,
      })
    );

    // Podium Base Deck
    const podiumDeck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(48, 0.9, 28)),
      podiumMat
    );
    podiumDeck.position.set(0, 0.7, 0);
    podiumDeck.castShadow = true;
    podiumDeck.receiveShadow = true;
    this.scene.add(podiumDeck);

    // Central Connecting Gallery Atrium
    const atrium = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(20, 1.35, 12)),
      atriumGlassMat
    );
    atrium.position.set(0, 1.65, 0);
    this.scene.add(atrium);

    // Podium Roof Canopy Slab
    const podiumCanopy = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(46, 0.36, 26)),
      podiumMat
    );
    podiumCanopy.position.set(0, PODIUM_TOP_Y - 0.12, 0);
    podiumCanopy.castShadow = true;
    podiumCanopy.receiveShadow = true;
    this.scene.add(podiumCanopy);

    // Podium Colonnade Fins along front & back
    const colGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 1.4, 0.55));
    for (let x = -21; x <= 21; x += 3) {
      const colFront = new THREE.Mesh(colGeo, bronzeMat);
      colFront.position.set(x, 1.65, 12.6);
      colFront.castShadow = true;
      this.scene.add(colFront);

      const colBack = new THREE.Mesh(colGeo, bronzeMat);
      colBack.position.set(x, 1.65, -12.6);
      colBack.castShadow = true;
      this.scene.add(colBack);
    }

    // Infinity Reflection Pool on Podium Terrace
    this.poolGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#204A5E',
        emissive: new THREE.Color('#3C8DA8'),
        emissiveIntensity: LIGHTING_PRESETS.sunset.poolGlow,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    const pool = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(11.5, 0.12, 5.2)),
      this.poolGlowMat
    );
    pool.position.set(0.5, PODIUM_TOP_Y + 0.08, 7.2);
    this.scene.add(pool);

    // Contact Shadow Plane under Podium
    const contactMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.42,
      })
    );
    const contactPlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(66, 44)),
      contactMat
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.set(0, 0.28, 0);
    this.scene.add(contactPlane);

    // Warm Podium Accent Lights (non-shadow-casting for performance)
    const pLightOffsets: [number, number, number][] = [
      [-12.5, 2.0, 9.5],
      [13.0, 2.0, 12.5],
      [0.5, 3.0, 7.2],
    ];
    for (const [lx, ly, lz] of pLightOffsets) {
      const pt = new THREE.PointLight('#FFBE78', 3.5, 18, 2);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
      this.podiumLights.push(pt);
    }

    // Instanced Coastal Cypress & Olive Grove
    this.buildCoastalTrees();
  }

  private buildCoastalTrees(): void {
    const positions: [number, number, number][] = [
      [-28, 0.42, 14],
      [-25, 0.42, 16],
      [-22, 0.42, 15],
      [-17, 0.42, 16],
      [-13, 0.42, 16.5],
      [-28, 0.42, 8],
      [-29, 0.42, -6],
      [-27, 0.42, -13],
      [-22, 0.42, -16],
      [-15, 0.42, -17],
      [14, 0.42, -16],
      [20, 0.42, -15],
      [25, 0.42, -14],
      [28, 0.42, -9],
      [29, 0.42, -2],
      [28, 0.42, 11],
      [25, 0.42, 15],
      [19, 0.42, 17],
      [-7, 0.42, 16],
      [7, 0.42, 16],
      [-5, 0.42, -16],
      [5, 0.42, -16],
      [-2, PODIUM_TOP_Y + 0.08, -7],
      [4, PODIUM_TOP_Y + 0.08, -8],
    ];

    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 1.5, 7));
    trunkGeo.translate(0, 0.75, 0);
    const trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#5A4535', roughness: 0.9 })
    );

    const canopyGeo = this.trackGeo(new THREE.ConeGeometry(0.95, 3.6, 8));
    canopyGeo.translate(0, 2.7, 0);
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#39553E', roughness: 0.85 })
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, positions.length);
    trunks.castShadow = !this.isSoftwareGl;
    canopies.castShadow = !this.isSoftwareGl;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    positions.forEach(([x, y, z], i) => {
      const s = 0.85 + ((i * 37) % 30) / 100; // ±15% scale variation
      dummy.position.set(x, y, z);
      dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
      dummy.scale.set(s, s * (0.95 + (i % 3) * 0.08), s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.35 + ((i % 5) - 2) * 0.015, 0.26, 0.24 + (i % 4) * 0.025);
      canopies.setColorAt(i, tint);
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();

    this.scene.add(trunks);
    this.scene.add(canopies);
  }

  private buildTower(towerId: TowerId): void {
    const cfg = TOWER_CONFIG[towerId];
    const origin = TOWER_ORIGINS[towerId];

    const towerGroup = new THREE.Group();
    towerGroup.position.copy(origin);
    this.scene.add(towerGroup);

    const slabMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.travertineMap,
        roughnessMap: this.textures.travertineRoughnessMap,
        roughness: 0.58,
        metalness: 0.06,
        color: '#EAE2D0',
      })
    );

    const bronzeMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#BE9465',
        metalness: 0.9,
        roughness: 0.22,
        anisotropy: 0.75,
      })
    );

    const balustradeMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#B8D0DC',
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );

    // Base dimensions per tower for distinct architectural silhouettes
    const baseW = towerId === 'north' ? 14.8 : 13.6;
    const baseD = towerId === 'north' ? 10.6 : 9.8;

    // Shared geometries per tower level
    const coreGeo = this.trackGeo(new THREE.BoxGeometry(5.2, FLOOR_HEIGHT, 4.2));
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.7, metalness: 0.2 })
    );

    const slabGeo = this.trackGeo(new THREE.BoxGeometry(baseW + 1.8, 0.22, baseD + 1.8));
    const glassGeo = this.trackGeo(new THREE.BoxGeometry(baseW, FLOOR_HEIGHT - 0.22, baseD));
    const bandGeo = this.trackGeo(new THREE.BoxGeometry(baseW + 1.9, 0.24, baseD + 1.9));
    const colliderGeo = this.trackGeo(new THREE.BoxGeometry(baseW + 2.2, FLOOR_HEIGHT, baseD + 2.2));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(baseW + 1.78, 0.36, baseD + 1.78));
    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.16, FLOOR_HEIGHT - 0.16, 0.42));

    for (let level = cfg.minLevel; level <= cfg.maxLevel; level++) {
      const y = levelToSceneY(level);
      const isSetback = level >= cfg.maxLevel - 2;
      const scaleXZ = isSetback ? 0.86 : 1.0;

      const floorGroup = new THREE.Group();
      floorGroup.position.set(0, y, 0);
      floorGroup.scale.set(scaleXZ, 1, scaleXZ);

      // Core shaft segment
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = FLOOR_HEIGHT * 0.5;
      floorGroup.add(core);

      // Architectural travertine cantilevered floor slab
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.y = 0.11;
      slab.castShadow = !this.isSoftwareGl;
      slab.receiveShadow = !this.isSoftwareGl;
      floorGroup.add(slab);

      // Tinted low-iron glass curtain wall with warm interior glow map
      const glassMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#7EA0B3',
          roughness: 0.1,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          envMapIntensity: 1.25,
          emissive: new THREE.Color('#FFB970'),
          emissiveMap: this.textures.windowGlowMap,
          emissiveIntensity: LIGHTING_PRESETS.sunset.windowGlow,
        })
      );
      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.position.y = FLOOR_HEIGHT * 0.5 + 0.08;
      glassMesh.castShadow = !this.isSoftwareGl;
      floorGroup.add(glassMesh);

      // Glass balcony balustrade perimeter
      const rail = new THREE.Mesh(railGeo, balustradeMat);
      rail.position.y = 0.38;
      rail.renderOrder = 4;
      floorGroup.add(rail);

      // Vertical champagne bronze facade mullions
      const finXPositions = [-baseW * 0.46, -baseW * 0.16, baseW * 0.16, baseW * 0.46];
      for (const fx of finXPositions) {
        const finFront = new THREE.Mesh(finGeo, bronzeMat);
        finFront.position.set(fx, FLOOR_HEIGHT * 0.52, baseD * 0.5 + 0.18);
        floorGroup.add(finFront);

        const finBack = new THREE.Mesh(finGeo, bronzeMat);
        finBack.position.set(fx, FLOOR_HEIGHT * 0.52, -baseD * 0.5 - 0.18);
        floorGroup.add(finBack);
      }

      // Luminous Floor Highlight Band (illuminates on hover/select)
      const highlightMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#C49A6C',
          emissive: new THREE.Color('#E3B67E'),
          emissiveIntensity: 0,
          transparent: true,
          opacity: 0,
          roughness: 0.3,
          metalness: 0.4,
        })
      );
      const highlightBand = new THREE.Mesh(bandGeo, highlightMat);
      highlightBand.position.y = 0.12;
      floorGroup.add(highlightBand);

      // Invisible Raycast Proxy on Layer 1
      const colliderMat = this.trackMat(new THREE.MeshBasicMaterial({ visible: false }));
      const collider = new THREE.Mesh(colliderGeo, colliderMat);
      collider.position.y = FLOOR_HEIGHT * 0.5;
      collider.layers.set(1);
      collider.userData = { kind: 'floor', towerId, level };
      floorGroup.add(collider);

      towerGroup.add(floorGroup);
      this.floorColliders.push(collider);
      this.floorBundles.push({
        towerId,
        level,
        group: floorGroup,
        highlightBand,
        highlightMat,
        glassMesh,
        glassMat,
        collider,
      });
    }

    // Rooftop Architectural Crown Pergola & Sky Garden
    const crownGroup = new THREE.Group();
    const topY = levelToSceneY(cfg.maxLevel) + FLOOR_HEIGHT;
    crownGroup.position.set(0, topY, 0);
    crownGroup.scale.set(0.86, 1, 0.86);

    const roofSlab = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(baseW + 1.8, 0.32, baseD + 1.8)),
      slabMat
    );
    roofSlab.position.y = 0.16;
    roofSlab.castShadow = !this.isSoftwareGl;
    crownGroup.add(roofSlab);

    const crownFrame = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(baseW - 1.4, 1.35, baseD - 1.4)),
      bronzeMat
    );
    crownFrame.position.y = 0.95;
    crownFrame.castShadow = !this.isSoftwareGl;
    crownGroup.add(crownFrame);

    const crownCore = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(baseW - 2.1, 1.15, baseD - 2.1)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#19212A',
          emissive: new THREE.Color('#FFD298'),
          emissiveIntensity: 0.45,
          roughness: 0.25,
        })
      )
    );
    crownCore.position.y = 0.95;
    crownGroup.add(crownCore);

    towerGroup.add(crownGroup);
    this.towerCrowns[towerId] = crownGroup;
  }

  private buildFloorCutawayPlate(floor: FloorData): void {
    // Clear previous floor plate meshes
    while (this.cutoutGroup.children.length > 0) {
      const child = this.cutoutGroup.children[0];
      this.cutoutGroup.remove(child);
    }
    this.apartmentColliders = [];
    this.apartmentMeshes.clear();

    const origin = TOWER_ORIGINS[floor.towerId];
    const plateY = levelToSceneY(floor.level) + 0.25;
    const isSetback = floor.level >= TOWER_CONFIG[floor.towerId].maxLevel - 2;
    const scaleXZ = isSetback ? 0.86 : 1.0;

    this.cutoutGroup.position.set(origin.x, plateY, origin.z);
    this.cutoutGroup.scale.set(scaleXZ, 1, scaleXZ);

    // Architectural slab deck
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#ECE6D8',
      roughness: 0.6,
      metalness: 0.05,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.16, 12.6), deckMat);
    deck.position.y = 0.04;
    deck.receiveShadow = true;
    this.cutoutGroup.add(deck);

    // Central Lift & Stair Core
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#2B3038',
      roughness: 0.5,
      metalness: 0.2,
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 2.2), coreMat);
    core.position.set(0, 0.55, 0);
    core.castShadow = !this.isSoftwareGl;
    this.cutoutGroup.add(core);

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#F5F2EB',
      roughness: 0.45,
      metalness: 0.04,
    });

    // Dividing corridor & party walls
    const dividerNS = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.88, 10.6), wallMat);
    dividerNS.position.set(0, 0.52, 0);
    this.cutoutGroup.add(dividerNS);

    const dividerEW = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.88, 0.16), wallMat);
    dividerEW.position.set(0, 0.52, 0);
    this.cutoutGroup.add(dividerEW);

    // Individual Apartment Interactive Zones
    floor.apartments.forEach((apt) => {
      const q = apt.quadrant;
      const baseColor =
        apt.availability === 'Available'
          ? '#C49A6C'
          : apt.availability === 'Reserved'
            ? '#6D859B'
            : '#555A62';

      const fillMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: new THREE.Color(baseColor),
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.72,
        roughness: 0.35,
        metalness: 0.15,
      });

      const fillMesh = new THREE.Mesh(
        new THREE.BoxGeometry(q.w - 0.55, 0.46, q.d - 0.55),
        fillMat
      );
      fillMesh.position.set(q.x, 0.34, q.z);
      fillMesh.layers.set(2);
      fillMesh.userData = { kind: 'apartment', apartment: apt };
      this.cutoutGroup.add(fillMesh);

      // Subtle architectural interior partition accents inside each apartment zone
      const innerPartition = new THREE.Mesh(
        new THREE.BoxGeometry((q.w - 1.2) * 0.55, 0.65, 0.1),
        wallMat
      );
      innerPartition.position.set(q.x - 0.6, 0.45, q.z);
      this.cutoutGroup.add(innerPartition);

      this.apartmentColliders.push(fillMesh);
      this.apartmentMeshes.set(apt.id, { fill: fillMesh, mat: fillMat, unit: apt });
    });

    this.updateApartmentVisualStates();
  }

  private updateFloorVisualStates(): void {
    const isFloorMode = this.viewMode === 'floor';
    for (const bundle of this.floorBundles) {
      const isSelectedTower = bundle.towerId === this.selectedFloor.towerId;
      // In floor mode, slice open all floors strictly above selectedFloor.level on the active tower
      if (isFloorMode && isSelectedTower && bundle.level > this.selectedFloor.level) {
        bundle.group.visible = false;
      } else {
        bundle.group.visible = true;
      }

      const isSelected =
        bundle.towerId === this.selectedFloor.towerId &&
        bundle.level === this.selectedFloor.level;
      const isHovered =
        this.hoveredFloor !== null &&
        bundle.towerId === this.hoveredFloor.towerId &&
        bundle.level === this.hoveredFloor.level;

      if (isSelected) {
        bundle.highlightMat.opacity = 0.92;
        bundle.highlightMat.emissive.set('#E6BA82');
        bundle.highlightMat.emissiveIntensity = 1.35;
      } else if (isHovered) {
        bundle.highlightMat.opacity = 0.72;
        bundle.highlightMat.emissive.set('#F5D7AC');
        bundle.highlightMat.emissiveIntensity = 0.95;
      } else {
        bundle.highlightMat.opacity = 0;
        bundle.highlightMat.emissiveIntensity = 0;
      }
    }

    // Hide crown on active tower when sliced open in floor view
    this.towerCrowns.north.visible = !(isFloorMode && this.selectedFloor.towerId === 'north');
    this.towerCrowns.south.visible = !(isFloorMode && this.selectedFloor.towerId === 'south');
  }

  private updateApartmentVisualStates(): void {
    this.apartmentMeshes.forEach(({ mat, unit }, id) => {
      const isSelected = id === this.selectedApartmentId;
      const isHovered = id === this.hoveredApartmentId;

      if (isSelected) {
        mat.emissiveIntensity = 0.95;
        mat.opacity = 0.95;
      } else if (isHovered) {
        mat.emissiveIntensity = 0.68;
        mat.opacity = 0.88;
      } else {
        mat.emissiveIntensity = unit.availability === 'Available' ? 0.24 : 0.14;
        mat.opacity = unit.availability === 'Sold' ? 0.45 : 0.74;
      }
    });
  }

  public setLighting(preset: LightingPreset): void {
    this.currentLighting = preset;
    this.targetLightingState = LIGHTING_PRESETS[preset];
    this.lightingLerpProgress = 0;
    this.requestRender();
  }

  public selectFloor(towerId: TowerId, level: number, glideCamera = true): void {
    const cfg = TOWER_CONFIG[towerId];
    const clamped = Math.max(cfg.minLevel, Math.min(cfg.maxLevel, level));
    this.selectedFloor = { towerId, level: clamped };
    this.updateFloorVisualStates();

    if (this.viewMode === 'floor') {
      const floorData = buildFloorData(towerId, clamped);
      this.buildFloorCutawayPlate(floorData);
    }

    if (glideCamera) {
      this.focusCameraOnSelectedFloor();
    }
    this.requestRender();
  }

  public setViewMode(mode: SceneViewMode, topDown = false): void {
    this.viewMode = mode;
    this.isTopDown = topDown;

    if (mode === 'floor') {
      const floorData = buildFloorData(this.selectedFloor.towerId, this.selectedFloor.level);
      this.buildFloorCutawayPlate(floorData);
      this.cutoutGroup.visible = true;
      this.controls.minDistance = 8;
      this.controls.maxPolarAngle = Math.PI * 0.46;
      this.controls.minPolarAngle = 0.02;
    } else {
      this.cutoutGroup.visible = false;
      this.hoveredApartmentId = null;
      this.selectedApartmentId = null;
      this.controls.minDistance = 12;
      this.controls.maxPolarAngle = Math.PI * 0.475;
    }

    this.updateFloorVisualStates();
    this.focusCameraOnSelectedFloor();
    this.requestRender();
  }

  public setTopDown(topDown: boolean): void {
    this.isTopDown = topDown;
    if (this.viewMode === 'floor') {
      this.focusCameraOnSelectedFloor();
      this.requestRender();
    }
  }

  public setSelectedApartment(aptId: string | null): void {
    this.selectedApartmentId = aptId;
    this.updateApartmentVisualStates();
    this.requestRender();
  }

  public resetOverview(): void {
    this.viewMode = 'exterior';
    this.isTopDown = false;
    this.cutoutGroup.visible = false;
    this.updateFloorVisualStates();
    _camTargetGoal.set(0, 12.5, 0);
    _camPosGoal.set(36, 26, 48);
    this.cameraTransitionActive = true;
    this.requestRender();
  }

  public zoomBy(factor: number): void {
    const offset = _vec3.copy(this.camera.position).sub(this.controls.target);
    const currentDist = offset.length();
    const minDist = this.controls.minDistance;
    const maxDist = this.controls.maxDistance;
    const nextDist = THREE.MathUtils.clamp(currentDist * factor, minDist, maxDist);
    offset.normalize().multiplyScalar(nextDist);
    _camTargetGoal.copy(this.controls.target);
    _camPosGoal.copy(this.controls.target).add(offset);
    this.cameraTransitionActive = true;
    this.requestRender();
  }

  private focusCameraOnSelectedFloor(): void {
    const origin = TOWER_ORIGINS[this.selectedFloor.towerId];
    const y = levelToSceneY(this.selectedFloor.level);

    if (this.viewMode === 'floor') {
      _camTargetGoal.set(origin.x, y + 0.5, origin.z);
      if (this.isTopDown) {
        _camPosGoal.set(origin.x, y + 24, origin.z + 0.6);
      } else {
        const dirX = this.selectedFloor.towerId === 'north' ? -10 : 12;
        _camPosGoal.set(origin.x + dirX, y + 16.5, origin.z + 18.5);
      }
    } else {
      _camTargetGoal.set(origin.x * 0.65, y + 1.5, origin.z * 0.65);
      const sideX = this.selectedFloor.towerId === 'north' ? -24 : 26;
      _camPosGoal.set(origin.x + sideX, y + 10.5, origin.z + 30);
    }

    this.cameraTransitionActive = true;
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onControlsStart = () => {
      // Immediately yield control to user drag/zoom
      this.cameraTransitionActive = false;
    };

    const onControlsChange = () => {
      this.requestRender();
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastRaycastMs < 35) return;
      this.lastRaycastMs = now;

      const rect = canvas.getBoundingClientRect();
      _rayMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.viewMode === 'floor') {
        this.raycaster.layers.set(2);
        this.raycaster.setFromCamera(_rayMouse, this.camera);
        const hits = this.raycaster.intersectObjects(this.apartmentColliders, false);
        const hitApt = hits.length > 0 ? (hits[0].object.userData.apartment as ApartmentUnit) : null;
        const nextId = hitApt?.id ?? null;
        if (nextId !== this.hoveredApartmentId) {
          this.hoveredApartmentId = nextId;
          this.updateApartmentVisualStates();
          this.callbacks.onApartmentHover?.(hitApt);
          canvas.style.cursor = hitApt ? 'pointer' : 'grab';
          this.requestRender();
        }
      } else {
        this.raycaster.layers.set(1);
        this.raycaster.setFromCamera(_rayMouse, this.camera);
        const hits = this.raycaster.intersectObjects(this.floorColliders, false);
        const hitData =
          hits.length > 0
            ? (hits[0].object.userData as { towerId: TowerId; level: number })
            : null;
        const changed =
          (hitData === null) !== (this.hoveredFloor === null) ||
          (hitData !== null &&
            this.hoveredFloor !== null &&
            (hitData.towerId !== this.hoveredFloor.towerId ||
              hitData.level !== this.hoveredFloor.level));

        if (changed) {
          this.hoveredFloor = hitData ? { towerId: hitData.towerId, level: hitData.level } : null;
          this.updateFloorVisualStates();
          this.callbacks.onFloorHover?.(this.hoveredFloor);
          canvas.style.cursor = hitData ? 'pointer' : 'grab';
          this.requestRender();
        }
      }
    };

    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Ignore drags

      const rect = canvas.getBoundingClientRect();
      _rayMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.viewMode === 'floor') {
        this.raycaster.layers.set(2);
        this.raycaster.setFromCamera(_rayMouse, this.camera);
        const hits = this.raycaster.intersectObjects(this.apartmentColliders, false);
        if (hits.length > 0) {
          const apt = hits[0].object.userData.apartment as ApartmentUnit;
          this.selectedApartmentId = apt.id;
          this.updateApartmentVisualStates();
          this.callbacks.onApartmentSelect?.(apt);
          this.requestRender();
        }
      } else {
        this.raycaster.layers.set(1);
        this.raycaster.setFromCamera(_rayMouse, this.camera);
        const hits = this.raycaster.intersectObjects(this.floorColliders, false);
        if (hits.length > 0) {
          const { towerId, level } = hits[0].object.userData as {
            towerId: TowerId;
            level: number;
          };
          this.selectFloor(towerId, level, true);
          this.callbacks.onFloorSelect?.(towerId, level);
        }
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 320);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.requestRender();
    };

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      this.callbacks.onContextLost?.(true);
    };

    const onContextRestored = () => {
      this.callbacks.onContextLost?.(false);
      this.requestRender();
    };

    this.controls.addEventListener('start', onControlsStart);
    this.controls.addEventListener('change', onControlsChange);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', onResize);

    // Store cleanup on instance
    this.unbindEvents = () => {
      this.controls.removeEventListener('start', onControlsStart);
      this.controls.removeEventListener('change', onControlsChange);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onResize);
    };
  }

  private unbindEvents: () => void = () => {};

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const now = performance.now();
      const delta = Math.min((now - this.lastFrameTime) / 1000, 0.1);
      this.lastFrameTime = now;

      let keepAnimating = false;

      // Smooth exponential camera damping during transitions
      if (this.cameraTransitionActive) {
        const lambda = this.isSoftwareGl ? 18 : 6.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPosGoal.x, lambda, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPosGoal.y, lambda, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPosGoal.z, lambda, delta);

        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camTargetGoal.x, lambda, delta);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camTargetGoal.y, lambda, delta);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camTargetGoal.z, lambda, delta);

        const posDist = _vec3.copy(this.camera.position).distanceTo(_camPosGoal);
        const tgtDist = this.controls.target.distanceTo(_camTargetGoal);
        if (posDist < 0.08 && tgtDist < 0.08) {
          this.camera.position.copy(_camPosGoal);
          this.controls.target.copy(_camTargetGoal);
          this.cameraTransitionActive = false;
        } else {
          keepAnimating = true;
        }
      }

      // Smooth lighting preset interpolation
      if (this.lightingLerpProgress < 1) {
        this.lightingLerpProgress = Math.min(1, this.lightingLerpProgress + delta * (this.isSoftwareGl ? 3.5 : 2.2));
        const t = this.lightingLerpProgress;
        const target = this.targetLightingState;

        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.lerp(target.bg, t);
        }
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.lerp(target.fog, t);
        }
        this.skyMat.uniforms.bottomColor.value.lerp(target.bg, t);
        const topSky =
          this.currentLighting === 'day'
            ? new THREE.Color('#5A8EC2')
            : this.currentLighting === 'sunset'
              ? new THREE.Color('#2B364B')
              : new THREE.Color('#04070D');
        this.skyMat.uniforms.topColor.value.lerp(topSky, t);

        this.sunLight.color.lerp(target.sunColor, t);
        this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, target.sunIntensity, t);
        this.sunLight.position.lerp(target.sunPos, t);

        this.hemiLight.color.lerp(target.hemiSky, t);
        this.hemiLight.groundColor.lerp(target.hemiGround, t);
        this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, target.hemiIntensity, t);

        this.rimLight.color.lerp(target.rimColor, t);
        this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, target.rimIntensity, t);

        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
          this.renderer.toneMappingExposure,
          target.exposure,
          t
        );

        this.poolGlowMat.emissiveIntensity = THREE.MathUtils.lerp(
          this.poolGlowMat.emissiveIntensity,
          target.poolGlow,
          t
        );

        const podiumIntensity = this.currentLighting === 'night' ? 6.5 : this.currentLighting === 'sunset' ? 3.8 : 0.4;
        for (const p of this.podiumLights) {
          p.intensity = THREE.MathUtils.lerp(p.intensity, podiumIntensity, t);
        }

        for (const b of this.floorBundles) {
          b.glassMat.emissiveIntensity = THREE.MathUtils.lerp(
            b.glassMat.emissiveIntensity,
            target.windowGlow,
            t
          );
        }

        if (this.lightingLerpProgress < 1) {
          keepAnimating = true;
        }
      }

      const movedByDamping = this.controls.update();
      if (movedByDamping && !this.isSoftwareGl) {
        keepAnimating = true;
      }

      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (keepAnimating || this.renderDirty) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public getFloorElevationDisplay(level: number): number {
    return Math.round(getFloorElevationM(level));
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.controls.dispose();
    this.textures.dispose();
    this.pmremEnvTexture.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
