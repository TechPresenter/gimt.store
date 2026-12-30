'use client';

import { useState } from 'react';
import type { Review } from '@/types/api';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { StarInput } from '@/components/ui/star-input';
import { api } from '@/lib/api-client';
import { useSubmit } from '@/lib/use-api';

interface ReviewDialogProps {
  /** null = closed */
  product: { name: string; slug: string } | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ReviewDialog({ product, onClose, onSaved }: ReviewDialogProps) {
  return (
    <Modal open={!!product} onClose={onClose} title="Write a review" description={product?.name}>
      {product && <ReviewForm slug={product.slug} onSaved={onSaved} />}
    </Modal>
  );
}

function ReviewForm({ slug, onSaved }: { slug: string; onSaved: () => void }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [missing, setMissing] = useState(false);
  const save = useSubmit(
    () => api.post<Review>(`/products/${slug}/reviews`, { rating, title: title.trim() || undefined, body: body.trim() || undefined }),
    () => {
      toast.success('Thank you. Your review appears on the product page after a quick check.');
      onSaved();
    },
  );
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMissing(!rating);
        if (rating) void save.run();
      }}
    >
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      <StarInput label="Your rating" value={rating} onChange={setRating} />
      {missing && !rating && (
        <p role="alert" className="text-[13px] font-medium text-rose">
          Choose 1 to 5 stars.
        </p>
      )}
      <Field label="Headline (optional)" error={save.fields.title}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="The most important thing in a few words" />
      </Field>
      <Field label="Your review (optional)" error={save.fields.body}>
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} rows={5} placeholder="What did you like? What should other students know?" />
      </Field>
      <Button type="submit" full loading={save.pending}>
        Send review
      </Button>
    </form>
  );
}
