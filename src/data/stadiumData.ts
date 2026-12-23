import type {
  CameraTarget,
  PriceBand,
  PriceBandId,
  StadiumSeat,
  StadiumSection,
  TierId,
} from '../types/stadium';

export const SHOW_TITLE = 'Solara · Afterglow Tour';
export const VENUE_NAME = 'Halcyon Stadium';

/**
 * Core oval stadium dimensions (in meters).
 * The stage sits at the -Z end (angle ~ -PI/2).
 * Facing direction of the bowl is oriented so +Z is opposite the stage.
 */
export const STADIUM_DIMS = {
  floorRx: 34,
  floorRz: 47,
  stageZ: -35,
  stageWidth: 34,
  stageDepth: 14,
  stageHeight: 3.1,

  lowerInnerRx: 37,
  lowerInnerRz: 50,
  lowerOuterRx: 53,
  lowerOuterRz: 68,
  lowerBaseY: 1.6,
  lowerTopY: 14.4,
  lowerRows: 9,

  upperInnerRx: 52.5,
  upperInnerRz: 67.5,
  upperOuterRx: 68.5,
  upperOuterRz: 86,
  upperBaseY: 18.8,
  upperTopY: 32.8,
  upperRows: 8,

  roofInnerRx: 59,
  roofInnerRz: 76,
  roofOuterRx: 70,
  roofOuterRz: 88,
  roofY: 38.5,

  vipSkyboxPosition: [0, 18.0, 62.6] as [number, number, number],
  vipSkyboxLookAt: [0, 9.5, -30] as [number, number, number],
};

export const PRICE_BANDS: PriceBand[] = [
  {
    id: 'lower-side',
    label: 'Lower side',
    price: 249,
    color: '#f43f5e',
    clayColor: '#d94862',
    shortDesc: 'Prime lower bowl sightline',
  },
  {
    id: 'lower-end',
    label: 'Lower end',
    price: 149,
    color: '#f59e0b',
    clayColor: '#e09b2d',
    shortDesc: 'Facing the main stage',
  },
  {
    id: 'upper-side',
    label: 'Upper side',
    price: 99,
    color: '#22d3ee',
    clayColor: '#36b5cc',
    shortDesc: 'Elevated panoramic side',
  },
  {
    id: 'upper-end',
    label: 'Upper end',
    price: 59,
    color: '#818cf8',
    clayColor: '#757fd6',
    shortDesc: 'High full-bowl panorama',
  },
  {
    id: 'partial-view',
    label: 'Partial view',
    price: 45,
    color: '#34d399',
    clayColor: '#42b88f',
    shortDesc: 'Side-stage angled sightline',
  },
];

export const PRICE_BAND_MAP: Record<PriceBandId, PriceBand> = PRICE_BANDS.reduce(
  (acc, band) => {
    acc[band.id] = band;
    return acc;
  },
  {} as Record<PriceBandId, PriceBand>,
);

/** Deterministic pseudo-random generator so seat availability never flickers */
export function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Normalize angle to [-PI, PI] */
export function normalizeAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Classifies a section angle into its Halcyon Stadium price band.
 * Angle 0 = +X (east side), PI/2 = +Z (south / facing stage),
 * -PI/2 = -Z (north / directly behind stage, open rigging area).
 */
export function classifyPriceBand(tier: TierId, angleCenter: number): {
  band: PriceBandId;
  sightline: string;
  rating: number;
  label: string;
} {
  // Distance from stage axis (-PI/2)
  const distFromBack = Math.abs(normalizeAngle(angleCenter + Math.PI / 2));
  // Distance from front facing axis (+PI/2)
  const distFromFront = Math.abs(normalizeAngle(angleCenter - Math.PI / 2));

  if (distFromBack < 1.25) {
    return {
      band: 'partial-view',
      sightline: 'Steep side angle beside stage rigging',
      rating: 3,
      label: tier === 'lower' ? 'Lower tier · Side stage' : 'Upper tier · Side stage',
    };
  }

  if (distFromFront < 0.72) {
    if (tier === 'lower') {
      return {
        band: 'lower-end',
        sightline: 'Straight-on view of the stage',
        rating: 5,
        label: 'Lower tier · Facing the stage',
      };
    }
    return {
      band: 'upper-end',
      sightline: 'Wide elevated view facing the stage',
      rating: 4,
      label: 'Upper tier · Facing the stage',
    };
  }

  if (tier === 'lower') {
    return {
      band: 'lower-side',
      sightline: 'Close side-bowl view with full LED sightline',
      rating: 5,
      label: 'Lower tier · Side bowl',
    };
  }

  return {
    band: 'upper-side',
    sightline: 'Elevated side view over the entire crowd',
    rating: 4,
    label: 'Upper tier · Side bowl',
  };
}

/**
 * Computes exact point on an oval ring.
 */
export function ovalPoint(
  rx: number,
  rz: number,
  angle: number,
): { x: number; z: number } {
  return {
    x: Math.cos(angle) * rx,
    z: Math.sin(angle) * rz,
  };
}

/**
 * Generates a complete, symmetric oval stadium bowl with 2 tiers and 30 numbered sections.
 * Leaves a clean production gap behind the main stage (-PI/2 ± 0.42 rad).
 */
export function buildStadiumSections(): StadiumSection[] {
  const sections: StadiumSection[] = [];
  const gapHalf = 0.42; // Opening directly behind the giant stage LED wall
  const startAngle = -Math.PI / 2 + gapHalf;
  const endAngle = Math.PI * 1.5 - gapHalf;
  const totalArc = endAngle - startAngle;

  const aisleGap = 0.024; // Small angular aisle between adjacent sections

  const tiers: {
    tier: TierId;
    count: number;
    baseNumber: number;
    innerRx: number;
    innerRz: number;
    outerRx: number;
    outerRz: number;
    baseY: number;
    topY: number;
    rows: number;
    seatsPerRow: number;
  }[] = [
    {
      tier: 'lower',
      count: 15,
      baseNumber: 101,
      innerRx: STADIUM_DIMS.lowerInnerRx,
      innerRz: STADIUM_DIMS.lowerInnerRz,
      outerRx: STADIUM_DIMS.lowerOuterRx,
      outerRz: STADIUM_DIMS.lowerOuterRz,
      baseY: STADIUM_DIMS.lowerBaseY,
      topY: STADIUM_DIMS.lowerTopY,
      rows: STADIUM_DIMS.lowerRows,
      seatsPerRow: 12,
    },
    {
      tier: 'upper',
      count: 15,
      baseNumber: 201,
      innerRx: STADIUM_DIMS.upperInnerRx,
      innerRz: STADIUM_DIMS.upperInnerRz,
      outerRx: STADIUM_DIMS.upperOuterRx,
      outerRz: STADIUM_DIMS.upperOuterRz,
      baseY: STADIUM_DIMS.upperBaseY,
      topY: STADIUM_DIMS.upperTopY,
      rows: STADIUM_DIMS.upperRows,
      seatsPerRow: 14,
    },
  ];

  // Ordered numbering so Section 106 sits straight facing the stage
  for (const cfg of tiers) {
    const step = totalArc / cfg.count;
    for (let i = 0; i < cfg.count; i++) {
      const rawStart = startAngle + i * step + aisleGap * 0.5;
      const rawEnd = startAngle + (i + 1) * step - aisleGap * 0.5;
      const angleCenter = (rawStart + rawEnd) * 0.5;
      const number = String(cfg.baseNumber + i);
      const id = `sec-${number}`;

      const info = classifyPriceBand(cfg.tier, angleCenter);
      const price = PRICE_BAND_MAP[info.band].price;

      const seats: StadiumSeat[] = [];
      let freeSeats = 0;

      // Empty stadium configuration: every single seat across all tiers is open & selectable
      for (let r = 0; r < cfg.rows; r++) {
        const rowT = cfg.rows > 1 ? r / (cfg.rows - 1) : 0;
        const rx = cfg.innerRx + (cfg.outerRx - cfg.innerRx) * (0.08 + rowT * 0.84);
        const rz = cfg.innerRz + (cfg.outerRz - cfg.innerRz) * (0.08 + rowT * 0.84);
        const y = cfg.baseY + (cfg.topY - cfg.baseY) * rowT;

        for (let s = 0; s < cfg.seatsPerRow; s++) {
          const seatT = cfg.seatsPerRow > 1 ? s / (cfg.seatsPerRow - 1) : 0.5;
          const seatAngle = rawStart + (rawEnd - rawStart) * (0.07 + seatT * 0.86);
          const { x, z } = ovalPoint(rx, rz, seatAngle);

          // Orient each seat toward the stage center (0, 2, -24)
          const lookX = 0 - x;
          const lookZ = -24 - z;
          const facingAngle = Math.atan2(lookX, lookZ);

          freeSeats++;

          seats.push({
            id: `${id}-r${r + 1}-s${s + 1}`,
            sectionId: id,
            row: r + 1,
            seatNumber: s + 1,
            isFree: true,
            x,
            y,
            z,
            facingAngle,
          });
        }
      }

      sections.push({
        id,
        number,
        tier: cfg.tier,
        priceBand: info.band,
        price,
        label: info.label,
        sightline: info.sightline,
        rating: info.rating,
        angleStart: rawStart,
        angleEnd: rawEnd,
        angleCenter,
        innerRx: cfg.innerRx,
        innerRz: cfg.innerRz,
        outerRx: cfg.outerRx,
        outerRz: cfg.outerRz,
        baseY: cfg.baseY,
        topY: cfg.topY,
        rows: cfg.rows,
        seatsPerRow: cfg.seatsPerRow,
        seats,
        totalSeats: seats.length,
        freeSeats,
      });
    }
  }

  return sections;
}

/** Find a clean adjacent pair of free seats in a section */
export function findBestAdjacentPair(section: StadiumSection): StadiumSeat[] {
  const centerRow = Math.floor(section.rows / 2);
  const rowsSorted = Array.from({ length: section.rows }, (_, i) => i).sort(
    (a, b) => Math.abs(a - centerRow) - Math.abs(b - centerRow),
  );

  for (const r of rowsSorted) {
    const rowSeats = section.seats.filter((s) => s.row === r + 1);
    for (let i = 0; i < rowSeats.length - 1; i++) {
      if (rowSeats[i].isFree && rowSeats[i + 1].isFree) {
        return [rowSeats[i], rowSeats[i + 1]];
      }
    }
  }

  // Fallback to first 1-2 free seats
  return section.seats.filter((s) => s.isFree).slice(0, 2);
}

/** Compute booking totals with fixed transparent booking fee */
export function calculateBookingTotals(pricePerSeat: number, quantity: number) {
  const safeQty = Math.max(0, Math.floor(quantity));
  const subtotal = pricePerSeat * safeQty;
  const bookingFee = safeQty > 0 ? Math.round(subtotal * 0.08) : 0;
  return {
    subtotal,
    bookingFee,
    total: subtotal + bookingFee,
  };
}

/** Aerial overview camera looking down into the whole oval bowl toward the stage */
export const OVERVIEW_CAMERA: CameraTarget = {
  position: [0, 108, 126],
  lookAt: [0, 4, -8],
  fov: 46,
};

export const LOWER_BOWL_CAMERA: CameraTarget = {
  position: [40, 26, 46],
  lookAt: [0, 8, -32],
  fov: 52,
};

export const UPPER_BOWL_CAMERA: CameraTarget = {
  position: [-54, 42, 60],
  lookAt: [0, 9, -32],
  fov: 52,
};

export const VIP_SKYBOX_CAMERA: CameraTarget = {
  position: [0, 18.75, 63.3],
  lookAt: [0, 9.0, -28],
  fov: 60,
};

/** Camera zoomed into a specific section's block of seats */
export function getSectionFocusCamera(section: StadiumSection): CameraTarget {
  const midRx = (section.innerRx + section.outerRx) * 0.52;
  const midRz = (section.innerRz + section.outerRz) * 0.52;
  const centerPt = ovalPoint(midRx, midRz, section.angleCenter);
  const midY = (section.baseY + section.topY) * 0.48;

  // Position slightly inward and elevated facing the section seats cleanly (staying under roof opening)
  const inwardScale = section.tier === 'lower' ? 0.34 : 0.42;
  const camX = centerPt.x * inwardScale;
  const camZ = centerPt.z * inwardScale;
  const camY = midY + (section.tier === 'lower' ? 20 : 18);

  return {
    position: [camX, camY, camZ],
    lookAt: [centerPt.x, midY, centerPt.z],
    fov: 52,
  };
}

/** First-person eye-level camera right inside a seat facing the main stage */
export function getSeatViewCamera(seat: StadiumSeat): CameraTarget {
  const eyeHeight = 1.55;
  const pos: [number, number, number] = [seat.x, seat.y + eyeHeight, seat.z];
  // Aim toward main LED stage wall center
  const lookAt: [number, number, number] = [0, 10.5, STADIUM_DIMS.stageZ + 2];
  return {
    position: pos,
    lookAt,
    fov: 62,
  };
}

/** Returns deterministic clay-shot export presets matching Step 03 of the Halcyon Stadium guide */
export function getClayShotPresets(sections: StadiumSection[]): {
  filename: string;
  label: string;
  camera: CameraTarget;
}[] {
  const presets: { filename: string; label: string; camera: CameraTarget }[] = [
    {
      filename: 'overview-clay.png',
      label: 'Stadium overview',
      camera: OVERVIEW_CAMERA,
    },
  ];

  for (const band of PRICE_BANDS) {
    // Pick the most representative front/central section of each price band
    const candidates = sections.filter((s) => s.priceBand === band.id);
    candidates.sort((a, b) => {
      const distA = Math.abs(normalizeAngle(a.angleCenter - Math.PI / 2));
      const distB = Math.abs(normalizeAngle(b.angleCenter - Math.PI / 2));
      return distA - distB;
    });
    const chosen = candidates[0];
    if (chosen) {
      const midSeat =
        chosen.seats[Math.floor(chosen.seats.length * 0.45)] ?? chosen.seats[0];
      presets.push({
        filename: `view-${band.id}-clay.png`,
        label: band.label,
        camera: getSeatViewCamera(midSeat),
      });
    }
  }

  presets.push({
    filename: 'view-vip-clay.png',
    label: 'VIP skybox',
    camera: VIP_SKYBOX_CAMERA,
  });

  return presets;
}

/** Apply user-reserved seat IDs to sections so counts and availability stay in sync */
export function applyBookedSeats(
  sections: StadiumSection[],
  bookedIds: ReadonlySet<string>,
): StadiumSection[] {
  if (bookedIds.size === 0) return sections;
  return sections.map((section) => {
    let changed = false;
    let freeSeats = 0;
    const seats = section.seats.map((seat) => {
      const isFree = !bookedIds.has(seat.id);
      if (isFree !== seat.isFree) changed = true;
      if (isFree) freeSeats++;
      return isFree === seat.isFree ? seat : { ...seat, isFree };
    });
    if (!changed) return section;
    return { ...section, seats, freeSeats };
  });
}

/** Return the previous/next section within the same tier, wrapping smoothly */
export function getAdjacentSection(
  sections: StadiumSection[],
  currentSectionId: string,
  delta: -1 | 1,
): StadiumSection | null {
  const current = sections.find((s) => s.id === currentSectionId);
  if (!current) return null;
  const tierSections = sections.filter((s) => s.tier === current.tier);
  const idx = tierSections.findIndex((s) => s.id === currentSectionId);
  if (idx === -1 || tierSections.length === 0) return null;
  const nextIdx = (idx + delta + tierSections.length) % tierSections.length;
  return tierSections[nextIdx] ?? null;
}

/** Return the previous/next seat in a section (skipping reserved seats when possible) */
export function getAdjacentSeat(
  section: StadiumSection,
  currentSeatId: string,
  delta: -1 | 1,
): StadiumSeat | null {
  const idx = section.seats.findIndex((s) => s.id === currentSeatId);
  if (idx === -1 || section.seats.length === 0) return null;
  for (let step = 1; step <= section.seats.length; step++) {
    const nextIdx = (idx + delta * step + section.seats.length) % section.seats.length;
    const candidate = section.seats[nextIdx];
    if (candidate && candidate.isFree) return candidate;
  }
  return section.seats[(idx + delta + section.seats.length) % section.seats.length] ?? null;
}

export function formatGBP(amount: number): string {
  return new Intl.NumberFormat('en-TN', {
    style: 'currency',
    currency: 'TND',
    maximumFractionDigits: 3,
  }).format(amount);
}
