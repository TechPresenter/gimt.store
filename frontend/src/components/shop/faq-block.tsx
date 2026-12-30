import type { FaqGroup } from '@/types/api';
import { Accordion } from '@/components/ui/accordion';
import { Html } from '@/components/ui/html';
import { SectionHeading } from '@/components/ui/section-heading';
import { routes } from '@/lib/urls';

/** Questions of the matching help topics. */
export function FaqBlock({ groups, topic, title }: { groups: FaqGroup[]; topic: RegExp; title: string }) {
  const items = groups.filter((g) => topic.test(g.topic)).flatMap((g) => g.items).slice(0, 6);
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} viewAll={routes.help} viewAllLabel="All help topics" className="mb-3" />
      <Accordion items={items.map((f) => ({ title: f.question, content: <Html html={f.answer} className="prose" /> }))} className="grid items-start gap-3 space-y-0 lg:grid-cols-2" />
    </section>
  );
}
