'use client';

import { useState } from 'react';
import { FormLayout } from '@/components/admin/kit/form';
import { timeAgo } from '@/lib/admin/dates';
import type { CourierCheck, CourierPartner } from '@/types/admin';
import { Guide, Outside, useCheck, WebhookCard } from '../parts';
import { DispatchCard, type Dispatch } from './dispatch-card';
import { GUIDES } from './guides';
import { PartnerForm } from './partner-form';

interface PartnerTabProps {
  partner: CourierPartner;
  dispatch: Dispatch;
  onSaved: (partner: CourierPartner) => void;
  reload: () => void;
}

/** One company: its keys on the left, where to find them and where its news arrive on the right. */
export function PartnerTab({ partner, dispatch, onSaved, reload }: PartnerTabProps) {
  const { name, label, webhook, connection } = partner;
  const [version, setVersion] = useState(0);
  // Outside the form, because the list of pickup addresses has to outlive saving.
  const check = useCheck<CourierCheck>();
  const guide = GUIDES[name];

  return (
    <FormLayout
      aside={
        <>
          <Guide title="Where are the keys?" steps={guide.steps}>
            <Outside href={guide.panel}>Open the {label} panel</Outside>
          </Guide>
          {name === 'shadowfax' && <DispatchCard dispatch={dispatch} />}
          {webhook.token && (
            <WebhookCard
              service={label}
              webhook={webhook}
              // Shipway has no field for a token, so there it is part of the address.
              token={name === 'shipway' ? undefined : webhook.token}
              last={webhook.last_at ? timeAgo(webhook.last_at) : 'Nothing has arrived yet.'}
            >
              Optional: without it the shop asks for news every few hours. {guide.webhook}
            </WebhookCard>
          )}
        </>
      }
    >
      <PartnerForm
        key={`${version}-${connection.is_saved}`}
        partner={partner}
        check={check}
        reload={reload}
        onSaved={(next) => {
          onSaved(next);
          setVersion(version + 1);
        }}
      />
    </FormLayout>
  );
}
