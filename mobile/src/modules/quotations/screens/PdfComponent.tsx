import { View, Text } from 'react-native';

interface PdfComponentProps {
  source?: { uri?: string };
  style?: any;
  fitPolicy?: number;
  renderActivityIndicator?: () => React.ReactNode;
  onError?: (error: object) => void;
}

export default function PdfComponent({ source }: PdfComponentProps) {
  if (source?.uri) {
    return (
      // @ts-ignore HTML iframe element on web platform
      <iframe
        src={source.uri}
        style={{ width: '100%', height: '100%', border: 'none', flex: 1 }}
        title="PDF Preview"
      />
    );
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#666' }}>PDF preview unavailable</Text>
    </View>
  );
}
