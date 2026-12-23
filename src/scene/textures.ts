import * as THREE from 'three';

/** Draws the live animated Solara · Afterglow Tour sunburst LED stage visual */
export function createStageScreenController(isSideScreen = false) {
  const width = isSideScreen ? 256 : 640;
  const height = isSideScreen ? 256 : 320;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  function draw(time: number, clayMode: boolean) {
    const cx = width * 0.5;
    const cy = height * 0.52;
    const maxR = Math.max(width, height) * 0.72;

    // Deep plum-obsidian backdrop
    const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
    if (clayMode) {
      bg.addColorStop(0, '#5a3248');
      bg.addColorStop(0.5, '#2b1e2e');
      bg.addColorStop(1, '#15121a');
    } else {
      bg.addColorStop(0, '#ffd89c');
      bg.addColorStop(0.18, '#ff7aa8');
      bg.addColorStop(0.42, '#7b2cbf');
      bg.addColorStop(0.75, '#1e1b4b');
      bg.addColorStop(1, '#090714');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Sweeping geometric sunburst rays
    const rayCount = isSideScreen ? 14 : 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * (isSideScreen ? -0.14 : 0.08));
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      const spread = (Math.PI / rayCount) * (0.35 + 0.14 * Math.sin(time * 1.4 + i));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a - spread, a + spread);
      ctx.closePath();

      const alpha = clayMode ? 0.14 : 0.18 + 0.08 * Math.sin(time * 1.8 + i * 1.3);
      if (i % 3 === 0) {
        ctx.fillStyle = `rgba(255, 198, 112, ${alpha})`;
      } else if (i % 3 === 1) {
        ctx.fillStyle = `rgba(244, 63, 130, ${alpha * 0.95})`;
      } else {
        ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.85})`;
      }
      ctx.fill();
    }
    ctx.restore();

    // Glowing solar rings
    const ringCount = isSideScreen ? 2 : 3;
    for (let r = 0; r < ringCount; r++) {
      const pulse = 1 + 0.05 * Math.sin(time * 2.1 - r * 0.9);
      const radius = (Math.min(width, height) * (0.16 + r * 0.13)) * pulse;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle =
        r === 0
          ? 'rgba(255, 243, 210, 0.85)'
          : r === 1
            ? 'rgba(251, 113, 133, 0.55)'
            : 'rgba(103, 232, 249, 0.35)';
      ctx.lineWidth = r === 0 ? 3.5 : 2;
      ctx.stroke();
    }

    // Core radiant sun orb
    const orbR = Math.min(width, height) * (isSideScreen ? 0.16 : 0.13) * (1 + 0.04 * Math.sin(time * 2.6));
    const orb = ctx.createRadialGradient(cx, cy, 1, cx, cy, orbR * 2.1);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.28, '#ffe6a7');
    orb.addColorStop(0.6, clayMode ? 'rgba(219, 112, 147, 0.45)' : 'rgba(244, 114, 182, 0.65)');
    orb.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Subtle LED pixel scanlines for realism
    if (!clayMode) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < height; y += 4) {
        ctx.fillRect(0, y, width, 1);
      }
      if (!isSideScreen) {
        // Subtle tour wordmark silhouette along lower third
        ctx.fillStyle = 'rgba(255, 248, 235, 0.78)';
        ctx.font = '600 22px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('S O L A R A', cx, height - 34);
      }
    }

    // Edge vignette frame
    const vig = ctx.createLinearGradient(0, 0, width, 0);
    vig.addColorStop(0, 'rgba(0,0,0,0.45)');
    vig.addColorStop(0.12, 'rgba(0,0,0,0)');
    vig.addColorStop(0.88, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    texture.needsUpdate = true;
  }

  // Initial frame
  draw(0, false);

  return { texture, draw, dispose: () => texture.dispose() };
}

/** Procedural soft matte concrete / riser texture with subtle grain */
export function createConcreteTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#323540';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal concrete step seams
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(0, y + 2, size, 1);
  }

  // Deterministic grain noise
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const bright = i % 2 === 0;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/** Procedural stadium pitch/floor surface with subtle concert floor plates & radial stage glow */
export function createFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151720';
  ctx.fillRect(0, 0, size, size);

  // Protective concert floor panels grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 24) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Stage spill light at top of UV (-Z)
  const spill = ctx.createRadialGradient(size * 0.5, size * 0.16, 10, size * 0.5, size * 0.25, size * 0.52);
  spill.addColorStop(0, 'rgba(244, 114, 182, 0.35)');
  spill.addColorStop(0.32, 'rgba(139, 92, 246, 0.16)');
  spill.addColorStop(0.65, 'rgba(34, 211, 238, 0.06)');
  spill.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spill;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural city ground map with warm amber night street avenues radiating from the stadium */
export function createCityGroundTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep asphalt night tone
  ctx.fillStyle = '#090b12';
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft outer stadium plaza concrete ring
  const plaza = ctx.createRadialGradient(cx, cy, 110, cx, cy, 240);
  plaza.addColorStop(0, '#1e202b');
  plaza.addColorStop(0.62, '#14161f');
  plaza.addColorStop(1, 'rgba(9, 11, 18, 0)');
  ctx.fillStyle = plaza;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  // Warm street grid lines
  ctx.strokeStyle = 'rgba(245, 180, 95, 0.12)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Tiny warm amber streetlights along avenues
  for (let x = 0; x <= size; x += step) {
    for (let y = 0; y <= size; y += 22) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > 195 && dist < 490) {
        const dot = ctx.createRadialGradient(x, y, 0, x, y, 6);
        dot.addColorStop(0, 'rgba(255, 206, 128, 0.72)');
        dot.addColorStop(1, 'rgba(255, 180, 90, 0)');
        ctx.fillStyle = dot;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += 22) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > 195 && dist < 490) {
        const dot = ctx.createRadialGradient(x, y, 0, x, y, 6);
        dot.addColorStop(0, 'rgba(255, 206, 128, 0.65)');
        dot.addColorStop(1, 'rgba(255, 180, 90, 0)');
        ctx.fillStyle = dot;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural lit apartment / office window facade for surrounding night city buildings */
export function createCityFacadeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e111a';
  ctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 20;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const roll = Math.abs(Math.sin(r * 41.7 + c * 17.3) * 43758.5453) % 1;
      if (roll > 0.64) {
        ctx.fillStyle =
          roll > 0.88
            ? 'rgba(255, 224, 168, 0.92)'
            : roll > 0.76
              ? 'rgba(251, 191, 112, 0.62)'
              : 'rgba(148, 197, 255, 0.35)';
        ctx.fillRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Small badge texture for section fascia numbers */
export function createFasciaLabelTexture(text: string): THREE.CanvasTexture {
  const w = 128;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(11, 13, 20, 0.92)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  ctx.fillStyle = 'rgba(245, 240, 232, 0.9)';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

