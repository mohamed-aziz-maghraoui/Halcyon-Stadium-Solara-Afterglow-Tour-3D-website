export type PriceBandId =
  | 'lower-side'
  | 'lower-end'
  | 'upper-side'
  | 'upper-end'
  | 'partial-view';

export type TierId = 'lower' | 'upper';

export type RenderMode = 'live' | 'clay';

export type ViewStep = 'overview' | 'section' | 'seat' | 'vip';

export interface PriceBand {
  id: PriceBandId;
  label: string;
  price: number;
  color: string;
  clayColor: string;
  shortDesc: string;
}

export interface StadiumSeat {
  id: string;
  sectionId: string;
  row: number;
  seatNumber: number;
  isFree: boolean;
  /** World coordinates of seat center (floor of chair base) */
  x: number;
  y: number;
  z: number;
  /** Outward radial yaw facing the center/stage */
  facingAngle: number;
}

export interface StadiumSection {
  id: string;
  number: string;
  tier: TierId;
  priceBand: PriceBandId;
  price: number;
  label: string;
  sightline: string;
  rating: number;
  /** Oval parametric angle range (radians, 0 = +X, PI/2 = +Z away from stage) */
  angleStart: number;
  angleEnd: number;
  angleCenter: number;
  /** Inner and outer radii multipliers relative to base tier oval */
  innerRx: number;
  innerRz: number;
  outerRx: number;
  outerRz: number;
  baseY: number;
  topY: number;
  rows: number;
  seatsPerRow: number;
  seats: StadiumSeat[];
  totalSeats: number;
  freeSeats: number;
}

export interface CameraTarget {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
}

export interface BookingRecord {
  reference: string;
  holderName: string;
  holderEmail: string;
  sectionNumber: string;
  sectionLabel: string;
  priceBandLabel: string;
  pricePerSeat: number;
  seats: { id: string; row: number; seatNumber: number }[];
  subtotal: number;
  bookingFee: number;
  total: number;
  vipUpgraded: boolean;
  purchasedAt: string;
}

export interface HoveredSectionInfo {
  section: StadiumSection;
  clientX: number;
  clientY: number;
}
