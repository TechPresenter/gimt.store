'use client';

import { Banknote, CircleAlert, MapPin, Truck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { PincodeCheck as Result } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api-client';
import { date, inr } from '@/lib/format';
import { readStored, writeStored } from '@/lib/storage';
import { useSubmit } from '@/lib/use-api';
import { isPincode, validate } from '@/lib/validation';

const KEY = 'gimt_pincode';

/** Delivery dates and cash on delivery for a PIN code. The last one is remembered and checked again on the next product. */
export function PincodeCheck({ price, freeAbove }: { price: number; freeAbove: number }) {
  const canBuy = useFeature('buying').isOn;
  const [pincode, setPincode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const { run, pending, error, reset } = useSubmit(
    (code: string) => api.get<Result>('/shipping/check', { query: { pincode: code } }),
    (answer) => {
      setResult(answer);
      writeStored(KEY, answer.pincode);
    },
  );

  useEffect(() => {
    const saved = readStored<unknown>(KEY, '');
    if (typeof saved !== 'string' || !/^\d{6}$/.test(saved)) return;
    setPincode(saved);
    void run(saved);
  }, [run]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const message = validate({ pincode }, { pincode: isPincode }).pincode ?? null;
    setProblem(message);
    setResult(null);
    if (!message) void run(pincode);
  }

  const failure = problem ?? error?.message;
  // Not for another number that is being typed, nor when an earlier check answers late.
  const answer = !failure && result?.pincode === pincode ? result : null;
  return (
    <section aria-labelledby="delivery-title" className="mt-5 border-t border-line pt-4">
      <h2 id="delivery-title" className="text-sm">
        Delivery to your PIN code
      </h2>
      <form onSubmit={submit} noValidate className="mt-2 flex gap-2">
        <Input
          value={pincode}
          onChange={(e) => {
            setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
            setProblem(null);
            reset();
          }}
          inputMode="numeric"
          autoComplete="postal-code"
          aria-label="PIN code"
          aria-invalid={!!failure || undefined}
          aria-describedby="delivery-answer"
          placeholder="6-digit PIN code"
          leading={<MapPin size={16} />}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="outline" loading={pending} className="min-h-11">
          Check
        </Button>
      </form>
      <div id="delivery-answer" role="status" className="mt-2.5 space-y-1.5 text-[13px] empty:hidden">
        {failure && (
          <p className="flex gap-2 font-medium text-rose-ink">
            <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
            {failure}
          </p>
        )}
        {answer && (
          <>
            <p className="flex gap-2 text-ink-900">
              {answer.serviceable ? <Truck size={17} aria-hidden className="mt-px shrink-0 text-mint" /> : <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-rose-ink" />}
              <span>
                {answer.serviceable && answer.eta_from && answer.eta_to ? (
                  <>
                    Arrives between <strong className="font-semibold">{date(answer.eta_from)}</strong> and <strong className="font-semibold">{date(answer.eta_to)}</strong>
                    {freeAbove > 0 && price >= freeAbove && ', with free delivery'}
                  </>
                ) : (
                  answer.message
                )}
              </span>
            </p>
            {answer.serviceable && canBuy && (
              <p className="flex gap-2">
                <Banknote size={17} aria-hidden className="mt-px shrink-0 text-ink-500" />
                {answer.cod_available ? 'Cash on delivery is available' : 'Cash on delivery is not available here. Please pay online.'}
              </p>
            )}
          </>
        )}
      </div>
      {freeAbove > 0 && price < freeAbove && <p className="mt-2 text-[13px] text-ink-500">Free delivery on orders above {inr(freeAbove)}.</p>}
    </section>
  );
}
