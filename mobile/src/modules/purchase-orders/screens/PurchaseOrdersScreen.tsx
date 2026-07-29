import { ShoppingCart } from 'lucide-react-native';
import { PlaceholderScreen } from '@components/index';

export function PurchaseOrdersScreen() {
  return (
    <PlaceholderScreen
      icon={ShoppingCart}
      title="Purchase Orders"
      description="Generate, track, and approve purchase orders from here."
      showBack
    />
  );
}
