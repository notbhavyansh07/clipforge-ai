import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createBrickWallTexture,
  createCheckerFloorTexture,
  createEarthMapTexture,
  createGoldFoilTexture,
  createPaintedWallTexture,
  createQuiltedWallTexture,
  createSafeDepositTexture,
  createScreenTexture,
  createSoilStrataTexture,
} from './painterlyTextures';
import { createAtmosphereMaterial } from './shaders';
import {
  createStickmanTexture,
  drawStickmanToCanvas,
  type StickmanDrawOptions,
} from './stickmanRenderer';
import { STORY_PRESETS, type ShotSpec, type StoryPreset } from './storyboard';

export interface StudioFrameState {
  timeSec: number;
  durationSec: number;
  caption: string;
  narration: string;
  act: string;
  shotId: string;
  shotProgress: number;
  shotDurationSec: number;
}

export interface StudioEngine {
  renderAtTime: (tSeconds: number) => StudioFrameState;
  setStory: (story: StoryPreset) => void;
  dispose: () => void;
}

function addInkEdges(mesh: THREE.Mesh, color = 0x0f172a): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65 })
  );
  mesh.add(line);
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
  outline = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (outline) addInkEdges(mesh);
  return mesh;
}

function createParticleField(count: number, spread: number, colorHex: string, size = 0.06): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (((i * 73) % 100) / 100) * spread - spread / 2;
    positions[i * 3 + 1] = (((i * 41) % 100) / 100) * (spread * 0.7) - 1;
    positions[i * 3 + 2] = (((i * 29) % 100) / 100) * spread - spread / 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: colorHex, size, transparent: true, opacity: 0.78 });
  return new THREE.Points(geo, mat);
}

export function createStudioEngine(
  canvas: HTMLCanvasElement,
  initialStory: StoryPreset = STORY_PRESETS['prison-bank']
): StudioEngine {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setSize(1080, 1920, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B1220');
  scene.fog = new THREE.Fog('#0B1220', 18, 42);

  // Studio PBR Environment Reflections (subtle for crisp metals without glare)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.1, 120);

  // Balanced Studio Three-Point Lighting (no whiteout/blowout)
  const hemi = new THREE.HemisphereLight('#7DD3FC', '#1E293B', 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF4E0', 1.85);
  keyLight.position.set(5, 9, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 34;
  keyLight.shadow.camera.left = -12;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#38BDF8', 1.25);
  rimLight.position.set(-6, 5, -4);
  scene.add(rimLight);

  const godRay = new THREE.Mesh(
    new THREE.ConeGeometry(2.8, 7.5, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#FEF3C7',
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  godRay.position.set(-1.2, 2.5, 0.2);
  godRay.rotation.z = -0.45;
  scene.add(godRay);

  const dustParticles = createParticleField(120, 14, '#FDE68A', 0.045);
  scene.add(dustParticles);
  const starField = createParticleField(320, 30, '#E2E8F0', 0.065);
  scene.add(starField);

  const prisonGroup = new THREE.Group();
  const spaceGroup = new THREE.Group();
  const cliffGroup = new THREE.Group();
  const airportGroup = new THREE.Group();
  const tibetGroup = new THREE.Group();
  const kurzgesagtGroup = new THREE.Group();
  const geoGlobeGroup = new THREE.Group();
  const zackGroup = new THREE.Group();
  const primalGroup = new THREE.Group();

  scene.add(
    prisonGroup,
    spaceGroup,
    cliffGroup,
    airportGroup,
    tibetGroup,
    kurzgesagtGroup,
    geoGlobeGroup,
    zackGroup,
    primalGroup
  );

  // 1. PRISON -> TUNNEL CUTAWAY -> BANK VAULT
  const vaultDoorWheel = new THREE.Group();
  const cctvLed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshBasicMaterial({ color: '#EF4444' }));
  const hangingLamp = new THREE.Group();
  const dirtChunks: THREE.Mesh[] = [];
  const flyingBills: THREE.Mesh[] = [];
  const sirenLight = new THREE.PointLight('#EF4444', 0, 10);
  {
    const prisonFloor = makeBox(10, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#D1D5DB', '#64748B', 6, 3),
      roughness: 0.62,
    }), false, true, false);
    prisonFloor.position.set(0, -0.15, 0);
    prisonGroup.add(prisonFloor);

    const backWall = makeBox(10, 5.2, 0.3, new THREE.MeshStandardMaterial({
      map: createBrickWallTexture('#64748B', 3, 2),
      roughness: 0.85,
    }));
    backWall.position.set(0, 2.6, -2.8);
    prisonGroup.add(backWall);

    hangingLamp.position.set(0.2, 4.8, 0.2);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 8), new THREE.MeshBasicMaterial({ color: '#0F172A' }));
    cord.position.y = -0.55;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 12), new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7 }));
    shade.position.y = -1.1;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshBasicMaterial({ color: '#FEF08A' }));
    bulb.position.y = -1.2;
    hangingLamp.add(cord, shade, bulb);
    prisonGroup.add(hangingLamp);

    const skyWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), new THREE.MeshBasicMaterial({ color: '#7DD3FC' }));
    skyWindow.position.set(-1.3, 3.7, -2.62);
    prisonGroup.add(skyWindow);
    for (let b = -2; b <= 2; b++) {
      const wBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8), new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.8 }));
      wBar.position.set(-1.3 + b * 0.32, 3.7, -2.58);
      prisonGroup.add(wBar);
    }

    const poster = makeBox(1.3, 1.0, 0.05, new THREE.MeshStandardMaterial({
      map: createScreenTexture('ESCAPE PLAN', 'DAY 180 | SPOON', '#FACC15', '#1E293B'),
      roughness: 0.8,
    }));
    poster.position.set(1.2, 2.5, -2.62);
    prisonGroup.add(poster);

    const sink = makeBox(0.75, 0.25, 0.55, new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.75, roughness: 0.22 }));
    sink.position.set(3.2, 1.25, -2.35);
    prisonGroup.add(sink);
    const mirror = makeBox(0.65, 0.8, 0.05, new THREE.MeshStandardMaterial({ color: '#93C5FD', metalness: 0.95, roughness: 0.05 }));
    mirror.position.set(3.2, 2.1, -2.62);
    prisonGroup.add(mirror);
    const toilet = makeBox(0.65, 0.65, 0.65, new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.6, roughness: 0.28 }));
    toilet.position.set(2.3, 0.33, -1.9);
    prisonGroup.add(toilet);

    const barMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.85, roughness: 0.25 });
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.8, 10), barMat);
      bar.position.set(i * 0.55 - 1.5, 2.4, 2.5);
      bar.castShadow = true;
      prisonGroup.add(bar);
    }

    const bed = makeBox(2.4, 0.42, 1.1, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }));
    bed.position.set(-2.5, 0.45, -1.6);
    prisonGroup.add(bed);
    const blanket = makeBox(1.6, 0.14, 1.05, new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.9 }));
    blanket.position.set(-2.2, 0.72, -1.6);
    prisonGroup.add(blanket);
    const pillow = makeBox(0.55, 0.18, 0.75, new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.85 }));
    pillow.position.set(-3.3, 0.75, -1.6);
    prisonGroup.add(pillow);

    const holeRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 18), new THREE.MeshBasicMaterial({ color: '#451A03', side: THREE.DoubleSide }));
    holeRing.rotation.x = -Math.PI / 2;
    holeRing.position.set(0.2, 0.02, 0.2);
    prisonGroup.add(holeRing);
    const holeVoid = new THREE.Mesh(new THREE.CircleGeometry(0.45, 18), new THREE.MeshBasicMaterial({ color: '#020617' }));
    holeVoid.rotation.x = -Math.PI / 2;
    holeVoid.position.set(0.2, 0.03, 0.2);
    prisonGroup.add(holeVoid);

    const dirtPile = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.45, 10), new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.95 }));
    dirtPile.position.set(0.85, 0.22, -0.5);
    dirtPile.castShadow = true;
    prisonGroup.add(dirtPile);

    const chunkMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.95 });
    for (let i = 0; i < 6; i++) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), chunkMat);
      dirtChunks.push(chunk);
      prisonGroup.add(chunk);
    }

    const soilBlock = makeBox(9.0, 3.2, 3.6, new THREE.MeshStandardMaterial({ map: createSoilStrataTexture(), roughness: 0.95 }));
    soilBlock.position.set(4.5, -1.6, -1.2);
    prisonGroup.add(soilBlock);
    const tunnelVoid = makeBox(7.2, 1.35, 0.8, new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 1 }));
    tunnelVoid.position.set(4.5, -1.65, 0.68);
    prisonGroup.add(tunnelVoid);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.88 });
    for (const bx of [2.2, 4.5, 6.8]) {
      const beam = makeBox(0.18, 1.4, 0.25, woodMat);
      beam.position.set(bx, -1.65, 0.95);
      prisonGroup.add(beam);
    }
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 8.2, 12),
      new THREE.MeshStandardMaterial({ color: '#64748B', metalness: 0.8, roughness: 0.25 })
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(4.5, -0.7, 0.82);
    prisonGroup.add(pipe);

    const vaultFloor = makeBox(7, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#FEF08A', '#CA8A04', 4, 3),
      roughness: 0.28,
      metalness: 0.35,
    }), false, true, false);
    vaultFloor.position.set(10.5, -0.15, 0);
    prisonGroup.add(vaultFloor);

    const vaultWall = makeBox(7, 5.2, 0.3, new THREE.MeshStandardMaterial({
      map: createSafeDepositTexture(),
      metalness: 0.72,
      roughness: 0.28,
    }));
    vaultWall.position.set(10.5, 2.6, -2.8);
    prisonGroup.add(vaultWall);

    const breachHole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), new THREE.MeshBasicMaterial({ color: '#020617' }));
    breachHole.rotation.x = -Math.PI / 2;
    breachHole.position.set(9.7, 0.03, 0.4);
    prisonGroup.add(breachHole);

    const vaultDoorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.92, roughness: 0.18 })
    );
    vaultDoorDisc.rotation.x = Math.PI / 2;
    vaultDoorDisc.position.set(8.6, 1.7, -2.55);
    prisonGroup.add(vaultDoorDisc);

    vaultDoorWheel.position.set(8.6, 1.7, -2.38);
    vaultDoorWheel.add(new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.05, 12, 24),
      new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.9, roughness: 0.15 })
    ));
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.82, 8),
        new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.9 })
      );
      spoke.rotation.z = (s * Math.PI) / 3;
      vaultDoorWheel.add(spoke);
    }
    prisonGroup.add(vaultDoorWheel);

    const laserMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
    for (const ly of [0.8, 1.5, 2.2]) {
      const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 6.2, 8), laserMat);
      laser.rotation.z = Math.PI / 2;
      laser.position.set(10.5, ly, 1.6);
      prisonGroup.add(laser);
    }

    const cctv = makeBox(0.35, 0.2, 0.55, new THREE.MeshStandardMaterial({ color: '#0F172A' }));
    cctv.position.set(12.6, 3.9, -2.3);
    prisonGroup.add(cctv);
    cctvLed.position.set(12.6, 3.9, -1.98);
    prisonGroup.add(cctvLed);

    sirenLight.position.set(10.5, 4.2, -1.5);
    prisonGroup.add(sirenLight);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.92, roughness: 0.16 });
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const bar = makeBox(0.75, 0.32, 0.45, goldMat);
        bar.position.set(11.3 + col * 0.82, 0.16 + row * 0.34, -1.2);
        prisonGroup.add(bar);
      }
    }
    const cashMat = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.65 });
    for (let c = 0; c < 4; c++) {
      const stack = makeBox(0.55, 0.22, 0.35, cashMat);
      stack.position.set(10.1 + (c % 2) * 0.6, 0.11 + Math.floor(c / 2) * 0.23, -1.0);
      prisonGroup.add(stack);
    }
    // Fluttering 3D Cash Bills (air-drag physics)
    for (let b = 0; b < 8; b++) {
      const bill = makeBox(0.28, 0.02, 0.14, new THREE.MeshStandardMaterial({ color: '#4ADE80', roughness: 0.5 }), false, false, false);
      flyingBills.push(bill);
      prisonGroup.add(bill);
    }
    for (const mx of [9.3, 10.7]) {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 14), new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.9 }));
      bag.scale.set(1, 1.25, 1);
      bag.position.set(mx, 0.38, -1.4);
      bag.castShadow = true;
      prisonGroup.add(bag);
    }

    const shelf = makeBox(1.1, 0.08, 0.35, new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6 }));
    shelf.position.set(1.2, 1.65, -2.45);
    prisonGroup.add(shelf);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.2, 12), new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.85 }));
    cup.position.set(0.95, 1.79, -2.42);
    prisonGroup.add(cup);
    const diary = makeBox(0.28, 0.08, 0.22, new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.8 }));
    diary.position.set(1.38, 1.73, -2.42);
    prisonGroup.add(diary);

    const lantern = makeBox(0.22, 0.34, 0.22, new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F59E0B', emissiveIntensity: 0.85 }));
    lantern.position.set(4.5, -1.22, 0.92);
    prisonGroup.add(lantern);
    for (const [rx, rz] of [
      [2.9, 0.82],
      [6.1, 0.86],
    ]) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.95 }));
      boulder.position.set(rx, -2.18, rz);
      prisonGroup.add(boulder);
    }

    const tunnelLantern = new THREE.PointLight('#FBBF24', 12, 9);
    tunnelLantern.position.set(4.5, -1.2, 1.8);
    prisonGroup.add(tunnelLantern);

    const vaultPoint = new THREE.PointLight('#FDE047', 12, 9);
    vaultPoint.position.set(10.2, 3.2, 0.5);
    prisonGroup.add(vaultPoint);
  }

  // 2. ZERO-G SPACECRAFT CABIN
  const suctionFan = new THREE.Group();
  const spaceDroplets: THREE.Mesh[] = [];
  {
    const cabinFloor = makeBox(12, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#E2E8F0', '#94A3B8', 6, 3),
      roughness: 0.45,
    }), false, true, false);
    cabinFloor.position.set(2.5, -0.15, 0);
    spaceGroup.add(cabinFloor);

    const cabinWall = makeBox(12, 5.4, 0.3, new THREE.MeshStandardMaterial({
      map: createQuiltedWallTexture(4, 1),
      roughness: 0.55,
    }));
    cabinWall.position.set(2.5, 2.7, -2.6);
    spaceGroup.add(cabinWall);

    const portholeFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.1, 16, 32),
      new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.22 })
    );
    portholeFrame.position.set(-0.6, 2.4, -2.38);
    spaceGroup.add(portholeFrame);

    const spaceBg = new THREE.Mesh(new THREE.CircleGeometry(0.86, 32), new THREE.MeshBasicMaterial({ color: '#020617' }));
    spaceBg.position.set(-0.6, 2.4, -2.41);
    spaceGroup.add(spaceBg);

    const earthSlice = new THREE.Mesh(new THREE.CircleGeometry(0.65, 24), new THREE.MeshBasicMaterial({ map: createEarthMapTexture() }));
    earthSlice.position.set(-0.75, 2.2, -2.39);
    spaceGroup.add(earthSlice);

    const railMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.3, metalness: 0.4 });
    for (const rx of [-2.2, 1.0, 4.0]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 10), railMat);
      rail.position.set(rx, 2.1, -2.32);
      spaceGroup.add(rail);
    }

    const screenMesh = makeBox(2.3, 1.3, 0.14, new THREE.MeshStandardMaterial({
      map: createScreenTexture('GRAVITY: 0.00 G', 'SUCTION MODE: ARMED', '#38BDF8', '#061529'),
      emissive: '#0EA5E9',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }));
    screenMesh.position.set(2.4, 2.05, -2.36);
    spaceGroup.add(screenMesh);

    const camScreen = makeBox(1.4, 0.85, 0.12, new THREE.MeshStandardMaterial({
      map: createScreenTexture('CAM 24 REC', 'O2: 98% | ISS', '#22C55E', '#052E16'),
      emissive: '#16A34A',
      emissiveIntensity: 0.35,
    }));
    camScreen.position.set(2.4, 3.4, -2.36);
    spaceGroup.add(camScreen);

    const toiletBase = makeBox(1.2, 1.3, 1.2, new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.7, roughness: 0.25 }));
    toiletBase.position.set(5.0, 0.65, -0.5);
    spaceGroup.add(toiletBase);

    const toiletSeat = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.09, 12, 24),
      new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.35, metalness: 0.4 })
    );
    toiletSeat.rotation.x = Math.PI / 2;
    toiletSeat.position.set(5.0, 1.34, -0.5);
    spaceGroup.add(toiletSeat);

    suctionFan.position.set(5.0, 1.35, -0.5);
    suctionFan.add(
      makeBox(0.75, 0.06, 0.14, new THREE.MeshStandardMaterial({ color: '#38BDF8' }), false, false, false),
      makeBox(0.14, 0.06, 0.75, new THREE.MeshStandardMaterial({ color: '#38BDF8' }), false, false, false)
    );
    spaceGroup.add(suctionFan);

    const hose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 2.0, 12),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35 })
    );
    hose.position.set(5.5, 1.7, -0.6);
    hose.rotation.z = -0.35;
    hose.castShadow = true;
    spaceGroup.add(hose);

    const dropletMat = new THREE.MeshPhysicalMaterial({
      color: '#38BDF8',
      roughness: 0.05,
      metalness: 0.1,
      transmission: 0.5,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 2) * 0.06, 16, 16), dropletMat);
      drop.position.set(-0.8 + i * 0.5, 1.8 + Math.sin(i) * 0.6, 0.6);
      drop.castShadow = true;
      spaceDroplets.push(drop);
      spaceGroup.add(drop);
    }
  }

  // 2B. CLIFF, BOULDER & CAVE SNAKE (Instagram Reel Dgg7gmjvAOL inspiration)
  const snakeHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.36, 10),
    new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.4 })
  );
  const thoughtGroup = new THREE.Group();
  {
    const cliffBody = makeBox(4.8, 5.2, 3.2, new THREE.MeshStandardMaterial({
      map: createSoilStrataTexture(),
      color: '#B45309',
      roughness: 0.92,
    }));
    cliffBody.position.set(-2.4, -0.8, -0.4);
    cliffGroup.add(cliffBody);

    // Giant Cracked Boulder crushing the hero
    const boulder = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.25, 1),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.95 })
    );
    boulder.position.set(-1.3, 2.35, 0.1);
    boulder.castShadow = true;
    addInkEdges(boulder);
    cliffGroup.add(boulder);

    // Cave Alcove + Coiled Green Snake
    const caveVoid = makeBox(1.8, 0.95, 0.6, new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 1 }));
    caveVoid.position.set(-0.6, 0.25, 0.95);
    cliffGroup.add(caveVoid);

    const snakeBody = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.09, 10, 24, Math.PI * 1.2),
      new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.45 })
    );
    snakeBody.position.set(-0.4, 0.22, 1.15);
    cliffGroup.add(snakeBody);

    snakeHead.rotation.z = -Math.PI / 2;
    snakeHead.position.set(0.2, 0.25, 1.15);
    cliffGroup.add(snakeHead);

    // Diegetic Thought-Bubble Cards during 05 BLIND THOUGHTS
    const leftBubble = makeBox(1.45, 0.8, 0.06, new THREE.MeshStandardMaterial({
      map: createScreenTexture('WHY NOT', 'PULLING HARDER?!', '#FACC15', '#1E1B18'),
    }));
    leftBubble.position.set(-0.9, 3.3, 0.5);
    const rightBubble = makeBox(1.45, 0.8, 0.06, new THREE.MeshStandardMaterial({
      map: createScreenTexture('WHY NOT', 'CLIMBING UP?!', '#FACC15', '#1E1B18'),
    }));
    rightBubble.position.set(1.3, 2.1, 0.5);
    thoughtGroup.add(leftBubble, rightBubble);
    cliffGroup.add(thoughtGroup);
  }

  // 3. AIRPORT TERMINAL
  {
    const floor = makeBox(12, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#E2E8F0', '#CBD5E1', 6, 3),
      roughness: 0.35,
    }), false, true, false);
    floor.position.set(0, -0.15, 0);
    airportGroup.add(floor);

    const wall = makeBox(12, 5.2, 0.3, new THREE.MeshStandardMaterial({
      map: createPaintedWallTexture('#475569', 'rgba(255,255,255,0.08)', true, 3, 1),
    }));
    wall.position.set(0, 2.6, -2.6);
    airportGroup.add(wall);

    const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshBasicMaterial({ color: '#38BDF8' }));
    windowGlass.position.set(-4.2, 2.8, -2.42);
    airportGroup.add(windowGlass);

    const gateSign = makeBox(2.2, 0.85, 0.14, new THREE.MeshStandardMaterial({
      map: createScreenTexture('GATE B12', 'PARIS CDG TERMINAL 1', '#FACC15', '#0F172A'),
      emissive: '#CA8A04',
      emissiveIntensity: 0.3,
    }));
    gateSign.position.set(-1.5, 3.6, -2.35);
    airportGroup.add(gateSign);

    const deniedScreen = makeBox(2.1, 1.2, 0.14, new THREE.MeshStandardMaterial({
      map: createScreenTexture('PASSPORT DENIED', 'STATUS: TRANSIT LOCK', '#EF4444', '#2A070B'),
      emissive: '#DC2626',
      emissiveIntensity: 0.45,
    }));
    deniedScreen.position.set(2.5, 2.2, -2.35);
    airportGroup.add(deniedScreen);

    const bench = makeBox(2.4, 0.45, 0.9, new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.4 }));
    bench.position.set(-2.2, 0.45, -1.0);
    airportGroup.add(bench);

    const suitcase = makeBox(0.7, 0.85, 0.35, new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.7 }));
    suitcase.position.set(-0.6, 0.42, -0.8);
    airportGroup.add(suitcase);
  }

  // 4. TIBET PLANES
  const airliner = new THREE.Group();
  {
    const floor = makeBox(12, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#334155', '#1E293B', 6, 3),
      roughness: 0.7,
    }), false, true, false);
    floor.position.set(1.5, -0.15, 0);
    tibetGroup.add(floor);

    const cabinWall = makeBox(7, 5.0, 0.3, new THREE.MeshStandardMaterial({
      map: createPaintedWallTexture('#E2E8F0', 'rgba(148,163,184,0.18)', true, 2, 1),
    }));
    cabinWall.position.set(-1.0, 2.5, -2.5);
    tibetGroup.add(cabinWall);

    const radarScreen = makeBox(2.2, 1.2, 0.14, new THREE.MeshStandardMaterial({
      map: createScreenTexture('NO-FLY ZONE', 'ALTITUDE: 35,000 FT', '#EF4444', '#090D16'),
      emissive: '#DC2626',
      emissiveIntensity: 0.4,
    }));
    radarScreen.position.set(-0.6, 2.3, -2.28);
    tibetGroup.add(radarScreen);

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 12), new THREE.MeshStandardMaterial({ color: '#F8FAFC', metalness: 0.5 }));
    fuselage.rotation.z = Math.PI / 2;
    const wings = makeBox(0.35, 0.04, 1.6, new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.5 }), true, false, false);
    airliner.add(fuselage, wings);
    airliner.position.set(4.5, 3.6, -1.2);
    tibetGroup.add(airliner);

    const rockMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 });
    for (const [mx, mh, mz] of [
      [3.2, 2.4, -1.4],
      [4.5, 3.2, -1.2],
      [5.7, 2.6, -1.6],
    ]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(1.1, mh, 5), rockMat);
      peak.position.set(mx, mh / 2, mz);
      peak.castShadow = true;
      tibetGroup.add(peak);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, mh * 0.38, 5), snowMat);
      cap.position.set(mx, mh * 0.82, mz);
      tibetGroup.add(cap);
    }
  }

  // 5. KURZGESAGT COSMIC PLANET & MAGNETIC SHIELD (Zero Black Hole — Detailed Magnetosphere!)
  const kurzRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.06, 16, 64), new THREE.MeshBasicMaterial({ color: '#38BDF8' }));
  const kurzRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.05, 16, 64), new THREE.MeshBasicMaterial({ color: '#EC4899' }));
  const solarParticles: THREE.Mesh[] = [];
  {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 48, 48),
      new THREE.MeshStandardMaterial({ map: createEarthMapTexture(), roughness: 0.48, metalness: 0.1 })
    );
    kurzgesagtGroup.add(planet);

    // Atmospheric Fresnel Glow + Polar Aurora Rings
    kurzgesagtGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.42, 48, 48), createAtmosphereMaterial('#38BDF8')));
    for (const py of [1.18, -1.18]) {
      const aurora = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.045, 12, 36),
        new THREE.MeshBasicMaterial({ color: '#22C55E', transparent: true, opacity: 0.85 })
      );
      aurora.rotation.x = Math.PI / 2;
      aurora.position.y = py;
      kurzgesagtGroup.add(aurora);
    }

    // 3D Magnetosphere Field Arcs (North -> South Pole)
    const fieldMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.55 });
    for (let f = 0; f < 4; f++) {
      const angle = (f / 4) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const fieldCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(cos * 0.35, 1.22, sin * 0.35),
        new THREE.Vector3(cos * 2.8, 0.0, sin * 2.8),
        new THREE.Vector3(cos * 0.35, -1.22, sin * 0.35)
      );
      kurzgesagtGroup.add(new THREE.Mesh(new THREE.TubeGeometry(fieldCurve, 32, 0.03, 8, false), fieldMat));
    }

    kurzRing1.rotation.x = 1.2;
    kurzRing2.rotation.x = -1.1;
    kurzRing2.rotation.y = 0.4;
    kurzgesagtGroup.add(kurzRing1, kurzRing2);

    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#FACC15' })
    );
    sunOrb.position.set(-3.2, 2.2, -1.5);
    kurzgesagtGroup.add(sunOrb);

    const colors = ['#FACC15', '#38BDF8', '#EC4899', '#22C55E'];
    for (let i = 0; i < 36; i++) {
      const sat = new THREE.Mesh(
        new THREE.SphereGeometry(0.07 + (i % 3) * 0.025, 12, 12),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
      );
      solarParticles.push(sat);
      kurzgesagtGroup.add(sat);
    }
  }

  // 6. GEO GLOBE (8K-feel Earth + Fresnel Atmosphere + Cloud Layer + Contrail!)
  const globePivot = new THREE.Group();
  const cloudLayer = new THREE.Mesh(
    new THREE.SphereGeometry(1.69, 36, 36),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.14, roughness: 0.9 })
  );
  const arcCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-1.1, 0.7, 1.1),
    new THREE.Vector3(0.0, 2.35, 0.6),
    new THREE.Vector3(1.15, 0.6, 1.05)
  );
  const jetMarker = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 8), new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
  const gpsSatellite = new THREE.Group();
  const pinShockwave = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.18, 24),
    new THREE.MeshBasicMaterial({ color: '#F87171', transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  {
    globePivot.add(new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 48, 48),
      new THREE.MeshStandardMaterial({ map: createEarthMapTexture(), roughness: 0.45, metalness: 0.12 })
    ));
    globePivot.add(cloudLayer);
    globePivot.add(new THREE.Mesh(new THREE.SphereGeometry(1.82, 48, 48), createAtmosphereMaterial('#38BDF8')));
    globePivot.add(new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 48, 0.045, 8, false), new THREE.MeshBasicMaterial({ color: '#FACC15' })));
    globePivot.add(jetMarker);

    // Orbiting GPS Satellite + Solar Panels
    const satBody = makeBox(0.16, 0.16, 0.22, new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.85 }));
    const satPanels = makeBox(0.65, 0.02, 0.16, new THREE.MeshStandardMaterial({ color: '#2563EB', metalness: 0.6 }));
    gpsSatellite.add(satBody, satPanels);
    geoGlobeGroup.add(gpsSatellite);
    globePivot.add(pinShockwave);
    pinShockwave.position.set(1.15, 0.6, 1.05);
    pinShockwave.lookAt(2.3, 1.2, 2.1);

    const pinMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
    for (const [px, py, pz] of [
      [-1.1, 0.7, 1.1],
      [1.15, 0.6, 1.05],
    ]) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), pinMat);
      pin.position.set(px, py, pz);
      globePivot.add(pin);
    }

    geoGlobeGroup.add(globePivot);
  }

  // 7. ZACK D. FILMS 3D (PBR Titanium Valve + Bernoulli Physics Flow!)
  const zackCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 24, 24),
    new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#DC2626', emissiveIntensity: 0.7, roughness: 0.22 })
  );
  const leafletLeft = makeBox(0.65, 0.08, 0.45, new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.95, roughness: 0.12 }));
  const leafletRight = makeBox(0.65, 0.08, 0.45, new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.95, roughness: 0.12 }));
  const zackCells: THREE.Mesh[] = [];
  const pressureWave = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.035, 12, 32),
    new THREE.MeshBasicMaterial({ color: '#FCA5A5', transparent: true, opacity: 0.75 })
  );
  {
    pressureWave.rotation.x = Math.PI / 2;
    zackGroup.add(pressureWave);
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 2.5, 36, 1, true, 0, Math.PI * 1.4),
      new THREE.MeshPhysicalMaterial({ color: '#94A3B8', transparent: true, opacity: 0.34, roughness: 0.1, metalness: 0.2, clearcoat: 1.0, side: THREE.DoubleSide })
    );
    shell.position.y = 0.45;
    zackGroup.add(shell);

    const pipeMat = new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.4, metalness: 0.25 });
    const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.2, 24), pipeMat);
    topPipe.position.y = 2.0;
    const botPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.62, 1.2, 24), pipeMat);
    botPipe.position.y = -0.8;
    zackGroup.add(topPipe, botPipe);

    // Arterial Ribbed Rings
    for (const ry of [-0.5, 1.4, 1.8]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 12, 32), pipeMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      zackGroup.add(rib);
    }

    zackCore.position.y = 0.45;
    zackGroup.add(zackCore);

    const gateRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.09, 16, 36),
      new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.92, roughness: 0.14 })
    );
    gateRing.position.y = 0.45;
    gateRing.rotation.x = Math.PI / 2;
    zackGroup.add(gateRing);

    leafletLeft.position.set(-0.35, 0.45, 0);
    leafletRight.position.set(0.35, 0.45, 0);
    zackGroup.add(leafletLeft, leafletRight);

    const cellMat = new THREE.MeshPhysicalMaterial({ color: '#EF4444', emissive: '#B91C1C', emissiveIntensity: 0.45, roughness: 0.15, clearcoat: 0.8 });
    for (let i = 0; i < 16; i++) {
      const cell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), cellMat);
      zackCells.push(cell);
      zackGroup.add(cell);
    }

    const gaugeScreen = makeBox(1.6, 0.9, 0.1, new THREE.MeshStandardMaterial({
      map: createScreenTexture('120 / 80 mmHg', 'VALVE SEAL: 100%', '#EF4444', '#1E0608'),
      emissive: '#B91C1C',
      emissiveIntensity: 0.35,
    }));
    gaugeScreen.position.set(0, 1.5, -1.8);
    zackGroup.add(gaugeScreen);

    const studioFloor = makeBox(10, 0.2, 10, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#1E293B', '#0F172A', 6, 6),
      roughness: 0.35,
    }), false, true, false);
    studioFloor.position.y = -1.2;
    zackGroup.add(studioFloor);

    const zackLight = new THREE.PointLight('#F87171', 8, 8);
    zackLight.position.set(0, 0.5, 2.2);
    zackGroup.add(zackLight);
  }

  // 8. PRIMAL SPACE (Gold Kapton Foil + Thruster Plume + Lunar Regolith Dust!)
  const thrusterPlume = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.0, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  );
  const lunarDish = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.14, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.9, roughness: 0.15, side: THREE.DoubleSide })
  );
  const regolithDust: THREE.Mesh[] = [];
  {
    lunarDish.position.set(0.55, 2.75, 0.3);
    lunarDish.rotation.z = -0.6;
    primalGroup.add(lunarDish);

    const dustMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.95 });
    for (let d = 0; d < 16; d++) {
      const speck = new THREE.Mesh(new THREE.DodecahedronGeometry(0.06, 0), dustMat);
      regolithDust.push(speck);
      primalGroup.add(speck);
    }
    const gridFloor = makeBox(12, 0.2, 12, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#334155', '#1E293B', 6, 6),
      roughness: 0.75,
    }), false, true, false);
    gridFloor.position.y = -0.1;
    primalGroup.add(gridFloor);

    const landerBody = makeBox(1.5, 1.2, 1.5, new THREE.MeshStandardMaterial({
      map: createGoldFoilTexture(),
      metalness: 0.85,
      roughness: 0.22,
    }));
    landerBody.position.set(0, 1.3, 0);
    primalGroup.add(landerBody);

    thrusterPlume.position.set(0, 0.35, 0);
    primalGroup.add(thrusterPlume);

    const legMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.7, roughness: 0.3 });
    for (const [lx, lz] of [
      [-0.95, -0.95],
      [0.95, -0.95],
      [-0.95, 0.95],
      [0.95, 0.95],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8), legMat);
      leg.position.set(lx * 0.78, 0.58, lz * 0.78);
      leg.rotation.z = lx > 0 ? -0.35 : 0.35;
      leg.rotation.x = lz > 0 ? 0.35 : -0.35;
      primalGroup.add(leg);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 12), legMat);
      pad.position.set(lx, 0.04, lz);
      primalGroup.add(pad);
    }

    const moduleTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.9, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.78, roughness: 0.25 })
    );
    moduleTop.position.set(0, 2.3, 0);
    moduleTop.castShadow = true;
    primalGroup.add(moduleTop);

    const telemetry = makeBox(2.2, 1.2, 0.1, new THREE.MeshStandardMaterial({
      map: createScreenTexture('AGC RAM: 4 KB', 'ALARM 1202 HANDLED', '#38BDF8', '#020617'),
      emissive: '#0284C7',
      emissiveIntensity: 0.5,
    }));
    telemetry.position.set(0, 1.7, -2.2);
    primalGroup.add(telemetry);
  }

  // --- STICKMAN 2D PLANES + GROUNDED CONTACT SHADOW DISCS ---
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    color: '#020617',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const heroShadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), shadowDiscMat);
  heroShadowDisc.rotation.x = -Math.PI / 2;
  scene.add(heroShadowDisc);

  const secShadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), shadowDiscMat);
  secShadowDisc.rotation.x = -Math.PI / 2;
  secShadowDisc.visible = false;
  scene.add(secShadowDisc);

  const heroInit: StickmanDrawOptions = {
    torsoColor: '#F97316',
    hairStyle: 'tuft',
    eyeMode: 'normal',
    mouthMode: 'smile',
    pose: 'idle',
    phase: 0,
  };
  const heroCanvasTex = createStickmanTexture(heroInit);
  const heroMat = new THREE.MeshStandardMaterial({
    map: heroCanvasTex.texture,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const heroMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.0), heroMat);
  heroMesh.castShadow = true;
  scene.add(heroMesh);

  const secInit: StickmanDrawOptions = {
    torsoColor: '#1E3A8A',
    hairStyle: 'cap',
    badge: 'GUARD',
    eyeMode: 'normal',
    mouthMode: 'smile',
    pose: 'idle',
    phase: 0,
  };
  const secCanvasTex = createStickmanTexture(secInit);
  const secMat = new THREE.MeshStandardMaterial({
    map: secCanvasTex.texture,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const secMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.0), secMat);
  secMesh.castShadow = true;
  secMesh.visible = false;
  scene.add(secMesh);

  let currentStory: StoryPreset = initialStory;

  function applyVisibilityForStory(story: StoryPreset) {
    const isSpace = story.id === 'space-flush';
    const isCliff = story.id === 'cliff-boulder';
    const isAirport = story.id === 'airport-man';
    const isTibet = story.id === 'tibet-planes';
    const isPrison = story.style === 'ricks-clips' && !isSpace && !isCliff && !isAirport && !isTibet;

    prisonGroup.visible = isPrison;
    spaceGroup.visible = story.style === 'ricks-clips' && isSpace;
    cliffGroup.visible = story.style === 'ricks-clips' && isCliff;
    airportGroup.visible = story.style === 'ricks-clips' && isAirport;
    tibetGroup.visible = story.style === 'ricks-clips' && isTibet;
    kurzgesagtGroup.visible = story.style === 'kurzgesagt';
    geoGlobeGroup.visible = story.style === 'geo-globe';
    zackGroup.visible = story.style === 'zack-d-films';
    primalGroup.visible = story.style === 'primal-space';

    godRay.visible = story.style === 'ricks-clips' || story.style === 'primal-space';
    dustParticles.visible = story.style === 'ricks-clips';
    starField.visible =
      story.style === 'kurzgesagt' ||
      story.style === 'geo-globe' ||
      story.style === 'primal-space' ||
      isSpace;

    const bgByStyle: Record<StoryPreset['style'], string> = {
      'ricks-clips': isSpace ? '#061126' : isCliff ? '#3B2314' : isTibet ? '#0F172A' : '#0B1220',
      kurzgesagt: '#09051A',
      'geo-globe': '#020B18',
      'zack-d-films': '#0B1120',
      'primal-space': '#020617',
    };
    scene.background = new THREE.Color(bgByStyle[story.style]);
  }

  applyVisibilityForStory(currentStory);

  const lookTarget = new THREE.Vector3();

  function getActiveShot(tSeconds: number): { shot: ShotSpec; localAlpha: number } {
    const clamped = Math.max(0, Math.min(tSeconds, currentStory.durationSec - 0.001));
    const shot =
      currentStory.shots.find((s) => clamped >= s.startTime && clamped < s.endTime) ||
      currentStory.shots[currentStory.shots.length - 1];
    const span = Math.max(0.01, shot.endTime - shot.startTime);
    const localAlpha = Math.max(0, Math.min(1, (clamped - shot.startTime) / span));
    return { shot, localAlpha };
  }

  function renderAtTime(tSeconds: number): StudioFrameState {
    const { shot, localAlpha } = getActiveShot(tSeconds);

    const ease = 1 - Math.pow(1 - localAlpha, 2.2);
    const isDramatic = shot.act.includes('TWIST') || shot.hero.pose === 'panic';
    const shakeX = isDramatic ? Math.sin(tSeconds * 34) * 0.035 : 0;
    const shakeY = isDramatic ? Math.cos(tSeconds * 29) * 0.025 : 0;

    camera.fov = isDramatic ? THREE.MathUtils.lerp(50, 45, ease) : 50;
    camera.updateProjectionMatrix();

    camera.position.set(
      THREE.MathUtils.lerp(shot.startPos[0], shot.endPos[0], ease) + shakeX,
      THREE.MathUtils.lerp(shot.startPos[1], shot.endPos[1], ease) + shakeY,
      THREE.MathUtils.lerp(shot.startPos[2], shot.endPos[2], ease)
    );
    lookTarget.set(
      THREE.MathUtils.lerp(shot.startLookAt[0], shot.endLookAt[0], ease),
      THREE.MathUtils.lerp(shot.startLookAt[1], shot.endLookAt[1], ease),
      THREE.MathUtils.lerp(shot.startLookAt[2], shot.endLookAt[2], ease)
    );
    camera.lookAt(lookTarget);
    if (shot.rollDeg) {
      camera.rotation.z += THREE.MathUtils.degToRad(shot.rollDeg);
    }

    dustParticles.rotation.y = tSeconds * 0.04;
    starField.rotation.y = tSeconds * 0.02;
    hangingLamp.rotation.z = Math.sin(tSeconds * 1.8) * 0.07;
    airliner.position.x = 3.0 + ((tSeconds * 0.4) % 3.5);
    airliner.position.y = 3.6 + Math.sin(tSeconds * 3.1) * 0.12;
    airliner.rotation.z = Math.sin(tSeconds * 2.4) * 0.08;

    // Kurzgesagt Cosmic Planet & Magnetic Shield Particles (No Black Hole!)
    kurzRing1.rotation.z = tSeconds * 0.45;
    kurzRing2.rotation.z = -tSeconds * 0.35;
    snakeHead.position.x = 0.2 + Math.sin(tSeconds * 5.2) * 0.18;
    thoughtGroup.visible = shot.act.includes('THOUGHTS');
    for (let i = 0; i < solarParticles.length; i++) {
      const flow = (tSeconds * 0.32 + i / solarParticles.length) % 1;
      const sx = THREE.MathUtils.lerp(-3.5, 3.5, flow);
      const deflect = Math.abs(sx) < 1.8 ? (i % 2 === 0 ? 1 : -1) * (1.8 - Math.abs(sx)) * 0.9 : 0;
      solarParticles[i].position.set(sx, ((i % 7) - 3) * 0.35 + deflect, Math.sin(i * 1.4) * 0.8);
    }

    // Geo Globe + Cloud Layer + Jet + GPS Satellite + Pin Shockwave
    globePivot.rotation.y = tSeconds * 0.25;
    cloudLayer.rotation.y = tSeconds * 0.08;
    const jetT = (tSeconds * 0.22) % 1;
    jetMarker.position.copy(arcCurve.getPoint(jetT));
    jetMarker.lookAt(arcCurve.getPoint(Math.min(1, jetT + 0.02)));

    const satAngle = tSeconds * 0.9;
    gpsSatellite.position.set(Math.cos(satAngle) * 2.45, Math.sin(satAngle) * 1.1, Math.sin(satAngle) * 2.1);
    gpsSatellite.lookAt(0, 0, 0);
    const waveScale = 1 + ((tSeconds * 1.4) % 1) * 2.2;
    pinShockwave.scale.set(waveScale, waveScale, 1);

    // Primal Space Thruster Pulse + Regolith Dust Plume + Rotating Dish
    thrusterPlume.scale.set(1, 0.85 + Math.sin(tSeconds * 28) * 0.18, 1);
    lunarDish.rotation.y = tSeconds * 0.8;
    for (let d = 0; d < regolithDust.length; d++) {
      const p = (tSeconds * 0.9 + d / regolithDust.length) % 1;
      const a = (d / regolithDust.length) * Math.PI * 2;
      const r = 0.2 + p * 2.2;
      regolithDust[d].position.set(Math.cos(a) * r, 0.06 + Math.sin(p * Math.PI) * 0.32, Math.sin(a) * r);
    }

    // Parabolic Gravity Physics on Flying Dirt Chunks
    const isDigging = shot.hero.pose === 'dig';
    for (let i = 0; i < dirtChunks.length; i++) {
      dirtChunks[i].visible = isDigging;
      if (isDigging) {
        const arc = (tSeconds * 1.8 + i * 0.16) % 1;
        dirtChunks[i].position.set(
          0.35 + arc * 0.75 + (i % 2) * 0.15,
          0.15 + 3.2 * arc * (1 - arc),
          0.2 - arc * 0.45
        );
        dirtChunks[i].rotation.set(tSeconds * 5 + i, tSeconds * 3, 0);
      }
    }

    // Fluttering 3D Cash Bills in Bank Vault
    const showCash = shot.act.includes('VAULT') || shot.act.includes('PAYOFF');
    for (let b = 0; b < flyingBills.length; b++) {
      flyingBills[b].visible = showCash;
      if (showCash) {
        const fall = (tSeconds * 0.45 + b * 0.12) % 1;
        flyingBills[b].position.set(
          9.4 + (b % 4) * 0.45 + Math.sin(tSeconds * 3 + b) * 0.25,
          3.2 - fall * 3.0,
          0.2 + Math.cos(tSeconds * 2 + b) * 0.35
        );
        flyingBills[b].rotation.set(tSeconds * 2.5 + b, tSeconds * 1.8, Math.sin(tSeconds * 4 + b) * 0.6);
      }
    }

    vaultDoorWheel.rotation.z = tSeconds * 0.45;
    suctionFan.rotation.y = tSeconds * 8.5;
    cctvLed.visible = Math.floor(tSeconds * 2) % 2 === 0;
    sirenLight.intensity = shot.act.includes('PAYOFF') || shot.act.includes('VAULT')
      ? Math.max(0, Math.sin(tSeconds * 10) * 14)
      : 0;

    // Zero-G Droplet Physics -> Vortex Suction into Toilet on Act 05
    const isVacuum = shot.act.includes('VACUUM');
    for (let i = 0; i < spaceDroplets.length; i++) {
      if (isVacuum) {
        const pull = (tSeconds * 0.9 + i * 0.12) % 1;
        const r = THREE.MathUtils.lerp(1.4, 0.08, pull);
        const a = pull * 10 + i;
        spaceDroplets[i].position.set(5.0 + Math.cos(a) * r, THREE.MathUtils.lerp(2.5, 1.3, pull), -0.5 + Math.sin(a) * r);
      } else {
        spaceDroplets[i].position.y = 1.65 + Math.sin(tSeconds * 2.2 + i) * 0.38;
        spaceDroplets[i].position.x = -0.8 + i * 0.5 + Math.cos(tSeconds * 1.3 + i) * 0.12;
        spaceDroplets[i].position.z = 0.6;
      }
    }

    // Zack D. Films Valve Leaflets + Pressure Wave + Bernoulli Blood Flow
    const beatCycle = (tSeconds * 1.6) % 1;
    const openAngle = beatCycle < 0.45 ? Math.sin((beatCycle / 0.45) * Math.PI) * 0.75 : 0;
    leafletLeft.rotation.z = openAngle;
    pressureWave.position.y = THREE.MathUtils.lerp(0.45, 2.2, beatCycle);
    const pwScale = 1 + beatCycle * 0.35;
    pressureWave.scale.set(pwScale, pwScale, 1);
    leafletRight.rotation.z = -openAngle;
    const pulse = 1 + (beatCycle < 0.3 ? Math.sin((beatCycle / 0.3) * Math.PI) * 0.18 : 0);
    zackCore.scale.set(pulse, pulse, pulse);

    for (let i = 0; i < zackCells.length; i++) {
      const flow = (tSeconds * 0.55 + i / zackCells.length) % 1;
      // Bernoulli pinch: narrow radius near y=0.45 valve throat
      const yPos = THREE.MathUtils.lerp(-1.2, 2.1, flow);
      const distFromValve = Math.abs(yPos - 0.45);
      const radius = 0.22 + Math.min(0.28, distFromValve * 0.25);
      const angle = i * 1.4 + tSeconds * (1.8 - Math.min(0.8, distFromValve * 0.5));
      zackCells[i].position.set(Math.cos(angle) * radius, yPos, Math.sin(angle) * radius);
    }

    if (currentStory.style === 'ricks-clips') {
      heroMesh.visible = true;
      const isSpace = currentStory.id === 'space-flush';
      const isCliff = currentStory.id === 'cliff-boulder';
      const isAirport = currentStory.id === 'airport-man';
      const isTibet = currentStory.id === 'tibet-planes';
      heroShadowDisc.visible = !isCliff;

      drawStickmanToCanvas(heroCanvasTex.canvas, {
        torsoColor: isSpace ? '#F8FAFC' : isCliff ? '#0284C7' : isAirport ? '#0EA5E9' : isTibet ? '#10B981' : '#F97316',
        outfit: isSpace ? 'astronaut' : isCliff ? 'traveler' : isAirport ? 'traveler' : isTibet ? 'traveler' : 'prisoner',
        hairStyle: isSpace ? 'helmet' : 'tuft',
        eyeMode: shot.hero.eyeMode,
        mouthMode: shot.hero.mouthMode,
        pose: shot.hero.pose,
        phase: (tSeconds * 1.4) % 1,
        prop: shot.hero.prop || 'none',
      });
      heroCanvasTex.texture.needsUpdate = true;
      heroMesh.position.set(shot.hero.x, shot.hero.y, shot.hero.z);
      heroShadowDisc.position.set(shot.hero.x, shot.hero.y - 1.42, shot.hero.z);

      if (shot.secondary && shot.secondary.visible) {
        secMesh.visible = true;
        secShadowDisc.visible = !isCliff;
        drawStickmanToCanvas(secCanvasTex.canvas, {
          torsoColor: shot.secondary.torsoColor,
          outfit: isCliff ? 'dress' : shot.secondary.hairStyle === 'pilot' ? 'pilot' : 'guard',
          hairStyle: shot.secondary.hairStyle,
          badge: shot.secondary.badge,
          eyeMode: shot.secondary.eyeMode,
          mouthMode: shot.secondary.mouthMode,
          pose: shot.secondary.pose,
          phase: (tSeconds * 1.2 + 0.35) % 1,
        });
        secCanvasTex.texture.needsUpdate = true;
        secMesh.position.set(shot.secondary.x, shot.secondary.y, shot.secondary.z);
        secShadowDisc.position.set(shot.secondary.x, shot.secondary.y - 1.42, shot.secondary.z);
      } else {
        secMesh.visible = false;
        secShadowDisc.visible = false;
      }
    } else {
      heroMesh.visible = false;
      secMesh.visible = false;
      heroShadowDisc.visible = false;
      secShadowDisc.visible = false;
    }

    renderer.render(scene, camera);

    return {
      timeSec: Math.max(0, Math.min(tSeconds, currentStory.durationSec)),
      durationSec: currentStory.durationSec,
      caption: shot.caption,
      narration: shot.narration,
      act: shot.act,
      shotId: shot.id,
      shotProgress: localAlpha,
      shotDurationSec: Math.max(0.5, shot.endTime - shot.startTime),
    };
  }

  return {
    renderAtTime,
    setStory: (story: StoryPreset) => {
      currentStory = story;
      applyVisibilityForStory(story);
    },
    dispose: () => {
      pmrem.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}
