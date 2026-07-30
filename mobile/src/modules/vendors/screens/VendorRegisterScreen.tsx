import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Badge, Button, Card, Input, Loader, ScreenContainer } from '@components/index';
import { describeError } from '@utils/index';
import {
  useSubmitVendorPortalOnboardingMutation,
  useValidateVendorPortalTokenQuery,
} from '../services/vendors.api';

type Props = {
  route: {
    params: {
      token: string;
    };
  };
};

interface PickedDocument {
  name: string;
  uri: string;
  mimeType?: string;
  size?: number;
}

export function VendorRegisterScreen({ route }: Props) {
  const rawToken = route.params?.token ?? '';
  let token = (rawToken || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  try {
    token = decodeURIComponent(token);
  } catch {
    // Keep the raw route value; the API will return its explicit invalid-link state.
  }

  const { data: tokenInfo, isLoading, isError, refetch } = useValidateVendorPortalTokenQuery(token, {
    skip: !token,
  });

  const [submitOnboarding, { isLoading: isSubmitting }] = useSubmitVendorPortalOnboardingMutation();

  // Form State
  const [companyName, setCompanyName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  // "Vendor Constitution / Type" — the vendor's legal structure, distinct
  // from the backend's `Vendor.vendorType` (Manufacturer/Distributor/etc.
  // supply-role classification) — see `VendorConstitution` on the backend.
  const [constitutionType, setConstitutionType] = useState('COMPANY');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [msmeNumber, setMsmeNumber] = useState('');
  const [cin, setCin] = useState('');
  const [address, setAddress] = useState('');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');

  const [contactPerson, setContactPerson] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [alternateEmail, setAlternateEmail] = useState('');
  const [website, setWebsite] = useState('');

  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankBranchName, setBankBranchName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');

  const [digitalSignature, setDigitalSignature] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  // Documents
  const [gstCert, setGstCert] = useState<PickedDocument | null>(null);
  const [panCard, setPanCard] = useState<PickedDocument | null>(null);
  const [cancelledCheque, setCancelledCheque] = useState<PickedDocument | null>(null);
  const [msmeCert, setMsmeCert] = useState<PickedDocument | null>(null);

  // Post-submit local state override if submitted in this session
  const [submittedResult, setSubmittedResult] = useState<{
    submittedAt: string;
    registrationId: string;
  } | null>(null);

  // Auto-fill from existing details if update token
  useEffect(() => {
    if (tokenInfo?.vendorDetails) {
      const v = tokenInfo.vendorDetails;
      if (v.companyName) setCompanyName(v.companyName);
      if (v.legalName) setLegalName(v.legalName);
      if (v.ownerName) setOwnerName(v.ownerName);
      if (v.constitutionType) setConstitutionType(v.constitutionType);
      if (v.gstin) setGstin(v.gstin);
      if (v.pan) setPan(v.pan);
      if (v.msmeNumber) setMsmeNumber(v.msmeNumber);
      if (v.cin) setCin(v.cin);
      if (v.address) setAddress(v.address);
      if (v.state) setState(v.state);
      if (v.city) setCity(v.city);
      if (v.pincode) setPincode(v.pincode);
      if (v.contactPerson) setContactPerson(v.contactPerson);
      if (v.mobileNumber) setMobileNumber(v.mobileNumber);
      if (v.alternateMobile) setAlternateMobile(v.alternateMobile);
      if (v.email) setEmail(v.email);
      if (v.alternateEmail) setAlternateEmail(v.alternateEmail);
      if (v.website) setWebsite(v.website);
      if (v.accountHolderName) setAccountHolderName(v.accountHolderName);
      if (v.bankName) setBankName(v.bankName);
      if (v.bankBranchName) setBankBranchName(v.bankBranchName);
      if (v.accountNumber) {
        setAccountNumber(v.accountNumber);
        setConfirmAccountNumber(v.accountNumber);
      }
      if (v.ifscCode) setIfscCode(v.ifscCode);
      if (v.upiId) setUpiId(v.upiId);
    }
  }, [tokenInfo]);

  const pickDocument = async (setter: (file: PickedDocument | null) => void) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setter({
          name: asset.name,
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'application/pdf',
          size: asset.size,
        });
      }
    } catch (error) {
      Alert.alert('File Picker Error', describeError(error));
    }
  };

  const handleSubmit = async () => {
    if (!companyName.trim()) {
      Alert.alert('Validation Error', 'Company Name is required.');
      return;
    }
    if (!ownerName.trim()) {
      Alert.alert('Validation Error', 'Owner / Director Name is required.');
      return;
    }
    if (!pan.trim() || pan.trim().length !== 10) {
      Alert.alert('Validation Error', 'A valid 10-character PAN number is required.');
      return;
    }
    if (!address.trim() || !city.trim() || !state.trim() || !pincode.trim()) {
      Alert.alert('Validation Error', 'Complete address details (Address, City, State, Pincode) are required.');
      return;
    }
    if (!contactPerson.trim() || !mobileNumber.trim() || !email.trim()) {
      Alert.alert('Validation Error', 'Contact Person, Mobile Number, and Email are required.');
      return;
    }
    if (!bankName.trim() || !accountNumber.trim() || !ifscCode.trim()) {
      Alert.alert('Validation Error', 'Bank details (Bank Name, Account Number, IFSC Code) are required.');
      return;
    }
    if (accountNumber.trim() !== confirmAccountNumber.trim()) {
      Alert.alert('Validation Error', 'Account Number and Confirm Account Number do not match.');
      return;
    }
    if (!digitalSignature.trim()) {
      Alert.alert('Validation Error', 'Digital Signature / Authorized Signatory Name is required.');
      return;
    }
    if (!declarationAccepted) {
      Alert.alert('Validation Error', 'You must accept the terms & declaration before submitting.');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('companyName', companyName.trim());
      formData.append('legalName', legalName.trim() || companyName.trim());
      formData.append('ownerName', ownerName.trim());
      formData.append('constitutionType', constitutionType);
      formData.append('gstin', gstin.trim().toUpperCase());
      formData.append('pan', pan.trim().toUpperCase());
      formData.append('msmeNumber', msmeNumber.trim());
      formData.append('cin', cin.trim().toUpperCase());
      formData.append('address', address.trim());
      formData.append('state', state.trim());
      formData.append('city', city.trim());
      formData.append('pincode', pincode.trim());

      formData.append('contactPerson', contactPerson.trim());
      formData.append('mobileNumber', mobileNumber.trim());
      formData.append('alternateMobile', alternateMobile.trim());
      formData.append('email', email.trim().toLowerCase());
      formData.append('alternateEmail', alternateEmail.trim().toLowerCase());
      formData.append('website', website.trim());

      formData.append('accountHolderName', accountHolderName.trim() || companyName.trim());
      formData.append('bankName', bankName.trim());
      formData.append('bankBranchName', bankBranchName.trim());
      formData.append('accountNumber', accountNumber.trim());
      formData.append('confirmAccountNumber', confirmAccountNumber.trim());
      formData.append('ifscCode', ifscCode.trim().toUpperCase());
      formData.append('upiId', upiId.trim());

      formData.append('declarationAccepted', 'true');
      formData.append('digitalSignature', digitalSignature.trim());

      if (gstCert) {
        formData.append('gstCertificate', {
          uri: gstCert.uri,
          name: gstCert.name,
          type: gstCert.mimeType || 'application/pdf',
        } as any);
      }
      if (panCard) {
        formData.append('panCard', {
          uri: panCard.uri,
          name: panCard.name,
          type: panCard.mimeType || 'application/pdf',
        } as any);
      }
      if (cancelledCheque) {
        formData.append('cancelledCheque', {
          uri: cancelledCheque.uri,
          name: cancelledCheque.name,
          type: cancelledCheque.mimeType || 'application/pdf',
        } as any);
      }
      if (msmeCert) {
        formData.append('msmeCertificate', {
          uri: msmeCert.uri,
          name: msmeCert.name,
          type: msmeCert.mimeType || 'application/pdf',
        } as any);
      }

      const response = await submitOnboarding({ token, formData }).unwrap();
      setSubmittedResult({
        submittedAt: new Date().toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        registrationId: response.vendorCode || 'ONBOARDING_SUBMITTED',
      });
      refetch();
    } catch (error) {
      Alert.alert('Submission Error', describeError(error));
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer title="Vendor Registration" scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  // Handle Already Submitted Screen
  if (submittedResult || tokenInfo?.status === 'USED') {
    const registrationId = submittedResult?.registrationId || tokenInfo?.registrationId || 'ONBOARDING_SUBMITTED';
    const submissionDate = submittedResult?.submittedAt ||
      (tokenInfo?.submittedAt ? new Date(tokenInfo.submittedAt).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }) : new Date().toLocaleDateString('en-IN'));

    return (
      <ScreenContainer title="Vendor Registration">
        <View className="p-lg">
          <Card className="items-center p-xl border border-success-200 bg-success-50/20">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-success-100 mb-md">
              <Text className="text-3xl">✓</Text>
            </View>
            <Text className="text-xl font-bold text-success-800 text-center mb-xs">
              Registration Already Submitted
            </Text>
            <Text className="text-sm text-neutral-600 text-center mb-lg">
              Thank you. Your registration has already been submitted successfully.
              Our Accounts Department will review your information.
            </Text>

            <View className="w-full bg-white rounded-lg p-md border border-neutral-200 space-y-sm mb-lg">
              <View className="flex-row justify-between border-b border-neutral-100 pb-xs">
                <Text className="text-xs text-neutral-500 font-medium">Registration ID / Vendor Code</Text>
                <Text className="text-xs text-neutral-900 font-bold">{registrationId}</Text>
              </View>
              <View className="flex-row justify-between border-b border-neutral-100 pb-xs">
                <Text className="text-xs text-neutral-500 font-medium">Submission Date</Text>
                <Text className="text-xs text-neutral-900 font-semibold">{submissionDate}</Text>
              </View>
              <View className="flex-row justify-between pt-xs">
                <Text className="text-xs text-neutral-500 font-medium">Status</Text>
                <Badge label="ONBOARDING_SUBMITTED" variant="warning" />
              </View>
            </View>

            <Text className="text-xs text-neutral-400 text-center">
              No editing or resubmission is required. You may close this page.
            </Text>
          </Card>
        </View>
      </ScreenContainer>
    );
  }

  // Handle Expired Link Screen
  if (tokenInfo?.status === 'EXPIRED') {
    return (
      <ScreenContainer title="Vendor Registration">
        <View className="p-lg">
          <Card className="items-center p-xl border border-warning-200 bg-warning-50/20">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-warning-100 mb-md">
              <Text className="text-3xl">⌛</Text>
            </View>
            <Text className="text-xl font-bold text-warning-800 text-center mb-xs">
              Registration Link Expired
            </Text>
            <Text className="text-sm text-neutral-600 text-center mb-md">
              This registration link has expired.
            </Text>
            <Text className="text-xs text-neutral-500 text-center">
              Please contact the organization to receive a new registration link.
            </Text>
          </Card>
        </View>
      </ScreenContainer>
    );
  }

  // Handle Revoked or Invalid Link Screen
  if (tokenInfo?.status === 'REVOKED' || tokenInfo?.status === 'INVALID' || isError) {
    return (
      <ScreenContainer title="Vendor Registration">
        <View className="p-lg">
          <Card className="items-center p-xl border border-danger-200 bg-danger-50/20">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-danger-100 mb-md">
              <Text className="text-3xl">⚠️</Text>
            </View>
            <Text className="text-xl font-bold text-danger-800 text-center mb-xs">
              Registration Link Invalid
            </Text>
            <Text className="text-sm text-neutral-600 text-center mb-md">
              This registration link is no longer valid.
            </Text>
            <Text className="text-xs text-neutral-500 text-center">
              Please contact the organization for assistance.
            </Text>
          </Card>
        </View>
      </ScreenContainer>
    );
  }

  // Active / Valid Form Screen
  return (
    <ScreenContainer title="Vendor Registration">
      <ScrollView className="p-lg space-y-md">
        <Card>
          <Text className="text-lg font-bold text-neutral-900 mb-xs">Vendor Onboarding Form</Text>
          <Text className="text-xs text-neutral-500 mb-md">
            Please fill out your company, contact, and banking details to complete your registration.
          </Text>
          {tokenInfo?.requirementName ? (
            <View className="bg-primary-50 p-xs px-sm rounded-md mb-md">
              <Text className="text-xs text-primary-800 font-medium">
                Requirement: {tokenInfo.requirementName}
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Section 1: Company Information */}
        <Card className="space-y-sm">
          <Text className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-xs">
            1. Company Information
          </Text>

          <Input
            label="Company Name *"
            value={companyName}
            onChangeText={setCompanyName}
            placeholder="e.g. Acme Enterprises Pvt Ltd"
          />

          <Input
            label="Legal Name (As per GST/PAN)"
            value={legalName}
            onChangeText={setLegalName}
            placeholder="Optional if same as company name"
          />

          <Input
            label="Owner / Director Name *"
            value={ownerName}
            onChangeText={setOwnerName}
            placeholder="e.g. Rajesh Sharma"
          />

          <View className="mb-sm">
            <Text className="text-xs font-semibold text-neutral-700 mb-xs">Vendor Constitution / Type</Text>
            <View className="flex-row flex-wrap gap-xs">
              {['COMPANY', 'PARTNERSHIP', 'PROPRIETORSHIP', 'INDIVIDUAL'].map((type) => (
                <TouchableOpacity
                  key={type}
                  onPress={() => setConstitutionType(type)}
                  className={`px-md py-xs rounded-md border ${
                    constitutionType === type ? 'bg-primary-600 border-primary-600' : 'bg-neutral-50 border-neutral-300'
                  }`}
                >
                  <Text className={`text-xs font-medium ${constitutionType === type ? 'text-white' : 'text-neutral-700'}`}>
                    {type}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <Input
            label="GSTIN Number"
            value={gstin}
            onChangeText={setGstin}
            placeholder="e.g. 27AAAAA0000A1Z5"
            autoCapitalize="characters"
          />

          <Input
            label="PAN Number *"
            value={pan}
            onChangeText={setPan}
            placeholder="e.g. ABCDE1234F"
            autoCapitalize="characters"
            maxLength={10}
          />

          <Input
            label="MSME Number"
            value={msmeNumber}
            onChangeText={setMsmeNumber}
            placeholder="e.g. UDYAM-MH-00-0000000"
          />

          <Input
            label="CIN Number"
            value={cin}
            onChangeText={setCin}
            placeholder="e.g. U12345MH2020PTC000000"
            autoCapitalize="characters"
          />

          <Input
            label="Registered Address *"
            value={address}
            onChangeText={setAddress}
            placeholder="Building, Street, Area"
            multiline
          />

          <View className="flex-row gap-xs">
            <View className="flex-1">
              <Input label="City *" value={city} onChangeText={setCity} placeholder="e.g. Mumbai" />
            </View>
            <View className="flex-1">
              <Input label="State *" value={state} onChangeText={setState} placeholder="e.g. Maharashtra" />
            </View>
          </View>

          <Input label="Pincode *" value={pincode} onChangeText={setPincode} placeholder="e.g. 400001" keyboardType="numeric" />
        </Card>

        {/* Section 2: Contact Information */}
        <Card className="space-y-sm">
          <Text className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-xs">
            2. Contact Information
          </Text>

          <Input
            label="Primary Contact Person *"
            value={contactPerson}
            onChangeText={setContactPerson}
            placeholder="Full Name"
          />

          <Input
            label="Mobile Number *"
            value={mobileNumber}
            onChangeText={setMobileNumber}
            placeholder="10-digit Mobile"
            keyboardType="phone-pad"
          />

          <Input
            label="Alternate Mobile Number"
            value={alternateMobile}
            onChangeText={setAlternateMobile}
            placeholder="Optional"
            keyboardType="phone-pad"
          />

          <Input
            label="Email Address *"
            value={email}
            onChangeText={setEmail}
            placeholder="vendor@company.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Input
            label="Alternate Email"
            value={alternateEmail}
            onChangeText={setAlternateEmail}
            placeholder="Optional"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Input
            label="Company Website"
            value={website}
            onChangeText={setWebsite}
            placeholder="https://www.company.com"
            autoCapitalize="none"
          />
        </Card>

        {/* Section 3: Bank Details */}
        <Card className="space-y-sm">
          <Text className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-xs">
            3. Bank & Financial Details
          </Text>

          <Input
            label="Account Holder Name *"
            value={accountHolderName}
            onChangeText={setAccountHolderName}
            placeholder="As per bank statement"
          />

          <Input
            label="Bank Name *"
            value={bankName}
            onChangeText={setBankName}
            placeholder="e.g. HDFC Bank"
          />

          <Input
            label="Branch Name *"
            value={bankBranchName}
            onChangeText={setBankBranchName}
            placeholder="e.g. Fort, Mumbai"
          />

          <Input
            label="Account Number *"
            value={accountNumber}
            onChangeText={setAccountNumber}
            placeholder="Enter Bank Account Number"
            keyboardType="numeric"
            secureTextEntry
          />

          <Input
            label="Confirm Account Number *"
            value={confirmAccountNumber}
            onChangeText={setConfirmAccountNumber}
            placeholder="Re-enter Bank Account Number"
            keyboardType="numeric"
          />

          <Input
            label="IFSC Code *"
            value={ifscCode}
            onChangeText={setIfscCode}
            placeholder="e.g. HDFC0000123"
            autoCapitalize="characters"
            maxLength={11}
          />

          <Input
            label="UPI ID"
            value={upiId}
            onChangeText={setUpiId}
            placeholder="e.g. vendor@okaxis"
            autoCapitalize="none"
          />
        </Card>

        {/* Section 4: Document Uploads */}
        <Card className="space-y-sm">
          <Text className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-xs">
            4. Documents Upload
          </Text>
          <Text className="text-xs text-neutral-500 mb-sm">
            Upload PDF or Image copies of your registration certificates.
          </Text>

          {[
            { label: 'GST Certificate', file: gstCert, setter: setGstCert },
            { label: 'PAN Card *', file: panCard, setter: setPanCard },
            { label: 'Cancelled Cheque *', file: cancelledCheque, setter: setCancelledCheque },
            { label: 'MSME / Udyam Certificate', file: msmeCert, setter: setMsmeCert },
          ].map((doc, idx) => (
            <View key={idx} className="flex-row items-center justify-between p-sm bg-neutral-50 rounded-lg border border-neutral-200">
              <View className="flex-1 pr-sm">
                <Text className="text-xs font-semibold text-neutral-800">{doc.label}</Text>
                <Text className="text-[10px] text-neutral-500 truncate">
                  {doc.file ? doc.file.name : 'No file selected'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => void pickDocument(doc.setter)}
                className="px-sm py-xs bg-primary-50 rounded border border-primary-200"
              >
                <Text className="text-xs font-medium text-primary-700">
                  {doc.file ? 'Change' : 'Upload'}
                </Text>
              </TouchableOpacity>
            </View>
          ))}
        </Card>

        {/* Section 5: Declaration & Submit */}
        <Card className="space-y-md">
          <Text className="text-sm font-bold text-neutral-800 uppercase tracking-wider">
            5. Declaration & Submission
          </Text>

          <TouchableOpacity
            onPress={() => setDeclarationAccepted(!declarationAccepted)}
            className="flex-row items-start space-x-sm p-sm bg-neutral-50 rounded-lg border border-neutral-200"
          >
            <View className={`h-5 w-5 rounded border items-center justify-center mt-[2px] ${declarationAccepted ? 'bg-primary-600 border-primary-600' : 'bg-white border-neutral-400'}`}>
              {declarationAccepted ? <Text className="text-white text-xs font-bold">✓</Text> : null}
            </View>
            <Text className="text-xs text-neutral-700 flex-1 leading-snug">
              I hereby declare that all information and documents provided above are true, complete, and correct.
              No password or account setup is required for this submission.
            </Text>
          </TouchableOpacity>

          <Input
            label="Digital Signature / Authorized Signatory Name *"
            value={digitalSignature}
            onChangeText={setDigitalSignature}
            placeholder="Type your full legal name"
          />

          <Button
            label="Submit Registration"
            onPress={() => void handleSubmit()}
            loading={isSubmitting}
            disabled={!declarationAccepted || isSubmitting}
            fullWidth
          />
        </Card>
      </ScrollView>
    </ScreenContainer>
  );
}
