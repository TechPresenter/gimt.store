import { InvoiceView } from '@/components/account/invoice-view';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/account/orders/[number]/invoice'>;

export async function generateMetadata({ params }: Props) {
  const { number } = await params;
  return buildMetadata({ title: `Invoice for order ${decodeURIComponent(number)}`, path: routes.invoice(number), noindex: true });
}

export default async function InvoicePage({ params }: Props) {
  const [{ number }, { design }] = await Promise.all([params, getSite()]);
  return <InvoiceView orderNumber={decodeURIComponent(number)} logo={design.header.logo} />;
}
