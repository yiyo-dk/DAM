export type TherapyPriority = 'NORMAL' | 'ALTA' | 'URGENTE';

export interface UnassignedTherapy {
  id: string;
  patientName: string;
  location: string;
  durationHours: number;
  priority: TherapyPriority;
}

export interface BoardEmployee {
  id: string;
  fullName: string;
}
