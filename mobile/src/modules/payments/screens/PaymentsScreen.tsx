import { Wallet } from 'lucide-react-native';
import { PlaceholderScreen } from '@components/index';

export function PaymentsScreen() {
  return (
    <PlaceholderScreen
      icon={Wallet}
      title="Payments"
      description="Release and track vendor payments from here."
      showBack
    />
  );
}
