import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Send } from 'lucide-react';
import { ApartmentUnit } from '../data/residences';

interface BookingFormProps {
  selectedApartment?: ApartmentUnit | null;
  onSuccessDone?: () => void;
  submitLabel?: string;
}

interface BookingResponse {
  ok: boolean;
  message: string;
  confirmationSent?: boolean;
  code?: string;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  selectedApartment,
  onSuccessDone,
  submitLabel = 'Confirm viewing request',
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState(() =>
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)
  );
  const [residence, setResidence] = useState('General Private Gallery Presentation');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BookingResponse | null>(null);

  useEffect(() => {
    if (selectedApartment) {
      setResidence(
        `${selectedApartment.unitCode} (${selectedApartment.towerName}, Level ${selectedApartment.level} · ${selectedApartment.type})`
      );
    }
  }, [selectedApartment]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          preferredDate,
          residence: residence.trim(),
          message: message.trim(),
        }),
      });
      const data = (await res.json()) as BookingResponse;
      setResult(data);
      if (res.ok && data.ok) {
        setName('');
        setEmail('');
        setPhone('');
        setMessage('');
      }
    } catch {
      setResult({
        ok: false,
        message: 'Unable to reach the booking server. Please verify your connection and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (result && result.ok) {
    return (
      <div className="rounded-xl border border-[#326B4F]/50 bg-[#326B4F]/15 p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#5AB889]" />
          <div>
            <h3 className="text-base font-semibold text-[#F4F1EA]">Viewing Request Received</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#D5CFC6]">{result.message}</p>
            {result.confirmationSent && (
              <p className="mt-2 text-xs text-[#9CCBB3]">
                An automatic confirmation email has been dispatched to your inbox.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  onSuccessDone?.();
                }}
                className="rounded-lg bg-[#C49A6C] px-4 py-2 text-xs font-semibold text-[#111419] hover:bg-[#D5AD81]"
              >
                {onSuccessDone ? 'Return to site' : 'Send another request'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {result && !result.ok && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <p className="font-medium text-amber-100">{result.message}</p>
            {result.code === 'SMTP_NOT_CONFIGURED' && (
              <p className="mt-1 text-amber-200/80">
                Set <code className="font-mono">SMTP_USER</code> and{' '}
                <code className="font-mono">SMTP_PASS</code> (Gmail App Password) in your
                environment secrets to enable live SMTP email delivery.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[#C8C2B8]">
          Full Name *
          <input
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Elena Vance"
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#5F646D] focus:border-[#C49A6C] focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-[#C8C2B8]">
          Email Address *
          <input
            type="email"
            required
            maxLength={140}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="elena@example.com"
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#5F646D] focus:border-[#C49A6C] focus:outline-none"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[#C8C2B8]">
          Phone Number *
          <input
            type="tel"
            required
            minLength={6}
            maxLength={40}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+33 6 12 34 56 78"
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#5F646D] focus:border-[#C49A6C] focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-[#C8C2B8]">
          Preferred Viewing Date *
          <input
            type="date"
            required
            value={preferredDate}
            onChange={(e) => setPreferredDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 font-mono text-sm text-[#F4F1EA] focus:border-[#C49A6C] focus:outline-none"
          />
        </label>
      </div>

      <label className="block text-xs font-medium text-[#C8C2B8]">
        Residence of Interest
        <input
          type="text"
          maxLength={140}
          value={residence}
          onChange={(e) => setResidence(e.target.value)}
          placeholder="e.g. N-10A (3 Bed Corner)"
          className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#5F646D] focus:border-[#C49A6C] focus:outline-none"
        />
      </label>

      <label className="block text-xs font-medium text-[#C8C2B8]">
        Message &amp; Preferences
        <textarea
          rows={3}
          maxLength={1500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share preferred floor elevation, viewing format, or questions for our architectural advisor."
          className="mt-1.5 w-full resize-none rounded-lg border border-white/15 bg-[#0B0E13] px-3.5 py-2.5 text-sm text-[#F4F1EA] placeholder:text-[#5F646D] focus:border-[#C49A6C] focus:outline-none"
        />
      </label>

      <div className="pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#C49A6C] px-5 py-3 text-sm font-semibold text-[#111419] transition-colors hover:bg-[#D5AD81] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Sending inquiry…' : submitLabel}
        </button>
      </div>
    </form>
  );
};
