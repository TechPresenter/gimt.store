'use client';

import { Blocks } from '../block';
import { SettingsCard } from '../settings-card';

export const FooterTab = () => (
  <Blocks>
    <SettingsCard group="footerColumns" startsOpen />
    <SettingsCard group="trust" />
    <SettingsCard group="payments" />
    <SettingsCard group="secure" />
    <SettingsCard group="apps" />
    <SettingsCard group="contact" />
    <SettingsCard group="smallPrint" />
    <SettingsCard group="footerLook" />
  </Blocks>
);
