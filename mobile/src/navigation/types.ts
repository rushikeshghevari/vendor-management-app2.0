/**
 * Central param-list types for every navigator. Screens must type
 * `useNavigation`/`useRoute` against these instead of calling
 * `navigation.navigate('...')` with untyped string literals (see
 * CODING_STANDARDS.md).
 */

export type AuthStackParamList = {
  Login: undefined;
  ForgotPassword: undefined;
};

/** Vendor Portal — unauthenticated flow. `VendorRegister`'s `token` param is the raw invitation token, read off the `vendormanagement://vendor-register/:token` deep link (see `linking.ts`) or navigated to directly. */
export type VendorAuthStackParamList = {
  VendorLogin: undefined;
  VendorRegister: { token: string };
};

/** Vendor Portal — authenticated flow. Intentionally flat (no tabs) — five screens don't warrant a bottom tab bar the way the staff app's Main stack does. */
export type VendorMainStackParamList = {
  VendorDashboard: undefined;
  VendorProfile: undefined;
  VendorDocuments: undefined;
};

// Final Navigation Architecture: 4 bottom tabs only — Profile and
// Notifications moved to the AppHeader's avatar menu and bell icon
// instead (see MainStackParamList below).
export type BottomTabParamList = {
  HomeTab: undefined;
  RequirementsTab: undefined;
  VendorsTab: undefined;
  ReportsTab: undefined;
};

export type MainStackParamList = {
  Tabs: undefined;
  // Feature detail/edit screens pushed on top of the tab bar go here as
  // modules gain real screens, e.g. `VendorDetails: { vendorId: string }`.
  // Quotations/PurchaseOrders/Payments aren't tabs — the dashboard's Quick
  // Actions and Pending Tasks push them on top of the tab bar instead.
  // `Quotations` is the list screen; the rest of the AI-Assisted Quotation
  // Upload flow is reached from there (Upload -> AIReviewQuotation once
  // extraction finishes, or ManualQuotationEntry directly) or from a
  // requirement's own "Compare" action (QuotationComparison).
  Quotations: undefined;
  QuotationDetails: { quotationId: string };
  // In-app document viewer ("View PDF") for a single quotation attachment
  // file — `originalName` doubles as both the screen title and the source
  // of the extension `downloadAttachmentToCache` preserves on the local
  // cached copy (see `utils/attachmentFile.ts`).
  PdfViewer: { attachmentId: string; fileId: string; originalName: string };
  // `requirementId` present (e.g. reached from a Requirement's own "Upload
  // Quotation (AI)" button) locks that field instead of showing a picker —
  // absent when reached from the Quotations list/Dashboard, where the
  // requirement still needs choosing.
  UploadQuotation: { requirementId?: string } | undefined;
  AIReviewQuotation: { attachmentId: string };
  ManualQuotationEntry: { requirementId?: string } | undefined;
  // "Later, from Quotation Details, allow editing and completing the
  // remaining optional information if needed" — only reachable from a
  // Draft quotation's own detail screen.
  EditQuotation: { quotationId: string };
  QuotationComparison: { requirementId: string };
  PurchaseOrders: undefined;
  // "Create Purchase Order" only ever appears on a FINALIZED quotation's own
  // details screen — there is no separate creation screen/route.
  PurchaseOrderDetails: { purchaseOrderId: string };
  // Company-wide GRN feed, and its own detail screen — same
  // read-broadly/write-narrowly pattern as PurchaseOrders. "Record GRN"
  // only ever appears on a SENT_TO_VENDOR purchase order's own details
  // screen, same reasoning as "Create Purchase Order" above.
  GrnList: undefined;
  GrnDetails: { grnId: string };
  RecordGrn: { purchaseOrderId: string };
  // Same read-broadly/write-narrowly pattern as GRN. "Create Invoice" only
  // ever appears on a VERIFIED GRN's own details screen — there is no
  // separate creation screen/route.
  InvoiceList: undefined;
  InvoiceDetails: { invoiceId: string };
  CreateInvoice: { grnId: string };
  // Same pattern again — "Create Payment" only ever appears on a VERIFIED
  // invoice's own details screen; "Release" (mark successful) lives on the
  // payment's own details screen instead of a separate route.
  Payments: undefined;
  PaymentDetails: { paymentId: string };
  CreatePayment: { invoiceId: string };
  // Director-only — reached from the Home screen's Director-only Quick
  // Action ("Director Dashboard"), same pattern as the Super Admin-only
  // master-data shortcuts below. `dashboard:director` is the real,
  // server-side gate; this only decides whether the button is shown.
  DirectorDashboard: undefined;
  DirectorRequirementReview: { requirementId: string };
  // Master-data management — reached only from the Dashboard's Super
  // Admin-only Quick Actions ("Add Department"/"View Departments",
  // "Add User"/"View Users"), never from Settings or a bottom tab.
  DepartmentsList: undefined;
  DepartmentDetails: { departmentId: string };
  CreateDepartment: undefined;
  EditDepartment: { departmentId: string };
  UsersList: undefined;
  UserDetails: { userId: string };
  CreateUser: undefined;
  EditUser: { userId: string };
  // Reached from the Requirements tab's own FAB/row taps — never from
  // Settings or the Dashboard, so it always has the tab's search/filter
  // context.
  CreateRequirement: undefined;
  RequirementDetails: { requirementId: string };
  // Reached from the Vendors tab's own FAB/row taps, same reasoning.
  CreateVendor: undefined;
  VendorDetails: { vendorId: string };
  // Reached from the AppHeader's bell icon (Notifications) or avatar ->
  // ProfileMenu (everything else) — never from the bottom tab bar.
  Notifications: undefined;
  Profile: undefined;
  ChangePassword: undefined;
  Settings: undefined;
  AppSettings: undefined;
  HelpSupport: undefined;
  AboutApp: undefined;
  // Phase 6 auth-testing route — kept registered (not the initial route)
  // as a manual debug entry point; not linked from any nav UI.
  AuthDebug: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  SetNewPassword: undefined;
  Main: undefined;
  VendorAuth: undefined;
  VendorMain: undefined;
  VendorRegister: { token: string };
};

declare global {
  namespace ReactNavigation {
    // Empty-looking, but this is React Navigation's own documented pattern
    // for typing useNavigation()/Link globally — a type alias can't be
    // declaration-merged the way an interface can, so it has to stay one.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
