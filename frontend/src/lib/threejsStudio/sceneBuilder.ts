import * as THREE from 'three';
import {
  createCheckerFloorTexture,
  createPaintedWallTexture,
  createScreenTexture,
  createSoilStrataTexture,
} from './painterlyTextures';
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
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 })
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
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B1220');
  scene.fog = new THREE.Fog('#0B1220', 14, 34);

  const camera = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.1, 100);

  // Studio Three-Point + Volumetric Lighting
  const hemi = new THREE.HemisphereLight('#7DD3FC', '#1E293B', 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF4E0', 2.45);
  keyLight.position.set(5, 9, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -12;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#38BDF8', 0.95);
  rimLight.position.set(-6, 5, -4);
  scene.add(rimLight);

  // Volumetric Window God-Ray Cone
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

  // Environment Roots for all 5 Channel Styles
  const prisonGroup = new THREE.Group();
  const spaceGroup = new THREE.Group();
  const kurzgesagtGroup = new THREE.Group();
  const geoGlobeGroup = new THREE.Group();
  const zackGroup = new THREE.Group();
  const primalGroup = new THREE.Group();

  scene.add(prisonGroup, spaceGroup, kurzgesagtGroup, geoGlobeGroup, zackGroup, primalGroup);

  // 1. RICK'S CLIPS: PRISON -> CUTAWAY -> BANK VAULT
  {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#D1D5DB', '#64748B', 6, 3),
      roughness: 0.72,
    });
    const prisonFloor = makeBox(10, 0.3, 6, floorMat, false, true, false);
    prisonFloor.position.set(0, -0.15, 0);
    prisonGroup.add(prisonFloor);

    const wallMat = new THREE.MeshStandardMaterial({
      map: createPaintedWallTexture('#64748B', 'rgba(255,255,255,0.08)', true, 2, 1),
      roughness: 0.85,
    });
    const backWall = makeBox(10, 5.2, 0.3, wallMat);
    backWall.position.set(0, 2.6, -2.8);
    prisonGroup.add(backWall);

    const barMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.35 });
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.8, 10), barMat);
      bar.position.set(i * 0.55 - 1.5, 2.4, 2.5);
      bar.castShadow = true;
      prisonGroup.add(bar);
    }

    const bed = makeBox(2.4, 0.45, 1.1, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 }));
    bed.position.set(-2.5, 0.45, -1.6);
    prisonGroup.add(bed);

    const soilBlock = makeBox(9.0, 3.2, 3.6, new THREE.MeshStandardMaterial({
      map: createSoilStrataTexture(),
      roughness: 0.95,
    }));
    soilBlock.position.set(4.5, -1.6, -1.2);
    prisonGroup.add(soilBlock);

    const tunnelVoid = makeBox(7.2, 1.35, 0.8, new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 1 }));
    tunnelVoid.position.set(4.5, -1.65, 0.68);
    prisonGroup.add(tunnelVoid);

    const vaultFloor = makeBox(7, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#FEF08A', '#CA8A04', 4, 3),
      roughness: 0.35,
      metalness: 0.25,
    }), false, true, false);
    vaultFloor.position.set(10.5, -0.15, 0);
    prisonGroup.add(vaultFloor);

    const vaultWall = makeBox(7, 5.2, 0.3, new THREE.MeshStandardMaterial({
      map: createPaintedWallTexture('#334155', 'rgba(250,204,21,0.10)', true, 2, 1),
      metalness: 0.4,
      roughness: 0.45,
    }));
    vaultWall.position.set(10.5, 2.6, -2.8);
    prisonGroup.add(vaultWall);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.75, roughness: 0.25 });
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const bar = makeBox(0.75, 0.32, 0.45, goldMat);
        bar.position.set(11.3 + col * 0.82, 0.16 + row * 0.34, -1.2);
        prisonGroup.add(bar);
      }
    }

    const vaultPoint = new THREE.PointLight('#FDE047', 12, 9);
    vaultPoint.position.set(10.2, 3.2, 0.5);
    prisonGroup.add(vaultPoint);
  }

  // 2. RICK'S CLIPS: ZERO-G SPACECRAFT CABIN
  {
    const cabinFloor = makeBox(12, 0.3, 6, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#E2E8F0', '#94A3B8', 6, 3),
      roughness: 0.55,
    }), false, true, false);
    cabinFloor.position.set(2.5, -0.15, 0);
    spaceGroup.add(cabinFloor);

    const cabinWall = makeBox(12, 5.4, 0.3, new THREE.MeshStandardMaterial({
      map: createPaintedWallTexture('#CBD5E1', 'rgba(56,189,248,0.12)', true, 3, 1),
      roughness: 0.5,
    }));
    cabinWall.position.set(2.5, 2.7, -2.6);
    spaceGroup.add(cabinWall);

    const screenMesh = makeBox(2.4, 1.35, 0.14, new THREE.MeshStandardMaterial({
      map: createScreenTexture('GRAVITY: 0.00 G', 'SUCTION MODE: ARMED', '#38BDF8', '#061529'),
      emissive: '#0EA5E9',
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }));
    screenMesh.position.set(2.4, 2.05, -2.36);
    spaceGroup.add(screenMesh);

    const toiletBase = makeBox(1.2, 1.3, 1.2, new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.55, roughness: 0.3 }));
    toiletBase.position.set(5.0, 0.65, -0.5);
    spaceGroup.add(toiletBase);

    const hose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 2.0, 12),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.4 })
    );
    hose.position.set(5.5, 1.7, -0.6);
    hose.rotation.z = -0.35;
    hose.castShadow = true;
    spaceGroup.add(hose);

    const dropletMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 6; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 2) * 0.07, 16, 16), dropletMat);
      drop.position.set(-0.6 + i * 0.55, 1.8 + Math.sin(i) * 0.6, 0.6);
      drop.castShadow = true;
      spaceGroup.add(drop);
    }
  }

  // 3. KURZGESAGT STYLE: COSMIC VECTOR SPHERES & ORBITAL RINGS
  const kurzRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.14, 16, 64),
    new THREE.MeshBasicMaterial({ color: '#F59E0B' })
  );
  {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 32, 32),
      new THREE.MeshBasicMaterial({ color: '#090D16' })
    );
    kurzgesagtGroup.add(core);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.06, 16, 64),
      new THREE.MeshBasicMaterial({ color: '#EC4899' })
    );
    kurzgesagtGroup.add(glowRing);

    kurzRing.rotation.x = 1.15;
    kurzgesagtGroup.add(kurzRing);

    const colors = ['#38BDF8', '#A855F7', '#22C55E', '#F43F5E'];
    for (let i = 0; i < 8; i++) {
      const sat = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 + (i % 3) * 0.06, 20, 20),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4 })
      );
      const angle = (i / 8) * Math.PI * 2;
      sat.position.set(Math.cos(angle) * 3.1, Math.sin(angle) * 1.4, Math.sin(angle * 2) * 1.1);
      kurzgesagtGroup.add(sat);
    }
  }

  // 4. GEO GLOBE MAP STYLE: 3D EARTH + ARCS + PULSING PINS
  const globePivot = new THREE.Group();
  {
    const ocean = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 36, 36),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.55, metalness: 0.1 })
    );
    globePivot.add(ocean);

    const landMat = new THREE.MeshStandardMaterial({ color: '#22C55E', roughness: 0.75 });
    const landOffsets: [number, number, number, number][] = [
      [0.6, 0.9, 1.3, 0.52],
      [-0.8, 0.5, 1.35, 0.48],
      [0.1, -0.6, 1.5, 0.44],
      [-0.4, 1.25, 0.9, 0.4],
    ];
    for (const [lx, ly, lz, r] of landOffsets) {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 16), landMat);
      patch.position.set(lx, ly, lz);
      globePivot.add(patch);
    }

    // Glowing Great-Circle Flight Arc
    const arcCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-1.1, 0.7, 1.1),
      new THREE.Vector3(0.0, 2.35, 0.6),
      new THREE.Vector3(1.15, 0.6, 1.05)
    );
    const arcMesh = new THREE.Mesh(
      new THREE.TubeGeometry(arcCurve, 32, 0.045, 8, false),
      new THREE.MeshBasicMaterial({ color: '#FACC15' })
    );
    globePivot.add(arcMesh);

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

  // 5. ZACK D. FILMS 3D: GLOSSY X-RAY CUTAWAY + PULSING CORE
  const zackCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 24),
    new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#DC2626', emissiveIntensity: 0.65, roughness: 0.25 })
  );
  {
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 2.4, 28, 1, true, 0, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        transparent: true,
        opacity: 0.45,
        roughness: 0.15,
        metalness: 0.3,
        side: THREE.DoubleSide,
      })
    );
    shell.position.y = 0.4;
    zackGroup.add(shell);

    zackCore.position.y = 0.4;
    zackGroup.add(zackCore);

    const gateRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.08, 16, 32),
      new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.85, roughness: 0.2 })
    );
    gateRing.position.y = 0.4;
    gateRing.rotation.x = Math.PI / 2;
    zackGroup.add(gateRing);

    const studioFloor = makeBox(10, 0.2, 10, new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4 }), false, true, false);
    studioFloor.position.y = -1.0;
    zackGroup.add(studioFloor);
  }

  // 6. PRIMAL SPACE: AEROSPACE BLUEPRINT & LUNAR MODULE
  {
    const gridFloor = makeBox(12, 0.2, 12, new THREE.MeshStandardMaterial({
      map: createCheckerFloorTexture('#0F172A', '#1E293B', 6, 6),
      roughness: 0.6,
    }), false, true, false);
    gridFloor.position.y = -0.1;
    primalGroup.add(gridFloor);

    const landerBody = makeBox(1.5, 1.3, 1.5, new THREE.MeshStandardMaterial({
      color: '#FACC15',
      metalness: 0.7,
      roughness: 0.3,
    }), true, true, true);
    landerBody.position.set(0, 1.2, 0);
    primalGroup.add(landerBody);

    const moduleTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.9, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.65, roughness: 0.35 })
    );
    moduleTop.position.set(0, 2.25, 0);
    moduleTop.castShadow = true;
    primalGroup.add(moduleTop);

    const telemetry = makeBox(2.2, 1.2, 0.1, new THREE.MeshStandardMaterial({
      map: createScreenTexture('AGC RAM: 4 KB', 'ALARM 1202 HANDLED', '#38BDF8', '#020617'),
      emissive: '#0284C7',
      emissiveIntensity: 0.5,
    }));
    telemetry.position.set(0, 1.6, -2.2);
    primalGroup.add(telemetry);
  }

  // --- STICKMAN 2D PLANES ---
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
    const isSpacePreset = story.id === 'space-flush';
    prisonGroup.visible = story.style === 'ricks-clips' && !isSpacePreset;
    spaceGroup.visible = story.style === 'ricks-clips' && isSpacePreset;
    kurzgesagtGroup.visible = story.style === 'kurzgesagt';
    geoGlobeGroup.visible = story.style === 'geo-globe';
    zackGroup.visible = story.style === 'zack-d-films';
    primalGroup.visible = story.style === 'primal-space';
    godRay.visible = story.style === 'ricks-clips' || story.style === 'primal-space';

    const bgByStyle: Record<StoryPreset['style'], string> = {
      'ricks-clips': isSpacePreset ? '#061126' : '#0B1220',
      kurzgesagt: '#12082B',
      'geo-globe': '#041224',
      'zack-d-films': '#0F172A',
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

    const ease = 1 - Math.pow(1 - localAlpha, 2);
    camera.position.set(
      THREE.MathUtils.lerp(shot.startPos[0], shot.endPos[0], ease),
      THREE.MathUtils.lerp(shot.startPos[1], shot.endPos[1], ease),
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

    // Animate style-specific 3D props deterministically
    kurzRing.rotation.z = tSeconds * 0.7;
    globePivot.rotation.y = tSeconds * 0.28;
    const pulse = 1 + Math.sin(tSeconds * 5.2) * 0.12;
    zackCore.scale.set(pulse, pulse, pulse);

    // Stickmen are rendered in Rick's Clips 2.5D mode
    if (currentStory.style === 'ricks-clips') {
      heroMesh.visible = true;
      const isSpace = currentStory.id === 'space-flush';
      drawStickmanToCanvas(heroCanvasTex.canvas, {
        torsoColor: isSpace ? '#F8FAFC' : '#F97316',
        hairStyle: isSpace ? 'helmet' : 'tuft',
        eyeMode: shot.hero.eyeMode,
        mouthMode: shot.hero.mouthMode,
        pose: shot.hero.pose,
        phase: (tSeconds * 1.4) % 1,
        prop: shot.hero.prop || 'none',
      });
      heroCanvasTex.texture.needsUpdate = true;
      heroMesh.position.set(shot.hero.x, shot.hero.y, shot.hero.z);

      if (shot.secondary && shot.secondary.visible) {
        secMesh.visible = true;
        drawStickmanToCanvas(secCanvasTex.canvas, {
          torsoColor: shot.secondary.torsoColor,
          hairStyle: shot.secondary.hairStyle,
          badge: shot.secondary.badge,
          eyeMode: shot.secondary.eyeMode,
          mouthMode: shot.secondary.mouthMode,
          pose: shot.secondary.pose,
          phase: (tSeconds * 1.2 + 0.35) % 1,
        });
        secCanvasTex.texture.needsUpdate = true;
        secMesh.position.set(shot.secondary.x, shot.secondary.y, shot.secondary.z);
      } else {
        secMesh.visible = false;
      }
    } else {
      heroMesh.visible = false;
      secMesh.visible = false;
    }

    renderer.render(scene, camera);

    return {
      timeSec: Math.max(0, Math.min(tSeconds, currentStory.durationSec)),
      durationSec: currentStory.durationSec,
      caption: shot.caption,
      narration: shot.narration,
      act: shot.act,
      shotId: shot.id,
    };
  }

  return {
    renderAtTime,
    setStory: (story: StoryPreset) => {
      currentStory = story;
      applyVisibilityForStory(story);
    },
    dispose: () => {
      renderer.dispose();
    },
  };
}
