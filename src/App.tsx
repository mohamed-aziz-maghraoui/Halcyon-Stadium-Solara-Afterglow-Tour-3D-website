import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { BottomDock } from './components/BottomDock';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { PriceKey } from './components/PriceKey';
import { SectionTooltip } from './components/SectionTooltip';
import { StudioDrawer } from './components/StudioDrawer';
import { TopBar } from './components/TopBar';
import { VipTicketFlip } from './components/VipTicketFlip';
import { VENUE_CONFIG } from './config/venueConfig';
import { auth, googleProvider } from './firebase';
import {
  deleteUserBookings,
  loadUserBookings,
  saveUserBooking,
  syncUserProfile,
} from './services/bookingsService';
import {
  LOWER_BOWL_CAMERA,
  OVERVIEW_CAMERA,
  UPPER_BOWL_CAMERA,
  VIP_SKYBOX_CAMERA,
  applyBookedSeats,
  buildStadiumSections,
  findBestAdjacentPair,
  getAdjacentSeat,
  getAdjacentSection,
  getSeatViewCamera,
  getSectionFocusCamera,
} from './data/stadiumData';
import { mountStadiumScene, type StadiumSceneHandle } from './scene/stadiumScene';
import type {
  BookingRecord,
  HoveredSectionInfo,
  PriceBandId,
  RenderMode,
  StadiumSeat,
  StadiumSection,
  ViewStep,
} from './types/stadium';

const BOOKINGS_STORAGE_KEY = 'halcyon_bookings_v1';

function loadSavedBookings(): BookingRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingRecord[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<StadiumSceneHandle | null>(null);

  // Check ?clay query parameter directly on load (Step 03 of Halcyon Stadium guide)
  const initialMode: RenderMode = useMemo(() => {
    if (typeof window === 'undefined') return 'live';
    const params = new URLSearchParams(window.location.search);
    return params.has('clay') ? 'clay' : 'live';
  }, []);

  const baseSections = useMemo(() => buildStadiumSections(), []);
  const [savedBookings, setSavedBookings] = useState<BookingRecord[]>(() =>
    loadSavedBookings(),
  );

  const bookedSeatIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of savedBookings) {
      for (const s of b.seats) {
        ids.add(s.id);
      }
    }
    return ids;
  }, [savedBookings]);

  const sections = useMemo(
    () => applyBookedSeats(baseSections, bookedSeatIds),
    [baseSections, bookedSeatIds],
  );

  const totalSeats = useMemo(
    () => sections.reduce((sum, s) => sum + s.totalSeats, 0),
    [sections],
  );

  const freeSeats = useMemo(
    () => sections.reduce((sum, s) => sum + s.freeSeats, 0),
    [sections],
  );

  const [mode, setMode] = useState<RenderMode>(initialMode);
  const [step, setStep] = useState<ViewStep>('overview');
  const [activeFilterBand, setActiveFilterBand] = useState<PriceBandId | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredSectionInfo | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<StadiumSeat[]>([]);
  const [focusedSeat, setFocusedSeat] = useState<StadiumSeat | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [booking, setBooking] = useState<BookingRecord | null>(() => {
    const list = loadSavedBookings();
    return list.length > 0 ? list[list.length - 1] : null;
  });
  const [vipPassOpen, setVipPassOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const selectedSection = useMemo(
    () => (selectedSectionId ? sections.find((s) => s.id === selectedSectionId) ?? null : null),
    [selectedSectionId, sections],
  );

  const liveHoveredInfo = useMemo(() => {
    if (!hoveredInfo) return null;
    const latest = sections.find((s) => s.id === hoveredInfo.section.id);
    return latest ? { ...hoveredInfo, section: latest } : hoveredInfo;
  }, [hoveredInfo, sections]);

  // Persist guest bookings locally when signed out
  useEffect(() => {
    if (!authReady || user) return;
    try {
      window.localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(savedBookings));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedBookings, authReady, user]);

  // Subscribe to Firebase Auth state & sync cloud bookings on sign-in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        const local = loadSavedBookings();
        setSavedBookings(local);
        setBooking(local.length > 0 ? local[local.length - 1] : null);
        return;
      }

      void (async () => {
        try {
          await syncUserProfile(nextUser);
          const cloud = await loadUserBookings(nextUser.uid);
          setSavedBookings(cloud);
          setBooking(cloud.length > 0 ? cloud[cloud.length - 1] : null);
        } catch {
          setNotice('Signed in, but cloud bookings could not be loaded.');
        }
      })();
    });
    return unsubscribe;
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showNotice('Google sign-in could not be completed. Allow popups and try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      setNotice(null);
    } catch {
      showNotice('Could not sign out right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Stable refs for scene callbacks so Three.js scene mounts exactly once
  const selectedSectionRef = useRef<StadiumSection | null>(null);
  selectedSectionRef.current = selectedSection;

  const sectionsRef = useRef<StadiumSection[]>(sections);
  sectionsRef.current = sections;

  const handleSelectSection = (section: StadiumSection) => {
    const latestSection = sectionsRef.current.find((s) => s.id === section.id) ?? section;
    setSelectedSectionId(latestSection.id);
    const pair = findBestAdjacentPair(latestSection);
    setSelectedSeats(pair);
    setFocusedSeat(pair[0] ?? null);
    setStep('section');
    setHoveredInfo(null);
    setDockCollapsed(false);
    sceneRef.current?.setSelectedSectionId(latestSection.id);
    sceneRef.current?.setSelectedSeatIds(pair.map((s) => s.id));
    sceneRef.current?.setCameraTarget(getSectionFocusCamera(latestSection));
  };

  const handleStepSection = (delta: -1 | 1) => {
    if (!selectedSection) return;
    const next = getAdjacentSection(sections, selectedSection.id, delta);
    if (next) handleSelectSection(next);
  };

  const handleToggleSeat = (seat: StadiumSeat) => {
    if (!seat.isFree) return;
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      let next: StadiumSeat[];
      if (exists) {
        next = prev.filter((s) => s.id !== seat.id);
      } else if (prev.length >= Math.max(1, Math.min(4, VENUE_CONFIG.maxSeatsPerBooking))) {
        next = [...prev.slice(1), seat];
      } else {
        next = [...prev, seat];
      }
      sceneRef.current?.setSelectedSeatIds(next.map((s) => s.id));
      return next;
    });
    setFocusedSeat(seat);
  };

  const handleClearSelection = () => {
    setSelectedSeats([]);
    setFocusedSeat(null);
    sceneRef.current?.setSelectedSeatIds([]);
  };

  const handleStepSeat = (delta: -1 | 1) => {
    if (!selectedSection || !focusedSeat) return;
    const nextSeat = getAdjacentSeat(selectedSection, focusedSeat.id, delta);
    if (!nextSeat) return;
    setFocusedSeat(nextSeat);
    if (nextSeat.isFree) {
      setSelectedSeats([nextSeat]);
      sceneRef.current?.setSelectedSeatIds([nextSeat.id]);
    }
    sceneRef.current?.setCameraTarget(getSeatViewCamera(nextSeat));
  };

  const handleSelectSectionRef = useRef(handleSelectSection);
  handleSelectSectionRef.current = handleSelectSection;

  const handleSelectSeatIn3DRef = useRef((section: StadiumSection, seat: StadiumSeat) => {
    if (selectedSectionRef.current?.id !== section.id) {
      handleSelectSection(section);
      return;
    }
    const latestSection = sectionsRef.current.find((s) => s.id === section.id);
    const latestSeat = latestSection?.seats.find((s) => s.id === seat.id) ?? seat;
    if (!latestSeat.isFree) return;
    setSelectedSeats([latestSeat]);
    setFocusedSeat(latestSeat);
    setStep('seat');
    sceneRef.current?.setSelectedSeatIds([latestSeat.id]);
    sceneRef.current?.setCameraTarget(getSeatViewCamera(latestSeat));
  });

  // Mount Three.js stadium scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const handle = mountStadiumScene(container, baseSections, initialMode, {
      onHoverSection: (info) => setHoveredInfo(info),
      onSelectSection: (section) => handleSelectSectionRef.current(section),
      onSelectSeat: (section, seat) => handleSelectSeatIn3DRef.current(section, seat),
      onWebGLContextLost: () => setWebglLost(true),
    });

    sceneRef.current = handle;
    handle.setBookedSeatIds(Array.from(bookedSeatIds));

    return () => {
      handle.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseSections, initialMode]);

  // Sync mode, filter band, and booked seats into scene without remounting
  useEffect(() => {
    sceneRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    sceneRef.current?.setActiveFilterBand(activeFilterBand);
  }, [activeFilterBand]);

  useEffect(() => {
    sceneRef.current?.setBookedSeatIds(Array.from(bookedSeatIds));
  }, [bookedSeatIds]);

  const handleSaveCurrentPng = () => {
    const suffix = mode === 'clay' ? 'clay' : 'live';
    const name =
      step === 'overview'
        ? `overview-${suffix}.png`
        : step === 'vip'
          ? `view-vip-${suffix}.png`
          : selectedSection
            ? `section-${selectedSection.number}-${suffix}.png`
            : `halcyon-${suffix}.png`;
    sceneRef.current?.exportCurrentPng(name, 2560, 1440);
    setExportStatus(`Saved ${name} (2560×1440)`);
    window.setTimeout(() => setExportStatus(null), 3200);
  };

  const handleExportAllClayShots = async () => {
    if (isExportingAll || !sceneRef.current) return;
    setIsExportingAll(true);
    const prevMode = mode;
    if (prevMode !== 'clay') {
      setMode('clay');
      sceneRef.current.setMode('clay');
    }
    try {
      await sceneRef.current.exportAllClayShots((current, total, label) => {
        setExportStatus(`Saving shot ${current}/${total}: ${label}...`);
      });
      setExportStatus('Saved all 7 clay PNGs (2560×1440)');
    } finally {
      setIsExportingAll(false);
      window.setTimeout(() => setExportStatus(null), 4000);
    }
  };

  const handleResetOverview = () => {
    setStep('overview');
    setSelectedSectionId(null);
    setSelectedSeats([]);
    setFocusedSeat(null);
    setHoveredInfo(null);
    sceneRef.current?.setSelectedSectionId(null);
    sceneRef.current?.setSelectedSeatIds([]);
    sceneRef.current?.setCameraTarget(OVERVIEW_CAMERA);
  };

  // Keyboard shortcuts: P (save PNG), O (save all 7 clay shots), H (hide HUD), ArrowLeft/Right, Escape
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleSaveCurrentPng();
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        void handleExportAllClayShots();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'ArrowLeft') {
        if (step === 'section') {
          e.preventDefault();
          handleStepSection(-1);
        } else if (step === 'seat') {
          e.preventDefault();
          handleStepSeat(-1);
        }
      } else if (e.key === 'ArrowRight') {
        if (step === 'section') {
          e.preventDefault();
          handleStepSection(1);
        } else if (step === 'seat') {
          e.preventDefault();
          handleStepSeat(1);
        }
      } else if (e.key === 'Escape') {
        if (checkoutOpen) {
          setCheckoutOpen(false);
        } else if (vipPassOpen) {
          setVipPassOpen(false);
        } else if (studioOpen) {
          setStudioOpen(false);
        } else if (step !== 'overview') {
          handleResetOverview();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleQuickJumpSection = (sectionNumber: string) => {
    const sec = sections.find((s) => s.number === sectionNumber);
    if (sec) handleSelectSection(sec);
  };

  const handleJumpVip = () => {
    setStep('vip');
    setHoveredInfo(null);
    sceneRef.current?.setCameraTarget(VIP_SKYBOX_CAMERA);
  };

  const handleCompleteBooking = (record: BookingRecord) => {
    setSavedBookings((prev) => [...prev, record]);
    setBooking(record);
    setSelectedSeats([]);
    setFocusedSeat(null);
    sceneRef.current?.setSelectedSeatIds([]);
    setCheckoutOpen(false);
    setVipPassOpen(true);

    if (user) {
      void saveUserBooking(user.uid, record).catch(() => {
        showNotice('Reservation confirmed locally, but cloud sync failed.');
      });
    }
  };

  const handleResetReservations = () => {
    const refsToDelete = savedBookings.map((b) => b.reference);
    setSavedBookings([]);
    setBooking(null);
    setSelectedSeats([]);
    setFocusedSeat(null);
    sceneRef.current?.setSelectedSeatIds([]);
    sceneRef.current?.setBookedSeatIds([]);

    if (user && refsToDelete.length > 0) {
      void deleteUserBookings(user.uid, refsToDelete).catch(() => {
        showNotice('Could not clear saved reservations in the cloud.');
      });
    }
  };

  const handleFlyToSkybox = () => {
    setVipPassOpen(false);
    setStep('vip');
    setDockCollapsed(false);
    sceneRef.current?.setCameraTarget(VIP_SKYBOX_CAMERA);
  };

  const handleNewBooking = () => {
    handleResetOverview();
  };

  return (
    <main
      className="relative w-full h-screen overflow-hidden bg-[#07080d] text-stone-100"
      data-view-step={step}
      data-render-mode={mode}
    >
      {/* Dedicated WebGL Mount Container (never unmounted on HUD state updates) */}
      <div
        ref={mountRef}
        data-testid="stadium-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {/* WebGL fallback message if context is lost */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-white/12 bg-[#0f1119] p-6">
            <h1 className="font-serif text-2xl text-stone-100">Display paused</h1>
            <p className="text-sm text-stone-400 mt-2">
              The 3D stadium view lost its graphics context. Reload the page to restore Halcyon Stadium.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors"
            >
              Reload view
            </button>
          </div>
        </div>
      )}

      {/* Top Editorial Bar */}
      <TopBar
        step={step}
        mode={mode}
        hasSelectedSection={Boolean(selectedSection)}
        showStudioButton={VENUE_CONFIG.enableStudioDrawer}
        studioOpen={VENUE_CONFIG.enableStudioDrawer && studioOpen}
        user={user}
        authLoading={authLoading}
        onModeChange={setMode}
        onStepNavigate={(target) => {
          if (target === 'overview') {
            handleResetOverview();
          } else if (target === 'section' && selectedSection) {
            setStep('section');
            sceneRef.current?.setCameraTarget(getSectionFocusCamera(selectedSection));
          } else if (target === 'checkout') {
            if (booking) {
              handleJumpVip();
            } else if (selectedSeats.length > 0) {
              setCheckoutOpen(true);
            } else {
              handleJumpVip();
            }
          }
        }}
        onResetView={handleResetOverview}
        onSaveShot={handleSaveCurrentPng}
        onToggleStudio={() => setStudioOpen((open) => !open)}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {/* Transient Auth/Sync Notice */}
      {notice && (
        <div
          role="status"
          className="fixed top-[76px] right-6 z-30 max-w-xs rounded-xl border border-amber-300/30 bg-[#0c0f18] px-4 py-2.5 text-xs text-amber-100 shadow-xl"
        >
          {notice}
        </div>
      )}

      {/* Price Band Legend (desktop persistent + mobile collapsible) */}
      <PriceKey
        mode={mode}
        activeBand={activeFilterBand}
        totalSeats={totalSeats}
        freeSeats={freeSeats}
        onToggleBand={(band) =>
          setActiveFilterBand((prev) => (prev === band ? null : band))
        }
        onResetReservations={handleResetReservations}
      />

      {/* Hover Tooltip following cursor over sections */}
      <SectionTooltip info={liveHoveredInfo} mode={mode} />

      {/* Unified Collapsible Bottom Dock */}
      {!studioOpen && (
        <BottomDock
          step={step}
          mode={mode}
          collapsed={dockCollapsed}
          onToggleCollapsed={() => setDockCollapsed((c) => !c)}
          sections={sections}
          selectedSection={selectedSection}
          selectedSeats={selectedSeats}
          focusedSeat={focusedSeat}
          booking={booking}
          isExportingAll={isExportingAll}
          exportStatus={exportStatus}
          onQuickJumpOverview={handleResetOverview}
          onQuickJumpSection={handleQuickJumpSection}
          onQuickJumpLower={() => sceneRef.current?.setCameraTarget(LOWER_BOWL_CAMERA)}
          onQuickJumpUpper={() => sceneRef.current?.setCameraTarget(UPPER_BOWL_CAMERA)}
          onQuickJumpVip={handleJumpVip}
          onPrevSection={() => handleStepSection(-1)}
          onNextSection={() => handleStepSection(1)}
          onToggleSeat={handleToggleSeat}
          onClearSelection={handleClearSelection}
          onPickPair={() => {
            if (!selectedSection) return;
            const pair = findBestAdjacentPair(selectedSection);
            setSelectedSeats(pair);
            setFocusedSeat(pair[0] ?? null);
            sceneRef.current?.setSelectedSeatIds(pair.map((s) => s.id));
          }}
          onViewFromSeat={(seat) => {
            setFocusedSeat(seat);
            setStep('seat');
            sceneRef.current?.setCameraTarget(getSeatViewCamera(seat));
          }}
          onPrevSeat={() => handleStepSeat(-1)}
          onNextSeat={() => handleStepSeat(1)}
          onBackToSection={() => {
            if (!selectedSection) return;
            setStep('section');
            sceneRef.current?.setCameraTarget(getSectionFocusCamera(selectedSection));
          }}
          onOpenCheckout={() => setCheckoutOpen(true)}
          onShowPass={() => setVipPassOpen(true)}
          onExportAllClay={handleExportAllClayShots}
          onNewBooking={handleNewBooking}
        />
      )}

      {/* Checkout Modal */}
      <CheckoutDrawer
        open={checkoutOpen}
        section={selectedSection}
        seats={selectedSeats}
        onClose={() => setCheckoutOpen(false)}
        onComplete={handleCompleteBooking}
      />

      {/* VIP Ticket Flip Reveal */}
      <VipTicketFlip
        open={vipPassOpen}
        booking={booking}
        onClose={() => setVipPassOpen(false)}
        onFlyToSkybox={handleFlyToSkybox}
      />

      {/* Studio Drawer: Docs & Live Search */}
      {VENUE_CONFIG.enableStudioDrawer && (
        <StudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} />
      )}
    </main>
  );
}
