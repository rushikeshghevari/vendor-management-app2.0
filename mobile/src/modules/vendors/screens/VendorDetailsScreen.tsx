import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, FileText, Upload } from 'lucide-react-native';
import { Badge, Button, Card, DatePicker, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useGetRequirementsQuery } from '@modules/requirements';
import { VENDOR_STATUS_BADGE_VARIANT, VENDOR_STATUS_LABEL, VENDOR_TYPE_LABEL } from '../components';
import {
  useApproveOnboardingMutation,
  useGetVendorByIdQuery,
  useInviteVendorMutation,
  useListVendorDocumentsQuery,
  useRejectOnboardingMutation,
  useRequestVendorChangesMutation,
  useUpdateVendorStatusMutation,
  useUploadVendorDocumentMutation,
  useVerifyVendorDocumentMutation,
} from '../services/vendors.api';
import type { VendorDocumentType } from '../types/vendors.types';

type Props = NativeStackScreenProps<MainStackParamList, 'VendorDetails'>;

const DOCUMENT_TYPES: VendorDocumentType[] = [
  'GST_CERTIFICATE',
  'PAN_CARD',
  'CANCELLED_CHEQUE',
  'COMPANY_REGISTRATION_CERTIFICATE',
  'MSME_CERTIFICATE',
  'ISO_CERTIFICATE',
  'AUTHORIZATION_LETTER',
  'OTHER',
];

const DOCUMENT_TYPE_LABEL: Record<VendorDocumentType, string> = {
  GST_CERTIFICATE: 'GST Certificate',
  PAN_CARD: 'PAN Card',
  CANCELLED_CHEQUE: 'Cancelled Cheque',
  COMPANY_REGISTRATION_CERTIFICATE: 'Company Registration',
  MSME_CERTIFICATE: 'MSME Certificate',
  ISO_CERTIFICATE: 'ISO Certificate',
  AUTHORIZATION_LETTER: 'Authorization Letter',
  OTHER: 'Other',
};

/**
 * Full vendor profile: contact/address/bank details, documents (list +
 * upload + verify), status change (activate/deactivate/blacklist), and
 * inviting the vendor to the public quotation-upload portal for a
 * requirement. The server remains the real gate on every action here
 * (`vendors:approve`/`vendors:blacklist` permissions) — this only shows
 * the buttons when they'd plausibly work.
 */
export function VendorDetailsScreen({ route }: Props) {
  const { vendorId } = route.params;
  const { data: vendor, isFetching, isError, refetch } = useGetVendorByIdQuery(vendorId);
  const { data: documents } = useListVendorDocumentsQuery(vendorId);
  const [updateStatus, { isLoading: isUpdatingStatus }] = useUpdateVendorStatusMutation();
  const [uploadDocument, { isLoading: isUploading }] = useUploadVendorDocumentMutation();
  const [verifyDocument] = useVerifyVendorDocumentMutation();
  const [inviteVendor, { isLoading: isInviting }] = useInviteVendorMutation();

  const [approveOnboarding, { isLoading: isApproving }] = useApproveOnboardingMutation();
  const [rejectOnboarding, { isLoading: isRejecting }] = useRejectOnboardingMutation();
  const [requestVendorChanges, { isLoading: isRequestingChanges }] = useRequestVendorChangesMutation();

  const [isBlacklistModalOpen, setIsBlacklistModalOpen] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [isRejectOnboardingModalOpen, setIsRejectOnboardingModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isRequestChangesModalOpen, setIsRequestChangesModalOpen] = useState(false);
  const [changesRemarks, setChangesRemarks] = useState('');

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadType, setUploadType] = useState<VendorDocumentType>('GST_CERTIFICATE');
  const [uploadExpiryDate, setUploadExpiryDate] = useState<string | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteRequirementId, setInviteRequirementId] = useState('');
  const [inviteContactEmail, setInviteContactEmail] = useState('');

  const { data: requirementOptions } = useGetRequirementsQuery({ limit: 50, status: 'APPROVED' });

  const handleApproveOnboarding = async () => {
    try {
      await approveOnboarding({ id: vendorId }).unwrap();
      Alert.alert('Vendor Approved', 'Vendor profile has been approved and activated.');
    } catch {
      Alert.alert('Approval Failed', 'Could not approve vendor application.');
    }
  };

  const handleRejectOnboarding = async () => {
    if (!rejectionReason.trim()) {
      Alert.alert('Reason Required', 'Please provide a reason for rejecting this vendor.');
      return;
    }
    try {
      await rejectOnboarding({ id: vendorId, reason: rejectionReason.trim() }).unwrap();
      setIsRejectOnboardingModalOpen(false);
      setRejectionReason('');
      Alert.alert('Vendor Rejected', 'Vendor onboarding application has been rejected.');
    } catch {
      Alert.alert('Rejection Failed', 'Could not reject vendor application.');
    }
  };

  const handleRequestChanges = async () => {
    if (!changesRemarks.trim()) {
      Alert.alert('Remarks Required', 'Please detail the requested changes.');
      return;
    }
    try {
      const res = await requestVendorChanges({ id: vendorId, remarks: changesRemarks.trim() }).unwrap();
      setIsRequestChangesModalOpen(false);
      setChangesRemarks('');
      Alert.alert('Update Link Generated', `New vendor update link: ${res.portalUrl}`);
    } catch {
      Alert.alert('Action Failed', 'Could not generate update link.');
    }
  };

  if (isFetching && !vendor) {
    return (
      <ScreenContainer title="Vendor" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !vendor) {
    return (
      <ScreenContainer title="Vendor" showBack scrollable={false}>
        <ErrorState title="Couldn't load this vendor" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const handleActivate = async () => {
    try {
      await updateStatus({ id: vendorId, data: { status: 'ACTIVE' } }).unwrap();
    } catch {
      Alert.alert('Could not update status', 'You may not have permission to do this.');
    }
  };

  const handleDeactivate = async () => {
    try {
      await updateStatus({ id: vendorId, data: { status: 'INACTIVE' } }).unwrap();
    } catch {
      Alert.alert('Could not update status', 'You may not have permission to do this.');
    }
  };

  const handleBlacklist = async () => {
    if (!blacklistReason.trim()) {
      Alert.alert('Reason required', 'Please explain why this vendor is being blacklisted.');
      return;
    }
    try {
      await updateStatus({ id: vendorId, data: { status: 'BLACKLISTED', blacklistReason: blacklistReason.trim() } }).unwrap();
      setIsBlacklistModalOpen(false);
      setBlacklistReason('');
    } catch {
      Alert.alert('Could not blacklist', 'You may not have permission to do this.');
    }
  };

  const handlePickAndUpload = async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    try {
      await uploadDocument({
        vendorId,
        documentType: uploadType,
        expiryDate: uploadExpiryDate,
        file: { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/octet-stream' },
      }).unwrap();
      setIsUploadModalOpen(false);
      setUploadExpiryDate(null);
    } catch {
      Alert.alert('Upload failed', 'Something went wrong uploading this document. Please try again.');
    }
  };

  const handleVerify = async (documentId: string) => {
    try {
      await verifyDocument({ vendorId, documentId }).unwrap();
    } catch {
      Alert.alert('Could not verify', 'You may not have permission to do this.');
    }
  };

  const handleInvite = async () => {
    if (!inviteRequirementId || !inviteContactEmail.trim()) {
      Alert.alert('Missing details', 'Please select a requirement and enter a contact email.');
      return;
    }
    try {
      const result = await inviteVendor({
        id: vendorId,
        data: { requirementId: inviteRequirementId, contactEmail: inviteContactEmail.trim() },
      }).unwrap();
      setIsInviteModalOpen(false);
      setInviteContactEmail('');
      setInviteRequirementId('');
      Alert.alert('Invite sent', `Portal link generated (expires ${formatDate(result.tokenExpiresAt)}). It has been emailed if a mailer is configured.`);
    } catch {
      Alert.alert('Could not send invite', 'Please check the requirement and contact email and try again.');
    }
  };

  const hasBankDetails = Boolean(vendor.bankName || vendor.accountHolderName || vendor.ifscCode);

  return (
    <ScreenContainer title="Vendor" showBack>
      <ScrollView className="px-lg pt-md" showsVerticalScrollIndicator={false}>
        <Card>
          <View className="flex-row items-start justify-between">
            <Text className="flex-1 pr-sm text-lg font-bold text-neutral-900">{vendor.companyName}</Text>
            <Badge label={VENDOR_STATUS_LABEL[vendor.status]} variant={VENDOR_STATUS_BADGE_VARIANT[vendor.status]} />
          </View>
          <Text className="mt-[2px] text-xs text-neutral-500">
            {vendor.vendorCode} · {VENDOR_TYPE_LABEL[vendor.vendorType]}
          </Text>
          {vendor.category.length > 0 ? (
            <Text className="mt-xs text-xs text-neutral-500">{vendor.category.join(', ')}</Text>
          ) : null}
        </Card>

        <Card className="mt-md">
          <DetailRow label="Contact person" value={vendor.contactPerson} />
          <DetailRow label="Mobile" value={vendor.mobileNumber} />
          <DetailRow label="Email" value={vendor.email} />
          <DetailRow label="Address" value={`${vendor.address}, ${vendor.city}, ${vendor.state} ${vendor.pincode}`} />
          {vendor.gstin ? <DetailRow label="GSTIN" value={vendor.gstin} /> : null}
          {vendor.pan ? <DetailRow label="PAN" value={vendor.pan} /> : null}
        </Card>

        {hasBankDetails ? (
          <Card className="mt-md">
            <Text className="mb-sm text-sm font-semibold text-neutral-900">Bank details</Text>
            {vendor.bankName ? <DetailRow label="Bank" value={vendor.bankName} /> : null}
            {vendor.accountHolderName ? <DetailRow label="Account holder" value={vendor.accountHolderName} /> : null}
            {vendor.ifscCode ? <DetailRow label="IFSC" value={vendor.ifscCode} /> : null}
          </Card>
        ) : null}

        {vendor.status === 'BLACKLISTED' && vendor.blacklistReason ? (
          <Card className="mt-md">
            <Text className="text-sm font-semibold text-danger-700">Blacklisted</Text>
            <Text className="mt-xs text-xs text-neutral-600">{vendor.blacklistReason}</Text>
          </Card>
        ) : null}

        <View className="mb-sm mt-lg flex-row items-center justify-between">
          <Text className="text-base font-semibold text-neutral-900">Documents ({documents?.length ?? 0})</Text>
          <Pressable onPress={() => setIsUploadModalOpen(true)} accessibilityRole="button" className="flex-row items-center">
            <Upload size={16} color={colors.primary[600]} />
            <Text className="ml-[2px] text-sm font-medium text-primary-600">Upload</Text>
          </Pressable>
        </View>

        {(documents ?? []).map((doc) => (
          <Card key={doc.id} shadow="sm" className="mb-sm flex-row items-center">
            <FileText size={20} color={colors.neutral[400]} />
            <View className="ml-sm flex-1 pr-sm">
              <Text className="text-sm text-neutral-800" numberOfLines={1}>
                {DOCUMENT_TYPE_LABEL[doc.documentType]}
              </Text>
              <Text className="text-xs text-neutral-400" numberOfLines={1}>
                {doc.fileName}
              </Text>
              {doc.expiryDate ? (
                <Text className="text-xs text-neutral-400" numberOfLines={1}>
                  Expires {formatDate(doc.expiryDate)}
                </Text>
              ) : null}
            </View>
            {doc.verifiedAt ? (
              <Badge label="Verified" variant="success" />
            ) : (
              <Pressable onPress={() => void handleVerify(doc.id)} accessibilityRole="button" hitSlop={8}>
                <CheckCircle2 size={20} color={colors.primary[600]} />
              </Pressable>
            )}
          </Card>
        ))}
        {(documents ?? []).length === 0 ? <Text className="text-xs text-neutral-400">No documents uploaded yet.</Text> : null}

        <View className="mb-2xl mt-lg">
          {vendor.status === 'ONBOARDING_SUBMITTED' || vendor.status === 'UNDER_REVIEW' ? (
            <Card className="mb-md border border-primary-200 bg-primary-50">
              <Text className="mb-xs text-sm font-semibold text-primary-900">Accounts Onboarding Verification</Text>
              <Text className="mb-md text-xs text-neutral-600">Review vendor details and documents before activating.</Text>
              <View className="flex-row gap-x-xs">
                <View className="flex-1">
                  <Button label="Approve" variant="primary" onPress={() => void handleApproveOnboarding()} loading={isApproving} fullWidth />
                </View>
                <View className="flex-1">
                  <Button label="Request Changes" variant="secondary" onPress={() => setIsRequestChangesModalOpen(true)} loading={isRequestingChanges} fullWidth />
                </View>
                <View className="flex-1">
                  <Button label="Reject" variant="danger" onPress={() => setIsRejectOnboardingModalOpen(true)} loading={isRejecting} fullWidth />
                </View>
              </View>
            </Card>
          ) : null}

          {vendor.status === 'PENDING_VERIFICATION' || vendor.status === 'INACTIVE' ? (
            <Button label="Activate Vendor" onPress={() => void handleActivate()} loading={isUpdatingStatus} fullWidth />
          ) : null}
          {vendor.status === 'ACTIVE' ? (
            <View className="flex-row gap-x-sm">
              <View className="flex-1">
                <Button label="Deactivate" variant="secondary" onPress={() => void handleDeactivate()} loading={isUpdatingStatus} fullWidth />
              </View>
              <View className="flex-1">
                <Button label="Blacklist" variant="danger" onPress={() => setIsBlacklistModalOpen(true)} fullWidth />
              </View>
            </View>
          ) : null}

          {vendor.status !== 'BLACKLISTED' ? (
            <View className="mt-sm">
              <Button
                label="Invite to Quotation Portal"
                variant="secondary"
                onPress={() => setIsInviteModalOpen(true)}
                fullWidth
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <Modal visible={isRejectOnboardingModalOpen} onClose={() => setIsRejectOnboardingModalOpen(false)} title="Reject Vendor Onboarding">
        <Input label="Rejection Reason" value={rejectionReason} onChangeText={setRejectionReason} multiline placeholder="Provide reason for rejecting..." />
        <View className="mt-md">
          <Button label="Confirm Rejection" variant="danger" onPress={() => void handleRejectOnboarding()} loading={isRejecting} fullWidth />
        </View>
      </Modal>

      <Modal visible={isRequestChangesModalOpen} onClose={() => setIsRequestChangesModalOpen(false)} title="Request Changes from Vendor">
        <Input label="Remarks for Vendor" value={changesRemarks} onChangeText={setChangesRemarks} multiline placeholder="List required corrections or missing documents..." />
        <View className="mt-md">
          <Button label="Generate Update Link" variant="primary" onPress={() => void handleRequestChanges()} loading={isRequestingChanges} fullWidth />
        </View>
      </Modal>

      <Modal visible={isBlacklistModalOpen} onClose={() => setIsBlacklistModalOpen(false)} title="Blacklist this vendor">
        <Input label="Reason" value={blacklistReason} onChangeText={setBlacklistReason} multiline />
        <View className="mt-md">
          <Button label="Confirm" variant="danger" onPress={() => void handleBlacklist()} loading={isUpdatingStatus} fullWidth />
        </View>
      </Modal>

      <Modal
        visible={isUploadModalOpen}
        onClose={() => {
          setIsUploadModalOpen(false);
          setUploadExpiryDate(null);
        }}
        title="Upload document"
      >
        <Text className="mb-xs text-xs font-medium text-neutral-500">Document type</Text>
        <View className="flex-row flex-wrap gap-xs">
          {DOCUMENT_TYPES.map((type) => {
            const isActive = type === uploadType;
            return (
              <Pressable
                key={type}
                onPress={() => setUploadType(type)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                className={['rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
              >
                <Text className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}>
                  {DOCUMENT_TYPE_LABEL[type]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="mt-md">
          <DatePicker
            label="Expiry date (optional)"
            value={uploadExpiryDate}
            onChange={setUploadExpiryDate}
            minimumDate={new Date()}
            clearable
            helperText="Leave blank if this document doesn't expire"
          />
        </View>

        <View className="mt-md">
          <Button label="Choose file & upload" onPress={() => void handlePickAndUpload()} loading={isUploading} fullWidth />
        </View>
      </Modal>

      <Modal visible={isInviteModalOpen} onClose={() => setIsInviteModalOpen(false)} title="Invite to quotation portal">
        <Text className="mb-xs text-xs font-medium text-neutral-500">Requirement</Text>
        <ScrollView style={{ maxHeight: 180 }} showsVerticalScrollIndicator={false}>
          {(requirementOptions?.items ?? []).map((requirement) => {
            const isSelected = requirement.id === inviteRequirementId;
            return (
              <Pressable
                key={requirement.id}
                onPress={() => setInviteRequirementId(requirement.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                className="flex-row items-center justify-between py-sm"
              >
                <Text className={['text-sm', isSelected ? 'font-semibold text-primary-700' : 'text-neutral-700'].join(' ')} numberOfLines={1}>
                  {requirement.title}
                </Text>
                {isSelected ? <CheckCircle2 size={16} color={colors.primary[600]} /> : null}
              </Pressable>
            );
          })}
          {(requirementOptions?.items ?? []).length === 0 ? (
            <Text className="py-sm text-xs text-neutral-400">No approved requirements available.</Text>
          ) : null}
        </ScrollView>
        <View className="mt-sm">
          <Input label="Contact email" value={inviteContactEmail} onChangeText={setInviteContactEmail} keyboardType="email-address" autoCapitalize="none" />
        </View>
        <View className="mt-md">
          <Button label="Send Invite" onPress={() => void handleInvite()} loading={isInviting} fullWidth />
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-start justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="max-w-[70%] text-right text-xs font-medium text-neutral-800">{value}</Text>
    </View>
  );
}
