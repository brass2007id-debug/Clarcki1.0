import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import {
  CLINIC_INFO,
  DOCTORS,
  buildSlotId,
  evaluateSymptomOrientation,
  getAvailableSlotsForDate,
  getClinicProtocolsByTopic,
  getDoctorById,
  isValidIsoDate,
  type DoctorId,
  type TriageGuidance,
} from './src/data/clinicCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface ClientAppointment {
  id: string;
  doctorId: DoctorId;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  reason: string;
  status: 'confirmada' | 'reprogramada' | 'cancelada';
  slotId: string;
}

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

interface SlotSuggestionGroup {
  doctorId: DoctorId;
  doctorName: string;
  specialty: string;
  date: string;
  slots: string[];
}

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'evaluar_orientacion_sintomas',
    description:
      'Evalúa síntomas o dudas médicas generales para determinar el nivel de urgencia, la especialidad más adecuada, signos de alarma, preguntas clínicas útiles y pasos de preparación previa a la consulta.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sintomas: {
          type: Type.STRING,
          description: 'Descripción de los síntomas, molestias o motivo de consulta.',
        },
        edadAproximada: {
          type: Type.NUMBER,
          description: 'Edad aproximada del paciente en años si fue mencionada.',
        },
        intensidad: {
          type: Type.STRING,
          description: 'Intensidad referida: leve, moderada o severa.',
        },
      },
      required: ['sintomas'],
    },
  },
  {
    name: 'consultar_preparacion_y_politicas',
    description:
      'Obtiene protocolos detallados de preparación para consultas, estudios, ayuno, métodos de pago, seguros, horarios de atención y políticas de cancelación.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tema: {
          type: Type.STRING,
          description:
            'Tema o especialidad consultada (ej. ayuno, cardiologia, dermatologia, pagos, cancelacion, ubicacion).',
        },
      },
      required: ['tema'],
    },
  },
  {
    name: 'listar_especialidades_y_doctores',
    description:
      'Obtiene la lista completa de especialidades médicas, doctores, padecimientos atendidos, horarios, consultorios y tarifas.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'consultar_horarios_disponibles',
    description:
      'Consulta los horarios disponibles reales de un doctor para una fecha específica en formato YYYY-MM-DD.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorId: {
          type: Type.STRING,
          description:
            'ID del doctor: med-general, cardiologia, dermatologia o pediatria.',
        },
        date: {
          type: Type.STRING,
          description: 'Fecha deseada en formato YYYY-MM-DD.',
        },
      },
      required: ['doctorId', 'date'],
    },
  },
  {
    name: 'agendar_cita',
    description:
      'Agenda una nueva cita médica cuando el paciente ya confirmó especialidad/doctor, fecha, hora y motivo de consulta.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorId: {
          type: Type.STRING,
          description:
            'ID del doctor: med-general, cardiologia, dermatologia o pediatria.',
        },
        date: {
          type: Type.STRING,
          description: 'Fecha de la cita en formato YYYY-MM-DD.',
        },
        time: {
          type: Type.STRING,
          description: 'Hora de la cita en formato 24h HH:MM, por ejemplo 10:30.',
        },
        reason: {
          type: Type.STRING,
          description: 'Motivo breve de la consulta médica.',
        },
        patientName: {
          type: Type.STRING,
          description: 'Nombre del paciente si lo indicó en la conversación.',
        },
      },
      required: ['doctorId', 'date', 'time', 'reason'],
    },
  },
  {
    name: 'listar_mis_citas',
    description:
      'Devuelve las citas médicas registradas actualmente del paciente con su ID, doctor, fecha, hora y estado.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'reprogramar_cita',
    description:
      'Reprograma una cita médica existente a una nueva fecha y hora disponible.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: {
          type: Type.STRING,
          description: 'ID de la cita existente a reprogramar.',
        },
        newDate: {
          type: Type.STRING,
          description: 'Nueva fecha en formato YYYY-MM-DD.',
        },
        newTime: {
          type: Type.STRING,
          description: 'Nueva hora en formato 24h HH:MM.',
        },
      },
      required: ['appointmentId', 'newDate', 'newTime'],
    },
  },
  {
    name: 'cancelar_cita',
    description: 'Cancela una cita médica existente del paciente.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: {
          type: Type.STRING,
          description: 'ID de la cita existente a cancelar.',
        },
      },
      required: ['appointmentId'],
    },
  },
];

function nextOpenDateFrom(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  if (dt.getUTCDay() === 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return dt.toISOString().slice(0, 10);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Clarcki1.0' });
  });

  app.post('/api/agent/chat', async (req, res) => {
    try {
      const {
        messages = [],
        userAppointments = [],
        bookedSlots = [],
        currentDate,
        patientName,
        isAuthenticated,
      } = req.body as {
        messages: IncomingMessage[];
        userAppointments: ClientAppointment[];
        bookedSlots: string[];
        currentDate?: string;
        patientName?: string;
        isAuthenticated?: boolean;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Se requiere al menos un mensaje.' });
        return;
      }

      const todayIso =
        typeof currentDate === 'string' && isValidIsoDate(currentDate)
          ? currentDate
          : new Date().toISOString().slice(0, 10);
      const nextDayIso = nextOpenDateFrom(todayIso);

      const workingSlotSet = new Set<string>(
        Array.isArray(bookedSlots) ? bookedSlotIdsFilter(bookedSlots) : []
      );
      const workingAppointments: ClientAppointment[] = Array.isArray(userAppointments)
        ? userAppointments.map((a) => ({ ...a }))
        : [];
      const pendingActions: PendingAgentAction[] = [];
      const slotSuggestions: SlotSuggestionGroup[] = [];
      let triageGuidance: TriageGuidance | null = null;
      let requiresAuth = false;

      const ai = createGeminiClient();

      const systemInstruction = `Eres Clarcki1.0, el asistente clínico inteligente y gestor de citas de ${CLINIC_INFO.name}.
Tu misión es ofrecer respuestas profundas, claras, estructuradas y seguras para orientar a cada paciente, resolver dudas sobre la clínica y gestionar citas médicas en tiempo real.

Información general de la clínica:
- Nombre del sistema: Clarcki1.0 (${CLINIC_INFO.name})
- Dirección: ${CLINIC_INFO.address}
- Teléfono: ${CLINIC_INFO.phone}
- Horarios: ${CLINIC_INFO.hoursWeekdays}. ${CLINIC_INFO.hoursSaturday}. ${CLINIC_INFO.hoursSunday}.
- Métodos de pago: ${CLINIC_INFO.acceptedPayments.join('; ')}.
- Políticas: ${CLINIC_INFO.policies.join(' ')}

Contexto de la sesión:
- Fecha actual: ${todayIso} (próximo día hábil sugerido: ${nextDayIso})
- Paciente: ${patientName ? patientName : 'Visitante'}
- Sesión iniciada con Google: ${isAuthenticated ? 'Sí' : 'No'}

Protocolo de respuesta profunda (síguelo siempre):
1. Responde siempre en español con tono profesional, cálido y estructurado. Usa viñetas breves o negritas (**título**) para que el paciente lea rápido los puntos clave.
2. **Consultas de síntomas o dudas de salud**:
   - Llama primero a \`evaluar_orientacion_sintomas\`.
   - Si no es una urgencia inmediata, también puedes llamar a \`consultar_horarios_disponibles\` para el próximo horario disponible del especialista recomendado (${todayIso} o ${nextDayIso}) para ofrecer opciones reales en tu misma respuesta.
   - Organiza tu respuesta en 3 bloques claros:
     - **Orientación clínica inicial**: explica de forma comprensible qué puede estar relacionado con sus síntomas y aclara con responsabilidad que la valoración presencial es indispensable (nunca emitas diagnósticos definitivos ni recetes fármacos).
     - **Especialista recomendado y preparación**: indica médico, especialidad, duración, tarifa y qué debe llevar o evitar antes de la cita.
     - **Signos de alarma y siguiente paso**: recuerda brevemente cuándo acudir a urgencias (911) y haz 1–2 preguntas breves para precisar el caso o invitarle a elegir horario.
3. **Consultas sobre preparación, ayuno, pagos, seguros o políticas**:
   - Llama a \`consultar_preparacion_y_politicas\` antes de responder para dar datos exactos.
4. **Consultas de doctores, disponibilidad o gestión de citas**:
   - Usa \`listar_especialidades_y_doctores\`, \`consultar_horarios_disponibles\`, \`listar_mis_citas\`, \`agendar_cita\`, \`reprogramar_cita\` o \`cancelar_cita\`. Nunca inventes horarios ni confirmes una cita sin ejecutar la herramienta.
   - Para \`agendar_cita\`, confirma que cuentas con doctor/especialidad, fecha (YYYY-MM-DD), hora disponible y motivo breve. Si falta algún dato, solicítalo amablemente proponiendo los horarios libres.
   - Si una herramienta devuelve \`requiresAuth: true\`, indica amablemente que solo necesita pulsar "Iniciar sesión con Google" para guardar o modificar su cita de forma privada.
5. Nunca muestres identificadores técnicos internos ni nombres de herramientas en el texto al paciente.`;

      const contents: Content[] = messages.slice(-16).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, 2000) }],
      }));

      let finalReply = '';

      for (let round = 0; round < 6; round++) {
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction,
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.HIGH,
              },
              tools: [{ functionDeclarations: toolDeclarations }],
            },
          })
        );

        const modelContent = response.candidates?.[0]?.content;
        const functionCalls = response.functionCalls;

        if (!functionCalls || functionCalls.length === 0) {
          finalReply = (response.text ?? '').trim();
          break;
        }

        if (modelContent) {
          contents.push(modelContent);
        }

        const responseParts = [];

        for (const call of functionCalls) {
          const args = (call.args ?? {}) as Record<string, unknown>;
          let toolResult: Record<string, unknown>;

          switch (call.name) {
            case 'evaluar_orientacion_sintomas': {
              const sintomas = String(args.sintomas ?? '').trim();
              const edadAproximada =
                typeof args.edadAproximada === 'number' ? args.edadAproximada : undefined;
              const intensidad =
                typeof args.intensidad === 'string' ? args.intensidad : undefined;

              const guidance = evaluateSymptomOrientation({
                symptoms: sintomas,
                patientAge: edadAproximada,
                intensity: intensidad,
              });
              triageGuidance = guidance;
              const doctor = getDoctorById(guidance.recommendedDoctorId);
              toolResult = {
                ...guidance,
                office: doctor?.office,
                durationMinutes: doctor?.durationMinutes,
                feeUsd: doctor?.feeUsd,
                conditionsTreated: doctor?.conditionsTreated,
              };
              break;
            }

            case 'consultar_preparacion_y_politicas': {
              const tema = String(args.tema ?? '');
              toolResult = getClinicProtocolsByTopic(tema);
              break;
            }

            case 'listar_especialidades_y_doctores': {
              toolResult = {
                clinic: CLINIC_INFO,
                doctors: DOCTORS.map((d) => ({
                  id: d.id,
                  name: d.name,
                  specialty: d.specialty,
                  office: d.office,
                  scheduleSummary: d.scheduleSummary,
                  durationMinutes: d.durationMinutes,
                  feeUsd: d.feeUsd,
                  bio: d.bio,
                  conditionsTreated: d.conditionsTreated,
                  preparationNotes: d.preparationNotes,
                })),
              };
              break;
            }

            case 'consultar_horarios_disponibles': {
              const doctorId = String(args.doctorId ?? '') as DoctorId;
              const date = String(args.date ?? '');
              if (date < todayIso) {
                toolResult = {
                  ok: false,
                  error: `La fecha ${date} ya pasó. Hoy es ${todayIso}.`,
                  availableSlots: [],
                };
              } else {
                const doctor = getDoctorById(doctorId);
                const { available, closedReason } = getAvailableSlotsForDate(
                  doctorId,
                  date,
                  workingSlotSet
                );
                if (doctor && available.length > 0 && !closedReason) {
                  slotSuggestions.push({
                    doctorId: doctor.id,
                    doctorName: doctor.name,
                    specialty: doctor.specialty,
                    date,
                    slots: available,
                  });
                }
                toolResult = {
                  ok: !closedReason,
                  doctorName: doctor?.name,
                  specialty: doctor?.specialty,
                  office: doctor?.office,
                  feeUsd: doctor?.feeUsd,
                  date,
                  availableSlots: available,
                  note: closedReason,
                };
              }
              break;
            }

            case 'agendar_cita': {
              const doctorId = String(args.doctorId ?? '') as DoctorId;
              const date = String(args.date ?? '');
              const time = String(args.time ?? '');
              const reason = String(args.reason ?? '').trim();
              const requestedName = String(args.patientName ?? patientName ?? '').trim();

              const doctor = getDoctorById(doctorId);
              if (!doctor) {
                toolResult = { ok: false, error: 'Especialidad o doctor inválido.' };
                break;
              }
              if (!isValidIsoDate(date) || date < todayIso) {
                toolResult = {
                  ok: false,
                  error: `Fecha inválida o pasada (${date}). Hoy es ${todayIso}.`,
                };
                break;
              }
              if (reason.length < 2) {
                toolResult = {
                  ok: false,
                  error: 'Por favor solicita al paciente el motivo breve de la consulta.',
                };
                break;
              }

              const { available, closedReason } = getAvailableSlotsForDate(
                doctorId,
                date,
                workingSlotSet
              );
              if (closedReason) {
                toolResult = { ok: false, error: closedReason };
                break;
              }
              if (!available.includes(time)) {
                toolResult = {
                  ok: false,
                  error: `El horario ${time} no está disponible para ${doctor.name} el ${date}.`,
                  availableSlots: available,
                };
                break;
              }

              if (!isAuthenticated) {
                requiresAuth = true;
                toolResult = {
                  ok: false,
                  requiresAuth: true,
                  message:
                    'El horario está disponible, pero el paciente debe iniciar sesión con Google para confirmar y guardar la cita.',
                };
                break;
              }

              const slotId = buildSlotId(doctorId, date, time);
              workingSlotSet.add(slotId);
              const action: PendingAgentAction = {
                type: 'create',
                doctorId: doctor.id,
                doctorName: doctor.name,
                specialty: doctor.specialty,
                date,
                time,
                reason: reason.slice(0, 300),
                patientName: requestedName || patientName || 'Paciente',
                slotId,
              };
              pendingActions.push(action);

              toolResult = {
                ok: true,
                status: 'confirmada',
                doctorName: doctor.name,
                specialty: doctor.specialty,
                office: doctor.office,
                date,
                time,
                reason: action.reason,
                feeUsd: doctor.feeUsd,
                preparationNotes: doctor.preparationNotes,
              };
              break;
            }

            case 'listar_mis_citas': {
              if (!isAuthenticated) {
                requiresAuth = true;
                toolResult = {
                  ok: false,
                  requiresAuth: true,
                  appointments: [],
                  message:
                    'El paciente aún no inicia sesión, por lo que no se pueden consultar sus citas guardadas.',
                };
              } else {
                toolResult = {
                  ok: true,
                  appointments: workingAppointments,
                };
              }
              break;
            }

            case 'reprogramar_cita': {
              if (!isAuthenticated) {
                requiresAuth = true;
                toolResult = {
                  ok: false,
                  requiresAuth: true,
                  message: 'Debes iniciar sesión con Google para reprogramar una cita.',
                };
                break;
              }
              const appointmentId = String(args.appointmentId ?? '');
              const newDate = String(args.newDate ?? '');
              const newTime = String(args.newTime ?? '');
              const existing = workingAppointments.find((a) => a.id === appointmentId);

              if (!existing) {
                toolResult = { ok: false, error: 'No encontré esa cita en tu agenda.' };
                break;
              }
              if (existing.status === 'cancelada') {
                toolResult = {
                  ok: false,
                  error: 'Una cita cancelada no puede reprogramarse; agenda una nueva.',
                };
                break;
              }
              if (!isValidIsoDate(newDate) || newDate < todayIso) {
                toolResult = {
                  ok: false,
                  error: `La fecha ${newDate} no es válida o ya pasó.`,
                };
                break;
              }

              const { available, closedReason } = getAvailableSlotsForDate(
                existing.doctorId,
                newDate,
                workingSlotSet
              );
              if (closedReason) {
                toolResult = { ok: false, error: closedReason };
                break;
              }
              if (!available.includes(newTime)) {
                toolResult = {
                  ok: false,
                  error: `El horario ${newTime} no está disponible el ${newDate}.`,
                  availableSlots: available,
                };
                break;
              }

              const newSlotId = buildSlotId(existing.doctorId, newDate, newTime);
              workingSlotSet.delete(existing.slotId);
              workingSlotSet.add(newSlotId);

              pendingActions.push({
                type: 'reschedule',
                appointmentId: existing.id,
                doctorId: existing.doctorId,
                doctorName: existing.doctorName,
                specialty: existing.specialty,
                date: newDate,
                time: newTime,
                slotId: newSlotId,
                previousSlotId: existing.slotId,
              });

              toolResult = {
                ok: true,
                status: 'reprogramada',
                doctorName: existing.doctorName,
                specialty: existing.specialty,
                newDate,
                newTime,
              };
              break;
            }

            case 'cancelar_cita': {
              if (!isAuthenticated) {
                requiresAuth = true;
                toolResult = {
                  ok: false,
                  requiresAuth: true,
                  message: 'Debes iniciar sesión con Google para cancelar una cita.',
                };
                break;
              }
              const appointmentId = String(args.appointmentId ?? '');
              const existing = workingAppointments.find((a) => a.id === appointmentId);
              if (!existing) {
                toolResult = { ok: false, error: 'No encontré esa cita en tu agenda.' };
                break;
              }
              if (existing.status === 'cancelada') {
                toolResult = { ok: false, error: 'Esa cita ya se encuentra cancelada.' };
                break;
              }

              workingSlotSet.delete(existing.slotId);
              pendingActions.push({
                type: 'cancel',
                appointmentId: existing.id,
                doctorName: existing.doctorName,
                specialty: existing.specialty,
                date: existing.date,
                time: existing.time,
                previousSlotId: existing.slotId,
              });

              toolResult = {
                ok: true,
                status: 'cancelada',
                doctorName: existing.doctorName,
                date: existing.date,
                time: existing.time,
              };
              break;
            }

            default:
              toolResult = { ok: false, error: `Herramienta desconocida: ${call.name}` };
          }

          responseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: toolResult,
            },
          });
        }

        contents.push({
          role: 'user',
          parts: responseParts,
        });
      }

      if (!finalReply) {
        finalReply =
          'He procesado tu solicitud en Clarcki1.0. ¿En qué más puedo orientarte o ayudarte con tu agenda médica?';
      }

      // Build helpful contextual follow-up suggestions based on tool context
      const suggestedReplies: string[] = [];
      if (pendingActions.some((a) => a.type === 'create')) {
        suggestedReplies.push('¿Cómo debo prepararme para mi consulta?');
        suggestedReplies.push('Ver mis citas agendadas');
      } else if (triageGuidance && triageGuidance.urgency !== 'urgencia_inmediata') {
        if (slotSuggestions.length === 0) {
          suggestedReplies.push(
            `Ver horarios con ${triageGuidance.recommendedDoctorName} para el ${nextDayIso}`
          );
        }
        suggestedReplies.push(
          `¿Qué incluye la consulta de ${triageGuidance.recommendedSpecialty}?`
        );
      } else if (slotSuggestions.length > 0) {
        suggestedReplies.push('¿Qué documentos debo llevar a la clínica?');
      } else {
        suggestedReplies.push(`Horarios disponibles para el ${nextDayIso}`);
        suggestedReplies.push('¿Qué métodos de pago y seguros aceptan?');
      }

      res.json({
        reply: finalReply,
        pendingActions,
        requiresAuth,
        triageGuidance,
        slotSuggestions: slotSuggestions.slice(-2),
        suggestedReplies: suggestedReplies.slice(0, 3),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error interno del asistente';
      console.error('Agent chat error:', error);

      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('GEMINI_API_KEY')
      ) {
        res.status(403).json({
          error:
            'No se pudo validar la clave de API de Gemini. Verifica GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }

      res.status(500).json({
        error: `No se pudo completar la respuesta de Clarcki1.0: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Clarcki1.0 server listening on http://0.0.0.0:${PORT}`);
  });
}

function bookedSlotIdsFilter(slots: string[]): string[] {
  return slots.filter((s) => typeof s === 'string' && s.length > 0 && s.length <= 128);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
