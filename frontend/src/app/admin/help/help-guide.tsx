'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { visibleNav } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import type { AdminResource } from '@/types/admin';

const GUIDES: { id: string; title: string; steps: string[]; open?: { label: string; href: string; resource?: AdminResource } }[] = [
  {
    id: 'handle-an-order',
    title: 'How to handle an order',
    steps: [
      'Open Orders › All orders and choose the tab Placed. New orders are on top.',
      'Open the order, check the items and the address, and move it to Processing. Cash on delivery orders get their invoice number now, paid orders already have one.',
      'Pack the items and move the order to Packed.',
      'Under Shipment book a courier and print the label. You can also enter a courier and tracking number by hand. The customer gets an e-mail with the tracking link.',
      'A booked parcel is followed by itself. One entered by hand you mark as delivered when it has arrived. Cash on delivery then counts as paid.',
    ],
  },
  {
    id: 'connect-a-courier',
    title: 'How to connect a shipping partner',
    steps: [
      'Open Shipping › Shipping partners and choose Shiprocket, Shipway or Shadowfax. The steps beside the form say where to find the keys.',
      'Enter the keys, press Check connection, choose the pickup address and save.',
      'Under Parcels enter the usual size of your box and the weight of its filling.',
      'Open an order, choose Book a courier, compare the prices and book. Try it with one parcel first: it is real and costs money.',
    ],
    open: { label: 'Open Shipping partners', href: '/admin/shipping/partners', resource: 'settings' },
  },
  {
    id: 'sell-an-ebook',
    title: 'How to sell an e-book',
    steps: [
      'Open Products › Add product and choose the type Digital. Digital products have no stock and no delivery charge.',
      'Save it as a draft, then open Books › E-book files and upload the PDF, EPUB or ZIP file for this product.',
      'If you like, upload a few pages as a free sample as well.',
      'Set the product to Active. After payment customers find the file in their library; every download link works once and only for them.',
    ],
  },
  {
    id: 'run-an-offer',
    title: 'How to run an offer',
    steps: [
      'For a code that customers type in, open Offers › Coupons. Choose percent, rupees or free delivery, a minimum order and the dates.',
      'For a lower price on one product, open Offers › Deals and set the price with start and end. Mark one of them as Deal of the Day to show it on the homepage.',
      'Coupons are taken off after deals, so check the final price of a product that has both.',
    ],
  },
  {
    id: 'change-the-design',
    title: 'How to change the look of the shop',
    steps: [
      'Open Appearance. Its tabs hold everything from colours to floating buttons, with the shop beside the settings. Theme Settings has ready looks to start from.',
      'For texts and pictures open Website Designer. Click a part of the shop to change it; a double click on a text lets you type right there.',
      'Drag sections to another place, add new ones, or make popups and own pages with the buttons on the left.',
      'Your changes are saved as a draft that only your team sees. Undo takes back any step.',
      'Press Publish when it is ready. Earlier versions brings back any design that was in the shop before.',
    ],
    open: { label: 'Open Appearance', href: '/admin/appearance/general', resource: 'appearance' },
  },
  {
    id: 'two-factor',
    title: 'How to protect your account',
    steps: [
      'Install an authenticator app on your phone, for example Google Authenticator.',
      'Open your name at the top right › My profile › Two-factor sign-in, scan the picture and type the six digits of the app.',
      'Keep the recovery codes on paper. Each of them opens your account once, if the phone is lost.',
      'From now on a new computer asks for a code from the app after the password.',
    ],
    open: { label: 'Open two-factor sign-in', href: '/admin/profile/two-factor' },
  },
  {
    id: 'break-in',
    title: 'If somebody else may have signed in',
    steps: [
      'Open Security › Site control and press Lock the panel. Everybody except Super Admins is signed out and cannot come back.',
      'Change your own password under My profile. It signs out your other devices.',
      'Look at Sign-in history and Audit log to see from where it happened and what was changed.',
      'Give new passwords to the accounts concerned under Accounts & 2FA, block the address under IP addresses, and open the panel again.',
    ],
    open: { label: 'Open Site control', href: '/admin/security/emergency', resource: 'staff' },
  },
];

export function HelpGuide() {
  const { user, can } = useAdmin();

  // The page is drawn after the session check, so the browser cannot jump to #orders by itself.
  useEffect(() => {
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }, []);

  return (
    <>
      <PageHeader title="Help" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-4">
          {visibleNav(user.permissions).map((group) => (
            <Card key={group.key} id={group.key} className="scroll-mt-20">
              <h2 className="flex items-center gap-2.5 text-lg">
                <group.icon size={22} aria-hidden className="text-accent" />
                {group.label}
              </h2>
              <dl className="mt-3 grid gap-x-8 gap-y-3.5 md:grid-cols-2">
                {group.items.map((item) => (
                  <div key={item.href}>
                    <dt>
                      <Link href={item.href} className="font-semibold text-brand-700 hover:underline">
                        {item.label}
                      </Link>
                    </dt>
                    <dd className="mt-0.5 leading-relaxed">{item.help}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ))}
        </div>
        <div className="grid gap-4">
          {GUIDES.filter(({ id }) => id !== 'break-in' || can('staff', 'edit')).map((guide) => (
            <Card key={guide.id} id={guide.id} className="scroll-mt-20">
              <h2 className="text-base">{guide.title}</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed marker:font-semibold marker:text-brand-600">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {guide.open && (!guide.open.resource || can(guide.open.resource, 'view')) && (
                <Link href={guide.open.href} className={buttonClass({ variant: 'outline', size: 'sm' }, 'mt-4')}>
                  {guide.open.label}
                </Link>
              )}
            </Card>
          ))}
          <Card id="roles" className="scroll-mt-20">
            <h2 className="text-base">Who may do what</h2>
            <p className="mt-1">Your role is {user.role_label}. Sections you cannot open are not in the menu.</p>
            {can('staff') && (
              <Link href="/admin/roles" className={buttonClass({ variant: 'outline', size: 'sm' }, 'mt-4')}>
                Roles & permissions
              </Link>
            )}
          </Card>
          <Card id="keys" className="scroll-mt-20">
            <h2 className="text-base">Keyboard</h2>
            <p className="mt-1 leading-relaxed">
              Press <kbd className="rounded border border-line bg-soft px-1.5 font-semibold text-ink-900">Ctrl</kbd> + <kbd className="rounded border border-line bg-soft px-1.5 font-semibold text-ink-900">K</kbd> or <kbd className="rounded border border-line bg-soft px-1.5 font-semibold text-ink-900">/</kbd> anywhere to open the search. It finds every page of the panel, orders, products and customers, and starts new ones. Arrow keys move through the matches, Enter opens one and Escape closes the list.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
