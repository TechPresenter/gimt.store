import type { ReactNode } from 'react';
import type { CourierPartnerName } from '@/types/admin';
import { Outside } from '../parts';

interface CourierGuide {
  /** Where the owner logs in at the company. */
  panel: string;
  steps: ReactNode[];
  /** Where the address for notifications goes. */
  webhook: string;
}

const Menu = ({ children }: { children: ReactNode }) => <b className="font-semibold text-ink-900">{children}</b>;

export const GUIDES: Record<CourierPartnerName, CourierGuide> = {
  shiprocket: {
    panel: 'https://app.shiprocket.in/',
    steps: [
      <>
        <Outside href="https://app.shiprocket.in/register">Open an account</Outside>, finish the KYC and enter your bank account in <Menu>Settings</Menu>.
      </>,
      <>
        <Menu>Settings › Pickup Address</Menu> (or Pickup Addresses): add the place where parcels are collected and confirm its phone number.
      </>,
      <>
        <Menu>Recharge Wallet</Menu> in the top bar, ₹500 or more. Without money nothing is booked.
      </>,
      <>
        <Menu>Settings › API › Add New API User</Menu> (or Settings › Additional Settings › API Users). Take an e-mail address that is not your login. Tick Orders, Shipments, Courier and Settings. Leave a list of IP addresses empty.
      </>,
      <>The password is shown on the screen or sent to the e-mail of your main account.</>,
      <>Enter both here, press “Check connection”, choose the pickup address and save.</>,
    ],
    webhook: 'In Shiprocket open Settings › API › Webhooks. Paste the address, choose the token type “x-api-key”, paste the token, switch it on and save.',
  },
  shipway: {
    panel: 'https://app-v1.shipway.com/',
    steps: [
      <>
        Log in to <Outside href="https://app-v1.shipway.com/">Shipway</Outside> (older panel: <Outside href="https://app.shipway.com/">app.shipway.com</Outside>). Finish <Menu>Settings › KYC</Menu> and <Menu>Bank Details</Menu>.
      </>,
      <>
        <Menu>Settings › Pickup Address</Menu>: add the place where parcels are collected.
      </>,
      <>
        <Menu>Settings › Courier Selection</Menu> (older: Manage Couriers): switch on the couriers. Leave <Menu>Couriers › Auto Assignment</Menu> off, so that only the shop books.
      </>,
      <>
        Recharge the <Menu>Wallet</Menu>.
      </>,
      <>
        <Menu>Settings › Profile</Menu> (older: Profile › Manage profile): copy the “API license key”. If there are “Data Privacy Settings”, switch on “API”.
      </>,
      <>Enter the e-mail of the account and the key here, press “Check connection”, choose the warehouse and save.</>,
    ],
    webhook: 'In Shipway open Settings › Webhook Settings (older: Track › Tracking Webhooks) and paste the address. The token is already in it. New accounts need the plan “Shipway Delight” for this.',
  },
  shadowfax: {
    panel: 'https://shadowfax360.in/',
    steps: [
      <>
        Log in to <Outside href="https://shadowfax360.in/">Shadowfax 360</Outside>, finish the KYC and enter your bank account under <Menu>Profile</Menu>.
      </>,
      <>
        <Menu>Finance › Wallet › Add Gems</Menu>: one Gem is ₹1.
      </>,
      <>
        <Menu>Integrations › API Integration</Menu> (or Resources › API Documentation): press “Get Testing Token” or “Get Production Token”.
      </>,
      <>Choose the mode here, paste its token, press “Check connection” and save.</>,
    ],
    webhook: 'In Shadowfax open Integrations › Webhooks › Add New Webhook. Paste the address into both address fields, choose “Token”, paste the token, choose the integration type for deliveries and save.',
  },
};
