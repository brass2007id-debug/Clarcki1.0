import { Fragment } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  LogIn,
  ShieldAlert,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import type { DoctorId, TriageGuidance } from '../data/clinicCatalog';

export interface AgentActionSummary {
  type: 'create' | 'reschedule' | 'cancel';
  doctorName?: string;
  specialty?: string;
  date?: string;
  time?: string;
  reason?: string;
}

export interface SlotSuggestionGroup {
  doctorId: DoctorId;
  doctorName: string;
  specialty: string;
  date: string;
  slots: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AgentActionSummary[];
  triageGuidance?: TriageGuidance | null;
  slotSuggestions?: SlotSuggestionGroup[];
  suggestedReplies?: string[];
  requiresAuth?: boolean;
  isError?: boolean;
}

interface ChatMessageItemProps {
  message: ChatMessage;
  isLatest: boolean;
  isAuthenticated: boolean;
  agentBusy: boolean;
  onSignIn: () => void;
  onSelectSlot: (doctorId: DoctorId, date: string, time: string) => void;
  onSelectFollowUp: (prompt: string) => void;
  onConsultDoctor: (doctorId: DoctorId) => void;
}

function renderInlineBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedAssistantText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trimEnd());
        const isList = lines.every((l) => /^[-*•]\s+/.test(l.trim()) || l.trim() === '');
        if (isList) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1">
              {lines
                .filter((l) => l.trim().length > 0)
                .map((l, lIdx) => (
                  <li key={lIdx}>{renderInlineBold(l.trim().replace(/^[-*•]\s+/, ''))}</li>
                ))}
            </ul>
          );
        }

        return (
          <div key={bIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-slate-400 select-none" aria-hidden="true">
                      ·
                    </span>
                    <span>{renderInlineBold(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineBold(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export function ChatMessageItem({
  message,
  isLatest,
  isAuthenticated,
  agentBusy,
  onSignIn,
  onSelectSlot,
  onSelectFollowUp,
  onConsultDoctor,
}: ChatMessageItemProps) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex flex-col items-end">
        <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap bg-teal-700 text-white">
          {message.text}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start space-y-2.5">
      <div
        className={`max-w-[92%] rounded-xl px-4 py-3.5 ${
          message.isError
            ? 'bg-rose-50 border border-rose-200 text-rose-800'
            : 'bg-slate-50 border border-slate-200 text-slate-800'
        }`}
      >
        {message.isError ? (
          <p className="text-sm leading-relaxed">{message.text}</p>
        ) : (
          <FormattedAssistantText text={message.text} />
        )}
      </div>

      {/* Clinical triage summary card */}
      {message.triageGuidance && (
        <div className="max-w-[92%] w-full bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              {message.triageGuidance.urgency === 'urgencia_inmediata' ? (
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
              ) : message.triageGuidance.urgency === 'consulta_pronta' ? (
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              ) : (
                <Stethoscope className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              )}
              <span
                className={`text-xs font-semibold ${
                  message.triageGuidance.urgency === 'urgencia_inmediata'
                    ? 'text-rose-700'
                    : message.triageGuidance.urgency === 'consulta_pronta'
                    ? 'text-amber-700'
                    : 'text-teal-800'
                }`}
              >
                {message.triageGuidance.urgency === 'urgencia_inmediata'
                  ? 'Prioridad: Atención de urgencia inmediata (911)'
                  : message.triageGuidance.urgency === 'consulta_pronta'
                  ? 'Prioridad: Consulta médica pronta'
                  : 'Prioridad: Consulta con especialista'}
              </span>
            </div>
            <span className="text-xs text-slate-500">
              {message.triageGuidance.recommendedSpecialty} ·{' '}
              {message.triageGuidance.recommendedDoctorName}
            </span>
          </div>

          {message.triageGuidance.preparationSteps.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">Preparación sugerida:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600">
                {message.triageGuidance.preparationSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          )}

          {message.triageGuidance.urgency !== 'urgencia_inmediata' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onConsultDoctor(message.triageGuidance!.recommendedDoctorId)}
                className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
              >
                Agendar con {message.triageGuidance.recommendedDoctorName}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Interactive available slot buttons */}
      {message.slotSuggestions && message.slotSuggestions.length > 0 && (
        <div className="max-w-[92%] w-full space-y-2">
          {message.slotSuggestions.map((group) => (
            <div
              key={`${group.doctorId}-${group.date}`}
              className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-900">
                  {group.specialty} · {group.doctorName}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">{group.date}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {group.slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectSlot(group.doctorId, group.date, slot)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-mono tabular-nums font-medium text-teal-800 bg-white border border-slate-300 hover:border-teal-700 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {slot}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Executed appointment action cards */}
      {message.actions && message.actions.length > 0 && (
        <div className="max-w-[92%] space-y-2">
          {message.actions.map((act, idx) => (
            <div
              key={`${message.id}-act-${idx}`}
              className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 flex items-start gap-2.5"
            >
              {act.type === 'cancel' ? (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : act.type === 'reschedule' ? (
                <CalendarClock
                  className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold text-slate-900">
                  {act.type === 'create'
                    ? 'Cita confirmada'
                    : act.type === 'reschedule'
                    ? 'Cita reprogramada'
                    : 'Cita cancelada'}
                </p>
                <p className="text-slate-600">
                  {act.specialty} · {act.doctorName}
                </p>
                <p className="font-mono text-slate-700 tabular-nums">
                  {act.date} · {act.time}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {message.requiresAuth && !isAuthenticated && (
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
          Iniciar sesión con Google para guardar cita
        </button>
      )}

      {/* Contextual follow-up prompts on the latest assistant message */}
      {isLatest && message.suggestedReplies && message.suggestedReplies.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {message.suggestedReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={agentBusy}
              onClick={() => onSelectFollowUp(reply)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-teal-700 hover:text-teal-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {reply}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
