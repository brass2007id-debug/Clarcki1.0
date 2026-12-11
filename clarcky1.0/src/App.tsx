import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { AppointmentModal } from './components/AppointmentModal';
import {
  ChatMessageItem,
  type AgentActionSummary,
  type ChatMessage,
  type SlotSuggestionGroup,
} from './components/ChatMessageItem';
import { DoctorAvatar } from './components/DoctorAvatar';
import {
  CLINIC_INFO,
  DOCTORS,
  type DoctorId,
  type TriageGuidance,
} from './data/clinicCatalog';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import {
  cancelAppointmentAtomic,
  createAppointmentAtomic,
  ensureUserProfile,
  rescheduleAppointmentAtomic,
  type AppointmentRecord,
} from './services/appointmentsService';

interface PendingAgentAction {
  type: 'create' | 'reschedule' | 'cancel';
  appointmentId?: string;
  doctorId?: DoctorId;
  doctorName?: string;
  specialty?: string;
  date?: string;
  time?: string;
  reason?: string;
  patientName?: string;
  slotId?: string;
  previousSlotId?: string;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTomorrowIsoLocal(): string {
  const now = new Date();
  now.setDate(now.getDate() + 1);
  if (now.getDay() === 0) {
    now.setDate(now.getDate() + 1);
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-clarcki',
  role: 'assistant',
  text: 'Hola, soy **Clarcki1.0**, tu asistente médico virtual. Puedo orientarte según tus síntomas, explicar cómo prepararte para tu consulta, resolver dudas sobre horarios o tarifas y agendar, reprogramar o cancelar tus citas médicas.',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(false);
  const [bookedSlotIds, setBookedSlotIds] = useState<Set<string>>(new Set());

  const [rightTab, setRightTab] = useState<'appointments' | 'specialists'>('appointments');
  const [appointmentFilter, setAppointmentFilter] = useState<'upcoming' | 'all'>('upcoming');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'reschedule'>('create');
  const [modalDoctorId, setModalDoctorId] = useState<DoctorId>('med-general');
  const [modalInitialDate, setModalInitialDate] = useState<string | undefined>(undefined);
  const [modalInitialTime, setModalInitialTime] = useState<string | undefined>(undefined);
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentRecord | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME_MESSAGE]);
  const [draftInput, setDraftInput] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatSectionRef = useRef<HTMLElement | null>(null);
  const panelSectionRef = useRef<HTMLElement | null>(null);
  const appointmentsRef = useRef<AppointmentRecord[]>([]);

  useEffect(() => {
    appointmentsRef.current = appointments;
  }, [appointments]);

  const todayIso = useMemo(() => getTodayIsoLocal(), []);
  const nextBusinessDayIso = useMemo(() => getTomorrowIsoLocal(), []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfile(nextUser);
      } else {
        setAppointments([]);
        setBookedSlotIds(new Set());
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setAppointmentsLoading(false);
      return;
    }

    setAppointmentsLoading(true);
    const apptsQuery = query(
      collection(db, 'appointments'),
      where('ownerId', '==', user.uid),
      limit(50)
    );

    const unsubscribeAppts = onSnapshot(
      apptsQuery,
      (snapshot) => {
        const list: AppointmentRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(data.ownerId ?? ''),
            patientName: String(data.patientName ?? ''),
            patientEmail: String(data.patientEmail ?? ''),
            doctorId: (data.doctorId as DoctorId) ?? 'med-general',
            doctorName: String(data.doctorName ?? ''),
            specialty: String(data.specialty ?? ''),
            date: String(data.date ?? ''),
            time: String(data.time ?? ''),
            reason: String(data.reason ?? ''),
            status: (data.status as AppointmentRecord['status']) ?? 'confirmada',
            slotId: String(data.slotId ?? ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        list.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
        setAppointments(list);
        setAppointmentsLoading(false);
      },
      (error) => {
        setAppointmentsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'appointments');
      }
    );

    const slotsQuery = query(collection(db, 'bookedSlots'), limit(200));
    const unsubscribeSlots = onSnapshot(
      slotsQuery,
      (snapshot) => {
        const nextSet = new Set<string>();
        snapshot.docs.forEach((d) => nextSet.add(d.id));
        setBookedSlotIds(nextSet);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'bookedSlots');
      }
    );

    return () => {
      unsubscribeAppts();
      unsubscribeSlots();
    };
  }, [authReady, user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, agentBusy]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo completar el inicio de sesión con Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  };

  const openCreateModal = (
    doctorId: DoctorId = 'med-general',
    presetDate?: string,
    presetTime?: string
  ) => {
    if (!user) {
      void handleSignIn();
      return;
    }
    setModalError(null);
    setModalMode('create');
    setModalDoctorId(doctorId);
    setModalInitialDate(presetDate);
    setModalInitialTime(presetTime);
    setRescheduleTarget(null);
    setModalOpen(true);
  };

  const openRescheduleModal = (appt: AppointmentRecord) => {
    if (!user) return;
    setModalError(null);
    setModalMode('reschedule');
    setModalInitialDate(undefined);
    setModalInitialTime(undefined);
    setRescheduleTarget(appt);
    setModalOpen(true);
  };

  const handleManualCreate = async (data: {
    doctorId: DoctorId;
    date: string;
    time: string;
    reason: string;
  }) => {
    if (!user) return;
    setModalBusy(true);
    setModalError(null);
    try {
      const created = await createAppointmentAtomic({
        user,
        doctorId: data.doctorId,
        date: data.date,
        time: data.time,
        reason: data.reason,
      });
      setModalOpen(false);
      setRightTab('appointments');
      setMessages((prev) => [
        ...prev,
        {
          id: `manual-${Date.now()}`,
          role: 'assistant',
          text: `Tu cita con **${created.doctorName}** (${created.specialty}) ha quedado confirmada para el **${created.date}** a las **${created.time}**.`,
          actions: [
            {
              type: 'create',
              doctorName: created.doctorName,
              specialty: created.specialty,
              date: created.date,
              time: created.time,
              reason: created.reason,
            },
          ],
          suggestedReplies: ['¿Cómo debo prepararme para mi consulta?'],
        },
      ]);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'No se pudo agendar la cita.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleManualReschedule = async (data: {
    appointment: AppointmentRecord;
    newDate: string;
    newTime: string;
  }) => {
    if (!user) return;
    setModalBusy(true);
    setModalError(null);
    try {
      await rescheduleAppointmentAtomic({
        user,
        appointment: data.appointment,
        newDate: data.newDate,
        newTime: data.newTime,
      });
      setModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'No se pudo reprogramar la cita.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleCancelAppointment = async (appt: AppointmentRecord) => {
    if (!user) return;
    try {
      await cancelAppointmentAtomic(appt);
    } catch (err) {
      console.error(err);
    }
  };

  const applyPendingAgentActions = async (
    actions: PendingAgentAction[],
    currentUser: User | null
  ): Promise<AgentActionSummary[]> => {
    if (!currentUser || actions.length === 0) return [];
    const executed: AgentActionSummary[] = [];
    const snapshotAppointments = [...appointmentsRef.current];

    for (const action of actions) {
      if (
        action.type === 'create' &&
        action.doctorId &&
        action.date &&
        action.time &&
        action.reason
      ) {
        const created = await createAppointmentAtomic({
          user: currentUser,
          doctorId: action.doctorId,
          date: action.date,
          time: action.time,
          reason: action.reason,
          patientName: action.patientName,
        });
        snapshotAppointments.push(created);
        executed.push({
          type: 'create',
          doctorName: created.doctorName,
          specialty: created.specialty,
          date: created.date,
          time: created.time,
          reason: created.reason,
        });
      } else if (
        action.type === 'reschedule' &&
        action.appointmentId &&
        action.date &&
        action.time
      ) {
        const target = snapshotAppointments.find((a) => a.id === action.appointmentId);
        if (target) {
          await rescheduleAppointmentAtomic({
            user: currentUser,
            appointment: target,
            newDate: action.date,
            newTime: action.time,
          });
          executed.push({
            type: 'reschedule',
            doctorName: target.doctorName,
            specialty: target.specialty,
            date: action.date,
            time: action.time,
          });
        }
      } else if (action.type === 'cancel' && action.appointmentId) {
        const target = snapshotAppointments.find((a) => a.id === action.appointmentId);
        if (target) {
          await cancelAppointmentAtomic(target);
          executed.push({
            type: 'cancel',
            doctorName: target.doctorName,
            specialty: target.specialty,
            date: target.date,
            time: target.time,
          });
        }
      }
    }

    return executed;
  };

  const sendMessageToAgent = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || agentBusy) return;

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setDraftInput('');
    setAgentBusy(true);

    try {
      const response = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          userAppointments: appointmentsRef.current.map((a) => ({
            id: a.id,
            doctorId: a.doctorId,
            doctorName: a.doctorName,
            specialty: a.specialty,
            date: a.date,
            time: a.time,
            reason: a.reason,
            status: a.status,
            slotId: a.slotId,
          })),
          bookedSlots: Array.from(bookedSlotIds),
          currentDate: todayIso,
          patientName: user?.displayName || undefined,
          patientEmail: user?.email || undefined,
          isAuthenticated: Boolean(user),
        }),
      });

      const payload = (await response.json()) as {
        reply?: string;
        pendingActions?: PendingAgentAction[];
        requiresAuth?: boolean;
        triageGuidance?: TriageGuidance | null;
        slotSuggestions?: SlotSuggestionGroup[];
        suggestedReplies?: string[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || 'Error al comunicarse con Clarcki1.0.');
      }

      let executedSummaries: AgentActionSummary[] = [];
      if (payload.pendingActions && payload.pendingActions.length > 0) {
        executedSummaries = await applyPendingAgentActions(payload.pendingActions, user);
        if (executedSummaries.length > 0) {
          setRightTab('appointments');
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: payload.reply || 'He procesado tu consulta.',
          actions: executedSummaries.length > 0 ? executedSummaries : undefined,
          triageGuidance: payload.triageGuidance ?? null,
          slotSuggestions: payload.slotSuggestions ?? undefined,
          suggestedReplies: payload.suggestedReplies ?? undefined,
          requiresAuth: payload.requiresAuth,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Ocurrió un problema al consultar a Clarcki1.0. Intenta de nuevo.',
          isError: true,
        },
      ]);
    } finally {
      setAgentBusy(false);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageToAgent(draftInput);
  };

  const handleQuickPrompt = (prompt: string) => {
    if (agentBusy) return;
    void sendMessageToAgent(prompt);
  };

  const handleResetChat = () => {
    if (agentBusy) return;
    setMessages([
      {
        ...INITIAL_WELCOME_MESSAGE,
        id: `welcome-${Date.now()}`,
      },
    ]);
    chatInputRef.current?.focus();
  };

  const visibleAppointments = useMemo(() => {
    if (appointmentFilter === 'all') return appointments;
    return appointments.filter((a) => a.status !== 'cancelada' && a.date >= todayIso);
  }, [appointments, appointmentFilter, todayIso]);

  const upcomingCount = useMemo(
    () => appointments.filter((a) => a.status !== 'cancelada' && a.date >= todayIso).length,
    [appointments, todayIso]
  );

  const quickPrompts = [
    'Tengo palpitaciones y presión alta, ¿qué especialista me recomiendas?',
    `Horarios con Cardiología para el ${nextBusinessDayIso}`,
    '¿Cómo debo prepararme para consulta y qué seguros aceptan?',
    'Ver mis citas agendadas',
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Clarcki1.0
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => {
                chatSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                chatInputRef.current?.focus();
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Asistente IA
            </button>
            <button
              type="button"
              onClick={() => {
                setRightTab('appointments');
                panelSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Mis Citas
            </button>
            <button
              type="button"
              onClick={() => {
                setRightTab('specialists');
                panelSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Especialistas
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap">Cargando...</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-sm text-slate-600 truncate max-w-[180px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Salir
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                {authBusy ? 'Conectando...' : 'Iniciar sesión'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {authError && (
          <div className="mb-4 px-4 py-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800 flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-xs font-medium underline whitespace-nowrap"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Clinic summary strip */}
        <section className="mb-6 pb-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Clarcki1.0 · Orientación clínica y citas médicas
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {CLINIC_INFO.address}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {CLINIC_INFO.phone}
              </span>
              <span aria-hidden="true">·</span>
              <span>{CLINIC_INFO.hoursWeekdays}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal('med-general')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Agendar cita manual
            </button>
          </div>
        </section>

        {/* 12-column dual workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: AI Chat Agent */}
          <section
            ref={chatSectionRef}
            aria-label="Agente conversacional Clarcki1.0"
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col h-[680px]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Asistente médico Clarcki1.0
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Orientación de síntomas · Preparación clínica · Gestión de citas
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden sm:inline text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                  {todayIso}
                </span>
                <button
                  type="button"
                  onClick={handleResetChat}
                  disabled={agentBusy || messages.length <= 1}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Nueva consulta
                </button>
              </div>
            </div>

            {/* Quick suggestion prompts */}
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 overflow-x-auto">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={agentBusy}
                  onClick={() => handleQuickPrompt(prompt)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-teal-700 hover:text-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Message list */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {messages.map((msg, idx) => (
                <ChatMessageItem
                  key={msg.id}
                  message={msg}
                  isLatest={idx === messages.length - 1}
                  isAuthenticated={Boolean(user)}
                  agentBusy={agentBusy}
                  onSignIn={handleSignIn}
                  onSelectSlot={(doctorId, date, time) =>
                    openCreateModal(doctorId, date, time)
                  }
                  onSelectFollowUp={(prompt) => handleQuickPrompt(prompt)}
                  onConsultDoctor={(doctorId) => openCreateModal(doctorId)}
                />
              ))}

              {agentBusy && (
                <div className="flex items-start">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-500">
                    Clarcki1.0 está analizando tu consulta y verificando disponibilidad...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleChatSubmit}
              className="p-4 border-t border-slate-200 bg-white rounded-b-xl flex items-center gap-3"
            >
              <label htmlFor="chat-composer" className="sr-only">
                Escribe tu consulta médica o cita que deseas agendar
              </label>
              <input
                id="chat-composer"
                ref={chatInputRef}
                type="text"
                value={draftInput}
                onChange={(e) => setDraftInput(e.target.value)}
                disabled={agentBusy}
                maxLength={1000}
                placeholder="Describe tus síntomas, duda clínica o el horario que buscas..."
                className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="submit"
                disabled={agentBusy || !draftInput.trim()}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Enviar
              </button>
            </form>
          </section>

          {/* Right 5 cols: Schedule & Specialists */}
          <section
            ref={panelSectionRef}
            aria-label="Agenda y especialistas"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[680px]"
          >
            {/* Segmented Tab Control */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Vistas del panel"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'appointments'}
                  onClick={() => setRightTab('appointments')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rightTab === 'appointments'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Mis Citas ({upcomingCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'specialists'}
                  onClick={() => setRightTab('specialists')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rightTab === 'specialists'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Especialistas ({DOCTORS.length})
                </button>
              </div>

              {rightTab === 'appointments' && user && (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setAppointmentFilter('upcoming')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      appointmentFilter === 'upcoming'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Próximas
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointmentFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      appointmentFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todas
                  </button>
                </div>
              )}
            </div>

            {/* Tab Content */}
            <div className="flex-1 p-5 overflow-y-auto">
              {rightTab === 'appointments' ? (
                !user ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-4">
                    <Calendar className="w-8 h-8 text-slate-400" aria-hidden="true" />
                    <div className="space-y-1.5 max-w-sm">
                      <h3 className="text-base font-semibold text-slate-900">
                        Inicia sesión para ver tu agenda
                      </h3>
                      <p className="text-sm text-slate-500 leading-relaxed">
                        Puedes consultar dudas con Clarcki1.0 ahora mismo. Al iniciar sesión con Google, tus citas se guardarán de forma privada.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      disabled={authBusy}
                      className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      Iniciar sesión con Google
                    </button>
                  </div>
                ) : appointmentsLoading ? (
                  <div className="space-y-3" aria-busy="true" aria-label="Cargando citas">
                    {[1, 2, 3].map((row) => (
                      <div
                        key={row}
                        className="h-24 bg-slate-100 rounded-lg animate-pulse"
                      />
                    ))}
                  </div>
                ) : visibleAppointments.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-4">
                    <Clock className="w-8 h-8 text-slate-400" aria-hidden="true" />
                    <div className="space-y-1.5 max-w-sm">
                      <h3 className="text-base font-semibold text-slate-900">
                        No tienes citas {appointmentFilter === 'upcoming' ? 'próximas' : 'registradas'}
                      </h3>
                      <p className="text-sm text-slate-500 leading-relaxed">
                        Pídele a Clarcki1.0 que busque un horario disponible o agenda directamente desde el botón.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => openCreateModal('med-general')}
                        className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Agendar primera cita
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          chatInputRef.current?.focus();
                          setDraftInput(`Quiero agendar una consulta para el ${nextBusinessDayIso}`);
                        }}
                        className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Preguntar a Clarcki1.0
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {visibleAppointments.map((appt) => {
                      const isCancelled = appt.status === 'cancelada';
                      return (
                        <article key={appt.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 truncate">
                                {appt.specialty} · {appt.doctorName}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                                Motivo: {appt.reason}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                                isCancelled
                                  ? 'text-rose-700'
                                  : appt.status === 'reprogramada'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {isCancelled ? (
                                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : appt.status === 'reprogramada' ? (
                                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {appt.status === 'cancelada'
                                ? 'Cancelada'
                                : appt.status === 'reprogramada'
                                ? 'Reprogramada'
                                : 'Confirmada'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-2 text-xs font-mono text-slate-700 tabular-nums">
                              <span>{appt.date}</span>
                              <span aria-hidden="true">·</span>
                              <span>{appt.time}</span>
                            </div>

                            {!isCancelled && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openRescheduleModal(appt)}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                                >
                                  Reprogramar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(appt)}
                                  className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-md transition-colors whitespace-nowrap"
                                >
                                  Cancelar
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )
              ) : (
                /* Specialists directory */
                <div className="divide-y divide-slate-200">
                  {DOCTORS.map((doc) => (
                    <article key={doc.id} className="py-4 first:pt-0 last:pb-0 flex gap-4">
                      <DoctorAvatar name={doc.name} imageUrl={doc.imageUrl} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {doc.name}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {doc.specialty} · {doc.office} · {doc.durationMinutes} min · ${doc.feeUsd} USD
                          </p>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{doc.bio}</p>
                        <p className="text-xs text-slate-500 font-mono">{doc.scheduleSummary}</p>
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openCreateModal(doc.id)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
                          >
                            Agendar horario
                          </button>
                          <button
                            type="button"
                            disabled={agentBusy}
                            onClick={() =>
                              handleQuickPrompt(
                                `¿Qué horarios disponibles y preparación recomienda Clarcki1.0 para ${doc.name} (${doc.specialty}) el ${nextBusinessDayIso}?`
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                          >
                            Consultar con Clarcki1.0
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>Clarcki1.0 · Orientación informativa y gestión de citas médicas</span>
          <span>Ante emergencias médicas acude a urgencias o llama al 911</span>
        </div>
      </footer>

      <AppointmentModal
        open={modalOpen}
        mode={modalMode}
        initialDoctorId={modalDoctorId}
        initialDate={modalInitialDate}
        initialTime={modalInitialTime}
        appointmentToReschedule={rescheduleTarget}
        bookedSlotIds={bookedSlotIds}
        todayIso={todayIso}
        isSubmitting={modalBusy}
        errorMessage={modalError}
        onClose={() => setModalOpen(false)}
        onSubmitCreate={handleManualCreate}
        onSubmitReschedule={handleManualReschedule}
      />
    </div>
  );
}
