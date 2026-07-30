import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Download, Eye, FileText } from 'lucide-react-native';
import { Badge, Button, Card, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { describeError, downloadAttachmentToDocuments, formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { QUOTATION_STATUS_BADGE_VARIANT, QUOTATION_STATUS_LABEL } from '../components';
import {
  useApproveQuotationMutation,
  useFinalizeQuotationMutation,
  useGenerateQuotationPortalLinkMutation,
  useGetQuotationActivityQuery,
  useGetQuotationByIdQuery,
  useRejectQuotationMutation,
  useSelectQuotationMutation,
} from '../services/quotations.api';
import { useCheckExistingVendorMutation } from '@modules/vendors/services/vendors.api';
import {
  useCreatePurchaseOrderFromQuotationMutation,
  useGetPurchaseOrderEligibilityQuery,
} from '@modules/purchase-orders/services/purchase-orders.api';
import type { QuotationAttachmentSummaryFile } from '../types/quotations.types';

type Props = NativeStackScreenProps<MainStackParamList, 'QuotationDetails'>;

// `SUBMITTED` now means "Submitted to Director" (see `select`/`finalize` below) — deliberately excluded here so
// the legacy Approve/Reject decision UI never collides with the new Select/Finalize workflow on the same status.
// `PENDING_DIRECTOR_APPROVAL` used to be in this set too, back when nothing
// else ever actually produced it — `finalize()` now uses that status for
// real, as the "one more director still needs to sign off" state of the
// *new* 2-director gate, so the legacy Approve/Reject buttons below must
// never trigger on it too (they'd show alongside "Finalize quotation" for
// the exact same status, letting a director bypass the gate entirely).
const APPROVABLE_STATUSES = new Set(['PENDING_CEO_APPROVAL']);
const TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};
const ROLE_LABEL: Record<'director1' | 'director2' | 'ceo', string> = {
  director1: 'Director 1',
  director2: 'Director 2',
  ceo: 'CEO',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Quotation detail — company info, terms, attachments (View/Download),
 * items, Activity Timeline, and the full Draft → Submitted → Selected/Not
 * Selected → Finalized lifecycle. "Select" and "Finalize" are the
 * Director's decision — gated server-side by `quotations:select`/
 * `quotations:finalize` (never granted to Department User, "Department
 * Users must NOT select the winning quotation"), and hidden here too via
 * the same permission strings so a Department User never sees a button
 * they can't use. "Edit details" is Draft-only now — once submitted to
 * the Director, the Department User can no longer change it. Approve/
 * Reject stay exactly as before — the server is still the real gate
 * (`quotations:approve`/`quotations:reject`); a caller without it just
 * gets a 403 back, surfaced as an alert.
 */
export function QuotationDetailsScreen({ route, navigation }: Props) {
  const { quotationId } = route.params;
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const isAccounts = useAppSelector((state) => state.auth.user?.role === 'ACCOUNTS_DEPARTMENT');
  const canEditPermission = permissions.includes('quotations:upload');
  const canSelectPermission = permissions.includes('quotations:select');
  const canFinalizePermission = permissions.includes('quotations:finalize');
  const canCreatePurchaseOrder = permissions.includes('purchase-orders:generate');
  // Same stale-cache issue as the Director Dashboard/Requirement Review
  // screens — a quotation's own status (Draft -> Submitted -> Selected/Not
  // Selected -> Finalized) is exactly what this screen exists to show
  // accurately, so a remount must always refetch rather than trust
  // whatever was cached the last time this specific id was open.
  const { data: quotation, isFetching, isError, refetch } = useGetQuotationByIdQuery(quotationId, {
    refetchOnMountOrArgChange: true,
  });
  const { data: activity, isFetching: isLoadingActivity } = useGetQuotationActivityQuery(quotationId);
  const [approveQuotation, { isLoading: isApproving }] = useApproveQuotationMutation();
  const [rejectQuotation, { isLoading: isRejecting }] = useRejectQuotationMutation();
  const [selectQuotation, { isLoading: isSelecting }] = useSelectQuotationMutation();
  const [finalizeQuotation, { isLoading: isFinalizing }] = useFinalizeQuotationMutation();
  const [generatePortalLink, { isLoading: isGeneratingLink }] = useGenerateQuotationPortalLinkMutation();
  const [checkExistingVendor, { data: vendorCheckResult, isLoading: isCheckingVendor }] = useCheckExistingVendorMutation();
  // "Create Purchase Order" only ever appears here, on a FINALIZED
  // quotation's own details screen — never anywhere else in the app.
  const { data: poEligibility } = useGetPurchaseOrderEligibilityQuery(quotationId, {
    skip: quotation?.status !== 'FINALIZED' || !canCreatePurchaseOrder,
  });
  const [createPurchaseOrder, { isLoading: isCreatingPurchaseOrder }] = useCreatePurchaseOrderFromQuotationMutation();
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [generatedVendorLink, setGeneratedVendorLink] = useState<string | null>(null);
  const [checkError, setCheckError] = useState(false);

  useEffect(() => {
    if (quotation?.status !== 'FINALIZED' && quotation?.status !== 'APPROVED' && quotation?.status !== 'SELECTED') return;
    setCheckError(false);
    checkExistingVendor({
      gstin: quotation.gstNumber ?? undefined,
      pan: quotation.panNumber ?? undefined,
      mobileNumber: quotation.phone ?? undefined,
      email: quotation.email ?? quotation.vendor?.email ?? undefined,
    })
      .unwrap()
      .catch(() => {
        setCheckError(true);
      });
  }, [checkExistingVendor, quotation?.email, quotation?.gstNumber, quotation?.panNumber, quotation?.phone, quotation?.status, quotation?.vendor?.email]);

  const handleView = (file: QuotationAttachmentSummaryFile) => {
    navigation.navigate('PdfViewer', {
      attachmentId: file.attachmentId,
      fileId: file.fileId,
      originalName: file.originalName,
    });
  };

  const handleDownload = async (file: QuotationAttachmentSummaryFile) => {
    setDownloadingFileId(file.fileId);
    try {
      await downloadAttachmentToDocuments(file);
      Alert.alert('Downloaded', `"${file.originalName}" has been saved.`);
    } catch (error) {
      Alert.alert('Download failed', describeError(error));
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleApprove = async () => {
    try {
      await approveQuotation(quotationId).unwrap();
    } catch {
      Alert.alert('Could not approve', 'You may not have permission to approve this quotation.');
    }
  };

  const handleReject = async () => {
    if (!rejectRemarks.trim()) {
      Alert.alert('Reason required', 'Please explain why this quotation is being rejected.');
      return;
    }
    try {
      await rejectQuotation({ id: quotationId, data: { remarks: rejectRemarks.trim() } }).unwrap();
      setIsRejectModalOpen(false);
      setRejectRemarks('');
    } catch {
      Alert.alert('Could not reject', 'You may not have permission to reject this quotation.');
    }
  };

  const handleSelect = async () => {
    try {
      await selectQuotation(quotationId).unwrap();
    } catch {
      Alert.alert('Could not select', 'Something went wrong marking this quotation as selected.');
    }
  };

  const handleFinalize = async () => {
    try {
      await finalizeQuotation(quotationId).unwrap();
    } catch {
      Alert.alert('Could not finalize', 'Something went wrong finalizing this quotation.');
    }
  };

  const confirmFinalize = () => {
    const isLastApproval = remainingApprovers <= 1;
    Alert.alert(
      isLastApproval ? 'Finalize this quotation?' : 'Approve this quotation?',
      isLastApproval
        ? "This is the last required approval — once given, its details can no longer be edited, and you'll be able to generate a Vendor Portal link."
        : 'Your approval will be recorded, but this quotation stays Pending Approval until every other required director has also approved it.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: isLastApproval ? 'Finalize' : 'Approve', onPress: () => void handleFinalize() },
      ],
    );
  };

  const handleGeneratePortalLink = async (linkType: 'ONBOARDING' | 'UPDATE', vendorId?: string) => {
    try {
      const result = await generatePortalLink({ id: quotationId, data: { type: linkType, vendorId } }).unwrap();
      setGeneratedVendorLink(result.portalUrl);
    } catch (error) {
      Alert.alert(
        'Could not generate link',
        describeError(error),
      );
    }
  };

  const copyVendorLink = async () => {
    if (!generatedVendorLink) return;
    await Clipboard.setStringAsync(generatedVendorLink);
    Alert.alert('Link copied', 'The secure vendor link is ready to paste.');
  };

  const shareVendorLink = async () => {
    if (!generatedVendorLink) return;
    await Share.share({ message: `Secure vendor link:\n${generatedVendorLink}` });
  };

  const emailVendorLink = async () => {
    if (!generatedVendorLink) return;
    const address = quotation?.email ?? quotation?.vendor?.email ?? '';
    await Linking.openURL(`mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent('Secure vendor link')}&body=${encodeURIComponent(generatedVendorLink)}`);
  };

  const whatsappVendorLink = async () => {
    if (!generatedVendorLink) return;
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`Secure vendor link: ${generatedVendorLink}`)}`);
  };

  const handleCreatePurchaseOrder = async () => {
    try {
      const created = await createPurchaseOrder(quotationId).unwrap();
      navigation.navigate('PurchaseOrderDetails', { purchaseOrderId: created.id });
    } catch (error) {
      Alert.alert('Could not create purchase order', describeError(error));
    }
  };

  if (isFetching && !quotation) {
    return (
      <ScreenContainer title="Quotation" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !quotation) {
    return (
      <ScreenContainer title="Quotation" showBack scrollable={false}>
        <ErrorState title="Couldn't load this quotation" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const canDecide = APPROVABLE_STATUSES.has(quotation.status);
  const canSelect = canSelectPermission && (quotation.status === 'SUBMITTED' || quotation.status === 'NOT_SELECTED');
  const canEdit = canEditPermission && quotation.status === 'DRAFT';
  const canFinalize = canFinalizePermission && (quotation.status === 'SELECTED' || quotation.status === 'PENDING_DIRECTOR_APPROVAL');
  // More than one *other* required approver still pending means this tap is
  // only this director's own sign-off, not the one that finalizes it — the
  // button says so rather than implying a single tap always finalizes.
  const remainingApprovers = quotation.approvalProgress.filter(
    (entry) => entry.required && entry.status !== 'APPROVED',
  ).length;
  const finalizeButtonLabel = remainingApprovers > 1 ? 'Approve quotation' : 'Finalize quotation';

  // Vendor lookup is intentionally limited to Accounts after finalization.
  // It is performed in the effect above, never during render.
  const isFinalized = quotation?.status === 'FINALIZED' || quotation?.status === 'APPROVED' || quotation?.status === 'SELECTED';

  return (
    <ScreenContainer title="Quotation" showBack>
      <View className="px-lg pt-md">
        <Card>
          <View className="flex-row items-start justify-between">
            <View className="flex-1 pr-sm">
              <Text className="text-lg font-bold text-neutral-900">{quotation.companyName}</Text>
              <Text className="mt-[2px] text-xs text-neutral-500">{quotation.vendor?.email ?? quotation.email ?? '—'}</Text>
            </View>
            <Badge label={quotation.sourceMode === 'AI' ? 'AI extracted' : 'Manual entry'} variant={quotation.sourceMode === 'AI' ? 'info' : 'neutral'} />
          </View>

          <View className="mt-sm border-t border-neutral-100 pt-sm">
            <Text className="text-xs text-neutral-500">Requirement</Text>
            <Text className="text-sm font-medium text-neutral-800">
              {quotation.requirement.requirementNumber} · {quotation.requirement.title}
            </Text>
          </View>

          <View className="mt-sm flex-row items-center justify-between">
            <Badge label={QUOTATION_STATUS_LABEL[quotation.status]} variant={QUOTATION_STATUS_BADGE_VARIANT[quotation.status]} />
            <Text className="text-xl font-bold text-neutral-900">
              {formatCurrency(quotation.totalAmount, quotation.currency)}
            </Text>
          </View>

          <Text className="mt-sm text-xs text-neutral-400">Created {formatDate(quotation.createdAt)}</Text>
        </Card>

        {quotation.status === 'SELECTED' || quotation.status === 'PENDING_DIRECTOR_APPROVAL' || quotation.status === 'FINALIZED' ? (
          <Card className="mt-md">
            <Text className="mb-sm text-sm font-semibold text-neutral-900">Approval Progress</Text>
            {quotation.approvalProgress
              .filter((entry) => entry.required)
              .map((entry, index, required) => (
                <View
                  key={entry.role}
                  className={index < required.length - 1 ? 'mb-sm border-b border-neutral-100 pb-sm' : 'mb-sm'}
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-medium text-neutral-700">
                      {ROLE_LABEL[entry.role]}
                      {entry.approver ? ` · ${entry.approver.name}` : ''}
                    </Text>
                    <Badge
                      label={entry.status === 'APPROVED' ? 'Approved' : entry.status === 'REJECTED' ? 'Rejected' : 'Pending'}
                      variant={entry.status === 'APPROVED' ? 'success' : entry.status === 'REJECTED' ? 'danger' : 'warning'}
                    />
                  </View>
                  {entry.actionedAt ? (
                    <Text className="mt-[2px] text-[11px] text-neutral-400">
                      {entry.status === 'APPROVED' ? 'Approved' : 'Actioned'} {formatDate(entry.actionedAt, TIMESTAMP_FORMAT)}
                    </Text>
                  ) : null}
                </View>
              ))}
            <View className="mt-xs flex-row items-center justify-between border-t border-neutral-100 pt-sm">
              <Text className="text-xs font-semibold text-neutral-700">Overall Status</Text>
              <Badge
                label={quotation.status === 'FINALIZED' ? 'Finalized' : 'Pending Approval'}
                variant={quotation.status === 'FINALIZED' ? 'success' : 'warning'}
              />
            </View>
          </Card>
        ) : null}


        <Card className="mt-md">
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Company details</Text>
          <DetailRow label="Owner name" value={quotation.ownerName ?? '—'} />
          <DetailRow label="Contact person" value={quotation.contactPerson ?? '—'} />
          <DetailRow label="Phone" value={quotation.phone ?? '—'} />
          <DetailRow label="GST number" value={quotation.gstNumber ?? '—'} />
          <DetailRow label="PAN number" value={quotation.panNumber ?? '—'} />
          {quotation.address ? (
            <View className="mt-sm border-t border-neutral-100 pt-sm">
              <Text className="text-xs text-neutral-500">Address</Text>
              <Text className="mt-[2px] text-sm text-neutral-800">{quotation.address}</Text>
            </View>
          ) : null}
        </Card>

        <Card className="mt-md">
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Terms</Text>
          <DetailRow label="Reference number" value={quotation.quotationReferenceNumber ?? '—'} />
          <DetailRow label="Quotation date" value={quotation.quotationDate ? formatDate(quotation.quotationDate) : '—'} />
          <DetailRow label="Valid until" value={quotation.validUntil ? formatDate(quotation.validUntil) : '—'} />
          <DetailRow
            label="Delivery timeline"
            value={quotation.deliveryTimelineDays !== null ? `${quotation.deliveryTimelineDays} days` : '—'}
          />
          <DetailRow label="Payment terms" value={quotation.paymentTerms ?? '—'} />
          <DetailRow label="Warranty" value={quotation.warranty ?? '—'} />
          {quotation.quotationRemarks ? (
            <View className="mt-sm border-t border-neutral-100 pt-sm">
              <Text className="text-xs text-neutral-500">Remarks</Text>
              <Text className="mt-[2px] text-sm text-neutral-800">{quotation.quotationRemarks}</Text>
            </View>
          ) : null}
        </Card>

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">
          Uploaded documents ({quotation.attachments.length})
        </Text>
        {quotation.attachments.length === 0 ? (
          <Text className="mb-sm text-xs text-neutral-400">No documents uploaded.</Text>
        ) : (
          quotation.attachments.map((file) => (
            <Card key={file.fileId} shadow="sm" className="mb-sm flex-row items-center">
              <FileText size={20} color={colors.neutral[400]} />
              <View className="ml-sm flex-1 pr-sm">
                <Text className="text-sm text-neutral-800" numberOfLines={1}>
                  {file.originalName}
                </Text>
                <Text className="text-xs text-neutral-400">{formatBytes(file.fileSizeBytes)}</Text>
              </View>
              <Pressable
                onPress={() => handleView(file)}
                accessibilityRole="button"
                accessibilityLabel="View"
                hitSlop={8}
                className="mr-md"
              >
                <Eye size={18} color={colors.primary[600]} />
              </Pressable>
              {downloadingFileId === file.fileId ? (
                <Loader />
              ) : (
                <Pressable onPress={() => void handleDownload(file)} accessibilityRole="button" accessibilityLabel="Download" hitSlop={8}>
                  <Download size={18} color={colors.primary[600]} />
                </Pressable>
              )}
            </Card>
          ))
        )}

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">Items ({quotation.items.length})</Text>
        {quotation.items.map((item) => (
          <Card key={item.id} className="mb-sm">
            <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
            {item.specification ? <Text className="mt-[2px] text-xs text-neutral-500">{item.specification}</Text> : null}
            <View className="mt-sm flex-row items-center justify-between">
              <Text className="text-xs text-neutral-500">
                {item.quantity} {item.unit} × {formatCurrency(item.unitPrice, quotation.currency)}
              </Text>
              <Text className="text-sm font-bold text-neutral-900">
                {formatCurrency(item.totalPrice, quotation.currency)}
              </Text>
            </View>
            {item.discountPercent > 0 || item.taxRate > 0 ? (
              <Text className="mt-[2px] text-xs text-neutral-400">
                {item.discountPercent}% discount · {item.taxRate}% GST
              </Text>
            ) : null}
          </Card>
        ))}

        {quotation.requirement.id ? (
          <Button
            label="View comparison sheet"
            variant="outline"
            onPress={() => navigation.navigate('QuotationComparison', { requirementId: quotation.requirement.id })}
            fullWidth
          />
        ) : null}

        {canEdit ? (
          <View className="mt-md">
            <Button
              label="Edit details"
              variant="outline"
              onPress={() => navigation.navigate('EditQuotation', { quotationId })}
              fullWidth
            />
          </View>
        ) : null}

        {canSelect ? (
          <View className="mt-md">
            <Button label="Mark as Selected" onPress={() => void handleSelect()} loading={isSelecting} fullWidth />
          </View>
        ) : null}

        {canFinalize ? (
          <View className="mt-md">
            <Button label={finalizeButtonLabel} onPress={confirmFinalize} loading={isFinalizing} fullWidth />
          </View>
        ) : null}

        {isFinalized ? (
          <Card className="mt-md border border-neutral-200">
            <Text className="mb-sm text-sm font-semibold text-neutral-900">Vendor Verification</Text>
            {(() => {
              const activeCheck = vendorCheckResult ?? {
                exists: false,
                vendor: null,
                isActive: false,
                isComplete: false,
                missingFields: [],
                gstStatus: 'MISSING',
                panStatus: 'MISSING',
                bankStatus: 'MISSING',
                upiStatus: 'MISSING',
                documentsStatus: 'MISSING',
              };

              if (isCheckingVendor) {
                return (
                  <View className="py-md items-center">
                    <Loader />
                    <Text className="mt-xs text-xs text-neutral-500">Performing automated Vendor Check…</Text>
                  </View>
                );
              }

              if (!activeCheck || !activeCheck.exists) {
                return (
                  <View>
                    <View className="mb-sm flex-row items-center justify-between">
                      <Text className="text-xs font-medium text-neutral-600">Verification Result</Text>
                      <Badge label="New Vendor" variant="warning" />
                    </View>
                    <Text className="mb-md text-xs text-neutral-600">
                      No existing vendor record found matching GST, PAN, mobile, or email.
                    </Text>
                    <Button
                      label="Generate Vendor Registration Link"
                      variant="primary"
                      onPress={() => void handleGeneratePortalLink('ONBOARDING')}
                      loading={isGeneratingLink}
                      fullWidth
                    />
                  </View>
                );
              }

              if (activeCheck.isActive && activeCheck.isComplete) {
                return (
                  <View>
                    <View className="mb-sm flex-row items-center justify-between">
                      <Text className="text-xs font-medium text-neutral-600">Verification Result</Text>
                      <Badge label="Existing Vendor Found" variant="success" />
                    </View>
                    <Text className="mb-sm text-sm font-semibold text-success-700">Existing Vendor Found</Text>
                    <DetailRow label="Vendor Code" value={activeCheck.vendor?.vendorCode ?? '—'} />
                    <DetailRow label="Company Name" value={activeCheck.vendor?.companyName ?? '—'} />
                    <DetailRow label="GST Status" value={activeCheck.gstStatus === 'PRESENT' ? 'Verified' : 'Missing'} />
                    <DetailRow label="PAN Status" value={activeCheck.panStatus === 'PRESENT' ? 'Verified' : 'Missing'} />
                    <DetailRow label="Bank Details" value={activeCheck.bankStatus === 'PRESENT' ? 'Complete' : 'Missing'} />
                    <DetailRow label="UPI ID" value={activeCheck.upiStatus === 'PRESENT' ? 'Present' : 'Missing'} />
                    <DetailRow label="Documents" value={activeCheck.documentsStatus === 'VERIFIED' ? 'Verified' : 'Pending'} />
                    <View className="mt-sm">
                      <Button
                        label="Vendor Registration (Disabled - Active Vendor Exists)"
                        variant="outline"
                        disabled
                        fullWidth
                      />
                    </View>
                  </View>
                );
              }

              return (
                <View>
                  <View className="mb-sm flex-row items-center justify-between">
                    <Text className="text-xs font-medium text-neutral-600">Verification Result</Text>
                    <Badge label="Vendor Profile Incomplete" variant="warning" />
                  </View>
                  <Text className="mb-sm text-sm font-semibold text-warning-700">Vendor Profile Incomplete</Text>
                  <DetailRow label="Vendor Code" value={activeCheck.vendor?.vendorCode ?? '—'} />
                  <DetailRow label="Status" value={activeCheck.vendor?.status ?? 'INCOMPLETE'} />
                  <DetailRow label="GST" value={activeCheck.gstStatus} />
                  <DetailRow label="PAN" value={activeCheck.panStatus} />
                  <DetailRow label="Bank" value={activeCheck.bankStatus} />
                  <DetailRow label="UPI" value={activeCheck.upiStatus} />
                  <DetailRow label="Documents" value={activeCheck.documentsStatus} />
                  {activeCheck.missingFields.length > 0 && (
                    <Text className="my-xs text-xs font-medium text-danger-600">
                      Missing: {activeCheck.missingFields.join(', ')}
                    </Text>
                  )}
                  <View className="mt-sm">
                    <Button
                      label="Generate Vendor Update Link"
                      variant="secondary"
                      onPress={() => void handleGeneratePortalLink('UPDATE', activeCheck.vendor?.id)}
                      loading={isGeneratingLink}
                      fullWidth
                    />
                  </View>
                </View>
              );
            })()}
          </Card>
        ) : null}

        {quotation.status === 'FINALIZED' && canCreatePurchaseOrder ? (
          <View className="mt-md">
            {poEligibility?.eligible ? (
              <Button
                label="Create Purchase Order"
                onPress={() => void handleCreatePurchaseOrder()}
                loading={isCreatingPurchaseOrder}
                fullWidth
              />
            ) : poEligibility?.existingPurchaseOrderId ? (
              <Button
                label="View Purchase Order"
                variant="outline"
                onPress={() =>
                  navigation.navigate('PurchaseOrderDetails', { purchaseOrderId: poEligibility.existingPurchaseOrderId! })
                }
                fullWidth
              />
            ) : poEligibility ? (
              <Button label="Create Purchase Order" variant="outline" disabled fullWidth />
            ) : null}
            {poEligibility && !poEligibility.eligible && !poEligibility.existingPurchaseOrderId ? (
              <Text className="mt-xs text-xs text-neutral-500">{poEligibility.reason}</Text>
            ) : null}
          </View>
        ) : null}

        {canDecide ? (
          <View className="mt-md flex-row gap-x-sm">
            <View className="flex-1">
              <Button
                label="Reject"
                variant="danger"
                onPress={() => setIsRejectModalOpen(true)}
                fullWidth
              />
            </View>
            <View className="flex-1">
              <Button label="Approve" onPress={handleApprove} loading={isApproving} fullWidth />
            </View>
          </View>
        ) : null}

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">Activity Timeline</Text>
        {isLoadingActivity && !activity ? (
          <Loader />
        ) : (activity?.length ?? 0) === 0 ? (
          <Text className="mb-2xl text-xs text-neutral-400">No activity yet.</Text>
        ) : (
          <View className="mb-2xl">
            {activity?.map((entry, index) => (
              <View key={`act-${entry.id}-${index}`} className="mb-sm flex-row items-start">
                <View className="mr-sm mt-[6px] h-[6px] w-[6px] rounded-full bg-primary-500" />
                <View className="flex-1">
                  <Text className="text-sm text-neutral-800">{entry.description}</Text>
                  <Text className="mt-[2px] text-xs text-neutral-400">{formatDate(entry.createdAt, TIMESTAMP_FORMAT)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <Modal visible={isRejectModalOpen} onClose={() => setIsRejectModalOpen(false)} title="Reject quotation">
        <Input
          label="Reason"
          value={rejectRemarks}
          onChangeText={setRejectRemarks}
          placeholder="Why is this quotation being rejected?"
          multiline
        />
        <View className="mt-md">
          <Button label="Confirm rejection" variant="danger" onPress={handleReject} loading={isRejecting} fullWidth />
        </View>
      </Modal>

      <Modal visible={Boolean(generatedVendorLink)} onClose={() => setGeneratedVendorLink(null)} title="Vendor link generated">
        <Text className="mb-sm text-xs text-neutral-600">Send this secure, 7-day time-limited link to the vendor.</Text>
        <View className="bg-neutral-50 p-sm rounded-md mb-md border border-neutral-100">
          <DetailRow label="Created Date" value={formatDate(new Date())} />
          <DetailRow label="Expiry Date" value={formatDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))} />
          <DetailRow label="Current Status" value="Unused" />
        </View>
        <View className="gap-y-sm">
          <Button label="Copy Link" variant="outline" onPress={() => void copyVendorLink()} fullWidth />
          <Button label="Share via WhatsApp" variant="outline" onPress={() => void whatsappVendorLink()} fullWidth />
          <Button label="Share via Email" variant="outline" onPress={() => void emailVendorLink()} fullWidth />
          <Button label="Open Link" variant="primary" onPress={() => { if (generatedVendorLink) Linking.openURL(generatedVendorLink); }} fullWidth />
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-center justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="text-xs font-medium text-neutral-800">{value}</Text>
    </View>
  );
}
