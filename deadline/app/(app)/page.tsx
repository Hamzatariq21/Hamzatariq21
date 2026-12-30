import type { Metadata } from 'next';
import { Soon } from '@/components/soon';
export const metadata: Metadata = { title: 'This week' };
export default function ThisWeek() { return <Soon title="This week is not built yet" text="It will show your best move before the deadline. It comes in Phase 2." />; }
