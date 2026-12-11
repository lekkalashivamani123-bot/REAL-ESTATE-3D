import React from 'react';
import { Compass, Eye, Calendar, X, Maximize2 } from 'lucide-react';
import { ApartmentUnit, RoomBlueprint } from '../data/residences';

interface FloorPlanModalProps {
  apartment: ApartmentUnit | null;
  onClose: () => void;
  onOpenTour: () => void;
  onBookViewing: (apartment: ApartmentUnit) => void;
}

const ROOM_FILLS: Record<RoomBlueprint['kind'], string> = {
  living: '#FAF8F3',
  kitchen: '#F2ECE1',
  bedroom: '#F6F3EC',
  bath: '#E8EEF0',
  balcony: '#E9E3D7',
  foyer: '#EFECE5',
  study: '#F4F0E8',
};

function renderRoomFurniture(room: RoomBlueprint) {
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;

  switch (room.kind) {
    case 'living':
      return (
        <g stroke="#B8AFA2" strokeWidth="1" fill="none">
          {/* L-Sofa + Coffee table */}
          <rect x={room.x + 22} y={room.y + 24} width={86} height={30} rx="2" fill="#EAE4D8" />
          <rect x={room.x + 22} y={room.y + 54} width={28} height={36} rx="2" fill="#EAE4D8" />
          <circle cx={room.x + 76} cy={room.y + 72} r={14} fill="#F7F4EE" />
          {/* Dining table */}
          <rect x={room.x + room.w - 86} y={room.y + 32} width={64} height={34} rx="4" fill="#EAE4D8" />
          <circle cx={room.x + room.w - 72} cy={room.y + 24} r={5} />
          <circle cx={room.x + room.w - 42} cy={room.y + 24} r={5} />
          <circle cx={room.x + room.w - 72} cy={room.y + 74} r={5} />
          <circle cx={room.x + room.w - 42} cy={room.y + 74} r={5} />
        </g>
      );
    case 'kitchen':
      return (
        <g stroke="#B8AFA2" strokeWidth="1" fill="#EAE4D8">
          <rect x={room.x + 12} y={room.y + 12} width={room.w - 24} height={22} rx="1" />
          <rect x={room.x + 18} y={room.y + 52} width={room.w - 36} height={24} rx="2" fill="#E3DACB" />
        </g>
      );
    case 'bedroom':
      return (
        <g stroke="#B8AFA2" strokeWidth="1" fill="#EAE4D8">
          <rect x={cx - 32} y={room.y + 16} width={64} height={58} rx="2" />
          <rect x={cx - 26} y={room.y + 20} width={22} height={12} rx="1" fill="#FAF8F3" />
          <rect x={cx + 4} y={room.y + 20} width={22} height={12} rx="1" fill="#FAF8F3" />
          <rect x={cx - 44} y={room.y + 18} width={8} height={12} rx="1" />
          <rect x={cx + 36} y={room.y + 18} width={8} height={12} rx="1" />
        </g>
      );
    case 'bath':
      return (
        <g stroke="#9EB0B8" strokeWidth="1" fill="#F4F8F9">
          <rect x={room.x + 10} y={room.y + 10} width={room.w - 20} height={22} rx="6" />
          <circle cx={room.x + 22} cy={room.y + room.h - 20} r={8} />
        </g>
      );
    case 'balcony':
      return (
        <g stroke="#B6AB99" strokeWidth="0.75" strokeDasharray="3 3" fill="none">
          <line x1={room.x + 8} y1={cy} x2={room.x + room.w - 8} y2={cy} />
          <rect x={room.x + 24} y={room.y + 14} width={44} height={28} rx="2" strokeDasharray="none" fill="#DED7C8" />
        </g>
      );
    default:
      return null;
  }
}

export const FloorPlanModal: React.FC<FloorPlanModalProps> = ({
  apartment,
  onClose,
  onOpenTour,
  onBookViewing,
}) => {
  if (!apartment) return null;

  const statusTone =
    apartment.availability === 'Available'
      ? 'text-[#326B4F] border-[#326B4F]/30 bg-[#326B4F]/10'
      : apartment.availability === 'Reserved'
        ? 'text-[#8F6526] border-[#8F6526]/30 bg-[#8F6526]/10'
        : 'text-[#626870] border-[#626870]/30 bg-[#626870]/10';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`Architectural floor plan for ${apartment.unitCode}`}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#13171D] text-[#F4F1EA] shadow-2xl lg:flex-row">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#191E26] text-[#F4F1EA] transition-colors hover:border-[#C49A6C] hover:text-[#C49A6C] focus-visible:outline-2 focus-visible:outline-[#C49A6C]"
          aria-label="Close floor plan"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: High-Contrast Archival Architectural Blueprint */}
        <div className="flex flex-1 flex-col justify-between bg-[#F4EFE6] p-6 text-[#1B1F26] md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1B1F26]/12 pb-4">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#6E675E]">
                {apartment.towerName} · Level {apartment.level} · Unit {apartment.unitCode}
              </p>
              <h2 className="font-display text-2xl font-medium tracking-tight text-[#1B1F26] md:text-3xl">
                {apartment.type} Floor Plan
              </h2>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono text-[#5B554D] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-[#9B7348]" />
                {apartment.orientation}
              </span>
              <span className="hidden sm:inline">Scale 1:100</span>
            </div>
          </div>

          {/* Architectural SVG Drawing */}
          <div className="my-4 flex flex-1 items-center justify-center overflow-hidden">
            <svg
              viewBox="0 0 580 410"
              className="h-auto max-h-[46vh] w-full max-w-2xl select-none"
              role="img"
              aria-label={`Scaled floor plan diagram for residence ${apartment.unitCode}`}
            >
              {/* Subtle architectural grid */}
              <defs>
                <pattern id="archGrid" width="25" height="25" patternUnits="userSpaceOnUse">
                  <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#E5DEC9" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect x="0" y="0" width="580" height="410" fill="url(#archGrid)" rx="4" />

              {/* Rooms */}
              {apartment.rooms.map((room) => (
                <g key={room.id}>
                  <rect
                    x={room.x}
                    y={room.y}
                    width={room.w}
                    height={room.h}
                    fill={ROOM_FILLS[room.kind]}
                    stroke="#242933"
                    strokeWidth={room.kind === 'balcony' ? 1.4 : 2.6}
                    strokeDasharray={room.kind === 'balcony' ? '5 3' : undefined}
                  />
                  {renderRoomFurniture(room)}
                  {/* Exterior Glazing Line along bottom edge for living/balcony transition */}
                  {room.kind === 'living' && (
                    <line
                      x1={room.x + 8}
                      y1={room.y + room.h}
                      x2={room.x + room.w - 8}
                      y2={room.y + room.h}
                      stroke="#4E7D96"
                      strokeWidth="4"
                    />
                  )}
                  {/* Room Label + Dimensions */}
                  <text
                    x={room.x + room.w / 2}
                    y={room.y + room.h / 2 - 4}
                    textAnchor="middle"
                    className="fill-[#1B1F26] text-[10px] font-semibold"
                  >
                    {room.name}
                  </text>
                  <text
                    x={room.x + room.w / 2}
                    y={room.y + room.h / 2 + 10}
                    textAnchor="middle"
                    className="fill-[#6E675E] font-mono text-[8.5px]"
                  >
                    {room.dimensions} · {room.areaSqm} m²
                  </text>
                </g>
              ))}

              {/* Architectural Scale Bar */}
              <g transform="translate(30, 392)">
                <line x1="0" y1="0" x2="100" y2="0" stroke="#242933" strokeWidth="1.5" />
                <line x1="0" y1="-4" x2="0" y2="4" stroke="#242933" strokeWidth="1.5" />
                <line x1="50" y1="-3" x2="50" y2="3" stroke="#242933" strokeWidth="1.5" />
                <line x1="100" y1="-4" x2="100" y2="4" stroke="#242933" strokeWidth="1.5" />
                <text x="0" y="-7" className="fill-[#5B554D] font-mono text-[8px]">
                  0m
                </text>
                <text x="45" y="-7" className="fill-[#5B554D] font-mono text-[8px]">
                  2.5m
                </text>
                <text x="93" y="-7" className="fill-[#5B554D] font-mono text-[8px]">
                  5m
                </text>
              </g>

              {/* North Arrow */}
              <g transform="translate(540, 385)">
                <circle cx="0" cy="0" r="14" fill="#FAF8F3" stroke="#9B7348" strokeWidth="1" />
                <path d="M 0 -9 L 4 5 L 0 2 L -4 5 Z" fill="#1B1F26" />
                <text x="0" y="-17" textAnchor="middle" className="fill-[#1B1F26] font-mono text-[8px] font-semibold">
                  N
                </text>
              </g>
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1B1F26]/12 pt-3 text-xs text-[#6E675E]">
            <span>Solid wall · Glazed sliding facade · Dashed loggia perimeter</span>
            <span className="font-mono tabular-nums">Ceiling clear height {apartment.ceilingHeightM} m</span>
          </div>
        </div>

        {/* Right: Key Numbers & Actions */}
        <div className="flex w-full flex-col justify-between bg-[#13171D] p-6 md:p-8 lg:w-[360px]">
          <div className="space-y-6">
            <div className="pr-10">
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-medium text-[#C49A6C]">
                  {apartment.unitCode}
                </span>
                <span className={`rounded border px-2 py-0.5 text-xs font-medium ${statusTone}`}>
                  {apartment.availability}
                </span>
              </div>
              <p className="mt-2 font-display text-3xl font-medium text-[#F4F1EA] tabular-nums">
                {apartment.priceDisplay}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#A7A198]">{apartment.summary}</p>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-white/10 py-5 text-sm">
              <div>
                <dt className="text-xs text-[#8D877E]">Total Area</dt>
                <dd className="mt-0.5 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {apartment.totalSqm} m²
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D877E]">Interior / Terrace</dt>
                <dd className="mt-0.5 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {apartment.interiorSqm} / {apartment.balconySqm} m²
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D877E]">Bedrooms</dt>
                <dd className="mt-0.5 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {apartment.bedrooms}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D877E]">Bathrooms</dt>
                <dd className="mt-0.5 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {apartment.bathrooms}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D877E]">Balconies</dt>
                <dd className="mt-0.5 font-mono text-base font-medium text-[#F4F1EA] tabular-nums">
                  {apartment.balconies}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#8D877E]">Aspect</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#F4F1EA]">{apartment.orientation}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onBookViewing(apartment)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C49A6C] px-4 py-3 text-sm font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81] focus-visible:outline-2 focus-visible:outline-[#F4F1EA] whitespace-nowrap"
            >
              <Calendar className="h-4 w-4" />
              Book a viewing
            </button>
            <button
              type="button"
              onClick={onOpenTour}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-[#F4F1EA] transition-colors hover:border-[#C49A6C]/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#C49A6C] whitespace-nowrap"
            >
              <Eye className="h-4 w-4 text-[#C49A6C]" />
              Explore 360° Room Tour
            </button>
            <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-[#8D877E]">
              <Maximize2 className="h-3.5 w-3.5" />
              All measurements in metric architectural net area
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
