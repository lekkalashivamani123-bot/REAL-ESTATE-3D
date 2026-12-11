import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Calendar, Compass, Eye, Maximize2, Minimize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { TOUR_ROOMS, TourRoom } from '../data/residences';

interface PanoramaViewerProps {
  mode?: 'inline' | 'modal';
  isOpen?: boolean;
  onClose?: () => void;
  onBookViewing: () => void;
  unitLabel?: string;
}

interface ProjectedHotspot {
  label: string;
  detail: string;
  x: number;
  y: number;
  visible: boolean;
}

function buildSeamlessEquirectCanvas(
  img: HTMLImageElement | null,
  fallbackColors: [string, string, string]
): HTMLCanvasElement {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, fallbackColors[0]);
  bgGrad.addColorStop(0.5, fallbackColors[1]);
  bgGrad.addColorStop(1, fallbackColors[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  if (img && img.naturalWidth > 0) {
    const bandTop = Math.round(h * 0.1);
    const bandHeight = Math.round(h * 0.8);
    ctx.drawImage(img, 0, bandTop, w, bandHeight);

    const seamW = 96;
    const temp = document.createElement('canvas');
    temp.width = seamW;
    temp.height = bandHeight;
    const tCtx = temp.getContext('2d')!;
    tCtx.drawImage(canvas, 0, bandTop, seamW, bandHeight, 0, 0, seamW, bandHeight);

    for (let x = 0; x < seamW; x++) {
      const alpha = x / seamW;
      ctx.save();
      ctx.globalAlpha = 1 - alpha;
      ctx.drawImage(temp, x, 0, 1, bandHeight, w - seamW + x, bandTop, 1, bandHeight);
      ctx.restore();
    }

    const topFeather = ctx.createLinearGradient(0, bandTop, 0, bandTop + 54);
    topFeather.addColorStop(0, fallbackColors[0]);
    topFeather.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topFeather;
    ctx.fillRect(0, bandTop, w, 54);

    const botFeather = ctx.createLinearGradient(0, bandTop + bandHeight - 54, 0, bandTop + bandHeight);
    botFeather.addColorStop(0, 'rgba(0,0,0,0)');
    botFeather.addColorStop(1, fallbackColors[2]);
    ctx.fillStyle = botFeather;
    ctx.fillRect(0, bandTop + bandHeight - 54, w, 54);
  }

  return canvas;
}

export const PanoramaViewer: React.FC<PanoramaViewerProps> = ({
  mode = 'inline',
  isOpen = true,
  onClose,
  onBookViewing,
  unitLabel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activeRoom, setActiveRoom] = useState<TourRoom>(TOUR_ROOMS[0]);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [selectedHotspot, setSelectedHotspot] = useState<string | null>(null);
  const [hotspots, setHotspots] = useState<ProjectedHotspot[]>([]);
  const [headingDeg, setHeadingDeg] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const controlsRef = useRef<{
    setRoom: (room: TourRoom) => void;
    zoomBy: (deltaFov: number) => void;
    resize: () => void;
  } | null>(null);

  const active = mode === 'inline' || isOpen;

  useEffect(() => {
    if (!active || !mountRef.current) return;

    const container = mountRef.current;
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 100);
    camera.position.set(0, 0, 0);

    const sphereGeo = new THREE.SphereGeometry(20, 48, 32);
    sphereGeo.scale(-1, 1, 1);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    scene.add(sphereMesh);

    let yaw = TOUR_ROOMS[0].initialYaw;
    let pitch = 0.02;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let targetFov = 64;
    let currentRoom = TOUR_ROOMS[0];
    let currentTex: THREE.CanvasTexture | null = null;

    let dragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastFrameTime = performance.now();

    const _targetVec = new THREE.Vector3();
    const _projVec = new THREE.Vector3();

    const loadRoomTexture = (room: TourRoom) => {
      currentRoom = room;
      targetYaw = room.initialYaw;
      targetPitch = 0.02;
      setLoadingRoom(true);

      const applyCanvas = (c: HTMLCanvasElement) => {
        if (disposed) return;
        const nextTex = new THREE.CanvasTexture(c);
        nextTex.colorSpace = THREE.SRGBColorSpace;
        nextTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        nextTex.needsUpdate = true;
        if (currentTex) currentTex.dispose();
        currentTex = nextTex;
        sphereMat.map = nextTex;
        sphereMat.needsUpdate = true;
        setLoadingRoom(false);
        requestRender();
      };

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => applyCanvas(buildSeamlessEquirectCanvas(img, room.fallbackGradient));
      img.onerror = () => applyCanvas(buildSeamlessEquirectCanvas(null, room.fallbackGradient));
      img.src = room.imageUrl;
    };

    const projectHotspots = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      const next: ProjectedHotspot[] = currentRoom.highlights.map((hs) => {
        const theta = hs.yaw;
        const phi = Math.PI / 2 - hs.pitch;
        _projVec.set(
          16 * Math.sin(phi) * Math.cos(theta),
          16 * Math.cos(phi),
          16 * Math.sin(phi) * Math.sin(theta)
        );
        const camDir = _targetVec.clone().normalize();
        const dot = _projVec.clone().normalize().dot(camDir);
        _projVec.project(camera);
        return {
          label: hs.label,
          detail: hs.detail,
          x: ((_projVec.x + 1) / 2) * w,
          y: ((-_projVec.y + 1) / 2) * h,
          visible: dot > 0.35 && _projVec.z < 1,
        };
      });
      setHotspots(next);
      const deg = ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
      setHeadingDeg(deg);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
        lastFrameTime = now;

        const lambda = isSoftwareGl ? 24 : 11;
        yaw = THREE.MathUtils.damp(yaw, targetYaw, lambda, dt);
        pitch = THREE.MathUtils.damp(pitch, targetPitch, lambda, dt);
        const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, lambda, dt);
        if (Math.abs(nextFov - camera.fov) > 0.02) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }

        const phi = Math.PI / 2 - pitch;
        _targetVec.set(
          Math.sin(phi) * Math.cos(yaw),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(yaw)
        );
        camera.lookAt(_targetVec);
        renderer.render(scene, camera);
        projectHotspots();

        const settled =
          Math.abs(yaw - targetYaw) < 0.001 &&
          Math.abs(pitch - targetPitch) < 0.001 &&
          Math.abs(camera.fov - targetFov) < 0.05;

        const done = () => {
          renderBusy = false;
          if (!settled || renderDirty) requestRender();
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const canvas = renderer.domElement;
    canvas.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      targetYaw -= dx * 0.0038;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0032, -0.45, 0.45);
      requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = 'grab';
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };

    const onResize = () => {
      if (disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const ro = new ResizeObserver(() => onResize());
    ro.observe(container);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', onResize);

    controlsRef.current = {
      setRoom: (room: TourRoom) => loadRoomTexture(room),
      zoomBy: (deltaFov: number) => {
        targetFov = THREE.MathUtils.clamp(targetFov + deltaFov, 42, 82);
        requestRender();
      },
      resize: onResize,
    };

    loadRoomTexture(activeRoom);

    return () => {
      disposed = true;
      ro.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
      if (currentTex) currentTex.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
      controlsRef.current = null;
    };
  }, [active]);

  useEffect(() => {
    const id = window.setTimeout(() => controlsRef.current?.resize(), 50);
    return () => window.clearTimeout(id);
  }, [isFullscreen]);

  const handleSelectRoom = (room: TourRoom) => {
    setActiveRoom(room);
    setSelectedHotspot(null);
    controlsRef.current?.setRoom(room);
  };

  if (!active) return null;

  const isOverlay = mode === 'modal' || isFullscreen;

  return (
    <div
      className={
        isOverlay
          ? 'fixed inset-0 z-40 flex flex-col bg-[#0B0E12] text-[#F4F1EA]'
          : 'relative flex h-[540px] w-full flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0B0E12] text-[#F4F1EA] shadow-2xl md:h-[620px]'
      }
      role={isOverlay ? 'dialog' : undefined}
      aria-modal={isOverlay ? true : undefined}
      aria-label="360-degree interior room tour"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#0F1318] px-5 py-3.5 md:px-7">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#A7A198]">
            <Eye className="h-3.5 w-3.5 text-[#C49A6C]" />
            <span>360° Residence Tour</span>
            {unitLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#C49A6C]">{unitLabel}</span>
              </>
            )}
          </div>
          <h3 className="truncate font-display text-xl font-medium text-[#F4F1EA] md:text-2xl">
            {activeRoom.label}
          </h3>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden items-center gap-1.5 font-mono text-xs text-[#A7A198] md:inline-flex tabular-nums">
            <Compass className="h-3.5 w-3.5 text-[#C49A6C]" />
            {String(headingDeg).padStart(3, '0')}°
          </span>
          <button
            type="button"
            onClick={onBookViewing}
            className="hidden items-center gap-2 rounded-lg bg-[#C49A6C] px-4 py-2 text-xs font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81] sm:inline-flex whitespace-nowrap"
          >
            <Calendar className="h-3.5 w-3.5" />
            Book a viewing
          </button>
          {mode === 'inline' ? (
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#F4F1EA] transition-colors hover:border-[#C49A6C] hover:text-[#C49A6C]"
              aria-label={isFullscreen ? 'Exit fullscreen tour' : 'Expand fullscreen tour'}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#F4F1EA] transition-colors hover:border-[#C49A6C] hover:text-[#C49A6C]"
              aria-label="Exit 360 tour"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 360° Interactive Viewport */}
      <div className="relative flex-1 overflow-hidden">
        <div ref={mountRef} className="h-full w-full touch-none" />

        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/50 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 to-transparent" />

        {/* Projected Architectural Material Hotspots */}
        {hotspots.map((hs) =>
          hs.visible ? (
            <div
              key={hs.label}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${hs.x}px`, top: `${hs.y}px` }}
            >
              <button
                type="button"
                onClick={() => setSelectedHotspot((prev) => (prev === hs.label ? null : hs.label))}
                className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#12161D]/90 px-3 py-1.5 text-xs font-medium text-[#F4F1EA] shadow-lg transition-colors hover:border-[#C49A6C]"
              >
                <span className="h-2 w-2 rounded-full bg-[#C49A6C]" />
                <span className="whitespace-nowrap">{hs.label}</span>
              </button>
              {selectedHotspot === hs.label && (
                <div className="mt-2 w-56 rounded-lg border border-white/15 bg-[#141920]/95 p-3 text-xs leading-relaxed text-[#D8D3CA] shadow-xl">
                  {hs.detail}
                </div>
              )}
            </div>
          ) : null
        )}

        {loadingRoom && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B0E12]/70">
            <span className="text-sm font-medium tracking-wide text-[#D8D3CA]">
              Loading 360° interior environment…
            </span>
          </div>
        )}

        {/* Zoom Controls */}
        <div className="absolute right-4 top-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => controlsRef.current?.zoomBy(-8)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#13171D]/90 text-[#F4F1EA] transition-colors hover:border-[#C49A6C]"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => controlsRef.current?.zoomBy(8)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#13171D]/90 text-[#F4F1EA] transition-colors hover:border-[#C49A6C]"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
        </div>

        {/* Bottom Room Tabs */}
        <div className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2.5 px-4">
          <p className="max-w-xl text-center text-xs text-[#E0DBD2]">
            {activeRoom.subtitle} · Drag to look 360°
          </p>

          <div
            className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#13171D]/95 p-1.5 shadow-xl"
            role="tablist"
            aria-label="Select room to tour"
          >
            {TOUR_ROOMS.map((room) => {
              const isSelected = room.id === activeRoom.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectRoom(room)}
                  className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#C49A6C] text-[#111419] font-semibold'
                      : 'text-[#D5CFC6] hover:bg-white/8 hover:text-[#F4F1EA]'
                  }`}
                >
                  {room.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
