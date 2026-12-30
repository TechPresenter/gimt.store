'use client';

import { Bell, CreditCard, Download, Mail, MoreVertical, Package, Plus, ShoppingCart, Trash2, Truck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { ProductGrid, ProductGridSkeleton } from '@/components/store/product-grid';
import { ProductRail } from '@/components/store/product-rail';
import { Accordion } from '@/components/ui/accordion';
import { Alert } from '@/components/ui/alert';
import { Badge, CountBadge, Pill, StatusBadge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button, buttonClass, IconButton } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Carousel } from '@/components/ui/carousel';
import { Checkbox, RadioCards, Switch } from '@/components/ui/choice';
import { CopyButton } from '@/components/ui/copy-button';
import { Countdown } from '@/components/ui/countdown';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { FileDrop } from '@/components/ui/file-drop';
import { Input, PasswordInput, Select, Textarea } from '@/components/ui/input';
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/overlay';
import { Pagination } from '@/components/ui/pagination';
import { Price } from '@/components/ui/price';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { CenteredHeading, SectionHeading } from '@/components/ui/section-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { StarInput } from '@/components/ui/star-input';
import { Rating, Stars } from '@/components/ui/stars';
import { DataTable } from '@/components/ui/table';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { Tooltip } from '@/components/ui/tooltip';
import { inr, inrCompact } from '@/lib/format';
import { INDIAN_STATES } from '@/lib/india';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/order-status';
import { SAMPLES } from './samples';

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <Card>
    <CardHeader title={title} />
    <div className="flex flex-wrap items-center gap-3">{children}</div>
  </Card>
);

export function Kit({ deadline }: { deadline: string }) {
  const toast = useToast();
  const [modal, setModal] = useState<'modal' | 'drawer' | 'sheet' | 'confirm' | null>(null);
  const [qty, setQty] = useState(1);
  const [stars, setStars] = useState(0);
  const [on, setOn] = useState(true);
  const [page, setPage] = useState(5);
  const [files, setFiles] = useState<File[]>([]);
  const [method, setMethod] = useState<'cashfree' | 'cod' | null>('cashfree');
  const close = () => setModal(null);

  return (
    <div className="container-page space-y-6 bg-soft py-6">
      <Breadcrumbs items={[{ name: 'Books', url: '/category/books-textbooks' }, { name: 'Component kit', url: '/dev/kit' }]} />
      <h1 className="text-2xl">Component kit</h1>

      <Block title="Button and IconButton">
        <Button>Add to cart</Button>
        <Button variant="yellow" size="lg">Shop now</Button>
        <Button variant="white">Explore books</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger" icon={<Trash2 size={16} />}>Delete</Button>
        <Button size="sm" pill>Small pill</Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
        <Button href="/offers" iconRight={<Download size={16} />}>Link</Button>
        <IconButton label="Notifications" icon={<Bell size={20} />} />
        <IconButton label="Add" icon={<Plus size={20} />} variant="primary" />
        <IconButton label="Add" icon={<Plus size={20} />} variant="soft" />
        <IconButton label="Add" icon={<Plus size={20} />} variant="outline" />
        <IconButton label="Add" icon={<Plus size={20} />} variant="float" />
        <IconButton label="Delete" icon={<Trash2 size={18} />} variant="danger" size="sm" />
      </Block>

      <Card>
        <CardHeader title="Fields" description="Label, hint and error are wired to the control" action={<Badge tone="mint">Accessible</Badge>} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Field label="Full name" required><Input name="name" autoComplete="name" placeholder="Asha Verma" /></Field>
          <Field label="E-mail" error="Enter a valid e-mail address."><Input type="email" name="email" leading={<Mail size={17} />} defaultValue="asha@" /></Field>
          <Field label="Password" hint="At least 8 characters."><PasswordInput autoComplete="new-password" /></Field>
          <Field label="State"><Select options={INDIAN_STATES} placeholder="Choose a state" /></Field>
          <Field label="Disabled"><Input disabled defaultValue="Locked" /></Field>
          <Field label="Message"><Textarea placeholder="How can we help?" /></Field>
          <div>
            <Checkbox label="NCERT" note="42" defaultChecked />
            <Checkbox label="Arihant" note="18" />
            <Checkbox label="I accept the terms" error="Accept the terms to continue." />
          </div>
          <Switch label="Cash on delivery" hint="Customers can pay when the parcel arrives" checked={on} onChange={setOn} />
          <StarInput label="Your rating" value={stars} onChange={setStars} />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <RadioCards
            legend="Payment method"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'cashfree', title: 'Pay online', description: 'UPI, cards and net banking', icon: <CreditCard size={20} /> },
              { value: 'cod', title: 'Cash on delivery', description: 'Not available for e-books', icon: <Package size={20} />, aside: '+₹40' },
            ]}
          />
          <FileDrop label="Upload a PDF" accept=".pdf" maxBytes={20 * 1024 ** 2} files={files} onChange={setFiles} />
        </div>
      </Card>

      <Block title="Overlays, menus and messages">
        <Button variant="outline" onClick={() => setModal('modal')}>Modal</Button>
        <Button variant="outline" onClick={() => setModal('drawer')}>Drawer</Button>
        <Button variant="outline" onClick={() => setModal('sheet')}>Bottom sheet</Button>
        <Button variant="outline" onClick={() => setModal('confirm')}>Confirm</Button>
        <Dropdown
          trigger="Actions"
          triggerClass={buttonClass({ variant: 'outline' })}
          items={[{ label: 'Duplicate', onSelect: () => toast.info('Duplicated') }, { label: 'View offers', href: '/offers' }, null, { label: 'Delete', danger: true, icon: <Trash2 size={16} />, onSelect: () => toast.error('Deleted') }]}
        />
        <Dropdown label="More" align="end" trigger={<MoreVertical size={18} />} triggerClass="size-10 inline-flex items-center justify-center rounded-lg hover:bg-brand-50" items={[{ label: 'Newest', checked: true }, { label: 'Oldest', checked: false }]} />
        <Button variant="ghost" onClick={() => toast.success('Added to cart', { label: 'View cart', onClick: () => setModal('drawer') })}>Success toast</Button>
        <Button variant="ghost" onClick={() => toast.error('Only 2 left in stock.')}>Error toast</Button>
        <Tooltip text="Sent by courier within 2 working days"><button type="button" className={buttonClass({ variant: 'ghost' })}>Tooltip</button></Tooltip>
        <CopyButton text="STUDY10" label="Copy code" />
        <Spinner label="Loading" className="text-brand-600" />
      </Block>

      <Block title="Badges, prices and ratings">
        {Object.values(ORDER_STATUS).map((status) => <StatusBadge key={status.label} of={status} />)}
        {Object.values(PAYMENT_STATUS).map((status) => <StatusBadge key={status.label} of={status} />)}
        <CountBadge count={3} />
        <CountBadge count={120} />
        <Pill href="/exam/upsc">UPSC</Pill>
        <Pill active>Active</Pill>
        <Price price={299} mrp={399} discountPercent={25} />
        <Price price={999} mrp={1499} discountPercent={33} size="md" pill="off" />
        <Price price={1248320} mrp={1500000} discountPercent={17} size="lg" />
        <Rating value={4.7} count={12430} />
        <Stars value={3.6} />
        <Countdown to={deadline} />
        <QtyStepper name="Indian Polity" value={qty} onChange={setQty} max={5} />
        <QtyStepper name="Indian Polity" size="sm" value={qty} onChange={setQty} onRemove={() => toast.info('Removed')} max={5} />
        <span>{inr(1248320)} · {inr(499.5)} · {inrCompact(1248320)}</span>
      </Block>

      <Card>
        <Tabs defaultValue="all">
          <SectionHeading title="Bestselling Books" icon="/images/icons/fire.webp" viewAll="/collection/best-sellers">
            <TabList label="Bestsellers by type" tabs={[{ value: 'all', label: 'All' }, { value: 'exams', label: 'Competitive Exams' }, { value: 'school', label: 'School Books' }]} />
          </SectionHeading>
          <TabPanel value="all" className="mt-3"><ProductGrid products={SAMPLES} /></TabPanel>
          <TabPanel value="exams" className="mt-3"><ProductGrid products={SAMPLES.slice(1, 3)} /></TabPanel>
          <TabPanel value="school" className="mt-3"><ProductGridSkeleton count={4} /></TabPanel>
        </Tabs>
      </Card>

      <ProductRail label="Trending products" title="Trending" icon="/images/icons/bolt.webp" subtitle="A swipeable rail" products={[...SAMPLES, ...SAMPLES.map((p) => ({ ...p, id: p.id + 100 }))]} viewAll="/shop" />

      <CenteredHeading title="Shop by Category" icon="/images/icons/backpack.webp" subtitle="Explore a wide range of educational products for every learner" />

      <Carousel label="Banners" loop autoplay={5000} dots dotsClass="absolute inset-x-0 bottom-2" className="overflow-hidden rounded-2xl">
        {['First', 'Second', 'Third'].map((name) => (
          <div key={name} className="flex h-40 items-center bg-hero px-16 text-3xl font-extrabold text-white">{name} banner</div>
        ))}
      </Carousel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card flush>
          <DataTable
            caption="Products"
            rows={SAMPLES.slice(0, 4)}
            rowKey={(p) => p.id}
            columns={[
              { key: 'name', header: 'Product', cell: (p) => <span className="font-medium">{p.name}</span> },
              { key: 'rating', header: 'Rating', from: 'sm', cell: (p) => p.rating_avg.toFixed(1) },
              { key: 'price', header: 'Price', align: 'right', cell: (p) => inr(p.price) },
            ]}
          />
        </Card>
        <Card flush><DataTable caption="Loading" loading rows={[]} rowKey={() => ''} columns={[{ key: 'a', header: 'Order', cell: () => null }, { key: 'b', header: 'Total', cell: () => null }]} /></Card>
      </div>

      <Pagination page={page} totalPages={12} onPage={setPage} />
      <Pagination page={2} totalPages={4} href={(p) => `/shop?page=${p}`} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Alert title="Good to know">Prices include GST.</Alert>
        <Alert tone="success">Your address was saved.</Alert>
        <Alert tone="warning" title="Payment pending" action={<Button size="sm">Pay now</Button>}>Your order is held for 30 minutes.</Alert>
        <Alert tone="error">That coupon has expired.</Alert>
      </div>

      <Accordion name="faq" items={[{ title: 'When will my order arrive?', content: 'Most orders reach you in 3 to 6 working days.', defaultOpen: true }, { title: 'Can I return a book?', content: 'Yes, within the return window.' }]} />
      <Card><Accordion flush items={[{ title: 'Price', content: 'Filter content' }, { title: 'Class', content: 'Filter content' }]} /></Card>
      <Card><EmptyState compact icon={<ShoppingCart />} title="No orders yet" text="Orders you place will show up here." action={<Button>Start shopping</Button>} /></Card>
      <div className="flex gap-3"><Skeleton className="size-16" /><Skeleton className="h-4 w-60" /></div>
      <Card>
        <div className="prose" dangerouslySetInnerHTML={{ __html: '<h2>Prose</h2><p>Text from the <a href="/help">admin</a> with <strong>bold</strong> words.</p><ul><li>One</li><li>Two</li></ul><blockquote>A quote.</blockquote><table><tr><th>Class</th><th>Books</th></tr><tr><td>10</td><td>6</td></tr></table>' }} />
      </Card>

      <Modal open={modal === 'modal'} onClose={close} title="Write a review" description="Only buyers can review" footer={<Button full onClick={close}>Submit</Button>}>
        <Field label="Title"><Input data-autofocus /></Field>
        <Button variant="ghost" onClick={() => toast.info('Shown above the dialog')} className="mt-3">Toast above</Button>
      </Modal>
      <Drawer open={modal === 'drawer'} onClose={close} title="Filters">Drawer content</Drawer>
      <Drawer open={modal === 'sheet'} onClose={close} side="bottom" title="Sort by"><Truck /></Drawer>
      <ConfirmDialog open={modal === 'confirm'} onClose={close} onConfirm={close} title="Cancel this order?" confirmLabel="Cancel order" danger>Your payment will be refunded.</ConfirmDialog>
    </div>
  );
}
