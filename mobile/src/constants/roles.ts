/**
 * Mirrors `backend/src/shared/constants/roles.constants.ts` exactly — the
 * two must stay identical since role checks happen on both sides
 * (backend enforcement, mobile navigation/UI gating).
 */
export enum Role {
  SuperAdmin = 'SUPER_ADMIN',
  Ceo = 'CEO',
  Hod = 'HOD',
  DepartmentUser = 'DEPARTMENT_USER',
  Director1 = 'DIRECTOR_1',
  Director2 = 'DIRECTOR_2',
  AccountsDepartment = 'ACCOUNTS_DEPARTMENT',
  PaymentDepartment = 'PAYMENT_DEPARTMENT',
}

export const ROLES = Object.values(Role);
