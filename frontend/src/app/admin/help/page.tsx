import type { Metadata } from 'next';
import { HelpGuide } from './help-guide';

export const metadata: Metadata = { title: 'Help' };

export default function HelpPage() {
  return <HelpGuide />;
}
