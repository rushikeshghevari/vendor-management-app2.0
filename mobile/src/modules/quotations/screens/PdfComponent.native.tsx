import type { ComponentProps } from 'react';
import Pdf from 'react-native-pdf';

export default function PdfComponent(props: ComponentProps<typeof Pdf>) {
  return <Pdf {...props} />;
}
