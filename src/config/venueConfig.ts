import type { PriceBand } from '../types/stadium';

export interface VenueConfig {
  /** Venue display name shown in the top bar, checkout, and VIP pass */
  venueName: string;
  /** Event or tour title shown beneath the venue name */
  showTitle: string;
  /** VIP suite label printed on the flipped gold skybox pass */
  vipSuiteLabel: string;
  /** Short suite code printed on the bottom-right of the VIP pass */
  vipSuiteCode: string;
  /** Currency symbol used across price keys, checkout, and passes */
  currencySymbol: string;
  /** Intl locale used for number formatting (e.g. 'en-GB', 'en-US', 'fr-FR') */
  currencyLocale: string;
  /** Venue fee multiplier applied at checkout (e.g. 0.08 = 8%) */
  bookingFeeRate: number;
  /** Label shown beside the venue fee line item at checkout */
  bookingFeeLabel: string;
  /** Maximum number of seats selectable in one reservation (1-4) */
  maxSeatsPerBooking: number;
  /** Show or hide the Studio drawer (Docs & Live Search) in the top bar */
  enableStudioDrawer: boolean;
  /** Disclaimer shown inside the checkout dialog before real payments are connected */
  checkoutDemoNotice: string;
  /** Quick starter chips shown in the Studio Live Search tab */
  quickSearches: string[];
  /** Five stadium seating price bands (IDs match the 3D bowl geometry) */
  priceBands: PriceBand[];
}

/**
 * Single white-label configuration file.
 * Edit these values to rebrand the venue, show, currency, pricing, or features.
 */
export const VENUE_CONFIG: VenueConfig = {
  venueName: 'Halcyon Stadium',
  showTitle: 'Solara · Afterglow Tour',
  vipSuiteLabel: 'Glass Skybox · South Tier',
  vipSuiteCode: 'SUITE 01',
  currencySymbol: '£',
  currencyLocale: 'en-GB',
  bookingFeeRate: 0.08,
  bookingFeeLabel: 'Venue fee (8%)',
  maxSeatsPerBooking: 4,
  enableStudioDrawer: true,
  checkoutDemoNotice:
    'Demo checkout — no real payment is taken. Completing unlocks a surprise VIP Skybox pass flip.',
  quickSearches: [
    'London weather tonight',
    'Upcoming stadium tours UK',
    'Major London concert venue bag policy',
  ],
  priceBands: [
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
  ],
};
