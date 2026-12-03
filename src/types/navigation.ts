export type UserRole = 'ADMIN_DAM' | 'MEDICO' | 'ENFERMERO';

export interface NavItem {
  id: string;
  label: string;
  badgeCount?: number;
}

export interface NavbarUser {
  fullName: string;
  role: UserRole;
  institutionName?: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN_DAM: 'ADMIN DAM',
  MEDICO: 'MÉDICO',
  ENFERMERO: 'ENFERMERO',
};

export const DEFAULT_NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  ADMIN_DAM: [
    { id: 'despacho', label: 'Despacho' },
    { id: 'recursos', label: 'Recursos' },
    { id: 'terapias', label: 'Terapias' }
  ],
  MEDICO: [{ id: 'solicitudes', label: 'Mis Solicitudes' }],
  ENFERMERO: [{ id: 'agenda', label: 'Mi Agenda' }],
};
