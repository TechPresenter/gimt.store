'use client';

import type { ComponentType } from 'react';
import { Activity } from './activity';
import { Devices } from './devices';
import { Notifications } from './notifications';
import type { PartKey } from './parts';
import { Password } from './password';
import { Personal } from './personal';
import { TwoFactor } from './two-factor';

const CONTENT: Record<PartKey, ComponentType> = { personal: Personal, password: Password, 'two-factor': TwoFactor, devices: Devices, notifications: Notifications, activity: Activity };

export function ProfilePart({ part }: { part: PartKey }) {
  const Content = CONTENT[part];
  return <Content />;
}
