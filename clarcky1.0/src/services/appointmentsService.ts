import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { buildSlotId, getDoctorById, type DoctorId } from '../data/clinicCatalog';
import { OperationType, db, handleFirestoreError } from '../firebase';

export interface AppointmentRecord {
  id: string;
  ownerId: string;
  patientName: string;
  patientEmail: string;
  doctorId: DoctorId;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  reason: string;
  status: 'confirmada' | 'reprogramada' | 'cancelada';
  slotId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Paciente').slice(0, 120);
      const email = (user.email || 'paciente@clinica.local').slice(0, 200);
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        phone: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateAppointmentInput {
  user: User;
  doctorId: DoctorId;
  date: string;
  time: string;
  reason: string;
  patientName?: string;
}

export async function createAppointmentAtomic(
  input: CreateAppointmentInput
): Promise<AppointmentRecord> {
  const doctor = getDoctorById(input.doctorId);
  if (!doctor) {
    throw new Error('Especialista no encontrado en el catálogo.');
  }

  const appointmentsCol = collection(db, 'appointments');
  const newApptRef = doc(appointmentsCol);
  const appointmentId = newApptRef.id;
  const slotId = buildSlotId(doctor.id, input.date, input.time);
  const slotRef = doc(db, 'bookedSlots', slotId);

  const patientName = (
    input.patientName ||
    input.user.displayName ||
    input.user.email?.split('@')[0] ||
    'Paciente'
  )
    .trim()
    .slice(0, 120);
  const patientEmail = (input.user.email || 'paciente@clinica.local').trim().slice(0, 200);
  const reason = input.reason.trim().slice(0, 300);

  const payload = {
    ownerId: input.user.uid,
    patientName: patientName.length >= 2 ? patientName : 'Paciente',
    patientEmail,
    doctorId: doctor.id,
    doctorName: doctor.name,
    specialty: doctor.specialty,
    date: input.date,
    time: input.time,
    reason: reason.length >= 2 ? reason : 'Consulta médica general',
    status: 'confirmada' as const,
    slotId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSlot = await getDoc(slotRef);
    if (existingSlot.exists()) {
      throw new Error(`El horario ${input.time} del ${input.date} ya fue reservado.`);
    }

    const batch = writeBatch(db);
    batch.set(newApptRef, payload);
    batch.set(slotRef, {
      ownerId: input.user.uid,
      doctorId: doctor.id,
      date: input.date,
      time: input.time,
      appointmentId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: appointmentId,
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('ya fue reservado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
  }
}

export async function rescheduleAppointmentAtomic(params: {
  user: User;
  appointment: AppointmentRecord;
  newDate: string;
  newTime: string;
}): Promise<void> {
  const { user, appointment, newDate, newTime } = params;
  const newSlotId = buildSlotId(appointment.doctorId, newDate, newTime);
  const apptRef = doc(db, 'appointments', appointment.id);
  const newSlotRef = doc(db, 'bookedSlots', newSlotId);
  const oldSlotRef = doc(db, 'bookedSlots', appointment.slotId);

  try {
    if (newSlotId !== appointment.slotId) {
      const existingSlot = await getDoc(newSlotRef);
      if (existingSlot.exists()) {
        throw new Error(`El horario ${newTime} del ${newDate} ya está ocupado.`);
      }
    }

    const batch = writeBatch(db);
    if (newSlotId !== appointment.slotId) {
      batch.delete(oldSlotRef);
      batch.set(newSlotRef, {
        ownerId: user.uid,
        doctorId: appointment.doctorId,
        date: newDate,
        time: newTime,
        appointmentId: appointment.id,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(apptRef, {
      date: newDate,
      time: newTime,
      slotId: newSlotId,
      status: 'reprogramada',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.includes('ya está ocupado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function cancelAppointmentAtomic(appointment: AppointmentRecord): Promise<void> {
  const apptRef = doc(db, 'appointments', appointment.id);
  const slotRef = doc(db, 'bookedSlots', appointment.slotId);

  try {
    const batch = writeBatch(db);
    batch.delete(slotRef);
    batch.update(apptRef, {
      status: 'cancelada',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}
