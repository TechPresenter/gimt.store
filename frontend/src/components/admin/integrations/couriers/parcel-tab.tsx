'use client';

import { Form, FormField, FormLayout, FormSection } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { RadioCards } from '@/components/ui/choice';
import { useAdmin } from '@/lib/admin/session';
import type { CourierPartners, ParcelDefaults } from '@/types/admin';
import { CardFooter, LookOnly } from '../parts';
import { useSettingsForm } from '../service-card';
import { DispatchCard } from './dispatch-card';

/** What a booking starts with. These are ordinary store settings, so everyone who may change those may change them. */
export function ParcelTab({ data, onSaved }: { data: CourierPartners; onSaved: (parcel: ParcelDefaults) => void }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const form = useSettingsForm({ initial: { parcel: data.parcel }, savedMessage: 'Parcel settings saved', onSaved: ({ parcel }) => onSaved(parcel) });
  return (
    <FormLayout aside={<DispatchCard dispatch={data} />}>
      <Form form={form}>
        <FormSection title="Usual parcel" help="Every booking starts with these values. You can change them for each parcel.">
          <LookOnly />
          <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <FormField form={form} name="parcel.length_cm" label="Length" required>
                {(f) => <NumberInput {...f} unit="cm" />}
              </FormField>
              <FormField form={form} name="parcel.breadth_cm" label="Width" required>
                {(f) => <NumberInput {...f} unit="cm" />}
              </FormField>
              <FormField form={form} name="parcel.height_cm" label="Height" required>
                {(f) => <NumberInput {...f} unit="cm" />}
              </FormField>
              <FormField form={form} name="parcel.packaging_grams" label="Box and filling" required>
                {(f) => <NumberInput {...f} unit="g" />}
              </FormField>
              <FormField form={form} name="parcel.item_grams" label="Product without a weight" required>
                {(f) => <NumberInput {...f} unit="g" />}
              </FormField>
            </div>
            <RadioCards
              legend="When is an order shipped?"
              value={form.values.parcel.ship_when}
              onChange={(when) => form.set('parcel.ship_when', when)}
              className="sm:grid-cols-2"
              options={[
                { value: 'picked_up', title: 'When the courier has collected it', description: 'The customer then gets the tracking number.', disabled: !canEdit },
                { value: 'booked', title: 'As soon as it is booked', description: 'The customer gets the tracking number earlier.', disabled: !canEdit },
              ]}
            />
          </fieldset>
          {canEdit && <CardFooter form={form} />}
        </FormSection>
      </Form>
    </FormLayout>
  );
}
