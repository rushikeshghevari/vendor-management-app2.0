/**
 * The fixed set of system roles. Vendors are intentionally excluded —
 * vendors are never system users (see ARCHITECTURE.md).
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
