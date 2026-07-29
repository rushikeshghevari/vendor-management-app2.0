/**
 * Dashboard module — domain types.
 *
 * Decoupled from both the Mongoose document shape and the HTTP DTOs — what
 * `DashboardService` actually consumes, built by the controller from
 * validated (but still HTTP-shaped) query input.
 */
export interface PendingRequirementsFilters {
  page: number;
  limit: number;
}
