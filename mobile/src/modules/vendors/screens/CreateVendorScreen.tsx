import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Input, ScreenContainer } from '@components/index';
import type { MainStackParamList } from '@navigation/types';
import { useCreateVendorMutation } from '../services/vendors.api';
import type { CreateVendorRequest, VendorType } from '../types/vendors.types';
import { VENDOR_TYPE_LABEL } from '../components';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateVendor'>;

const VENDOR_TYPES: VendorType[] = ['MANUFACTURER', 'DISTRIBUTOR', 'SERVICE_PROVIDER', 'CONTRACTOR', 'RETAILER', 'OTHER'];

/** Real onboarding form — company/legal/contact/address/tax details — reaches `POST /vendors` (was a placeholder screen before that backend endpoint existed). */
export function CreateVendorScreen({ navigation }: Props) {
  const [companyName, setCompanyName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [vendorType, setVendorType] = useState<VendorType>('MANUFACTURER');
  const [category, setCategory] = useState('');

  const [createVendor, { isLoading }] = useCreateVendorMutation();

  const canSubmit = Boolean(
    companyName.trim() &&
      legalName.trim() &&
      contactPerson.trim() &&
      mobileNumber.trim() &&
      email.trim() &&
      address.trim() &&
      city.trim() &&
      state.trim() &&
      pincode.trim(),
  );

  const handleSubmit = async () => {
    const payload: CreateVendorRequest = {
      companyName: companyName.trim(),
      legalName: legalName.trim(),
      gstin: gstin.trim() || null,
      pan: pan.trim() || null,
      contactPerson: contactPerson.trim(),
      mobileNumber: mobileNumber.trim(),
      email: email.trim(),
      address: address.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      vendorType,
      category: category
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
    };

    try {
      const created = await createVendor(payload).unwrap();
      navigation.replace('VendorDetails', { vendorId: created.id });
    } catch {
      Alert.alert('Could not add vendor', 'Please check every field and try again.');
    }
  };

  return (
    <ScreenContainer title="Add Vendor" showBack scrollable={false}>
      <ScrollView className="flex-1 px-lg" showsVerticalScrollIndicator={false}>
        <Card className="mt-md">
          <Input label="Company name" value={companyName} onChangeText={setCompanyName} />
          <View className="mt-sm">
            <Input label="Legal name" value={legalName} onChangeText={setLegalName} />
          </View>

          <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">Vendor type</Text>
          <View className="flex-row flex-wrap gap-xs">
            {VENDOR_TYPES.map((type) => {
              const isActive = type === vendorType;
              return (
                <Pressable
                  key={type}
                  onPress={() => setVendorType(type)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  className={['rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
                >
                  <Text className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}>
                    {VENDOR_TYPE_LABEL[type]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="mt-md">
            <Input label="Categories (comma separated, optional)" value={category} onChangeText={setCategory} placeholder="Electronics, Office Supplies" />
          </View>

          <View className="mt-sm">
            <Input label="GSTIN (optional)" value={gstin} onChangeText={setGstin} autoCapitalize="characters" />
          </View>
          <View className="mt-sm">
            <Input label="PAN (optional)" value={pan} onChangeText={setPan} autoCapitalize="characters" />
          </View>
        </Card>

        <Card className="mt-md">
          <Input label="Contact person" value={contactPerson} onChangeText={setContactPerson} />
          <View className="mt-sm">
            <Input label="Mobile number" value={mobileNumber} onChangeText={setMobileNumber} keyboardType="phone-pad" />
          </View>
          <View className="mt-sm">
            <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          </View>
        </Card>

        <Card className="mt-md">
          <Input label="Address" value={address} onChangeText={setAddress} multiline />
          <View className="mt-sm flex-row gap-x-sm">
            <View className="flex-1">
              <Input label="City" value={city} onChangeText={setCity} />
            </View>
            <View className="flex-1">
              <Input label="State" value={state} onChangeText={setState} />
            </View>
          </View>
          <View className="mt-sm">
            <Input label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" />
          </View>
        </Card>

        <Button label="Add Vendor" onPress={() => void handleSubmit()} disabled={!canSubmit} loading={isLoading} fullWidth />
        <View className="h-2xl" />
      </ScrollView>
    </ScreenContainer>
  );
}
