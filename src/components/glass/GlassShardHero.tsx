import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildRoundedShape,
  computeHeroLayout,
  computeHomographyMatrix3d,
  computeShardPolygons,
  createBackSliverData,
  createPrintedFaceGeometry,
  createShardExtrudeGeometry,
  insetPolygon,
  polygonCentroid,
  type HeroLayout,
  type Vec2,
} from './shardMath';
import {renderPanelCanvas, type HeroHoverState} from './glassCanvasTexture';

export interface GlassShardHeroProps {
  /** Called when clicking "Open your dech" (turns green #36d67e on hover) */
  onOpenStudio: () => void;
  /** Optional legacy callback kept for compatibility */
  onSignIn?: () => void;
  /** Optional legacy callback kept for compatibility */
  onNavigateNav?: (target: 'studio' | 'materials' | 'pricing') => void;
  /** Optional legacy label kept for compatibility */
  signInLabel?: string;
}

type HeroPhase = 'entering' | 'idle' | 'shattering' | 'shattered' | 'reassembling';

interface GlassShaderUniforms {
  uCursorWorld: {value: THREE.Vector3};
  uGlowRadius: {value: number};
  uGlowAlpha: {value: number};
}

interface PieceAnimState {
  id: string;
  index: number; // 0..4 = cells A..E
  staggerSec: number;
  group: THREE.Group;
  glassMesh: THREE.Mesh<THREE.ExtrudeGeometry, THREE.MeshPhysicalMaterial>;
  faceMesh: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
  hitMat: THREE.MeshPhysicalMaterial;
  uniforms: GlassShaderUniforms;
  // Base resting position relative to blockGroup
  restX: number;
  restY: number;
  // Hover spring state
  lift: number;
  liftVel: number;
  tipX: number;
  tipXVel: number;
  tipY: number;
  tipYVel: number;
  irid: number;
  envInt: number;
  // Shatter impulse trajectory
  shatterVx: number;
  shatterVy: number;
  shatterVz: number;
  shatterAxis: THREE.Vector3;
  shatterAngle: number;
}

const FIVE_TERMS = [
  {
    term: 'Iridescence',
    body: 'Thin-film interference shifts reflected light across violet and emerald bands as viewing angle changes, giving dark glass edges an optical sheen without tinting its core.',
  },
  {
    term: 'Index of refraction',
    body: 'Controls how sharply rays bend across the air-to-glass boundary and governs Fresnel reflection strength, rising smoothly from faint faces to bright hairline bevels.',
  },
  {
    term: 'Dispersion',
    body: 'Splits refracted wavelengths slightly apart by refractive index so high-contrast rims and internal cuts separate into subtle spectral fringes under overhead lighting.',
  },
  {
    term: 'Transmission',
    body: 'Describes the fraction of light passing cleanly through thick smoked glass rather than scattering on the surface, anchoring printed typography flush against the slab.',
  },
  {
    term: 'Roughness',
    body: 'Scatters specular reflections across micro-facets so flat faces catch soft charcoal ambient gradients while the polished clearcoat preserves crisp rim highlights.',
  },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') ||
      probe.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSw = /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSw;
  } catch {
    return true;
  }
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makePieceUniforms(radius: number): GlassShaderUniforms {
  return {
    uCursorWorld: {value: new THREE.Vector3(0, 0, 0)},
    uGlowRadius: {value: radius},
    uGlowAlpha: {value: 0},
  };
}

function createSmokedGlassMaterial(
  iridescence: number,
  uniforms: GlassShaderUniforms | null,
  cacheKey: string,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x17171b,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
    specularIntensity: 0.7,
    iridescence,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [250, 650],
    envMapIntensity: 1.0,
  });

  if (uniforms) {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCursorWorld = uniforms.uCursorWorld;
      shader.uniforms.uGlowRadius = uniforms.uGlowRadius;
      shader.uniforms.uGlowAlpha = uniforms.uGlowAlpha;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGlassWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vGlassWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uCursorWorld;
          uniform float uGlowRadius;
          uniform float uGlowAlpha;
          varying vec3 vGlassWorldPos;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float gDist = length(vGlassWorldPos.xy - uCursorWorld.xy);
          float gNorm = gDist / max(uGlowRadius, 1.0);
          float gGlow = exp(-1.6 * gNorm * gNorm);
          totalEmissiveRadiance += vec3(0.42, 0.37, 0.62) * 0.16 * gGlow * uGlowAlpha;`,
        );
    };
  }

  return mat;
}

function randomizePieceShatter(piece: PieceAnimState, S: number, panelW: number, panelH: number) {
  const dirX = piece.restX / Math.max(1, panelW * 0.45);
  const dirY = piece.restY / Math.max(1, panelH * 0.45) - 0.25;
  const speed = (280 + Math.random() * 240) * S;
  piece.shatterVx = dirX * speed + (Math.random() - 0.5) * 180 * S;
  piece.shatterVy = dirY * speed * 0.85 - (120 + Math.random() * 140) * S;
  piece.shatterVz = (420 + Math.random() * 380) * S;
  piece.shatterAxis
    .set(Math.random() * 2 - 1, Math.random() * 2 - 1, (Math.random() - 0.5) * 0.9)
    .normalize();
  piece.shatterAngle = 2.0 + Math.random() * 1.6;
}

export function GlassShardHero({onOpenStudio}: GlassShardHeroProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const domOverlayRef = useRef<HTMLDivElement | null>(null);
  const sliverLabelRef = useRef<HTMLButtonElement | null>(null);

  const [fallbackMode, setFallbackMode] = useState(false);
  const [phase, setPhase] = useState<HeroPhase>('entering');
  const [viewport, setViewport] = useState<{vw: number; vh: number}>(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 960,
  }));
  const [hoverUi, setHoverUi] = useState<HeroHoverState>({
    cta: false,
    readLink: false,
  });
  const [backHovered, setBackHovered] = useState(false);

  // Store latest callbacks & UI hover in refs so WebGL loop stays completely decoupled
  const onOpenStudioRef = useRef(onOpenStudio);
  const hoverUiRef = useRef<HeroHoverState>(hoverUi);
  const backHoveredRef = useRef(backHovered);
  const phaseRef = useRef<HeroPhase>('entering');
  const phaseStartRef = useRef<number>(0);
  const triggerRedrawRef = useRef<(() => void) | null>(null);
  const triggerShatterRef = useRef<(() => void) | null>(null);
  const triggerBackRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onOpenStudioRef.current = onOpenStudio;
    triggerRedrawRef.current?.();
  }, [onOpenStudio]);

  useEffect(() => {
    hoverUiRef.current = hoverUi;
    triggerRedrawRef.current?.();
  }, [hoverUi]);

  useEffect(() => {
    backHoveredRef.current = backHovered;
  }, [backHovered]);

  const layout = useMemo(
    () => computeHeroLayout(viewport.vw, viewport.vh),
    [viewport.vw, viewport.vh],
  );

  const handleReadPaper = useCallback(() => {
    if (fallbackMode) {
      setPhase('shattered');
      return;
    }
    triggerShatterRef.current?.();
  }, [fallbackMode]);

  const handleBack = useCallback(() => {
    if (fallbackMode) {
      setPhase('idle');
      return;
    }
    triggerBackRef.current?.();
  }, [fallbackMode]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setFallbackMode(true);
      setPhase('idle');
      return;
    }

    const mount = mountRef.current;
    if (!mount) return;

    const isSwGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSwGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      setPhase('idle');
      return;
    }

    const maxDpr = isSwGl ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const texDpr = isSwGl ? 1.5 : Math.max(1.5, Math.min(2, window.devicePixelRatio || 1));

    renderer.setPixelRatio(maxDpr);
    renderer.setClearColor(0x050507, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    // Scene & PMREM RoomEnvironment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050507);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;

    // Perspective camera: fov 30°, placed so 1 world unit = 1 CSS px at z = 0
    const fovDeg = 30;
    const fovRad = THREE.MathUtils.degToRad(fovDeg);
    const camera = new THREE.PerspectiveCamera(fovDeg, 1, 10, 8000);

    // Soft white-blue key light from top-left + subtle cool rim light
    const keyLight = new THREE.DirectionalLight(0xe0e8ff, 1.55);
    keyLight.position.set(-700, 760, 920);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8e86c9, 0.48);
    rimLight.position.set(820, -480, 420);
    scene.add(rimLight);

    const hemiLight = new THREE.HemisphereLight(0xb8c4e0, 0x101015, 0.32);
    scene.add(hemiLight);

    // Root block group that tilts toward the cursor
    const blockGroup = new THREE.Group();
    scene.add(blockGroup);

    // High-DPR procedural canvas texture
    const panelCanvas = document.createElement('canvas');
    const panelTexture = new THREE.CanvasTexture(panelCanvas);
    panelTexture.colorSpace = THREE.SRGBColorSpace;
    panelTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    panelTexture.minFilter = THREE.LinearFilter;
    panelTexture.magFilter = THREE.LinearFilter;

    let vw = mount.clientWidth || window.innerWidth;
    let vh = mount.clientHeight || window.innerHeight;
    let currentLayout: HeroLayout = computeHeroLayout(vw, vh);

    const redrawCanvases = () => {
      renderPanelCanvas(panelCanvas, currentLayout, texDpr, hoverUiRef.current);
      panelTexture.needsUpdate = true;
    };
    triggerRedrawRef.current = redrawCanvases;

    // Wait for Inter font to load, then crisp-redraw canvas textures
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        redrawCanvases();
      });
    }

    // Build 5 shard cells A..E
    const pieces: PieceAnimState[] = [];
    const pickables: THREE.Object3D[] = [];

    const dummyShape = new THREE.Shape();
    dummyShape.moveTo(-1, -1);
    dummyShape.lineTo(1, -1);
    dummyShape.lineTo(1, 1);
    dummyShape.lineTo(-1, 1);
    dummyShape.closePath();

    for (let i = 0; i < 5; i++) {
      const uniforms = makePieceUniforms(300 * currentLayout.S);
      const glassMat = createSmokedGlassMaterial(
        0.55,
        uniforms,
        `facet-smoked-glass-${i}`,
      );
      const faceMat = new THREE.MeshBasicMaterial({
        map: panelTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });

      const glassMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(dummyShape, {depth: 1, bevelEnabled: false}),
        glassMat,
      );
      const faceMesh = new THREE.Mesh(new THREE.ShapeGeometry(dummyShape), faceMat);
      glassMesh.userData.pieceIndex = i;
      faceMesh.userData.pieceIndex = i;

      const group = new THREE.Group();
      group.add(glassMesh);
      group.add(faceMesh);
      blockGroup.add(group);
      pickables.push(glassMesh);

      const pState: PieceAnimState = {
        id: `cell-${i}`,
        index: i,
        staggerSec: i * 0.03,
        group,
        glassMesh,
        faceMesh,
        hitMat: glassMat,
        uniforms,
        restX: 0,
        restY: currentLayout.panelCenterY,
        lift: 0,
        liftVel: 0,
        tipX: 0,
        tipXVel: 0,
        tipY: 0,
        tipYVel: 0,
        irid: 0.55,
        envInt: 1.0,
        shatterVx: 0,
        shatterVy: 0,
        shatterVz: 0,
        shatterAxis: new THREE.Vector3(0.4, 0.8, 0.2).normalize(),
        shatterAngle: 2.6,
      };
      randomizePieceShatter(pState, currentLayout.S, currentLayout.panelW, currentLayout.panelH);
      pieces.push(pState);
    }

    // "← Back" smoked-glass sliver (iridescence 0.35, no cursor glow)
    const sliverGroup = new THREE.Group();
    const sliverMat = createSmokedGlassMaterial(0.35, null, 'facet-back-sliver');
    sliverMat.envMapIntensity = 1.25;
    let sliverData = createBackSliverData(vw, vh);
    const sliverMesh = new THREE.Mesh(sliverData.geometry, sliverMat);
    sliverGroup.add(sliverMesh);
    sliverGroup.visible = false;
    scene.add(sliverGroup);

    const updateSliverPlacement = () => {
      sliverGroup.position.set(
        sliverData.centerScreenX - vw * 0.5,
        -(sliverData.centerScreenY - vh * 0.5),
        24,
      );
      if (sliverLabelRef.current) {
        sliverLabelRef.current.style.left = `${sliverData.labelCenterX}px`;
        sliverLabelRef.current.style.top = `${sliverData.labelCenterY}px`;
      }
    };

    const rebuildShardGeometries = (timeSec: number, ptrNorm: Vec2 | null, pushAmt: number) => {
      const L = currentLayout;
      const depth = 13 * L.S;
      const bevel = 2.6 * L.S;
      const halfGap = 7 * L.S;
      const cornerR = 20 * L.S;

      const rawCells = computeShardPolygons(
        L.panelW,
        L.panelH,
        timeSec,
        ptrNorm,
        pushAmt,
        L.isPortrait,
      );

      for (let c = 0; c < 5; c++) {
        const piece = pieces[c];
        const raw = rawCells[c];
        const inset = insetPolygon(raw, halfGap);
        const centroid = polygonCentroid(inset);

        const shape = buildRoundedShape(inset, centroid.x, centroid.y, cornerR);
        const nextGlassGeo = createShardExtrudeGeometry(shape, depth, bevel, bevel, 3);
        const nextFaceGeo = createPrintedFaceGeometry(
          shape,
          centroid.x,
          centroid.y,
          L.panelW,
          L.panelH,
        );

        piece.glassMesh.geometry.dispose();
        piece.faceMesh.geometry.dispose();
        piece.glassMesh.geometry = nextGlassGeo;
        piece.faceMesh.geometry = nextFaceGeo;
        piece.faceMesh.position.z = depth * 0.5 + bevel + 0.35;

        // Place shard at its centroid relative to blockGroup
        piece.restX = centroid.x - L.panelW * 0.5;
        piece.restY = L.panelCenterY + (L.panelH * 0.5 - centroid.y);
        piece.uniforms.uGlowRadius.value = 300 * L.S;
      }
    };

    // Resize & camera setup
    const handleResize = () => {
      if (!mount) return;
      vw = mount.clientWidth || window.innerWidth;
      vh = mount.clientHeight || window.innerHeight;
      currentLayout = computeHeroLayout(vw, vh);
      setViewport({vw, vh});

      renderer.setSize(vw, vh, false);
      camera.aspect = vw / Math.max(1, vh);
      const camZ = (vh * 0.5) / Math.tan(fovRad * 0.5);
      camera.position.set(0, 0, camZ);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();

      redrawCanvases();
      rebuildShardGeometries(elapsedSec, null, 0);

      sliverMesh.geometry.dispose();
      sliverData = createBackSliverData(vw, vh);
      sliverMesh.geometry = sliverData.geometry;
      updateSliverPlacement();
    };

    // Pointer tracking
    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerPx = {x: vw * 0.5, y: vh * 0.5};
    let pointerActive = false;
    let glowAlpha = 0;
    let pushStrength = 0;
    const pointerPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const pointerWorld = new THREE.Vector3(0, 0, 0);
    const raycaster = new THREE.Raycaster();
    let hoveredPieceIdx = -1;
    let hoverLocalX = 0;
    let hoverLocalY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointerPx.x = x;
      pointerPx.y = y;
      pointerNdc.set((x / Math.max(1, rect.width)) * 2 - 1, -(y / Math.max(1, rect.height)) * 2 + 1);
      pointerActive = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
      hoveredPieceIdx = -1;
    };

    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('pointerleave', onPointerLeave, {passive: true});
    window.addEventListener('resize', handleResize);

    // Phase triggers
    const startPhase = (next: HeroPhase) => {
      phaseRef.current = next;
      phaseStartRef.current = performance.now();
      setPhase(next);
    };

    triggerShatterRef.current = () => {
      if (phaseRef.current === 'shattering' || phaseRef.current === 'shattered') return;
      for (const p of pieces) {
        randomizePieceShatter(p, currentLayout.S, currentLayout.panelW, currentLayout.panelH);
      }
      startPhase('shattering');
    };

    triggerBackRef.current = () => {
      if (phaseRef.current !== 'shattered' && phaseRef.current !== 'shattering') return;
      startPhase('reassembling');
    };

    // Initial layout & entering fly-in
    let elapsedSec = 0;
    handleResize();
    startPhase('entering');

    // Reusable scratch objects (zero per-frame allocations)
    const tmpVec = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpCornerTL = new THREE.Vector3();
    const tmpCornerTR = new THREE.Vector3();
    const tmpCornerBR = new THREE.Vector3();
    const tmpCornerBL = new THREE.Vector3();
    const degToRad = Math.PI / 180;

    const projectToCss = (v: THREE.Vector3): Vec2 => {
      v.project(camera);
      return {
        x: (v.x * 0.5 + 0.5) * vw,
        y: (-v.y * 0.5 + 0.5) * vh,
      };
    };

    let rotX = 0.8 * degToRad;
    let rotY = -1.2 * degToRad;
    let lastFrameMs = performance.now();
    let lastRebuildMs = 0;
    let rafId = 0;
    let disposed = false;

    const tick = (nowMs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      elapsedSec += dt;

      const phaseNow = phaseRef.current;
      const phaseAge = (nowMs - phaseStartRef.current) / 1000;

      // Global block tilt smoothed with 0.3s exponential decay
      const tiltTargetY = pointerActive
        ? pointerNdc.x * (7 * degToRad) - 1.2 * degToRad
        : -1.2 * degToRad;
      const tiltTargetX = pointerActive
        ? -pointerNdc.y * (5.5 * degToRad) + 0.8 * degToRad
        : 0.8 * degToRad;
      const smooth = 1 - Math.exp(-dt / 0.3);
      rotX += (tiltTargetX - rotX) * smooth;
      rotY += (tiltTargetY - rotY) * smooth;
      blockGroup.rotation.set(rotX, rotY, 0);
      blockGroup.updateMatrixWorld();

      // Fade cursor glow & push factor smoothly
      const targetGlow = pointerActive && (phaseNow === 'idle' || phaseNow === 'entering') ? 1 : 0;
      glowAlpha += (targetGlow - glowAlpha) * (1 - Math.exp(-dt / 0.14));
      pushStrength += (targetGlow - pushStrength) * (1 - Math.exp(-dt / 0.18));

      // Project pointer onto z=0 plane in world space for shader cursor glow
      raycaster.setFromCamera(pointerNdc, camera);
      raycaster.ray.intersectPlane(pointerPlane, pointerWorld);

      // Compute normalized panel pointer coords for live cut push
      let ptrNorm: Vec2 | null = null;
      if (pointerActive && pushStrength > 0.01) {
        tmpVec.copy(pointerWorld);
        blockGroup.worldToLocal(tmpVec);
        const nx = (tmpVec.x + currentLayout.panelW * 0.5) / currentLayout.panelW;
        const ny = (currentLayout.panelH * 0.5 - (tmpVec.y - currentLayout.panelCenterY)) / currentLayout.panelH;
        ptrNorm = {x: nx, y: ny};
      }

      // Rebuild cut geometry ~45x/s while visible
      if (phaseNow !== 'shattered' && nowMs - lastRebuildMs >= 22) {
        lastRebuildMs = nowMs;
        rebuildShardGeometries(elapsedSec, ptrNorm, pushStrength);
      }

      // Raycast hover pick on resting/entering shards
      if (pointerActive && (phaseNow === 'idle' || phaseNow === 'entering' || phaseNow === 'reassembling')) {
        const hits = raycaster.intersectObjects(pickables, false);
        if (hits.length > 0) {
          const hit = hits[0];
          hoveredPieceIdx = Number(hit.object.userData.pieceIndex ?? -1);
          const p = pieces[hoveredPieceIdx];
          if (p) {
            tmpVec.copy(hit.point);
            p.group.worldToLocal(tmpVec);
            hoverLocalX = clamp(tmpVec.x / Math.max(120, currentLayout.panelW * 0.25), -1, 1);
            hoverLocalY = clamp(tmpVec.y / Math.max(100, currentLayout.panelH * 0.25), -1, 1);
          }
        } else {
          hoveredPieceIdx = -1;
        }
      } else {
        hoveredPieceIdx = -1;
      }

      // Animate pieces (springs + shatter / fly-in trajectories)
      const springK = 170;
      const springC = 19;
      let allDone = true;

      for (const p of pieces) {
        const isHovered = hoveredPieceIdx === p.index && phaseNow === 'idle';
        const targetLift = isHovered ? 50 * currentLayout.S : 0;
        // Edge nearest pointer dips away (right-handed: +rotY dips +X into -Z, -rotX dips +Y into -Z)
        const targetTipX = isHovered ? -hoverLocalY * 0.24 : 0;
        const targetTipY = isHovered ? hoverLocalX * 0.24 : 0;

        // Semi-implicit Euler spring
        p.liftVel += (springK * (targetLift - p.lift) - springC * p.liftVel) * dt;
        p.lift += p.liftVel * dt;
        p.tipXVel += (springK * (targetTipX - p.tipX) - springC * p.tipXVel) * dt;
        p.tipX += p.tipXVel * dt;
        p.tipYVel += (springK * (targetTipY - p.tipY) - springC * p.tipYVel) * dt;
        p.tipY += p.tipYVel * dt;

        // Iridescence 0.55 -> 1.0 & envMapIntensity 1.0 -> 1.9 on hover
        const targetIrid = isHovered ? 1.0 : 0.55;
        const targetEnv = isHovered ? 1.9 : 1.0;
        const matLerp = 1 - Math.exp(-dt / 0.12);
        p.irid += (targetIrid - p.irid) * matLerp;
        p.envInt += (targetEnv - p.envInt) * matLerp;
        p.hitMat.iridescence = p.irid;
        p.hitMat.envMapIntensity = p.envInt;

        // Update shader glow uniforms
        p.uniforms.uCursorWorld.value.copy(pointerWorld);
        p.uniforms.uGlowAlpha.value = glowAlpha;

        // Base trajectory offset for entering / shattering / reassembling
        let tx = p.restX;
        let ty = p.restY;
        let tz = p.lift;
        let extraAngle = 0;

        if (phaseNow === 'entering' || phaseNow === 'reassembling') {
          const localT = clamp((phaseAge - p.staggerSec) / 0.72, 0, 1);
          if (localT < 1) allDone = false;
          const eased = easeOutBack(localT);
          const inv = 1 - eased;
          const gDrop = -420 * currentLayout.S * inv * inv;
          tx += p.shatterVx * inv * 0.72;
          ty += p.shatterVy * inv * 0.72 + gDrop;
          tz += p.shatterVz * inv;
          extraAngle = p.shatterAngle * inv;
          p.group.visible = true;
        } else if (phaseNow === 'shattering') {
          const localT = clamp((phaseAge - p.staggerSec) / 0.72, 0, 1);
          if (localT < 1) allDone = false;
          const eased = easeInCubic(localT);
          const gDrop = -520 * currentLayout.S * eased * eased;
          tx += p.shatterVx * eased;
          ty += p.shatterVy * eased + gDrop;
          tz += p.shatterVz * eased;
          extraAngle = p.shatterAngle * eased;
          p.group.visible = localT < 0.99;
        } else if (phaseNow === 'shattered') {
          p.group.visible = false;
        } else {
          p.group.visible = true;
        }

        p.group.position.set(tx, ty, tz);
        p.group.rotation.set(p.tipX, p.tipY, 0);
        if (Math.abs(extraAngle) > 0.0005) {
          tmpQuat.setFromAxisAngle(p.shatterAxis, extraAngle);
          p.group.quaternion.premultiply(tmpQuat);
        }
      }

      if (phaseNow === 'entering' && allDone) {
        startPhase('idle');
      } else if (phaseNow === 'reassembling' && allDone) {
        startPhase('idle');
      } else if (phaseNow === 'shattering' && allDone) {
        startPhase('shattered');
      }

      // Animate "← Back" smoked-glass sliver
      let sliverScale = 0;
      if (phaseNow === 'shattering' || phaseNow === 'shattered') {
        const sAge = phaseNow === 'shattered' ? phaseAge + 0.72 : phaseAge;
        const growT = clamp((sAge - 0.3) / 0.42, 0, 1);
        sliverScale = easeOutBack(growT);
      } else if (phaseNow === 'reassembling') {
        const shrinkT = clamp(phaseAge / 0.25, 0, 1);
        sliverScale = Math.max(0, 1 - easeInCubic(shrinkT));
      }

      if (sliverScale > 0.004) {
        sliverGroup.visible = true;
        sliverGroup.scale.setScalar(sliverScale);
        const wobbleY = Math.sin(elapsedSec * Math.PI * 2 * 0.85) * 0.036;
        const wobbleX = Math.cos(elapsedSec * Math.PI * 2 * 0.7) * 0.03;
        const hTipY = backHoveredRef.current ? 0.14 : 0;
        const hTipX = backHoveredRef.current ? -0.07 : 0;
        sliverGroup.rotation.set(0.08 + wobbleX + hTipX, -0.16 + wobbleY + hTipY, 0);
        sliverMat.iridescence = backHoveredRef.current ? 0.8 : 0.35;
      } else {
        sliverGroup.visible = false;
      }

      // Sync transparent selectable DOM overlay via matrix3d homography
      const domEl = domOverlayRef.current;
      if (domEl) {
        const hw = currentLayout.panelW * 0.5;
        const hh = currentLayout.panelH * 0.5;
        const frontZ = 13 * currentLayout.S * 0.5 + 2.6 * currentLayout.S;
        const cy = currentLayout.panelCenterY;

        tmpCornerTL.set(-hw, cy + hh, frontZ).applyMatrix4(blockGroup.matrixWorld);
        tmpCornerTR.set(hw, cy + hh, frontZ).applyMatrix4(blockGroup.matrixWorld);
        tmpCornerBR.set(hw, cy - hh, frontZ).applyMatrix4(blockGroup.matrixWorld);
        tmpCornerBL.set(-hw, cy - hh, frontZ).applyMatrix4(blockGroup.matrixWorld);

        const tl = projectToCss(tmpCornerTL);
        const tr = projectToCss(tmpCornerTR);
        const br = projectToCss(tmpCornerBR);
        const bl = projectToCss(tmpCornerBL);

        const matrix = computeHomographyMatrix3d(
          currentLayout.panelW,
          currentLayout.panelH,
          tl,
          tr,
          br,
          bl,
        );
        domEl.style.transform = matrix;
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      for (const p of pieces) {
        p.glassMesh.geometry.dispose();
        p.glassMesh.material.dispose();
        p.faceMesh.geometry.dispose();
        p.faceMesh.material.dispose();
      }
      sliverMesh.geometry.dispose();
      sliverMat.dispose();
      panelTexture.dispose();
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const showDefinitions = phase === 'shattered' || phase === 'shattering';
  const isNavInteractive = phase === 'idle' || phase === 'entering';

  if (fallbackMode) {
    return (
      <div
        className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#050507] px-4 py-6 text-white sm:px-[5.5%] sm:py-[8.5%]"
        style={{fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif'}}
      >
        {!showDefinitions ? (
          <div className="flex w-full flex-1 flex-col">
            {/* Static smoked-glass panel */}
            <main className="relative flex flex-1 flex-col justify-between rounded-[20px] border border-white/10 bg-[#17171b] p-8 sm:p-14 shadow-2xl">
              <div>
                <p className="text-[11px] font-medium tracking-[0.2em] text-white/38 uppercase">
                  REAL-TIME YOUR DECH
                </p>
                <h1 className="mt-5 text-[clamp(2.5rem,7vw,6rem)] leading-[0.97] font-medium tracking-[-0.045em] text-[#dcdce0]">
                  Designed
                  <br />
                  in glass.
                </h1>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-white/55">
                  Author dispersion, transmission, and refraction in the browser. Live previews,
                  real materials.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-6">
                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="h-10 cursor-pointer rounded-[6px] bg-[#e8e8ec] px-5 text-sm font-medium text-[#09090b] transition-colors hover:bg-[#36d67e]"
                  >
                    Open your dech
                  </button>
                  <button
                    type="button"
                    onClick={handleReadPaper}
                    className="cursor-pointer text-sm text-white/75 underline-offset-4 transition-colors hover:text-white hover:underline"
                  >
                    Read paper →
                  </button>
                </div>
              </div>
              <div className="mt-12 flex items-center justify-between text-[11px] text-white/34">
                <span>© Day-2-Dech</span>
                <span>KHR_materials_dispersion</span>
              </div>
            </main>
          </div>
        ) : (
          <div className="relative w-full max-w-xl py-16">
            <button
              type="button"
              onClick={handleBack}
              className="mb-10 inline-flex cursor-pointer items-center rounded-xl border border-white/15 bg-[#17171b] px-4 py-2 text-sm font-medium text-white transition-colors hover:text-[#b9abff]"
            >
              ← Back
            </button>
            <h2 className="text-2xl font-semibold tracking-[-0.022em] text-white">
              Real-time glass, in five terms.
            </h2>
            <div className="mt-6 space-y-4 text-sm leading-[1.72] text-white/60">
              {FIVE_TERMS.map((item) => (
                <p key={item.term}>
                  <strong className="font-semibold text-white">{item.term}</strong> — {item.body}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-full overflow-hidden bg-[#050507] text-white select-none"
      style={{fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif'}}
    >
      {/* Dedicated WebGL canvas mount (zero backdrop-filter anywhere above it) */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Transparent homography-synced DOM layer: selectable text + real button/link hit targets */}
      <div
        ref={domOverlayRef}
        className={`absolute top-0 left-0 z-10 origin-top-left ${
          isNavInteractive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          width: `${layout.panelW}px`,
          height: `${layout.panelH}px`,
          willChange: 'transform',
        }}
      >
        <div className="select-text selection:bg-[#2563EB]/65 selection:text-transparent">
          <div
            className="absolute uppercase text-transparent"
            style={{
              left: layout.padX,
              top: layout.eyebrowY,
              fontSize: layout.eyebrowSize,
              letterSpacing: '0.2em',
              fontWeight: 500,
            }}
          >
            REAL-TIME YOUR DECH
          </div>

          <h1
            className="absolute text-transparent"
            style={{
              left: layout.padX,
              top: layout.headlineY,
              fontSize: layout.headlineSize,
              lineHeight: `${layout.headlineLineH}px`,
              letterSpacing: '-0.045em',
              fontWeight: 500,
            }}
          >
            Designed
            <br />
            in glass.
          </h1>

          <p
            className="absolute text-transparent"
            style={{
              left: layout.padX,
              top: layout.subY,
              fontSize: layout.subSize,
              lineHeight: `${layout.subLineH}px`,
            }}
          >
            Author dispersion, transmission, and refraction in the browser. Live
            <br />
            previews, real materials.
          </p>
        </div>

        {/* Real interactive hit area for "Open your dech" pill (hover flips baked texture to #36d67e) */}
        <button
          type="button"
          onClick={onOpenStudio}
          onMouseEnter={() => setHoverUi((h) => ({...h, cta: true}))}
          onMouseLeave={() => setHoverUi((h) => ({...h, cta: false}))}
          aria-label="Open your dech"
          className="absolute cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-[#36d67e] focus-visible:outline-offset-2"
          style={{
            left: layout.ctaX,
            top: layout.ctaY,
            width: layout.ctaW,
            height: layout.ctaH,
            borderRadius: layout.ctaRadius,
          }}
        />

        {/* Real interactive hit area for "Read paper →" shatter trigger */}
        <button
          type="button"
          onClick={handleReadPaper}
          onMouseEnter={() => setHoverUi((h) => ({...h, readLink: true}))}
          onMouseLeave={() => setHoverUi((h) => ({...h, readLink: false}))}
          aria-label="Read paper"
          className="absolute cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-white/70 focus-visible:outline-offset-2"
          style={{
            left: layout.readLinkX,
            top: layout.readLinkY,
            width: layout.readLinkW,
            height: layout.readLinkH,
          }}
        />
      </div>

      {/* Shattered second view: "Real-time glass, in five terms." */}
      <section
        aria-hidden={!showDefinitions}
        className={`absolute inset-0 z-20 ${
          showDefinitions ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          opacity: showDefinitions ? 1 : 0,
          transition:
            phase === 'reassembling'
              ? 'opacity 250ms ease-out'
              : 'opacity 400ms ease-out 280ms',
        }}
      >
        <div
          className="absolute max-sm:inset-x-6 max-sm:top-[30%] max-sm:w-auto"
          style={
            layout.isPhone
              ? undefined
              : {
                  left: '32.4%',
                  width: '33.9%',
                  top: '35.9%',
                  transform: 'translateY(-1.2em)',
                }
          }
        >
          <h2
            className="text-white"
            style={{
              fontSize: layout.isPhone ? '1.35rem' : '1.36vw',
              fontWeight: 650,
              letterSpacing: '-0.022em',
              lineHeight: 1.25,
            }}
          >
            Real-time glass, in five terms.
          </h2>

          <div
            className="flex flex-col text-white/60"
            style={{
              marginTop: layout.isPhone ? '1.25rem' : '1.4vw',
              gap: layout.isPhone ? '0.9rem' : '1.05vw',
              fontSize: layout.isPhone ? '0.875rem' : '0.73vw',
              lineHeight: 1.72,
            }}
          >
            {FIVE_TERMS.map((item) => (
              <p key={item.term}>
                <strong className="font-semibold text-white">{item.term}</strong> — {item.body}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* "← Back" label anchored at (.219W, .238H) over the 3D smoked-glass sliver */}
      <button
        ref={sliverLabelRef}
        type="button"
        onClick={handleBack}
        onMouseEnter={() => setBackHovered(true)}
        onMouseLeave={() => setBackHovered(false)}
        aria-label="Back to glass hero"
        className={`absolute z-30 -translate-x-1/2 -translate-y-1/2 cursor-pointer px-4 py-3 font-medium whitespace-nowrap transition-colors ${
          showDefinitions ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          left: `${0.219 * viewport.vw}px`,
          top: `${0.238 * viewport.vh}px`,
          fontSize: layout.isPhone ? '0.82rem' : '0.66vw',
          color: backHovered ? '#b9abff' : '#ffffff',
          opacity: showDefinitions ? 1 : 0,
          transition:
            phase === 'reassembling'
              ? 'opacity 200ms ease-out, color 160ms ease'
              : 'opacity 360ms ease-out 340ms, color 160ms ease',
        }}
      >
        ← Back
      </button>
    </div>
  );
}
