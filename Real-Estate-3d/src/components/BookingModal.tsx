import React from 'react';
import { Calendar, X } from 'lucide-react';
import { ApartmentUnit } from '../data/residences';
import { BookingForm } from './BookingForm';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedApartment?: ApartmentUnit | null;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  selectedApartment,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Book a private viewing"
    >
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-white/15 bg-[#12161C] p-6 text-[#F4F1EA] shadow-2xl md:p-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#F4F1EA] transition-colors hover:border-[#C49A6C] hover:text-[#C49A6C]"
          aria-label="Close booking dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-6 pr-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C49A6C]">
            <Calendar className="h-3.5 w-3.5" />
            Private Sales Gallery
          </p>
          <h2 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#F4F1EA]">
            Book a Private Viewing
          </h2>
          <p className="mt-1.5 text-sm text-[#A7A198]">
            Schedule an architectural presentation at Port Aurelia Harbourfront or request a private
            virtual walkthrough.
          </p>
        </div>

        <BookingForm selectedApartment={selectedApartment} onSuccessDone={onClose} />
      </div>
    </div>
  );
};
