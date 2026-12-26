import type { Metadata } from 'next';
import '@/components/flights/flights.css';

export const metadata: Metadata = {
  title: '航班 · KVideo',
  description: '即時航班追蹤、延誤預測與飛行護照',
};

export default function FlightsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
