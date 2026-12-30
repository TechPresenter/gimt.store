'use client';

import { Monitor, Smartphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { SpeedFrame } from './frame';
import { GoogleVitals } from './google-vitals';
import { ShopVitals } from './shop-vitals';
import type { Device } from './vital-parts';

const DEVICES = [
  { value: 'phone', label: 'Phone', icon: <Smartphone aria-hidden /> },
  { value: 'computer', label: 'Computer', icon: <Monitor aria-hidden /> },
] as const satisfies { value: Device; label: string; icon: ReactNode }[];

/** The speed that people felt: measured by the shop itself, and by Google. */
export function VisitorsView() {
  const [device, setDevice] = useState<Device>('phone');
  return (
    <SpeedFrame view="visitors">
      <div className="mb-4 flex">
        <ViewSwitch label="Device" value={device} options={DEVICES} onChange={setDevice} />
      </div>
      <ShopVitals device={device} />
      <GoogleVitals device={device} />
    </SpeedFrame>
  );
}
