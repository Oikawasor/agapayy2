import { EvacuationCenter, ShelterPhotoSlot } from '../types/resilink';
import {
  FacilityArchSpec,
  getFacilityArchitectureSpec,
} from './shelterArchitecture';

export interface FacilityPhotoItem {
  slot: ShelterPhotoSlot;
  id: string;
  title: string;
  tag: string;
  caption: string;
  src: string;
  isCustom: boolean;
}

const PHOTO_DATA_CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 420;

function seededRand(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.00137 + salt * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function shadeHex(hex: string, pct: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(pct * 255)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(pct * 255)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(pct * 255)));
  return `rgb(${r},${g},${b})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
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

function fitSignText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startPx: number,
  minPx = 12
): number {
  let size = startPx;
  ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(text).width > maxWidth && size > minPx) {
    size -= 1;
    ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
  }
  return size;
}

function drawTerrainBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  spec: FacilityArchSpec
) {
  const horizonY = Math.round(H * 0.56);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  const skyShift = seededRand(spec.seed, 1);

  if (spec.terrain === 'coastal') {
    skyGrad.addColorStop(0, '#0C4A6E');
    skyGrad.addColorStop(0.65, '#38BDF8');
    skyGrad.addColorStop(1, '#BAE6FD');
  } else if (spec.terrain === 'lakeside') {
    skyGrad.addColorStop(0, '#1E3A5F');
    skyGrad.addColorStop(0.6, '#4F86B5');
    skyGrad.addColorStop(1, '#FDE68A');
  } else if (spec.terrain === 'urban') {
    skyGrad.addColorStop(0, skyShift > 0.5 ? '#1D4ED8' : '#0F172A');
    skyGrad.addColorStop(0.6, '#60A5FA');
    skyGrad.addColorStop(1, '#E0F2FE');
  } else if (spec.terrain === 'riverfront') {
    skyGrad.addColorStop(0, '#164E63');
    skyGrad.addColorStop(0.65, '#3898B8');
    skyGrad.addColorStop(1, '#D1FAE5');
  } else {
    skyGrad.addColorStop(0, skyShift > 0.5 ? '#1E40AF' : '#0F3D5E');
    skyGrad.addColorStop(0.65, '#60A5FA');
    skyGrad.addColorStop(1, '#FEF3C7');
  }

  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, horizonY + 12);

  // Soft sunlit clouds uniquely positioned per shelter seed
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let c = 0; c < 5; c++) {
    const cx = seededRand(spec.seed, 10 + c) * W;
    const cy = 42 + seededRand(spec.seed, 20 + c) * (horizonY * 0.48);
    const cw = 90 + seededRand(spec.seed, 30 + c) * 140;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - cw * 0.35, cy + 6, cw * 0.55, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.35, cy + 5, cw * 0.5, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon landmark silhouettes
  if (spec.terrain === 'lakeside') {
    // Taal Volcano ridge silhouette & lake water strip
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(W * 0.18, horizonY - 46);
    ctx.lineTo(W * 0.28, horizonY - 22);
    ctx.lineTo(W * 0.44, horizonY - 62);
    ctx.lineTo(W * 0.54, horizonY - 56);
    ctx.lineTo(W * 0.72, horizonY - 26);
    ctx.lineTo(W * 0.88, horizonY - 52);
    ctx.lineTo(W, horizonY - 18);
    ctx.lineTo(W, horizonY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0369A1';
    ctx.fillRect(0, horizonY - 10, W, 38);
    ctx.fillStyle = 'rgba(186,230,253,0.35)';
    for (let i = 0; i < 18; i++) {
      const rx = seededRand(spec.seed, 40 + i) * W;
      ctx.fillRect(rx, horizonY + (i % 4) * 5, 42, 2);
    }
  } else if (spec.terrain === 'coastal') {
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(0, horizonY - 8, W, 42);
    ctx.fillStyle = '#E2D4B7';
    ctx.fillRect(0, horizonY + 28, W, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, horizonY + 26, W, 3);
  } else if (spec.terrain === 'riverfront') {
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(0, horizonY - 6, W, 34);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, horizonY + 22, W, 12);
  } else if (spec.terrain === 'urban') {
    ctx.fillStyle = '#334155';
    for (let b = 0; b < 14; b++) {
      const bx = b * (W / 14);
      const bh = 38 + seededRand(spec.seed, 60 + b) * 76;
      ctx.fillRect(bx, horizonY - bh, W / 15, bh + 6);
    }
  } else {
    // Batangas highland hills (Mt. Maculot / Malipunyo)
    ctx.fillStyle = '#3B5E4A';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.quadraticCurveTo(W * 0.25, horizonY - 72, W * 0.5, horizonY - 28);
    ctx.quadraticCurveTo(W * 0.78, horizonY - 82, W, horizonY - 22);
    ctx.lineTo(W, horizonY);
    ctx.closePath();
    ctx.fill();
  }

  // Ground compound & foreground arterial road
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, H);
  groundGrad.addColorStop(0, spec.terrain === 'urban' ? '#64748B' : '#4E6E4E');
  groundGrad.addColorStop(0.58, spec.terrain === 'urban' ? '#475569' : '#3C583E');
  groundGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY + 12, W, H - horizonY - 12);

  // Foreground concrete plaza & asphalt road
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, H - 115, W, 24);
  ctx.fillStyle = '#27303F';
  ctx.fillRect(0, H - 91, W, 91);
  ctx.fillStyle = '#F59E0B';
  for (let x = 24; x < W; x += 72) {
    ctx.fillRect(x, H - 48, 38, 5);
  }
}

function drawTreeCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number
) {
  ctx.fillStyle = '#5C4033';
  ctx.fillRect(x - 6 * scale, baseY - 46 * scale, 12 * scale, 46 * scale);
  ctx.fillStyle = '#2F6E49';
  ctx.beginPath();
  ctx.arc(x, baseY - 56 * scale, 28 * scale, 0, Math.PI * 2);
  ctx.arc(x - 18 * scale, baseY - 44 * scale, 20 * scale, 0, Math.PI * 2);
  ctx.arc(x + 18 * scale, baseY - 44 * scale, 20 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3F8A5C';
  ctx.beginPath();
  ctx.arc(x - 6 * scale, baseY - 62 * scale, 18 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawAmbulanceSprite(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(-58, 22, 116, 10);
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, -52, -24, 82, 46, 6);
  ctx.fill();
  drawRoundedRect(ctx, 26, -12, 28, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(32, -8, 17, 13);
  ctx.fillStyle = '#E11D48';
  ctx.fillRect(-52, 4, 104, 6);
  ctx.fillRect(-20, -14, 6, 16);
  ctx.fillRect(-25, -9, 16, 6);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(22, -29, 12, 6);
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-28, 22, 10, 0, Math.PI * 2);
  ctx.arc(32, 22, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawReliefTruckSprite(ctx: CanvasRenderingContext2D, x: number, y: number, accentHex: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-66, 24, 132, 10);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(-60, -34, 88, 56);
  ctx.fillStyle = accentHex;
  ctx.fillRect(-60, -8, 88, 8);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(28, -16, 32, 38);
  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(38, -11, 18, 14);
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-34, 23, 10, 0, Math.PI * 2);
  ctx.arc(42, 23, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExteriorPhoto(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  center: EvacuationCenter,
  spec: FacilityArchSpec
) {
  drawTerrainBackdrop(ctx, W, H, spec);
  const groundY = H - 115;

  // Perimeter trees left & right
  drawTreeCluster(ctx, 88 + (spec.seed % 25), groundY + 6, 1.05);
  drawTreeCluster(ctx, W - 92 - (spec.seed % 25), groundY + 6, 0.98);

  // Building footprint coordinates
  const cx = W * 0.5;
  const bw = Math.round(460 * Math.min(1.18, spec.widthScale));
  const leftX = cx - bw / 2;

  // Concrete plinth
  ctx.fillStyle = spec.plinthHex;
  ctx.fillRect(leftX - 18, groundY - 14, bw + 36, 18);

  if (spec.form === 'curved-court-annex') {
    // Open-sided curved steel-truss court + adjacent single-story MDRRMO annex
    const courtW = Math.round(bw * 0.68);
    const annexW = bw - courtW;
    const courtX = spec.wingSide === 1 ? leftX : leftX + annexW;
    const annexX = spec.wingSide === 1 ? leftX + courtW : leftX;

    // Court interior glow & basketball backboards visible inside open trusses
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(courtX, groundY - 165, courtW, 152);
    ctx.fillStyle = spec.courtFloorHex;
    ctx.fillRect(courtX + 8, groundY - 36, courtW - 16, 22);
    // Steel columns & open bays
    ctx.fillStyle = '#334155';
    const cols = 5;
    for (let i = 0; i <= cols; i++) {
      const px = courtX + (i * (courtW - 10)) / cols;
      ctx.fillRect(px, groundY - 168, 10, 154);
    }
    // Concrete half-wall & steel mesh
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(courtX, groundY - 62, courtW, 48);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(courtX + 18, groundY - 135, 36, 24);
    ctx.fillRect(courtX + courtW - 54, groundY - 135, 36, 24);
    // Curved steel-truss arch roof
    ctx.fillStyle = spec.roofHex;
    ctx.beginPath();
    ctx.moveTo(courtX - 16, groundY - 165);
    ctx.quadraticCurveTo(courtX + courtW / 2, groundY - 255, courtX + courtW + 16, groundY - 165);
    ctx.lineTo(courtX + courtW + 16, groundY - 150);
    ctx.quadraticCurveTo(courtX + courtW / 2, groundY - 235, courtX - 16, groundY - 150);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = spec.accentHex;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Adjacent single-story MDRRMO / Municipal Annex
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(annexX, groundY - 122, annexW, 108);
    ctx.fillStyle = spec.roofHex;
    ctx.fillRect(annexX - 8, groundY - 136, annexW + 16, 16);
    ctx.fillStyle = '#38BDF8';
    for (let w = 0; w < 2; w++) {
      ctx.fillRect(annexX + 20 + w * 58, groundY - 96, 40, 34);
    }
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(annexX + annexW / 2 - 14, groundY - 115, 28, 8);
  } else if (spec.form === 'octagonal-arena') {
    // Large octagonal civic arena with tiered drum & ribbed dome roof
    const drumH = 148;
    ctx.fillStyle = shadeHex(spec.wallTintHex, -0.08);
    ctx.fillRect(leftX - 12, groundY - drumH, bw + 24, drumH - 14);
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(leftX + 54, groundY - drumH - 12, bw - 108, drumH);
    // Ribbed dome roof
    ctx.fillStyle = spec.roofHex;
    ctx.beginPath();
    ctx.moveTo(leftX - 24, groundY - drumH);
    ctx.quadraticCurveTo(cx, groundY - drumH - 125, leftX + bw + 24, groundY - drumH);
    ctx.closePath();
    ctx.fill();
    // Dome ribs & lantern crown
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    for (let r = -3; r <= 3; r++) {
      ctx.beginPath();
      ctx.moveTo(cx + r * 58, groundY - drumH);
      ctx.quadraticCurveTo(cx + r * 24, groundY - drumH - 96, cx, groundY - drumH - 64);
      ctx.stroke();
    }
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(cx - 56, groundY - drumH - 68, 112, 16);
    // Grand glazed entrance portico + tiered stairs
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - 88, groundY - 108, 176, 94);
    ctx.fillStyle = '#7DD3FC';
    for (let g = 0; g < 4; g++) {
      ctx.fillRect(cx - 76 + g * 40, groundY - 94, 30, 68);
    }
  } else if (spec.form === 'two-story-auditorium') {
    // Two-story modern civic auditorium with multi-gable roof & colonnade
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(leftX, groundY - 196, bw, 182);
    // Two-story horizontal spandrel & glass facade
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(leftX, groundY - 106, bw, 12);
    ctx.fillStyle = '#7DD3FC';
    for (let col = 0; col < 6; col++) {
      const wx = leftX + 26 + col * ((bw - 52) / 6);
      ctx.fillRect(wx, groundY - 172, 42, 48);
      ctx.fillRect(wx, groundY - 82, 42, 50);
    }
    // Multi-gable pitched roof
    ctx.fillStyle = spec.roofHex;
    for (let g = 0; g < 3; g++) {
      const gx = leftX - 10 + g * ((bw + 20) / 3);
      const gw = (bw + 20) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, groundY - 196);
      ctx.lineTo(gx + gw / 2, groundY - 252);
      ctx.lineTo(gx + gw, groundY - 196);
      ctx.closePath();
      ctx.fill();
    }
    // Front colonnade portico
    ctx.fillStyle = '#E2E8F0';
    for (const px of [cx - 95, cx - 35, cx + 35, cx + 95]) {
      ctx.fillRect(px - 6, groundY - 140, 12, 126);
    }
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(cx - 115, groundY - 148, 230, 12);
  } else if (spec.form === 'barrel-vault-gym') {
    // Barrel-vaulted gymnasium with clerestory windows + flanking relief wings
    const gymW = Math.round(bw * 0.64);
    const gymX = cx - gymW / 2;
    // Flanking lower wings
    ctx.fillStyle = shadeHex(spec.wallTintHex, -0.06);
    ctx.fillRect(leftX, groundY - 114, bw, 100);
    ctx.fillStyle = spec.roofHex;
    ctx.fillRect(leftX - 8, groundY - 126, bw + 16, 14);
    // Main tall gymnasium box
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(gymX, groundY - 178, gymW, 164);
    // Clerestory ribbon windows
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(gymX + 14, groundY - 166, gymW - 28, 30);
    ctx.fillStyle = '#BAE6FD';
    for (let w = 0; w < 6; w++) {
      ctx.fillRect(gymX + 22 + w * ((gymW - 44) / 6), groundY - 161, 32, 20);
    }
    // Barrel vault roof
    ctx.fillStyle = spec.roofHex;
    ctx.beginPath();
    ctx.ellipse(cx, groundY - 178, gymW * 0.54, 58, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(gymX - 8, groundY - 182, gymW + 16, 10);
  } else if (spec.form === 'u-school-quadrangle') {
    // U-shaped 2-story school wings + central quadrangle + flagpole
    const wingW = 135;
    // Rear connecting wing
    ctx.fillStyle = shadeHex(spec.wallTintHex, -0.09);
    ctx.fillRect(leftX + 60, groundY - 155, bw - 120, 142);
    // Left & right 2-story classroom wings
    for (const wx of [leftX, leftX + bw - wingW]) {
      ctx.fillStyle = spec.wallTintHex;
      ctx.fillRect(wx, groundY - 172, wingW, 158);
      ctx.fillStyle = spec.roofHex;
      ctx.beginPath();
      ctx.moveTo(wx - 10, groundY - 172);
      ctx.lineTo(wx + wingW / 2, groundY - 216);
      ctx.lineTo(wx + wingW + 10, groundY - 172);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillRect(wx + 16 + c * 36, groundY - 152 + r * 66, 26, 36);
        }
      }
    }
    // Central flagpole
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(cx - 2, groundY - 210, 4, 196);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(cx + 2, groundY - 208, 34, 11);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(cx + 2, groundY - 197, 34, 11);
  } else if (spec.form === 'elevated-coastal-l') {
    // Raised concrete piers + flood-resilient deck + solar roof + rescue boat
    const pierH = 42;
    ctx.fillStyle = '#64748B';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(leftX + 14 + i * ((bw - 40) / 5), groundY - pierH, 16, pierH);
    }
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(leftX - 8, groundY - pierH - 12, bw + 16, 14);
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(leftX, groundY - pierH - 134, bw, 122);
    // Pitched metal roof + solar panels
    ctx.fillStyle = spec.roofHex;
    ctx.beginPath();
    ctx.moveTo(leftX - 18, groundY - pierH - 134);
    ctx.lineTo(cx, groundY - pierH - 194);
    ctx.lineTo(leftX + bw + 18, groundY - pierH - 134);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1E3A8A';
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(cx - 120 + s * 64, groundY - pierH - 166, 52, 22);
    }
    // Orange rescue boat on side pad
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.moveTo(leftX + bw + 10, groundY - 16);
    ctx.lineTo(leftX + bw + 72, groundY - 16);
    ctx.lineTo(leftX + bw + 84, groundY - 30);
    ctx.lineTo(leftX + bw + 4, groundY - 30);
    ctx.closePath();
    ctx.fill();
  } else {
    // twin-span-hall & l-civic-complex
    const isTwin = spec.form === 'twin-span-hall';
    ctx.fillStyle = spec.wallTintHex;
    ctx.fillRect(leftX, groundY - 144, bw, 130);
    if (isTwin) {
      for (const sx of [leftX - 10, cx + 4]) {
        const sw = bw / 2 + 4;
        ctx.fillStyle = spec.roofHex;
        ctx.beginPath();
        ctx.moveTo(sx, groundY - 144);
        ctx.lineTo(sx + sw / 2, groundY - 202);
        ctx.lineTo(sx + sw, groundY - 144);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = spec.roofHex;
      ctx.beginPath();
      ctx.moveTo(leftX - 16, groundY - 144);
      ctx.lineTo(cx, groundY - 206);
      ctx.lineTo(leftX + bw + 16, groundY - 144);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1E3A8A';
      for (let s = 0; s < 4; s++) {
        ctx.fillRect(cx - 118 + s * 62, groundY - 178, 50, 20);
      }
    }
    // Glass entrance lobby & windows
    ctx.fillStyle = '#7DD3FC';
    for (let w = 0; w < 5; w++) {
      ctx.fillRect(leftX + 24 + w * ((bw - 48) / 5), groundY - 112, 48, 46);
    }
  }

  // Prominent Rooftop / Facade Signboard with facility's exact name
  const signW = 340;
  const signH = 54;
  const signX = cx - signW / 2;
  const signY = groundY - 222;
  ctx.fillStyle = '#0B1220';
  drawRoundedRect(ctx, signX, signY, signW, signH, 6);
  ctx.fill();
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.signSubtext, cx, signY + 15);

  ctx.fillStyle = '#FFFFFF';
  fitSignText(ctx, center.centerName, signW - 22, 16, 11);
  ctx.fillText(center.centerName, cx, signY + 36, signW - 22);

  // Foreground vehicles matching facility spec
  if (spec.hasReliefTrucks) {
    drawReliefTruckSprite(ctx, W * 0.24, groundY + 34, spec.accentHex);
  }
  if (spec.hasAmbulanceBay) {
    drawAmbulanceSprite(ctx, W * 0.76, groundY + 36, 0.92);
  }
}

function drawSleepingHallPhoto(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  center: EvacuationCenter,
  spec: FacilityArchSpec
) {
  // Architectural 1-point interior hall perspective tailored to facility structure
  const vpX = W * 0.5;
  const vpY = H * 0.42;

  // Ceiling
  ctx.fillStyle = spec.form === 'curved-court-annex' || spec.form === 'barrel-vault-gym' ? '#1E293B' : '#E2E8F0';
  ctx.fillRect(0, 0, W, vpY + 30);

  // Left & Right interior walls
  ctx.fillStyle = shadeHex(spec.wallTintHex, -0.06);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(190, 95);
  ctx.lineTo(190, H - 150);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shadeHex(spec.wallTintHex, -0.1);
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 190, 95);
  ctx.lineTo(W - 190, H - 150);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Rear wall
  ctx.fillStyle = spec.wallTintHex;
  ctx.fillRect(190, 95, W - 380, H - 245);

  // Floor (basketball court vs oak vs porcelain tile)
  const floorGrad = ctx.createLinearGradient(0, H - 150, 0, H);
  if (spec.form === 'curved-court-annex' || spec.form === 'barrel-vault-gym') {
    floorGrad.addColorStop(0, '#B97A3D');
    floorGrad.addColorStop(1, '#8C5828');
  } else if (spec.form === 'elevated-coastal-l') {
    floorGrad.addColorStop(0, '#CBD5E1');
    floorGrad.addColorStop(1, '#94A3B8');
  } else {
    floorGrad.addColorStop(0, '#D49A5A');
    floorGrad.addColorStop(1, '#A46D37');
  }
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.moveTo(190, H - 150);
  ctx.lineTo(W - 190, H - 150);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Painted basketball lines for courts/gyms or tile grid
  if (spec.form === 'curved-court-annex' || spec.form === 'barrel-vault-gym') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(225, H - 145);
    ctx.lineTo(80, H);
    ctx.moveTo(W - 225, H - 145);
    ctx.lineTo(W - 80, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(vpX, H - 72, 110, 26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Steel roof trusses / ceiling bays
  ctx.strokeStyle = spec.roofHex;
  ctx.lineWidth = 6;
  for (let t = 0; t < spec.trussCount; t++) {
    const ty = 18 + t * 14;
    const inset = t * 32;
    ctx.beginPath();
    ctx.moveTo(inset, ty);
    ctx.quadraticCurveTo(vpX, ty - 28, W - inset, ty);
    ctx.stroke();
  }

  // LED high-bay lights
  for (let l = 0; l < 3; l++) {
    const lx = 260 + l * 220;
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(lx - 28, 108, 56, 8);
    ctx.fillStyle = 'rgba(253,230,138,0.16)';
    ctx.beginPath();
    ctx.moveTo(lx - 26, 116);
    ctx.lineTo(lx - 90, H - 150);
    ctx.lineTo(lx + 90, H - 150);
    ctx.lineTo(lx + 26, 116);
    ctx.closePath();
    ctx.fill();
  }

  // Green chalkboard for school campuses or stage backdrop for courts/auditoriums
  if (spec.form === 'u-school-quadrangle') {
    ctx.fillStyle = '#14532D';
    ctx.fillRect(vpX - 110, 155, 220, 68);
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 4;
    ctx.strokeRect(vpX - 110, 155, 220, 68);
  } else if (spec.hasStage) {
    ctx.fillStyle = '#92400E';
    ctx.fillRect(245, H - 182, W - 490, 32);
  }

  // Rows of family cots & privacy partitions scaled to facility capacity
  const cols = Math.min(6, Math.max(3, spec.cotCols));
  const rows = Math.min(4, Math.max(2, spec.cotRows));
  for (let r = 0; r < rows; r++) {
    const depthFrac = r / Math.max(1, rows - 1);
    const rowY = H - 134 + depthFrac * 96;
    const spread = 240 + depthFrac * 200;
    const cotW = 46 + depthFrac * 24;
    const cotH = 18 + depthFrac * 11;

    // Partition divider between bays
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(vpX - 4, rowY - cotH - 12, 8, cotH + 14);

    for (let c = 0; c < cols; c++) {
      const t = cols === 1 ? 0.5 : c / (cols - 1);
      const cx = vpX - spread + t * (spread * 2) - cotW / 2;
      if (Math.abs(cx + cotW / 2 - vpX) < 34) continue; // center aisle
      ctx.fillStyle = '#0284C7';
      drawRoundedRect(ctx, cx, rowY - cotH, cotW, cotH, 3);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(cx + 3, rowY - cotH + 2, cotW * 0.28, cotH - 4);
      ctx.fillStyle = (c + r + spec.seed) % 3 === 0 ? spec.accentHex : '#E2E8F0';
      ctx.fillRect(cx + cotW * 0.45, rowY - cotH + 2, cotW * 0.5, cotH - 4);
    }
  }

  // Wall Banner with Center Name & Capacity
  ctx.fillStyle = '#0B1220';
  drawRoundedRect(ctx, vpX - 185, 114, 370, 40, 6);
  ctx.fill();
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `MAIN SLEEPING BAYS · ${center.capacity} CAPACITY · ${center.municipality.toUpperCase()}`,
    vpX,
    127
  );
  ctx.fillStyle = '#FFFFFF';
  fitSignText(ctx, center.centerName, 345, 13, 10);
  ctx.fillText(center.centerName, vpX, 143, 345);
}

function drawMedicalReliefPhoto(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  center: EvacuationCenter,
  spec: FacilityArchSpec
) {
  // Clean tiled triage & relief staging bay
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, W, H - 165);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(0, 0, W, 12);

  // Porcelain tile floor
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, H - 165, W, 165);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  for (let x = 0; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, H - 165);
    ctx.lineTo(x - 90 + (x / W) * 180, H);
    ctx.stroke();
  }
  for (let y = H - 140; y < H; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Left Side: Medical Triage Partition, Beds & Glowing Vitals Desk
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(54, 132, 340, H - 295);
  ctx.strokeStyle = '#94A3B8';
  ctx.strokeRect(54, 132, 340, H - 295);

  // Red Cross Triage Sign
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 114, 72, 220, 50, 6);
  ctx.fill();
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#E11D48';
  ctx.fillRect(136, 83, 10, 28);
  ctx.fillRect(127, 92, 28, 10);
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MEDICAL TRIAGE', 166, 98);

  // 2 Triage Beds
  for (let b = 0; b < 2; b++) {
    const bx = 84 + b * 150;
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(bx, H - 195, 116, 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx - 4, H - 216, 124, 24);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(bx - 4, H - 204, 72, 12);
  }

  // Nursing Intake Desk & Glowing Monitor
  ctx.fillStyle = '#92400E';
  ctx.fillRect(90, H - 148, 220, 66);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(160, H - 198, 72, 46);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(165, H - 193, 62, 36);

  // Right Side: Steel Relief Racks, Stamped Municipal Boxes & Water Jugs
  const rackX = 480;
  const rackW = 410;
  ctx.fillStyle = '#334155';
  for (const postX of [rackX, rackX + rackW / 2, rackX + rackW - 10]) {
    ctx.fillRect(postX, 118, 10, H - 275);
  }
  for (const sy of [165, 245, 325]) {
    ctx.fillStyle = '#64748B';
    ctx.fillRect(rackX, sy, rackW, 9);
  }

  // Stacked relief cartons & blue 5-gal potable water jugs
  for (let i = 0; i < 4; i++) {
    const boxX = rackX + 20 + i * 95;
    ctx.fillStyle = '#D6A870';
    ctx.fillRect(boxX, 272, 78, 53);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(boxX + 8, 282, 62, 22);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(boxX + 12, 286, 6, 14);
    ctx.fillRect(boxX + 8, 290, 14, 6);

    // Blue water jugs on top shelf
    ctx.fillStyle = '#0284C7';
    drawRoundedRect(ctx, boxX + 16, 198, 42, 47, 8);
    ctx.fill();
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(boxX + 28, 189, 18, 10);
  }

  // Center Name & Municipality Staging Header
  ctx.fillStyle = '#0B1220';
  drawRoundedRect(ctx, 480, 52, 410, 48, 6);
  ctx.fill();
  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`RELIEF & POTABLE WATER STAGING · ${center.municipality.toUpperCase()}`, 685, 68);
  ctx.fillStyle = '#FFFFFF';
  fitSignText(ctx, center.centerName, 385, 13, 10);
  ctx.fillText(center.centerName, 685, 86, 385);
}

function drawUtilityRampPhoto(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  center: EvacuationCenter,
  spec: FacilityArchSpec
) {
  drawTerrainBackdrop(ctx, W, H, spec);
  const groundY = H - 115;

  // Side Facade Corner & Utility Compound
  ctx.fillStyle = spec.wallTintHex;
  ctx.fillRect(40, groundY - 190, 390, 178);
  ctx.fillStyle = spec.roofHex;
  ctx.fillRect(30, groundY - 208, 410, 20);

  // Tactile Yellow-Curbed PWD Accessibility Ramp + Brushed Steel Handrails
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(150, groundY - 40);
  ctx.lineTo(430, groundY + 12);
  ctx.lineTo(430, groundY + 26);
  ctx.lineTo(150, groundY - 18);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(150, groundY - 40);
  ctx.lineTo(430, groundY + 12);
  ctx.stroke();

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(150, groundY - 82);
  ctx.lineTo(430, groundY - 30);
  ctx.stroke();
  for (let p = 0; p <= 4; p++) {
    const px = 150 + p * 70;
    const py = groundY - 40 + p * 13;
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(px, py - 42, 4, 42);
  }

  // Elevated Blue Potable Water Tower on Steel Frame
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(520, groundY - 16, 120, 16);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(538, groundY - 16);
  ctx.lineTo(548, groundY - 110);
  ctx.moveTo(622, groundY - 16);
  ctx.lineTo(612, groundY - 110);
  ctx.stroke();
  ctx.fillStyle = '#0284C7';
  drawRoundedRect(ctx, 536, groundY - 205, 88, 96, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POTABLE', 580, groundY - 162);
  ctx.fillText('WATER', 580, groundY - 148);

  // Yellow Standby Diesel Generator Enclosure
  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, 680, groundY - 78, 126, 66, 5);
  ctx.fill();
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(696, groundY - 62, 54, 34);
  ctx.fillRect(772, groundY - 105, 10, 28);
  ctx.fillStyle = '#0B1220';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('GENSET', 743, groundY - 16);

  // Parked Ambulance / Utility Vehicle
  drawAmbulanceSprite(ctx, 670, groundY + 38, 0.96);

  // Address & Utility Gate Plaque
  ctx.fillStyle = '#0B1220';
  drawRoundedRect(ctx, 64, groundY - 162, 320, 56, 6);
  ctx.fill();
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`PWD RAMP · PARKING · UTILITIES · ${center.municipality.toUpperCase()}`, 78, groundY - 144);
  ctx.fillStyle = '#FFFFFF';
  fitSignText(ctx, center.address || center.centerName, 292, 12, 10);
  ctx.fillText(center.address || center.centerName, 78, groundY - 122, 292);
}

export function generateShelterPhotoDataUrl(
  center: EvacuationCenter,
  slot: ShelterPhotoSlot
): string {
  const spec = getFacilityArchitectureSpec(center);
  const cacheKey = [
    center.id,
    slot,
    center.centerName,
    center.municipality,
    center.address,
    center.capacity,
    center.checkedIn,
    spec.form,
    spec.terrain,
    spec.roofHex,
    spec.accentHex,
  ].join('|');

  const cached = PHOTO_DATA_CACHE.get(cacheKey);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    return '';
  }

  const W = 960;
  const H = 540;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (slot === 'exterior') {
    drawExteriorPhoto(ctx, W, H, center, spec);
  } else if (slot === 'sleeping') {
    drawSleepingHallPhoto(ctx, W, H, center, spec);
  } else if (slot === 'medical') {
    drawMedicalReliefPhoto(ctx, W, H, center, spec);
  } else {
    drawUtilityRampPhoto(ctx, W, H, center, spec);
  }

  // Subtle corner location field stamp (unique per shelter ID)
  ctx.fillStyle = 'rgba(11, 18, 32, 0.78)';
  drawRoundedRect(ctx, 16, 16, 295, 26, 5);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`AGAPAY SITE · ${center.id.toUpperCase()} · ${center.municipality.toUpperCase()}`, 26, 29);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  if (PHOTO_DATA_CACHE.size >= MAX_CACHE_ENTRIES) {
    const firstKey = PHOTO_DATA_CACHE.keys().next().value;
    if (firstKey) PHOTO_DATA_CACHE.delete(firstKey);
  }
  PHOTO_DATA_CACHE.set(cacheKey, dataUrl);
  return dataUrl;
}

export function getFacilityPhotos(center: EvacuationCenter): FacilityPhotoItem[] {
  const spec = getFacilityArchitectureSpec(center);
  const custom = center.customPhotos || {};

  const slots: Array<{
    slot: ShelterPhotoSlot;
    title: string;
    tag: string;
    caption: string;
  }> = [
    {
      slot: 'exterior',
      title: `${center.centerName} · Front Facade`,
      tag: 'Exterior · Front Facade & Signage',
      caption: `${spec.formLabel} in ${center.municipality} (${spec.terrainLabel}) with municipal identification signage and approach access.`,
    },
    {
      slot: 'sleeping',
      title: `${center.centerName} · Main Hall`,
      tag: 'Interior · Main Hall & Sleeping Bays',
      caption: `Family cot layout and privacy bays scaled for ${center.capacity} evacuees (${center.checkedIn} currently checked in).`,
    },
    {
      slot: 'medical',
      title: `${center.centerName} · Triage & Relief`,
      tag: 'Interior · Medical Triage & Relief Staging',
      caption: `Dedicated first-aid triage corner, potable water jugs, and ${center.municipality} relief pack racks.`,
    },
    {
      slot: 'utility',
      title: `${center.centerName} · Ramp & Utilities`,
      tag: 'Exterior · Access Ramp, Parking & Utilities',
      caption: `PWD tactile ramp, parking & emergency bay, elevated potable water tank, and backup power unit at ${center.address}.`,
    },
  ];

  return slots.map((item) => {
    const customUrl =
      typeof custom[item.slot] === 'string' && custom[item.slot]!.trim().length > 0
        ? custom[item.slot]!.trim()
        : null;
    return {
      slot: item.slot,
      id: `${center.id}-${item.slot}`,
      title: item.title,
      tag: item.tag,
      caption: item.caption,
      src: customUrl || generateShelterPhotoDataUrl(center, item.slot),
      isCustom: Boolean(customUrl),
    };
  });
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.8
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = objectUrl;
    });
    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas compression unavailable.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
