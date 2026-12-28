import type {HeroLayout} from './shardMath';

export interface HeroHoverState {
  cta: boolean;
  readLink: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
) {
  if (!letterSpacingPx || Math.abs(letterSpacingPx) < 0.05) {
    ctx.fillText(text, x, y);
    return;
  }
  const prevAlign = ctx.textAlign;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width + (i < text.length - 1 ? letterSpacingPx : 0);
  }
  let cursorX = x;
  if (prevAlign === 'center') cursorX = x - total * 0.5;
  else if (prevAlign === 'right' || prevAlign === 'end') cursorX = x - total;
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + letterSpacingPx;
  }
  ctx.textAlign = prevAlign;
}

const FONT_STACK = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

/**
 * Renders the full shard panel content onto a high-DPR canvas so each shard
 * carries its own crisp slice of typography and controls when lifted or shattered.
 */
export function renderPanelCanvas(
  canvas: HTMLCanvasElement,
  layout: HeroLayout,
  dpr: number,
  hover: HeroHoverState,
): void {
  const w = Math.max(1, Math.round(layout.panelW * dpr));
  const h = Math.max(1, Math.round(layout.panelH * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, layout.panelW, layout.panelH);

  // Subtle smoked internal radial bloom baked softly into the glass surface
  const ambient = ctx.createRadialGradient(
    layout.panelW * 0.22,
    layout.panelH * 0.26,
    0,
    layout.panelW * 0.22,
    layout.panelH * 0.26,
    Math.max(layout.panelW, layout.panelH) * 0.72,
  );
  ambient.addColorStop(0, 'rgba(255, 255, 255, 0.032)');
  ambient.addColorStop(0.55, 'rgba(180, 178, 210, 0.012)');
  ambient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, layout.panelW, layout.panelH);

  // Faint diagonal optical hairline sheen across the panel
  const sheen = ctx.createLinearGradient(0, 0, layout.panelW, layout.panelH);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.025)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.75, 'rgba(145, 130, 210, 0.018)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0.01)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, layout.panelW, layout.panelH);

  ctx.textBaseline = 'top';

  // Eyebrow: "REAL-TIME YOUR DECH"
  ctx.font = `500 ${layout.eyebrowSize}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.textAlign = 'left';
  drawTrackedText(
    ctx,
    'REAL-TIME YOUR DECH',
    layout.padX,
    layout.eyebrowY,
    layout.eyebrowSize * 0.2,
  );

  // Headline: "Designed / in glass." (#dcdce0 -> #bdbdc3 vertical gradient)
  ctx.font = `500 ${layout.headlineSize}px ${FONT_STACK}`;
  const headlineGrad = ctx.createLinearGradient(
    0,
    layout.headlineY,
    0,
    layout.headlineY + layout.headlineLineH * 2,
  );
  headlineGrad.addColorStop(0, '#dcdce0');
  headlineGrad.addColorStop(1, '#bdbdc3');
  ctx.fillStyle = headlineGrad;
  const hTrack = layout.headlineSize * -0.045;
  drawTrackedText(ctx, 'Designed', layout.padX, layout.headlineY, hTrack);
  drawTrackedText(ctx, 'in glass.', layout.padX, layout.headlineY + layout.headlineLineH, hTrack);

  // Two-line subtitle
  ctx.font = `400 ${layout.subSize}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  const subMaxW = layout.panelW - layout.padX * 2;
  if (layout.isPhone || subMaxW < 420) {
    ctx.fillText('Author dispersion, transmission, and', layout.padX, layout.subY);
    ctx.fillText('refraction live in the browser.', layout.padX, layout.subY + layout.subLineH);
  } else {
    ctx.fillText(
      'Author dispersion, transmission, and refraction in the browser. Live',
      layout.padX,
      layout.subY,
    );
    ctx.fillText('previews, real materials.', layout.padX, layout.subY + layout.subLineH);
  }

  // Primary CTA pill: "Open your dech" (turns green #36d67e on hover)
  drawRoundedRect(ctx, layout.ctaX, layout.ctaY, layout.ctaW, layout.ctaH, layout.ctaRadius);
  ctx.fillStyle = hover.cta ? '#36d67e' : '#e8e8ec';
  ctx.fill();

  const btnFontSize = Math.max(12, Math.min(14, 13.5 * layout.S));
  ctx.font = `500 ${btnFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Open your dech', layout.ctaX + layout.ctaW * 0.5, layout.ctaY + layout.ctaH * 0.5 + 0.5);

  // Secondary link: "Read paper →" (underlines on hover)
  ctx.textAlign = 'left';
  ctx.fillStyle = hover.readLink ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.72)';
  const linkLabel = 'Read paper →';
  const linkCenterY = layout.readLinkY + layout.readLinkH * 0.5 + 0.5;
  ctx.fillText(linkLabel, layout.readLinkX, linkCenterY);
  if (hover.readLink) {
    const lw = ctx.measureText(linkLabel).width;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 1.2 * layout.S);
    ctx.beginPath();
    ctx.moveTo(layout.readLinkX, linkCenterY + btnFontSize * 0.62);
    ctx.lineTo(layout.readLinkX + lw, linkCenterY + btnFontSize * 0.62);
    ctx.stroke();
  }

  // Footer left & right
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${layout.footerSize}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.textAlign = 'left';
  drawTrackedText(ctx, '© Day-2-Dech', layout.padX, layout.footerY, layout.footerSize * 0.02);

  if (!layout.isPhone || layout.panelW > 360) {
    ctx.textAlign = 'right';
    drawTrackedText(
      ctx,
      'KHR_materials_dispersion',
      layout.panelW - layout.padX,
      layout.footerY,
      layout.footerSize * 0.03,
    );
  }
}
