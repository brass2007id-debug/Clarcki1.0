import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, X } from 'lucide-react';
import {
  DOCTORS,
  getAvailableSlotsForDate,
  type DoctorId,
} from '../data/clinicCatalog';
import type { AppointmentRecord } from '../services/appointmentsService';

interface AppointmentModalProps {
  open: boolean;
  mode: 'create' | 'reschedule';
  initialDoctorId?: DoctorId;
  initialDate?: string;
  initialTime?: string;
  appointmentToReschedule?: AppointmentRecord | null;
  bookedSlotIds: Set<string>;
  todayIso: string;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmitCreate: (data: {
    doctorId: DoctorId;
    date: string;
    time: string;
    reason: string;
  }) => Promise<void>;
  onSubmitReschedule: (data: {
    appointment: AppointmentRecord;
    newDate: string;
    newTime: string;
  }) => Promise<void>;
}

export function AppointmentModal({
  open,
  mode,
  initialDoctorId = 'med-general',
  initialDate,
  initialTime,
  appointmentToReschedule,
  bookedSlotIds,
  todayIso,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmitCreate,
  onSubmitReschedule,
}: AppointmentModalProps) {
  const [doctorId, setDoctorId] = useState<DoctorId>(initialDoctorId);
  const [date, setDate] = useState<string>(todayIso);
  const [time, setTime] = useState<string>('');
  const [reason, setReason] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    if (mode === 'reschedule' && appointmentToReschedule) {
      setDoctorId(appointmentToReschedule.doctorId);
      setDate(appointmentToReschedule.date);
      setTime('');
      setReason(appointmentToReschedule.reason);
    } else {
      setDoctorId(initialDoctorId);
      setDate(initialDate || todayIso);
      setTime(initialTime || '');
      setReason('');
    }
  }, [open, mode, initialDoctorId, initialDate, initialTime, appointmentToReschedule, todayIso]);

  const { available, closedReason } = useMemo(
    () => getAvailableSlotsForDate(doctorId, date, bookedSlotIds),
    [doctorId, date, bookedSlotIds]
  );

  useEffect(() => {
    if (available.length > 0 && !available.includes(time)) {
      setTime(available[0]);
    } else if (available.length === 0) {
      setTime('');
    }
  }, [available, time]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!time) return;
    if (mode === 'reschedule' && appointmentToReschedule) {
      await onSubmitReschedule({
        appointment: appointmentToReschedule,
        newDate: date,
        newTime: time,
      });
    } else {
      await onSubmitCreate({
        doctorId,
        date,
        time,
        reason: reason.trim() || 'Consulta médica general',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appointment-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="appointment-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'reschedule' ? 'Reprogramar cita médica' : 'Agendar cita médica'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg focus-visible:outline-2 focus-visible:outline-teal-700"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {mode === 'create' ? (
            <div>
              <label htmlFor="modal-doctor" className="block text-sm font-medium text-slate-700 mb-1.5">
                Especialidad y médico
              </label>
              <select
                id="modal-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value as DoctorId)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {DOCTORS.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.specialty} — {doc.name} (${doc.feeUsd} USD)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="text-sm text-slate-700 pb-2 border-b border-slate-100">
              <p className="font-medium text-slate-900">
                {appointmentToReschedule?.specialty} · {appointmentToReschedule?.doctorName}
              </p>
              <p className="text-slate-500 mt-0.5">
                Cita actual: <span className="font-mono">{appointmentToReschedule?.date}</span> ·{' '}
                <span className="font-mono">{appointmentToReschedule?.time}</span>
              </p>
            </div>
          )}

          <div>
            <label htmlFor="modal-date" className="block text-sm font-medium text-slate-700 mb-1.5">
              Fecha de la consulta
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="modal-date"
                type="date"
                min={todayIso}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-medium text-slate-700">Horarios disponibles</span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {available.length} disponibles
              </span>
            </div>

            {closedReason ? (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                {closedReason}
              </p>
            ) : available.length === 0 ? (
              <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                No quedan horarios disponibles para esta fecha. Prueba seleccionando otro día.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {available.map((slot) => {
                  const selected = slot === time;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setTime(slot)}
                      className={`min-h-[40px] px-2 py-1.5 rounded-lg text-sm font-mono tabular-nums border transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700 font-medium'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {mode === 'create' && (
            <div>
              <label htmlFor="modal-reason" className="block text-sm font-medium text-slate-700 mb-1.5">
                Motivo de la consulta
              </label>
              <input
                id="modal-reason"
                type="text"
                maxLength={280}
                required
                placeholder="Ej. Chequeo anual, dolor de garganta, revisión de presión..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          )}

          {errorMessage && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !time}
              className="min-h-[42px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isSubmitting
                ? 'Guardando...'
                : mode === 'reschedule'
                ? 'Confirmar cambio'
                : 'Confirmar cita'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
