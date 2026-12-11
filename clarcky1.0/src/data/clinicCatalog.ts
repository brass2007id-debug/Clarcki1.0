export type DoctorId = 'med-general' | 'cardiologia' | 'dermatologia' | 'pediatria';

export interface DoctorInfo {
  id: DoctorId;
  name: string;
  specialty: string;
  office: string;
  scheduleSummary: string;
  openSaturday: boolean;
  durationMinutes: number;
  feeUsd: number;
  bio: string;
  conditionsTreated: string[];
  preparationNotes: string[];
  imageUrl: string;
  slots: string[];
}

export interface ClinicInfo {
  name: string;
  assistantName: string;
  address: string;
  phone: string;
  hoursWeekdays: string;
  hoursSaturday: string;
  hoursSunday: string;
  acceptedPayments: string[];
  policies: string[];
}

export interface TriageGuidance {
  urgency: 'urgencia_inmediata' | 'consulta_pronta' | 'consulta_programada';
  recommendedDoctorId: DoctorId;
  recommendedSpecialty: string;
  recommendedDoctorName: string;
  summary: string;
  warningSigns: string[];
  clarifyingQuestions: string[];
  preparationSteps: string[];
}

export const CLINIC_INFO: ClinicInfo = {
  name: 'Clarcki1.0 Salud',
  assistantName: 'Clarcki1.0',
  address: 'Av. Paseo de la Reforma 420, Piso 3',
  phone: '+52 55 4120 8800',
  hoursWeekdays: 'Lunes a Viernes de 08:00 a 18:00',
  hoursSaturday: 'Sábados de 08:30 a 13:30 (Medicina General y Pediatría)',
  hoursSunday: 'Domingos cerrado (urgencias médicas llamar al 911)',
  acceptedPayments: [
    'Tarjeta de crédito o débito',
    'Transferencia electrónica y efectivo en recepción',
    'Reembolso con factura médica para aseguradoras privadas (AXA, GNP, MetLife, Bupa)',
  ],
  policies: [
    'Llegar 15 minutos antes de la hora agendada con identificación oficial vigente.',
    'Puedes reprogramar o cancelar sin cargo hasta 4 horas antes de tu cita.',
    'Si requieres análisis clínicos de sangre previos, acude con 8 a 10 horas de ayuno (agua simple permitida).',
    'Las consultas de seguimiento dentro de los 10 días posteriores tienen 25% de descuento.',
  ],
};

export const DOCTORS: DoctorInfo[] = [
  {
    id: 'med-general',
    name: 'Dr. Carlos Mendoza',
    specialty: 'Medicina General',
    office: 'Consultorio 102',
    scheduleSummary: 'Lun – Sáb · 09:00 – 17:00',
    openSaturday: true,
    durationMinutes: 30,
    feeUsd: 45,
    bio: 'Atención primaria integral, chequeos preventivos, control de infecciones respiratorias y certificados médicos.',
    conditionsTreated: [
      'Fiebre, resfriado, gripe, dolor de garganta y tos',
      'Dolor de cabeza, malestar estomacal y fatiga general',
      'Chequeo médico anual, certificados escolares o laborales',
      'Control inicial de glucosa, presión arterial y colesterol',
    ],
    preparationNotes: [
      'Traer lista de medicamentos o suplementos que tomas actualmente.',
      'Si tienes estudios de laboratorio de los últimos 6 meses, tráelos impresos o en PDF.',
      'Para certificado médico o chequeo de glucosa, se sugiere acudir con 8 horas de ayuno.',
    ],
    imageUrl: '/src/assets/images/doctor_general_medicine_1796941800548.jpg',
    slots: [
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '14:00',
      '14:30',
      '15:00',
      '15:30',
      '16:00',
      '16:30',
    ],
  },
  {
    id: 'cardiologia',
    name: 'Dra. Elena Vance',
    specialty: 'Cardiología',
    office: 'Consultorio 204',
    scheduleSummary: 'Lun – Vie · 09:00 – 17:40',
    openSaturday: false,
    durationMinutes: 40,
    feeUsd: 85,
    bio: 'Evaluación cardiovascular, control de hipertensión arterial, electrocardiograma en consultorio y riesgo metabólico.',
    conditionsTreated: [
      'Hipertensión arterial y ajuste de tratamiento antihipertensivo',
      'Palpitaciones, arritmias leves o fatiga al esfuerzo',
      'Evaluación preventiva de riesgo cardiovascular y colesterol elevado',
      'Valoración preoperatoria y electrocardiograma de reposo',
    ],
    preparationNotes: [
      'Evitar café, bebidas energéticas o tabaco al menos 2 horas antes de la consulta.',
      'Traer bitácora de tomas de presión arterial de los últimos 7 días si cuentas con baumanómetro.',
      'Acudir con ropa cómoda de dos piezas en caso de realizar electrocardiograma.',
    ],
    imageUrl: '/src/assets/images/doctor_cardiology_1796941801522.jpg',
    slots: ['09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00'],
  },
  {
    id: 'dermatologia',
    name: 'Dra. Sofía Navarro',
    specialty: 'Dermatología',
    office: 'Consultorio 208',
    scheduleSummary: 'Lun – Vie · 09:30 – 17:00',
    openSaturday: false,
    durationMinutes: 30,
    feeUsd: 75,
    bio: 'Diagnóstico de piel, acné, dermatitis, revisión preventiva de lunares y cuidado dermatológico clínico.',
    conditionsTreated: [
      'Acné, rosácea, manchas solares y dermatitis atópica o de contacto',
      'Revisión dermatoscópica de lunares y lesiones pigmentadas',
      'Caída de cabello (alopecia) y afecciones de uñas',
      'Alergias cutáneas, urticaria y resequedad severa',
    ],
    preparationNotes: [
      'Acudir con el rostro o la zona a evaluar limpia, sin maquillaje, cremas espesas ni esmalte en uñas si es consulta ungueal.',
      'Anotar los nombres exactos de cremas, jabones o bloqueadores usados recientemente.',
    ],
    imageUrl: '/src/assets/images/doctor_dermatology_1796941802077.jpg',
    slots: ['09:30', '10:30', '11:30', '14:30', '15:30', '16:30'],
  },
  {
    id: 'pediatria',
    name: 'Dr. Tomás Miller',
    specialty: 'Pediatría',
    office: 'Consultorio 105',
    scheduleSummary: 'Lun – Sáb · 08:30 – 16:30',
    openSaturday: true,
    durationMinutes: 30,
    feeUsd: 60,
    bio: 'Control de crecimiento y desarrollo infantil, esquemas de vacunación y consulta pediátrica general.',
    conditionsTreated: [
      'Control de niño sano, peso, talla y desarrollo psicomotor (0 a 17 años)',
      'Infecciones respiratorias, fiebre infantil y dolor de oído',
      'Esquema de vacunación y orientación nutricional infantil',
      'Valoración de alergias o malestares digestivos pediátricos',
    ],
    preparationNotes: [
      'Traer cartilla de vacunación vigente.',
      'Anotar peso aproximado y dosis de cualquier antipirético administrado en las últimas 24 horas.',
    ],
    imageUrl: '/src/assets/images/doctor_pediatrics_1796941802512.jpg',
    slots: ['08:30', '09:30', '10:30', '11:30', '14:00', '15:00', '16:00'],
  },
];

const EMERGENCY_KEYWORDS = [
  'dolor de pecho intenso',
  'dolor en el pecho',
  'opresion en el pecho',
  'opresión en el pecho',
  'no puedo respirar',
  'dificultad para respirar',
  'falta de aire severa',
  'desmayo',
  'perdida de conocimiento',
  'pérdida de conocimiento',
  'convulsion',
  'convulsión',
  'sangrado abundante',
  'paralisis',
  'parálisis',
  'labios morados',
  'suicidio',
];

export function buildSlotId(doctorId: DoctorId, date: string, time: string): string {
  return `${doctorId}_${date}_${time.replace(':', '')}`;
}

export function getDoctorById(doctorId: string): DoctorInfo | undefined {
  return DOCTORS.find((doc) => doc.id === doctorId);
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^20[2-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getAvailableSlotsForDate(
  doctorId: DoctorId,
  date: string,
  bookedSlotIds: Set<string>
): { available: string[]; closedReason?: string } {
  const doctor = getDoctorById(doctorId);
  if (!doctor) {
    return { available: [], closedReason: 'Especialista no encontrado.' };
  }
  if (!isValidIsoDate(date)) {
    return { available: [], closedReason: 'Formato de fecha inválido (usa YYYY-MM-DD).' };
  }
  const [y, m, d] = date.split('-').map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  if (dayOfWeek === 0) {
    return { available: [], closedReason: 'La clínica permanece cerrada los domingos.' };
  }
  if (dayOfWeek === 6 && !doctor.openSaturday) {
    return {
      available: [],
      closedReason: `${doctor.name} (${doctor.specialty}) atiende de lunes a viernes. Los sábados atienden Medicina General y Pediatría.`,
    };
  }

  const candidateSlots =
    dayOfWeek === 6 ? doctor.slots.filter((s) => s < '13:30') : doctor.slots;

  const available = candidateSlots.filter(
    (time) => !bookedSlotIds.has(buildSlotId(doctorId, date, time))
  );

  return { available };
}

export function evaluateSymptomOrientation(params: {
  symptoms: string;
  patientAge?: number;
  intensity?: string;
}): TriageGuidance {
  const text = params.symptoms.toLowerCase();
  const isEmergency =
    EMERGENCY_KEYWORDS.some((kw) => text.includes(kw)) ||
    params.intensity?.toLowerCase().includes('severa');

  let recommendedDoctorId: DoctorId = 'med-general';

  if (
    typeof params.patientAge === 'number' &&
    params.patientAge >= 0 &&
    params.patientAge < 18
  ) {
    recommendedDoctorId = 'pediatria';
  } else if (
    /(niño|niña|bebe|bebé|hijo|hija|pediatr|vacuna|infantil)/.test(text)
  ) {
    recommendedDoctorId = 'pediatria';
  } else if (
    /(corazon|corazón|presion|presión|hipertension|hipertensión|palpitacion|palpitación|taquicardia|cardio|electrocardiograma|arritmia)/.test(
      text
    )
  ) {
    recommendedDoctorId = 'cardiologia';
  } else if (
    /(piel|acne|acné|lunar|mancha|roncha|sarpullido|dermat|comezon|comezón|cabello|alopecia|uña|eccema)/.test(
      text
    )
  ) {
    recommendedDoctorId = 'dermatologia';
  }

  const doctor = getDoctorById(recommendedDoctorId) ?? DOCTORS[0];

  const warningSigns = [
    'Dolor u opresión intensa en el pecho que se irradia a brazo, cuello o mandíbula.',
    'Dificultad marcada para respirar, desmayo o confusión súbita.',
    'Fiebre persistente mayor a 39 °C que no cede o sangrado abundante.',
  ];

  const clarifyingQuestions = [
    '¿Desde cuándo comenzaron los síntomas y si han cambiado de intensidad?',
    '¿Tomas algún medicamento actual o padeces alguna condición crónica?',
    '¿Tienes alguna fecha y horario preferido para valorarte en consultorio?',
  ];

  return {
    urgency: isEmergency
      ? 'urgencia_inmediata'
      : recommendedDoctorId === 'med-general' || recommendedDoctorId === 'pediatria'
      ? 'consulta_pronta'
      : 'consulta_programada',
    recommendedDoctorId: doctor.id,
    recommendedSpecialty: doctor.specialty,
    recommendedDoctorName: doctor.name,
    summary: isEmergency
      ? 'Se mencionan posibles signos de alarma. Se recomienda atención médica de urgencia inmediata (acudir a urgencias o llamar al 911) antes que esperar una cita programada.'
      : `Por los síntomas descritos, la especialidad más adecuada para iniciar valoración es ${doctor.specialty} con ${doctor.name}.`,
    warningSigns,
    clarifyingQuestions,
    preparationSteps: doctor.preparationNotes,
  };
}

export function getClinicProtocolsByTopic(topic: string): Record<string, unknown> {
  const normalized = topic.toLowerCase();
  const matchingDoctors = DOCTORS.filter(
    (d) =>
      normalized.includes(d.id) ||
      normalized.includes(d.specialty.toLowerCase()) ||
      normalized.includes(d.name.toLowerCase())
  );

  return {
    clinicName: CLINIC_INFO.name,
    address: CLINIC_INFO.address,
    phone: CLINIC_INFO.phone,
    hours: {
      weekdays: CLINIC_INFO.hoursWeekdays,
      saturday: CLINIC_INFO.hoursSaturday,
      sunday: CLINIC_INFO.hoursSunday,
    },
    acceptedPayments: CLINIC_INFO.acceptedPayments,
    policies: CLINIC_INFO.policies,
    specialistsPreparation: (matchingDoctors.length > 0 ? matchingDoctors : DOCTORS).map(
      (d) => ({
        doctorId: d.id,
        doctorName: d.name,
        specialty: d.specialty,
        office: d.office,
        durationMinutes: d.durationMinutes,
        feeUsd: d.feeUsd,
        conditionsTreated: d.conditionsTreated,
        preparationNotes: d.preparationNotes,
      })
    ),
  };
}
