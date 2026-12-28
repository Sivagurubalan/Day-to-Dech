import * as THREE from 'three';

export interface Vec2 {
  x: number;
  y: number;
}

export interface HeroLayout {
  vw: number;
  vh: number;
  isPortrait: boolean;
  isPhone: boolean;
  blockW: number;
  blockH: number;
  panelW: number;
  panelH: number;
  /** Layout scale relative to 1730px reference block width */
  S: number;
  /** Vertical offset of panel center in block-local world coords (y up) */
  panelCenterY: number;
  /** Shared typographic & button coordinates in panel-local CSS px (x right, y down) */
  eyebrowY: number;
  eyebrowSize: number;
  headlineY: number;
  headlineSize: number;
  headlineLineH: number;
  padX: number;
  subY: number;
  subSize: number;
  subLineH: number;
  ctaX: number;
  ctaY: number;
  ctaW: number;
  ctaH: number;
  ctaRadius: number;
  readLinkX: number;
  readLinkY: number;
  readLinkW: number;
  readLinkH: number;
  footerY: number;
  footerSize: number;
}

export function computeHeroLayout(vw: number, vh: number): HeroLayout {
  const isPhone = vw < 640;
  const isPortrait = vh > vw * 1.05;
  const sideMargin = isPhone ? 16 : vw * 0.055;
  const vertMargin = isPhone ? 16 : vh * 0.085;
  const blockW = Math.max(280, vw - sideMargin * 2);
  const blockH = Math.max(360, vh - vertMargin * 2);
  const panelW = blockW;
  const panelH = blockH;
  const S = Math.max(0.32, Math.min(1.25, blockW / 1730));

  const panelCenterY = 0;

  const padX = Math.max(22, Math.min(panelW * 0.052, 88));
  const eyebrowY = panelH * 0.135;
  const eyebrowSize = Math.max(9.5, 11 * S);

  const headlineSize = Math.max(34, Math.min(panelW * 0.078, panelH * 0.2));
  const headlineLineH = headlineSize * 0.97;
  const headlineY = eyebrowY + Math.max(24, eyebrowSize * 2.4);

  const subSize = Math.max(12.5, Math.min(18, 16.5 * S));
  const subLineH = subSize * 1.5;
  const subY = headlineY + headlineLineH * 2 + Math.max(18, 28 * S);

  const ctaW = Math.max(126, 136 * S);
  const ctaH = Math.max(36, 40 * S);
  const ctaRadius = Math.max(5, 6 * S);
  const ctaX = padX;
  const ctaY = subY + subLineH * 2 + Math.max(20, 32 * S);

  const readLinkX = ctaX + ctaW + Math.max(18, 26 * S);
  const readLinkY = ctaY;
  const readLinkW = Math.max(100, 128 * S);
  const readLinkH = ctaH;

  const footerY = panelH - Math.max(20, 30 * S);
  const footerSize = Math.max(9.5, 11 * S);

  return {
    vw,
    vh,
    isPortrait,
    isPhone,
    blockW,
    blockH,
    panelW,
    panelH,
    S,
    panelCenterY,
    eyebrowY,
    eyebrowSize,
    headlineY,
    headlineSize,
    headlineLineH,
    padX,
    subY,
    subSize,
    subLineH,
    ctaX,
    ctaY,
    ctaW,
    ctaH,
    ctaRadius,
    readLinkX,
    readLinkY,
    readLinkW,
    readLinkH,
    footerY,
    footerSize,
  };
}

/**
 * Exact 5-cell normalized cut pattern (x right, y down):
 * Top edge points: .22, .515, .84
 * Bottom edge points: .34, .865
 * Inner junctions: J0 (.385, .72), J1 (.48, .62), J2 (.716, .49)
 */
interface CutPoints {
  tAB: Vec2;
  tBC: Vec2;
  tCE: Vec2;
  bAD: Vec2;
  bDE: Vec2;
  J0: Vec2;
  J1: Vec2;
  J2: Vec2;
}

const BASE_POINTS: CutPoints = {
  tAB: {x: 0.22, y: 0},
  tBC: {x: 0.515, y: 0},
  tCE: {x: 0.84, y: 0},
  bAD: {x: 0.34, y: 1},
  bDE: {x: 0.865, y: 1},
  J0: {x: 0.385, y: 0.72},
  J1: {x: 0.48, y: 0.62},
  J2: {x: 0.716, y: 0.49},
};

interface DriftSpec {
  key: keyof CutPoints;
  periodX: number;
  phaseX: number;
  periodY?: number;
  phaseY?: number;
  isJunction: boolean;
}

const DRIFT_SPECS: DriftSpec[] = [
  {key: 'tAB', periodX: 13.7, phaseX: 0.2, isJunction: false},
  {key: 'tBC', periodX: 16.3, phaseX: 2.1, isJunction: false},
  {key: 'tCE', periodX: 11.9, phaseX: 4.0, isJunction: false},
  {key: 'bAD', periodX: 15.1, phaseX: 1.3, isJunction: false},
  {key: 'bDE', periodX: 18.4, phaseX: 3.5, isJunction: false},
  {key: 'J0', periodX: 12.6, phaseX: 0.8, periodY: 14.9, phaseY: 1.9, isJunction: true},
  {key: 'J1', periodX: 17.2, phaseX: 2.9, periodY: 11.4, phaseY: 4.4, isJunction: true},
  {key: 'J2', periodX: 14.3, phaseX: 5.1, periodY: 19.1, phaseY: 0.7, isJunction: true},
];

const TAU = Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pushAway(p: Vec2, pointerNorm: Vec2 | null, pushStrength: number): Vec2 {
  if (!pointerNorm || pushStrength <= 0.001) return p;
  const dx = p.x - pointerNorm.x;
  const dy = p.y - pointerNorm.y;
  const dist = Math.hypot(dx, dy);
  const radius = 0.6;
  if (dist >= radius || dist < 1e-4) return p;
  const falloff = 1 - dist / radius;
  const mag = 0.05 * falloff * falloff * pushStrength;
  return {
    x: p.x + (dx / dist) * mag,
    y: p.y + (dy / dist) * mag,
  };
}

/**
 * Generates the 5 shard polygons in panel-local CSS pixel space (0..panelW, 0..panelH; y down).
 * On portrait screens, the normalized pattern is transposed so the hero cell sits on top.
 */
export function computeShardPolygons(
  panelW: number,
  panelH: number,
  timeSec: number,
  pointerNorm: Vec2 | null,
  pushStrength: number,
  isPortrait: boolean,
): Vec2[][] {
  const pts: CutPoints = {
    tAB: {...BASE_POINTS.tAB},
    tBC: {...BASE_POINTS.tBC},
    tCE: {...BASE_POINTS.tCE},
    bAD: {...BASE_POINTS.bAD},
    bDE: {...BASE_POINTS.bDE},
    J0: {...BASE_POINTS.J0},
    J1: {...BASE_POINTS.J1},
    J2: {...BASE_POINTS.J2},
  };

  // Transform pointer into pattern space if portrait transpose is active
  const pNorm = pointerNorm
    ? isPortrait
      ? {x: pointerNorm.y, y: pointerNorm.x}
      : pointerNorm
    : null;

  for (const spec of DRIFT_SPECS) {
    const base = BASE_POINTS[spec.key];
    let x = base.x + Math.sin((timeSec * TAU) / spec.periodX + spec.phaseX) * 0.03;
    let y = spec.isJunction && spec.periodY && spec.phaseY !== undefined
      ? base.y + Math.sin((timeSec * TAU) / spec.periodY + spec.phaseY) * 0.05
      : base.y;

    const pushed = pushAway({x, y}, pNorm, pushStrength);
    x = pushed.x;
    y = pushed.y;

    if (spec.isJunction) {
      pts[spec.key] = {x: clamp(x, 0.14, 0.88), y: clamp(y, 0.18, 0.86)};
    } else {
      pts[spec.key] = {x: clamp(x, 0.08, 0.94), y: base.y};
    }
  }

  // Keep edge points ordered strictly so polygons never self-intersect
  pts.tBC.x = Math.max(pts.tBC.x, pts.tAB.x + 0.12);
  pts.tCE.x = Math.max(pts.tCE.x, pts.tBC.x + 0.12);
  pts.bDE.x = Math.max(pts.bDE.x, pts.bAD.x + 0.16);
  pts.J1.x = Math.max(pts.J1.x, pts.J0.x + 0.05);
  pts.J2.x = Math.max(pts.J2.x, pts.J1.x + 0.09);

  const TL: Vec2 = {x: 0, y: 0};
  const TR: Vec2 = {x: 1, y: 0};
  const BR: Vec2 = {x: 1, y: 1};
  const BL: Vec2 = {x: 0, y: 1};

  // A = hero, B = top-mid, C = top-right-mid, D = bottom-mid, E = far-right
  const rawCells: Vec2[][] = [
    [TL, pts.tAB, pts.J0, pts.bAD, BL],
    [pts.tAB, pts.tBC, pts.J1, pts.J0],
    [pts.tBC, pts.tCE, pts.J2, pts.J1],
    [pts.J0, pts.J1, pts.J2, pts.bDE, pts.bAD],
    [pts.tCE, TR, BR, pts.bDE, pts.J2],
  ];

  return rawCells.map((cell) =>
    cell.map((p) => {
      const nx = isPortrait ? p.y : p.x;
      const ny = isPortrait ? p.x : p.y;
      return {x: nx * panelW, y: ny * panelH};
    }),
  );
}

/** Ensures clockwise winding in y-down CSS space (which becomes CCW in y-up Three.js space) */
function signedAreaYDown(poly: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

/**
 * Insets a convex/nearly-convex polygon inward by `distance` using mitered edge offsets.
 */
export function insetPolygon(poly: Vec2[], distance: number): Vec2[] {
  const n = poly.length;
  if (n < 3 || distance <= 0) return poly;
  const sign = signedAreaYDown(poly) >= 0 ? 1 : -1;

  const result: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    const u1x = e1x / l1;
    const u1y = e1y / l1;
    // Inward normal for clockwise polygon in y-down space: (-dy, dx)
    const n1x = -u1y * sign;
    const n1y = u1x * sign;

    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const u2x = e2x / l2;
    const u2y = e2y / l2;
    const n2x = -u2y * sign;
    const n2y = u2x * sign;

    // Intersect offset lines: (curr + n1*d) + t*u1 = (curr + n2*d) + s*u2
    const cross = u1x * u2y - u1y * u2x;
    if (Math.abs(cross) < 1e-4) {
      result.push({x: curr.x + n1x * distance, y: curr.y + n1y * distance});
    } else {
      const dx = (n2x - n1x) * distance;
      const dy = (n2y - n1y) * distance;
      const t = (dx * u2y - dy * u2x) / cross;
      // Clamp miter length to prevent extreme spikes on sharp angles
      const maxMiter = distance * 3.0;
      const clampedT = clamp(t, -maxMiter, maxMiter);
      result.push({
        x: curr.x + n1x * distance + u1x * clampedT,
        y: curr.y + n1y * distance + u1y * clampedT,
      });
    }
  }
  return result;
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  let cx = 0;
  let cy = 0;
  let areaSum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    areaSum += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(areaSum) < 1e-4) {
    return {
      x: poly.reduce((s, p) => s + p.x, 0) / n,
      y: poly.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  return {x: cx / (3 * areaSum), y: cy / (3 * areaSum)};
}

/**
 * Builds a rounded THREE.Shape in centered local coordinates (x right, y up)
 * from a polygon in panel-local CSS pixel space (x right, y down).
 */
export function buildRoundedShape(
  polyPanelPx: Vec2[],
  originX: number,
  originY: number,
  cornerRadius: number,
): THREE.Shape {
  const local = polyPanelPx.map((p) => ({x: p.x - originX, y: -(p.y - originY)}));
  const n = local.length;
  const shape = new THREE.Shape();

  for (let i = 0; i < n; i++) {
    const prev = local[(i - 1 + n) % n];
    const curr = local[i];
    const next = local[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const d1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const d2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    const pStartX = curr.x + (v1x / d1) * r;
    const pStartY = curr.y + (v1y / d1) * r;
    const pEndX = curr.x + (v2x / d2) * r;
    const pEndY = curr.y + (v2y / d2) * r;

    if (i === 0) {
      shape.moveTo(pStartX, pStartY);
    } else {
      shape.lineTo(pStartX, pStartY);
    }
    shape.quadraticCurveTo(curr.x, curr.y, pEndX, pEndY);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds extruded smoked-glass geometry centered on (0,0) in local XY,
 * with back face at z = -depth/2 and front face at z = +depth/2 (bevel extends slightly past).
 */
export function createShardExtrudeGeometry(
  shape: THREE.Shape,
  depth: number,
  bevelSize: number,
  bevelThickness: number,
  bevelSegments = 3,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat face ShapeGeometry whose UVs map directly to the original full panel [0..panelW, 0..panelH].
 * That way a lifted or shattered shard carries its exact slice of the printed page image.
 */
export function createPrintedFaceGeometry(
  shape: THREE.Shape,
  originX: number,
  originY: number,
  panelW: number,
  panelH: number,
): THREE.ShapeGeometry {
  const geo = new THREE.ShapeGeometry(shape, 8);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const px = lx + originX;
    const py = -ly + originY;
    // CanvasTexture with flipY = true expects v=1 at top (py=0), v=0 at bottom (py=panelH)
    uv.setXY(i, px / panelW, 1 - py / panelH);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds the "← Back" smoked-glass sliver polygon in viewport fractions:
 * (.147, .243), (.252, .169), (.287, .277), (.151, .258)
 */
export function createBackSliverData(vw: number, vh: number): {
  shape: THREE.Shape;
  geometry: THREE.ExtrudeGeometry;
  centerScreenX: number;
  centerScreenY: number;
  labelCenterX: number;
  labelCenterY: number;
  k: number;
} {
  const k = Math.max(0.5, vw / 1918);
  const rawPts: Vec2[] = [
    {x: 0.147 * vw, y: 0.243 * vh},
    {x: 0.252 * vw, y: 0.169 * vh},
    {x: 0.287 * vw, y: 0.277 * vh},
    {x: 0.151 * vw, y: 0.258 * vh},
  ];
  const centroid = polygonCentroid(rawPts);
  const shape = buildRoundedShape(rawPts, centroid.x, centroid.y, 12 * k);
  const geometry = createShardExtrudeGeometry(shape, 11 * k, 2.2 * k, 2.4 * k, 3);
  return {
    shape,
    geometry,
    centerScreenX: centroid.x,
    centerScreenY: centroid.y,
    labelCenterX: 0.219 * vw,
    labelCenterY: 0.238 * vh,
    k,
  };
}

/**
 * Solves an 8x8 linear system (Gaussian elimination with partial pivoting)
 * to produce a CSS matrix3d() projective homography mapping a rectangle
 * [0..w, 0..h] to 4 projected screen-pixel corners (TL, TR, BR, BL).
 */
export function computeHomographyMatrix3d(
  w: number,
  h: number,
  tl: Vec2,
  tr: Vec2,
  br: Vec2,
  bl: Vec2,
): string {
  const src: Vec2[] = [
    {x: 0, y: 0},
    {x: w, y: 0},
    {x: w, y: h},
    {x: 0, y: h},
  ];
  const dst: Vec2[] = [tl, tr, br, bl];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const {x, y} = src[i];
    const {x: u, y: v} = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) return 'none';
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }
    const diag = A[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / diag;
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let j = row + 1; j < n; j++) sum -= A[row][j] * x[j];
    x[row] = sum / A[row][row];
  }

  const [h11, h12, h13, h21, h22, h23, h31, h32] = x;
  // Column-major 4x4 matrix for CSS matrix3d()
  const m = [
    h11, h21, 0, h31,
    h12, h22, 0, h32,
    0, 0, 1, 0,
    h13, h23, 0, 1,
  ];
  return `matrix3d(${m.map((v) => (Math.abs(v) < 1e-8 ? 0 : v).toFixed(6)).join(',')})`;
}
