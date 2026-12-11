import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Layers,
  MapPin,
  Maximize2,
  Moon,
  RotateCcw,
  Sun,
  Sunset,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ApartmentUnit,
  LightingPreset,
  PROJECT_INFO,
  TOWER_CONFIG,
  TowerId,
  buildFloorData,
  getFloorElevationM,
} from './data/residences';
import { BuildingScene, SceneViewMode } from './three/BuildingScene';
import { FloorPlanModal } from './components/FloorPlanModal';
import { PanoramaViewer } from './components/PanoramaViewer';
import { BookingForm } from './components/BookingForm';
import { BookingModal } from './components/BookingModal';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BuildingScene | null>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [viewMode, setViewMode] = useState<SceneViewMode>('exterior');
  const [isTopDown, setIsTopDown] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('sunset');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [selectedTower, setSelectedTower] = useState<TowerId>('north');
  const [selectedLevel, setSelectedLevel] = useState<number>(10);
  const [hoveredFloor, setHoveredFloor] = useState<{ towerId: TowerId; level: number } | null>(null);

  const [hoveredApartment, setHoveredApartment] = useState<ApartmentUnit | null>(null);
  const [selectedApartment, setSelectedApartment] = useState<ApartmentUnit | null>(null);
  const [planApartment, setPlanApartment] = useState<ApartmentUnit | null>(null);

  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingApartment, setBookingApartment] = useState<ApartmentUnit | null>(null);

  const activeFloorData = useMemo(
    () => buildFloorData(selectedTower, selectedLevel),
    [selectedTower, selectedLevel]
  );

  const activeCardApartment = hoveredApartment ?? selectedApartment ?? activeFloorData.apartments[0];

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const scene = new BuildingScene(mountEl, {
      onReady: () => setSceneReady(true),
      onFloorHover: (info) => setHoveredFloor(info),
      onFloorSelect: (towerId, level) => {
        setSelectedTower(towerId);
        setSelectedLevel(level);
      },
      onApartmentHover: (apt) => setHoveredApartment(apt),
      onApartmentSelect: (apt) => setSelectedApartment(apt),
      onContextLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectTower = (towerId: TowerId) => {
    const cfg = TOWER_CONFIG[towerId];
    const nextLevel = Math.min(selectedLevel, cfg.maxLevel);
    setSelectedTower(towerId);
    setSelectedLevel(nextLevel);
    setSelectedApartment(null);
    setHoveredApartment(null);
    sceneRef.current?.selectFloor(towerId, nextLevel, true);
  };

  const handleSelectLevel = (level: number) => {
    const cfg = TOWER_CONFIG[selectedTower];
    const clamped = Math.max(cfg.minLevel, Math.min(cfg.maxLevel, level));
    setSelectedLevel(clamped);
    setSelectedApartment(null);
    setHoveredApartment(null);
    sceneRef.current?.selectFloor(selectedTower, clamped, true);
  };

  const handleEnterFloorView = (aptToFocus?: ApartmentUnit) => {
    setViewMode('floor');
    setIsTopDown(false);
    const targetApt = aptToFocus ?? activeFloorData.apartments[0];
    setSelectedApartment(targetApt);
    sceneRef.current?.setViewMode('floor', false);
    sceneRef.current?.setSelectedApartment(targetApt.id);
    scrollToSection('hero');
  };

  const handleExitFloorView = () => {
    setViewMode('exterior');
    setIsTopDown(false);
    setSelectedApartment(null);
    setHoveredApartment(null);
    sceneRef.current?.setViewMode('exterior', false);
  };

  const handleToggleTopDown = (topDown: boolean) => {
    setIsTopDown(topDown);
    sceneRef.current?.setTopDown(topDown);
  };

  const handleSelectApartmentInFloorView = (apt: ApartmentUnit) => {
    setSelectedApartment(apt);
    sceneRef.current?.setSelectedApartment(apt.id);
  };

  const handleChangeLighting = (preset: LightingPreset) => {
    setLighting(preset);
    sceneRef.current?.setLighting(preset);
  };

  const handleResetView = () => {
    setViewMode('exterior');
    setIsTopDown(false);
    setSelectedApartment(null);
    setHoveredApartment(null);
    sceneRef.current?.resetOverview();
  };

  const handleOpenBookingModal = (apt?: ApartmentUnit | null) => {
    setBookingApartment(apt ?? null);
    setIsBookingModalOpen(true);
  };

  const handleBookFromSection = (apt?: ApartmentUnit | null) => {
    if (apt) {
      setBookingApartment(apt);
    }
    scrollToSection('contact');
  };

  const towerCfg = TOWER_CONFIG[selectedTower];
  const levelOptions = useMemo(() => {
    const list: number[] = [];
    for (let l = towerCfg.maxLevel; l >= towerCfg.minLevel; l--) {
      list.push(l);
    }
    return list;
  }, [towerCfg]);

  const activeElevationM = Math.round(getFloorElevationM(selectedLevel));

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0D1014] text-[#F4F1EA]">
      {/* Fixed Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-8 border-b border-white/10 bg-[#0D1014]/88 px-5 py-3.5 md:px-10">
        {/* Zone 1: Single Text Wordmark */}
        <a
          href="#hero"
          className="font-display text-2xl font-medium tracking-tight text-[#F4F1EA] whitespace-nowrap shrink-0 hover:text-[#C49A6C] transition-colors"
        >
          {PROJECT_INFO.name}
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-[#E5E0D7] md:flex">
          <a
            href="#hero"
            className="whitespace-nowrap shrink-0 border-b border-transparent pb-0.5 transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
          >
            3D Model
          </a>
          <a
            href="#residences"
            className="whitespace-nowrap shrink-0 border-b border-transparent pb-0.5 transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
          >
            Residences
          </a>
          <a
            href="#tour"
            className="whitespace-nowrap shrink-0 border-b border-transparent pb-0.5 transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
          >
            360° Tour
          </a>
          <a
            href="#about"
            className="whitespace-nowrap shrink-0 border-b border-transparent pb-0.5 transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
          >
            About
          </a>
          <a
            href="#contact"
            className="whitespace-nowrap shrink-0 border-b border-transparent pb-0.5 transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
          >
            Contact
          </a>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleBookFromSection(viewMode === 'floor' ? activeCardApartment : null)}
            className="rounded-lg bg-[#C49A6C] px-4 py-2 text-xs font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81] focus-visible:outline-2 focus-visible:outline-[#F4F1EA] whitespace-nowrap shrink-0"
          >
            Book a viewing
          </button>
        </div>
      </header>

      {/* SECTION 1: Full-Screen Interactive 3D Hero & Floor Explorer */}
      <section
        id="hero"
        className="relative h-screen min-h-[680px] w-full overflow-hidden border-b border-white/10"
      >
        <div
          ref={canvasMountRef}
          className="absolute inset-0 h-full w-full"
          aria-label="Interactive 3D architectural model of Vespera Residences"
        />

        {/* Contrast Scrims */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-36 bg-gradient-to-b from-[#090C10]/85 via-[#090C10]/40 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-t from-[#090C10]/88 via-[#090C10]/35 to-transparent" />

        {/* Editorial Hero Title Lockup */}
        {viewMode === 'exterior' && (
          <div className="pointer-events-none absolute left-5 top-20 z-10 max-w-md md:left-10 md:top-24">
            <p className="text-xs font-medium tracking-wide text-[#C49A6C]">
              {PROJECT_INFO.location}
            </p>
            <h1 className="mt-1 font-display text-4xl font-medium leading-tight tracking-tight text-[#F4F1EA] [text-wrap:balance] md:text-5xl">
              {PROJECT_INFO.fullName}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#DFD9CF] md:text-sm">
              {PROJECT_INFO.tagline}
            </p>
          </div>
        )}

        {/* Interactive Floor Hover Readout */}
        {viewMode === 'exterior' && hoveredFloor && !dockCollapsed && (
          <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-lg border border-white/15 bg-[#11151B]/95 px-4 py-2 text-xs text-[#F4F1EA] shadow-lg">
            <span className="font-medium text-[#C49A6C]">
              {TOWER_CONFIG[hoveredFloor.towerId].name}
            </span>
            <span className="mx-2 text-white/30">·</span>
            <span className="font-semibold">Level {hoveredFloor.level}</span>
            <span className="mx-2 text-white/30">·</span>
            <span className="text-[#B8B2A8]">Click to frame floor</span>
          </div>
        )}

        {/* WebGL Context Lost Fallback */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0D1014]/95 p-6 text-center">
            <div className="max-w-md rounded-xl border border-white/15 bg-[#141920] p-6">
              <h2 className="font-display text-2xl text-[#F4F1EA]">3D Viewport Paused</h2>
              <p className="mt-2 text-sm text-[#A7A198]">
                Graphics context was suspended. Scroll down to explore floor plans, the 360° room
                tour, and booking.
              </p>
              <a
                href="#residences"
                className="mt-4 inline-flex rounded-lg bg-[#C49A6C] px-4 py-2 text-xs font-semibold text-[#111419]"
              >
                Browse Residences
              </a>
            </div>
          </div>
        )}

        {/* Initial Loading Curtain */}
        {!sceneReady && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0D1014]">
            <p className="font-display text-4xl font-medium tracking-tight text-[#F4F1EA]">
              {PROJECT_INFO.fullName}
            </p>
            <p className="mt-2 text-xs tracking-wide text-[#9A948B]">
              Preparing architectural 3D environment…
            </p>
          </div>
        )}

        {/* Unified Bottom Dock + Active Apartment Card */}
        <div className="absolute bottom-4 left-1/2 z-20 flex w-[min(960px,94vw)] -translate-x-1/2 flex-col items-center gap-2.5">
          {viewMode === 'floor' && activeCardApartment && !dockCollapsed && (
            <div className="w-full rounded-xl border border-white/15 bg-[#11151B]/95 p-4 shadow-2xl">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#A7A198]">
                    <span className="font-mono font-semibold text-[#C49A6C]">
                      {activeCardApartment.unitCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCardApartment.towerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>Level {activeCardApartment.level}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activeCardApartment.availability === 'Available'
                          ? 'font-medium text-[#6AC797]'
                          : activeCardApartment.availability === 'Reserved'
                            ? 'font-medium text-[#E0B167]'
                            : 'font-medium text-[#8C929B]'
                      }
                    >
                      {activeCardApartment.availability}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <h2 className="font-display text-2xl font-medium text-[#F4F1EA]">
                      {activeCardApartment.type}
                    </h2>
                    <span className="font-mono text-sm text-[#D6D0C7] tabular-nums">
                      {activeCardApartment.totalSqm} m² ({activeCardApartment.interiorSqm} int +{' '}
                      {activeCardApartment.balconySqm} terrace)
                    </span>
                    <span className="font-mono text-sm font-medium text-[#C49A6C] tabular-nums">
                      {activeCardApartment.priceDisplay}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#A7A198] tabular-nums">
                    {activeCardApartment.bedrooms} Bed · {activeCardApartment.bathrooms} Bath ·{' '}
                    {activeCardApartment.balconies}{' '}
                    {activeCardApartment.balconies === 1 ? 'Balcony' : 'Balconies'} ·{' '}
                    {activeCardApartment.orientation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPlanApartment(activeCardApartment)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C49A6C] px-3.5 py-2 text-xs font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81] whitespace-nowrap"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Apartment plan
                  </button>
                  <a
                    href="#tour"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C49A6C] whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#C49A6C]" />
                    360° Tour
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenBookingModal(activeCardApartment)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C49A6C] whitespace-nowrap"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#C49A6C]" />
                    Book
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Collapse / Scroll Helper Row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDockCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#11151B]/92 px-3 py-1 text-[11px] font-medium text-[#CFC9BF] transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Hide Controls
                </>
              )}
            </button>
            <a
              href="#residences"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#11151B]/92 px-3 py-1 text-[11px] font-medium text-[#C49A6C] transition-colors hover:border-[#C49A6C]"
            >
              <span>Explore Site</span>
              <ArrowDown className="h-3 w-3" />
            </a>
          </div>

          {!dockCollapsed && (
            <div className="w-full rounded-xl border border-white/15 bg-[#11151B]/95 px-3.5 py-2.5 shadow-2xl">
              {viewMode === 'exterior' ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {/* Tower Switcher */}
                  <div className="flex items-center gap-1 rounded-lg bg-[#0A0D12] p-1">
                    {(['north', 'south'] as TowerId[]).map((tid) => (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => handleSelectTower(tid)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          selectedTower === tid
                            ? 'bg-[#C49A6C] text-[#111419] font-semibold'
                            : 'text-[#B8B2A8] hover:text-[#F4F1EA]'
                        }`}
                      >
                        {TOWER_CONFIG[tid].name}
                      </button>
                    ))}
                  </div>

                  {/* Floor Picker + View Floor Plan */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-[#0A0D12] px-2 py-1">
                      <Layers className="h-3.5 w-3.5 text-[#C49A6C]" />
                      <button
                        type="button"
                        onClick={() => handleSelectLevel(selectedLevel - 1)}
                        disabled={selectedLevel <= towerCfg.minLevel}
                        className="flex h-6 w-6 items-center justify-center rounded text-xs text-[#CFC9BF] hover:bg-white/10 disabled:opacity-35"
                        aria-label="Previous floor"
                      >
                        −
                      </button>
                      <select
                        aria-label="Select floor level"
                        value={selectedLevel}
                        onChange={(e) => handleSelectLevel(Number(e.target.value))}
                        className="bg-transparent px-1 font-mono text-xs font-semibold text-[#F4F1EA] focus:outline-none tabular-nums"
                      >
                        {levelOptions.map((lvl) => (
                          <option key={lvl} value={lvl} className="bg-[#11151B] text-[#F4F1EA]">
                            Level {lvl}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleSelectLevel(selectedLevel + 1)}
                        disabled={selectedLevel >= towerCfg.maxLevel}
                        className="flex h-6 w-6 items-center justify-center rounded text-xs text-[#CFC9BF] hover:bg-white/10 disabled:opacity-35"
                        aria-label="Next floor"
                      >
                        +
                      </button>
                      <span className="hidden border-l border-white/10 pl-2 font-mono text-[11px] text-[#8E887F] sm:inline tabular-nums">
                        +{activeElevationM}m
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleEnterFloorView()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F1EA] px-3.5 py-2 text-xs font-semibold text-[#111419] transition-colors hover:bg-[#C49A6C] whitespace-nowrap"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      View floor plan
                    </button>
                  </div>

                  {/* Lighting + Zoom + Reset */}
                  <div className="flex items-center gap-1.5">
                    <div
                      className="flex items-center gap-1 rounded-lg bg-[#0A0D12] p-1"
                      role="group"
                      aria-label="Time of day lighting"
                    >
                      <button
                        type="button"
                        onClick={() => handleChangeLighting('day')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          lighting === 'day'
                            ? 'bg-white/15 text-[#F4F1EA]'
                            : 'text-[#9B958C] hover:text-[#F4F1EA]'
                        }`}
                      >
                        <Sun className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Day</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeLighting('sunset')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          lighting === 'sunset'
                            ? 'bg-white/15 text-[#C49A6C]'
                            : 'text-[#9B958C] hover:text-[#F4F1EA]'
                        }`}
                      >
                        <Sunset className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Sunset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeLighting('night')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          lighting === 'night'
                            ? 'bg-white/15 text-[#9BB8E3]'
                            : 'text-[#9B958C] hover:text-[#F4F1EA]'
                        }`}
                      >
                        <Moon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Night</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => sceneRef.current?.zoomBy(0.8)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#0A0D12] text-[#CFC9BF] transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
                      aria-label="Zoom in 3D view"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sceneRef.current?.zoomBy(1.25)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#0A0D12] text-[#CFC9BF] transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
                      aria-label="Zoom out 3D view"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetView}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#0A0D12] text-[#CFC9BF] transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
                      aria-label="Reset 3D camera"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExitFloorView}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0A0D12] px-3 py-1.5 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C49A6C] whitespace-nowrap"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Towers
                    </button>
                    <span className="text-xs font-medium text-[#D5CFC6] whitespace-nowrap">
                      {towerCfg.name} · Level {selectedLevel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0A0D12] p-1">
                    {activeFloorData.apartments.map((apt) => {
                      const active = activeCardApartment?.id === apt.id;
                      return (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => handleSelectApartmentInFloorView(apt)}
                          className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#C49A6C] font-semibold text-[#111419]'
                              : 'text-[#B8B2A8] hover:text-[#F4F1EA]'
                          }`}
                        >
                          {apt.unitCode}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1 rounded-lg bg-[#0A0D12] p-1">
                      <button
                        type="button"
                        onClick={() => handleToggleTopDown(false)}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          !isTopDown ? 'bg-white/15 text-[#F4F1EA]' : 'text-[#9B958C] hover:text-[#F4F1EA]'
                        }`}
                      >
                        3D Cutaway
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTopDown(true)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isTopDown ? 'bg-white/15 text-[#F4F1EA]' : 'text-[#9B958C] hover:text-[#F4F1EA]'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Top-Down
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => sceneRef.current?.zoomBy(0.8)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#0A0D12] text-[#CFC9BF] transition-colors hover:border-[#C49A6C]"
                      aria-label="Zoom in floor view"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sceneRef.current?.zoomBy(1.25)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#0A0D12] text-[#CFC9BF] transition-colors hover:border-[#C49A6C]"
                      aria-label="Zoom out floor view"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2: Residences & Floor Explorer Directory */}
      <section
        id="residences"
        className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-20 md:px-10 md:py-24"
      >
        <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-[#C49A6C]">
              Residences &amp; Floor Plates
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F4F1EA] [text-wrap:balance] md:text-4xl">
              Explore Every Level Across Twin Harbour Towers
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#A7A198]">
              Select a tower and level below to inspect residence layouts, review availability, open
              the architectural blueprint, or frame the level directly in the 3D model above.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-[#13171D] p-1">
              {(['north', 'south'] as TowerId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => handleSelectTower(tid)}
                  className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedTower === tid
                      ? 'bg-[#C49A6C] text-[#111419] font-semibold'
                      : 'text-[#B8B2A8] hover:text-[#F4F1EA]'
                  }`}
                >
                  {TOWER_CONFIG[tid].name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[240px_1fr]">
          {/* Floor Selector Column */}
          <div>
            <div className="mb-3 flex items-center justify-between text-xs text-[#9B958C]">
              <span>Select Floor</span>
              <span className="font-mono tabular-nums">
                Levels {towerCfg.minLevel}–{towerCfg.maxLevel}
              </span>
            </div>
            <div className="grid max-h-[420px] grid-cols-3 gap-1.5 overflow-y-auto pr-1 lg:grid-cols-2">
              {levelOptions.map((lvl) => {
                const active = lvl === selectedLevel;
                const isPh = lvl >= towerCfg.maxLevel - 1;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleSelectLevel(lvl)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'border-[#C49A6C] bg-[#C49A6C]/15 text-[#F4F1EA] font-semibold'
                        : 'border-white/10 bg-[#13171D] text-[#B8B2A8] hover:border-white/25 hover:text-[#F4F1EA]'
                    }`}
                  >
                    <span className="font-mono tabular-nums">L{String(lvl).padStart(2, '0')}</span>
                    {isPh && <span className="text-[10px] text-[#C49A6C]">PH</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Apartments on Selected Level */}
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-medium text-[#F4F1EA]">
                  {towerCfg.name} · Level {selectedLevel}
                </h3>
                <p className="text-xs text-[#9B958C] tabular-nums">
                  Elevation +{activeElevationM} m above harbour promenade · 4 residences on this
                  plate
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleEnterFloorView()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#C49A6C]/50 bg-[#C49A6C]/10 px-4 py-2 text-xs font-medium text-[#E5C196] transition-colors hover:bg-[#C49A6C] hover:text-[#111419]"
              >
                <Building2 className="h-3.5 w-3.5" />
                Inspect Level {selectedLevel} in 3D
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {activeFloorData.apartments.map((apt) => {
                const statusClass =
                  apt.availability === 'Available'
                    ? 'text-[#6AC797]'
                    : apt.availability === 'Reserved'
                      ? 'text-[#E0B167]'
                      : 'text-[#8C929B]';

                return (
                  <article
                    key={apt.id}
                    className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#13171D] p-6 transition-colors hover:border-[#C49A6C]/45"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono font-semibold text-[#C49A6C]">
                          {apt.unitCode} · {apt.orientation}
                        </span>
                        <span className={`font-medium ${statusClass}`}>{apt.availability}</span>
                      </div>

                      <div className="mt-2 flex items-baseline justify-between gap-3">
                        <h4 className="font-display text-2xl font-medium text-[#F4F1EA]">
                          {apt.type}
                        </h4>
                        <span className="font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                          {apt.priceDisplay}
                        </span>
                      </div>

                      <p className="mt-2 text-sm leading-relaxed text-[#A7A198]">{apt.summary}</p>

                      <dl className="mt-5 grid grid-cols-4 gap-3 border-t border-white/10 pt-4 text-xs">
                        <div>
                          <dt className="text-[#857F76]">Total Area</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium text-[#F4F1EA] tabular-nums">
                            {apt.totalSqm} m²
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#857F76]">Beds</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium text-[#F4F1EA] tabular-nums">
                            {apt.bedrooms}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#857F76]">Baths</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium text-[#F4F1EA] tabular-nums">
                            {apt.bathrooms}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#857F76]">Balconies</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium text-[#F4F1EA] tabular-nums">
                            {apt.balconies}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPlanApartment(apt)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C49A6C] px-3.5 py-2 text-xs font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        Floor Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEnterFloorView(apt)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C49A6C]"
                      >
                        3D Cutaway
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBookFromSection(apt)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-[#C8C2B8] transition-colors hover:border-[#C49A6C] hover:text-[#F4F1EA]"
                      >
                        Book
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: 360° Interior Room Tour */}
      <section id="tour" className="border-t border-white/10 bg-[#0A0D11] py-20 md:py-24">
        <div className="mx-auto max-w-[1200px] px-5 md:px-10">
          <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="text-xs font-medium tracking-wide text-[#C49A6C]">
                Interactive Interior Experience
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F4F1EA] [text-wrap:balance] md:text-4xl">
                360° Residence Room Tour
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A7A198]">
                Drag inside the panorama to inspect material finishes, low-iron harbour glazing, and
                recessed outdoor loggias. Switch rooms below or expand to fullscreen.
              </p>
            </div>
          </div>

          <PanoramaViewer
            mode="inline"
            unitLabel={selectedApartment?.unitCode}
            onBookViewing={() => handleBookFromSection(selectedApartment)}
          />
        </div>
      </section>

      {/* SECTION 4: About the Architecture */}
      <section
        id="about"
        className="mx-auto max-w-[1200px] scroll-mt-16 border-t border-white/10 px-5 py-20 md:px-10 md:py-24"
      >
        <div className="grid gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#C49A6C]">
              Architectural Vision · {PROJECT_INFO.architect}
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F4F1EA] [text-wrap:balance] md:text-4xl">
              Architecture Shaped by Light and Tide
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#C2BCB2]">
              Vespera Residences pairs two sculpted limestone and champagne-bronze towers above a
              shared waterfront podium at Port Aurelia Harbourfront. Deep cantilevered terraces
              temper coastal sunlight while opening panoramic 270-degree views across the yacht
              basin and outer sea horizon.
            </p>

            <div className="mt-8 grid gap-6 border-t border-white/10 pt-8 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F1EA]">Honed Travertine &amp; Bronze</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#9E988E]">
                  Every floor plate is framed by Roman travertine soffits and anodized champagne
                  bronze mullions engineered to weather coastal salt air gracefully.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F4F1EA]">Harbourfront Sanctuary</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#9E988E]">
                  24-hour concierge, thermal stone spa, infinity podium pool, private yacht jetty,
                  and acoustic triple-glazed curtain walls.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 self-start rounded-xl border border-white/12 bg-[#13171D] p-6 md:p-8">
            <div className="border-b border-white/10 pb-5">
              <p className="font-mono text-3xl font-medium text-[#F4F1EA] tabular-nums">160</p>
              <p className="mt-1 text-xs text-[#9B958C]">Waterfront residences across 24 &amp; 18 levels</p>
            </div>
            <div className="border-b border-white/10 pb-5">
              <p className="font-mono text-3xl font-medium text-[#F4F1EA] tabular-nums">3.8 m</p>
              <p className="mt-1 text-xs text-[#9B958C]">Penthouse clear ceiling height with corner glass</p>
            </div>
            <div className="pt-2">
              <p className="font-mono text-3xl font-medium text-[#F4F1EA] tabular-nums">2,400 m²</p>
              <p className="mt-1 text-xs text-[#9B958C]">Landscaped podium cypress gardens &amp; pool</p>
            </div>
            <div className="pt-2">
              <p className="font-mono text-3xl font-medium text-[#C49A6C] tabular-nums">
                {PROJECT_INFO.completion}
              </p>
              <p className="mt-1 text-xs text-[#9B958C]">Scheduled architectural handover</p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: Contact & Book a Private Viewing */}
      <section
        id="contact"
        className="scroll-mt-16 border-t border-white/10 bg-[#0A0D11] py-20 md:py-24"
      >
        <div className="mx-auto grid max-w-[1200px] gap-12 px-5 md:px-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#C49A6C]">
              Private Sales Gallery
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F4F1EA] [text-wrap:balance] md:text-4xl">
              Book a Private Viewing
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#A7A198]">
              Arrange a private architectural presentation at our harbourfront pavilion or request a
              live virtual tour with our senior residence advisor. Inquiries send directly to our
              sales team with an automatic confirmation to your inbox.
            </p>

            <div className="mt-8 space-y-4 border-t border-white/10 pt-6 text-sm text-[#CFC9BF]">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C49A6C]" />
                <div>
                  <p className="font-medium text-[#F4F1EA]">Port Aurelia Harbourfront · Parcel 04</p>
                  <p className="text-xs text-[#8E887F]">Open daily 10:00 – 19:00 by appointment</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#C49A6C]" />
                <div>
                  <p className="font-medium text-[#F4F1EA]">Private Scale Model &amp; Material Studio</p>
                  <p className="text-xs text-[#8E887F]">
                    Inspect travertine, walnut, and glazing samples in person
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-[#13171D] p-6 md:p-8">
            <BookingForm selectedApartment={bookingApartment} />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#0D1014] px-5 py-8 md:px-10">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 text-xs text-[#8E887F] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="font-display text-lg font-medium text-[#F4F1EA]">
              {PROJECT_INFO.fullName}
            </span>
            <span aria-hidden="true">·</span>
            <span>{PROJECT_INFO.location}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#hero" className="hover:text-[#F4F1EA]">
              3D Model
            </a>
            <a href="#residences" className="hover:text-[#F4F1EA]">
              Residences
            </a>
            <a href="#tour" className="hover:text-[#F4F1EA]">
              360° Tour
            </a>
            <a href="#about" className="hover:text-[#F4F1EA]">
              About
            </a>
            <a href="#contact" className="hover:text-[#F4F1EA]">
              Contact
            </a>
          </div>
        </div>
      </footer>

      {/* Detailed Apartment Floor Plan Modal */}
      <FloorPlanModal
        apartment={planApartment}
        onClose={() => setPlanApartment(null)}
        onOpenTour={() => {
          setPlanApartment(null);
          scrollToSection('tour');
        }}
        onBookViewing={(apt) => {
          setPlanApartment(null);
          handleOpenBookingModal(apt);
        }}
      />

      {/* Quick Booking Modal (when triggered from floor view / blueprint) */}
      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        selectedApartment={bookingApartment}
      />
    </div>
  );
}
