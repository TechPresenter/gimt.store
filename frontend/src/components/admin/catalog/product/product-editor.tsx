'use client';

import { BookOpen, Boxes, Copy, ExternalLink, FileDown, GraduationCap, Images, IndianRupee, Info, Layers, ListChecks, PenLine, SearchCheck, Tablet, Trash2, Truck, WandSparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { EntityMultiPicker, EntityPicker } from '@/components/admin/kit/entity-picker';
import { Form, FormField, FormLayout, FormSection, SaveBar, SelectField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { KeyValueInput, NumberInput, SlugInput, StringListInput } from '@/components/admin/kit/inputs';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { slugify } from '@/lib/admin/slug';
import { statusOptions } from '@/lib/admin/status';
import { changes, useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { date, dateTime, number, plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminProduct } from '@/types/admin';
import { AdjustStock, type StockItem } from '../adjust-stock';
import { EbookFileList, EbookUpload } from '../ebook-files';
import { IsbnInput } from '../isbn-input';
import { SeoFields } from '../seo-fields';
import { ComboContents } from './combo-contents';
import { Pictures } from './pictures';
import { Pricing } from './pricing';
import { TermFields } from './term-fields';
import { blankProduct, bodyOf, kindOf, problemsOf, suggestSku, valuesOf, type ProductKind, type ProductValues } from './values';

export const KINDS: { value: ProductKind; title: string; description: string; icon: ReactNode }[] = [
  { value: 'book', title: 'Printed book', description: 'With ISBN, author and publisher', icon: <BookOpen size={22} /> },
  { value: 'ebook', title: 'E-book', description: 'PDF, EPUB, notes or a course to download', icon: <Tablet size={22} /> },
  { value: 'item', title: 'Stationery or other item', description: 'Pens, bags, kits, electronics', icon: <PenLine size={22} /> },
  { value: 'combo', title: 'Combo pack', description: 'Several products for one price', icon: <Layers size={22} /> },
];

const STATUS_HELP = {
  draft: 'Only staff can see it.',
  active: 'Customers can find and buy it.',
  archived: 'Not sold any more. Past orders keep it.',
} as const;

const SPEC_NAMES = ['Brand', 'Material', 'Size', 'Colour', 'Pages', 'Paper', 'Pack contents', 'Suitable for', 'Age', 'Country of origin', 'Warranty', 'Medium', 'Solutions'];

interface ProductEditorProps {
  /** null for a new product. */
  product: AdminProduct | null;
  kind?: ProductKind;
  /** The saved product, after changes to it or its files. */
  onChange?: (product: AdminProduct) => void;
}

export function ProductEditor({ product, kind: startKind = 'book', onChange }: ProductEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const options = useAdminOptions();
  const { can } = useAdmin();
  const readOnly = !can('products', 'edit');
  const [stock, setStock] = useState(product?.stock_qty ?? 0);
  const [duplicating, setDuplicating] = useState(false);
  const stockPanel = usePanel<StockItem>();

  // Links such as "Fix now" name a section, which exists only once the product has loaded.
  useEffect(() => {
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  const form: AdminForm<ProductValues> = useAdminForm<ProductValues, AdminProduct>({
    initial: product ? valuesOf(product) : blankProduct(startKind),
    check: problemsOf,
    save: (values, saved) => (product ? adminApi.put<AdminProduct>(`/products/${product.id}`, changes(bodyOf(saved), bodyOf(values))) : adminApi.post<AdminProduct>('/products', bodyOf(values))),
    savedMessage: product ? 'Product saved' : 'Product added',
    onSaved: (saved) => {
      if (!product) return router.replace(`/admin/products/${saved.id}`);
      form.reset(valuesOf(saved));
      onChange?.(saved);
    },
  });
  const { values, errors } = form;
  const kind = kindOf(values);
  const digital = values.type === 'digital';
  const path = routes.product(slugify(values.slug || values.name) || '…');
  const files = product?.digital_files ?? [];
  const hasFile = files.some((file) => file.is_active && !file.is_sample);

  const sections: { id: string; label: string; show: boolean; fields: string[] }[] = [
    { id: 'basics', label: 'Basics', show: true, fields: ['type', 'is_combo', 'name', 'slug', 'category_id', 'subtitle', 'short_description', 'description'] },
    { id: 'contents', label: 'Pack contents', show: values.is_combo, fields: ['bundle_items'] },
    { id: 'files', label: 'Files', show: digital, fields: [] },
    { id: 'pictures', label: 'Pictures', show: true, fields: ['image', 'images'] },
    { id: 'price', label: 'Price', show: true, fields: ['mrp', 'price', 'cost_price', 'gst_rate', 'hsn_code'] },
    { id: 'stock', label: digital ? 'SKU' : 'Stock & delivery', show: true, fields: ['sku', 'stock_qty', 'low_stock_threshold', 'max_per_order', 'weight_grams'] },
    { id: 'book', label: 'Book details', show: values.is_book, fields: ['book', 'author_ids'] },
    { id: 'terms', label: 'Classes & exams', show: true, fields: ['term_ids'] },
    { id: 'details', label: 'Highlights & specs', show: true, fields: ['highlights', 'specs'] },
    { id: 'seo', label: 'Search engines', show: true, fields: ['seo_title', 'seo_description'] },
  ];
  const failing = (fields: string[]) => Object.keys(errors).some((name) => fields.some((field) => name === field || name.startsWith(`${field}.`)));

  /** Changes only what makes the kind; prices, pictures and texts stay. */
  function setKind(next: ProductKind) {
    const { type, is_book, is_combo, gst_rate, hsn_code, is_returnable, max_per_order = 20 } = blankProduct(next);
    form.patch({ type, is_book, is_combo, is_returnable, max_per_order, ...(!product && { gst_rate, hsn_code }), ...(type === 'digital' && !hasFile && { status: 'draft' as const }) });
  }

  async function duplicate() {
    if (!product) return;
    if (form.dirty && !(await confirm({ title: 'Copy without your changes?', text: 'Your changes on this page have not been saved. The copy gets the saved details, and your changes are lost.', confirmLabel: 'Copy without saving', danger: true }))) return;
    setDuplicating(true);
    try {
      const copy = await adminApi.post<AdminProduct>(`/products/${product.id}/duplicate`);
      toast.success('Copied as a draft. Change the name, SKU and price.');
      router.push(`/admin/products/${copy.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
      setDuplicating(false);
    }
  }

  async function remove() {
    if (!product) return;
    let message = '';
    const done = await confirm({
      title: `Delete “${product.name}”?`,
      text: 'A product that is part of an order, a purchase or a combo is archived instead, so that the history stays complete. Otherwise it is deleted for good, with its files.',
      confirmLabel: 'Delete product',
      danger: true,
      run: async () => {
        message = (await adminApi.del<{ message: string }>(`/products/${product.id}`)).message;
      },
    });
    if (!done) return;
    form.reset();
    toast.success(message);
    router.push('/admin/products');
  }

  const brandKind = (fallback: 'brand' | 'publisher') => (['brand', 'publisher'] as const).find((type) => options.entities(type).some((entry) => entry.id === values.brand_id)) ?? fallback;
  const parents = options.entities('category').filter((c) => options.entities('category').some((child) => child.group === c.name && !c.group)).map((c) => c.id);

  const brandField = (
    <FormField form={form} name="brand_id" label={values.is_book ? 'Publisher' : 'Brand'}>
      {(f) => <EntityPicker {...f} type={brandKind(values.is_book ? 'publisher' : 'brand')} allowCreate />}
    </FormField>
  );

  const aside = (
    <>
      <FormSection title="Status">
        <SelectField form={form} name="status" label="Status" options={statusOptions('product')} hint={STATUS_HELP[values.status]} />
        {digital && !hasFile && !values.is_combo && (
          <Alert tone="info">{product ? 'Upload the file for buyers, then set the status to Active.' : 'Save it as a draft first. Then upload the file and set it to Active.'}</Alert>
        )}
        {product && (
          <>
            {product.status === 'active' && (
              <Button variant="outline" href={product.url} target="_blank" icon={<ExternalLink size={16} />}>
                View in store
              </Button>
            )}
            <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
              <Fact label="Sold">{number(product.sold_count)}</Fact>
              <Fact label="Page views">{number(product.view_count)}</Fact>
              <Fact label="Rating">{product.rating_count ? `${product.rating_avg} (${number(product.rating_count)})` : 'None yet'}</Fact>
              <Fact label="Added">{date(product.created_at)}</Fact>
              <Fact label="Last change">{dateTime(product.updated_at)}</Fact>
            </dl>
          </>
        )}
      </FormSection>
      <FormSection title="Show as">
        <SwitchField form={form} name="is_new" label="New arrival" />
        <SwitchField form={form} name="is_bestseller" label="Bestseller" hint="Adds the badge on the picture" />
        <SwitchField form={form} name="is_trending" label="Trending" />
        <SwitchField form={form} name="is_featured" label="Featured" />
      </FormSection>
      <FormSection title="Supplier">
        <FormField form={form} name="vendor_id" label="Vendor" hint="Who you buy it from. Only staff can see it.">
          {(f) => <EntityPicker {...f} type="vendor" />}
        </FormField>
      </FormSection>
    </>
  );

  return (
    <>
      <nav aria-label="Sections" className="scrollbar-none sticky top-(--topbar) z-20 -mx-4 mb-4 flex gap-1.5 overflow-x-auto bg-panel/95 px-4 py-2 backdrop-blur lg:-mx-5 lg:px-5">
        {sections.filter((section) => section.show).map(({ id, label, fields }) => (
          <a key={id} href={`#${id}`} className={cn('flex min-h-9 shrink-0 items-center rounded-full border bg-surface px-3.5 text-[13px] font-semibold transition-colors', failing(fields) ? 'border-rose/40 text-rose' : 'border-line text-ink-600 hover:border-brand-300 hover:text-brand-700')}>
            {label}
          </a>
        ))}
      </nav>
      <Form form={form}>
        <fieldset disabled={readOnly} className="contents">
          <FormLayout aside={aside}>
            <Section id="basics" title="Basics" icon={Info}>
              <div>
                <RadioCards legend="What are you selling?" options={KINDS} value={kind} onChange={setKind} className="sm:grid-cols-2" />
                {(errors.type ?? errors.is_combo) && (
                  <p role="alert" className="mt-2 text-[13px] font-medium text-rose">
                    {errors.type ?? errors.is_combo}
                  </p>
                )}
              </div>
              {values.is_combo && (
                <SelectField form={form} name="type" label="The pack is" options={[{ value: 'physical', label: 'Shipped as a parcel' }, { value: 'digital', label: 'A set of e-books to download' }]} />
              )}
              {kind === 'ebook' && <SwitchField form={form} name="is_book" label="It is a book" hint="Switch it off for notes, practice papers and recorded courses without author or publisher." />}
              <TextField form={form} name="name" label="Name" required maxLength={200} placeholder={values.is_book ? 'NCERT Mathematics Textbook for Class 10' : 'Scientific Calculator, 417 Functions'} hint="As customers would search for it: title, class or size, edition." />
              <TextField form={form} name="subtitle" label="Subtitle" maxLength={200} placeholder={values.is_book ? '2026-27 edition, with solved examples' : 'Two-way power, slide-on case'} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField form={form} name="category_id" label="Category" required hint="Choose the most exact one.">
                  {(f) => <EntityPicker {...f} type="category" required exclude={parents} />}
                </FormField>
                {brandField}
              </div>
              <TextareaField form={form} name="short_description" label="Short description" rows={2} max={500} hint="One or two sentences beside the picture." />
              <FormField form={form} name="description" label="Description">
                {(f) => <RichTextEditor {...f} disabled={f.disabled || readOnly} folder="products" placeholder="What is in it, who is it for, what makes it useful?" />}
              </FormField>
              <FormField form={form} name="slug" label="Web address" hint={product ? 'The old address keeps working: visitors are redirected.' : undefined}>
                {(f) => <SlugInput {...f} from={values.name} prefix="/product/" />}
              </FormField>
            </Section>

            {values.is_combo && (
              <Section id="contents" title="Pack contents" icon={Boxes} description="The customer sees this list. The stock of the pack is counted on its own.">
                <FormField form={form} name="bundle_items" label="Products">
                  {(f) => <ComboContents {...f} disabled={f.disabled || readOnly} productId={product?.id ?? null} price={values.price} onUseAsMrp={(total) => form.set('mrp', total)} />}
                </FormField>
              </Section>
            )}

            {digital && (
              <Section id="files" title="Files to download" icon={FileDown} description={values.is_combo ? 'Not needed for a set: buyers get the files of every e-book in it. Add a file here only for extras.' : 'Buyers download these from their library. File changes are saved at once.'}>
                {!product ? (
                  <Alert tone="info">Save the product first. The upload appears here right after that.</Alert>
                ) : (
                  <>
                    {files.length > 0 && <EbookFileList files={files} disabled={!can('books', 'edit')} onChange={(next) => onChange?.({ ...product, digital_files: next })} />}
                    {can('books', 'edit') && product.type === 'digital' && (
                      <details open={!files.length} className="rounded-xl border border-line p-4">
                        <summary className="font-semibold text-brand-700">{files.length ? 'Add another file' : 'Upload the first file'}</summary>
                        <div className="mt-4">
                          <EbookUpload productId={product.id} onUploaded={(file) => onChange?.({ ...product, digital_files: [...files, file] })} />
                        </div>
                      </details>
                    )}
                    {product.type !== 'digital' && <Alert tone="info">Save the change to a digital product first.</Alert>}
                  </>
                )}
              </Section>
            )}

            <Section id="pictures" title="Pictures" icon={Images} description="The first picture is the cover. Drag the tiles to change the order.">
              <FormField form={form} name="images" label={plural(values.images.length, 'picture')}>
                {(f) => <Pictures {...f} disabled={f.disabled || readOnly} />}
              </FormField>
            </Section>

            <Section id="price" title="Price and GST" icon={IndianRupee} columns={2}>
              <Pricing form={form} />
            </Section>

            <Section id="stock" title={digital ? 'SKU' : 'Stock and delivery'} icon={Truck} columns={2}>
              <FormField
                form={form}
                name="sku"
                label="SKU"
                required
                hint="Your own short code. It appears on orders and packing lists."
                aside={
                  !values.sku && (
                    <button type="button" onClick={() => form.set('sku', suggestSku(values.name, kind))} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
                      <WandSparkles size={14} aria-hidden /> Suggest
                    </button>
                  )
                }
              >
                {(f) => <SkuInput {...f} />}
              </FormField>
              {!digital && (
                <>
                  {product ? (
                    <div>
                      <p className="mb-1.5 text-[13px] font-semibold text-ink-900">In stock</p>
                      <div className="flex min-h-11 flex-wrap items-center gap-3">
                        <span className="text-lg font-bold text-ink-900">{number(stock)}</span>
                        <StatusPill set="stock" value={stock <= 0 ? 'out' : stock <= product.low_stock_threshold ? 'low' : 'in'} />
                        {can('inventory', 'edit') && (
                          <Button variant="outline" size="sm" onClick={() => stockPanel.show({ product_id: product.id, name: product.name, sku: product.sku, image: product.image, stock_qty: stock })}>
                            Adjust stock
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <FormField form={form} name="stock_qty" label="Opening stock" hint="Later changes are made under Inventory, with a history.">
                      {(f) => <NumberInput {...f} unit="pcs" />}
                    </FormField>
                  )}
                  <FormField form={form} name="low_stock_threshold" label="Warn me at" hint="At this number it counts as low stock.">
                    {(f) => <NumberInput {...f} unit="pcs" />}
                  </FormField>
                  <FormField form={form} name="max_per_order" label="Most per order" hint="Larger quantities go through bulk order.">
                    {(f) => <NumberInput {...f} unit="pcs" />}
                  </FormField>
                  <FormField form={form} name="weight_grams" label="Weight with packing" required hint="Sets the delivery charge.">
                    {(f) => <NumberInput {...f} unit="g" />}
                  </FormField>
                  <SwitchField form={form} name="is_returnable" label="Can be returned" hint="Switch it off for items that cannot be sold again once opened." className="self-center" />
                </>
              )}
            </Section>

            {values.is_book && (
              <Section id="book" title="Book details" icon={BookOpen} columns={2}>
                <FormField form={form} name="book.isbn13" label="ISBN-13" hint="From the back cover, with or without hyphens.">
                  {(f) => <IsbnInput {...f} placeholder="978…" />}
                </FormField>
                <FormField form={form} name="book.isbn10" label="ISBN-10" hint="Only for older books. It is worked out from the ISBN-13 when possible.">
                  {(f) => <IsbnInput {...f} />}
                </FormField>
                <FormField form={form} name="author_ids" label="Authors" hint="Type a new name to add it." className="md:col-span-2">
                  {(f) => <EntityMultiPicker {...f} type="author" allowCreate />}
                </FormField>
                <TextField form={form} name="book.edition" label="Edition" maxLength={60} placeholder="7th edition, 2026" />
                <FormField form={form} name="book.publication_year" label="Year of publication">
                  {(f) => <NumberInput {...f} placeholder="2026" />}
                </FormField>
                <TextField form={form} name="book.language" label="Language" maxLength={40} list="book-languages" />
                <TextField form={form} name="book.binding" label="Binding" maxLength={40} list="book-bindings" />
                <FormField form={form} name="book.pages" label="Pages">
                  {(f) => <NumberInput {...f} />}
                </FormField>
                <Suggestions id="book-languages" values={['English', 'Hindi', 'Hindi and English']} />
                <Suggestions id="book-bindings" values={['Paperback', 'Hardcover', 'Spiral bound', 'PDF', 'EPUB', 'Video course']} />
              </Section>
            )}

            <Section id="terms" title="Classes, exams and subjects" icon={GraduationCap} description="Puts the product on the class and exam pages and into the filters." columns={2}>
              <TermFields value={values.term_ids} disabled={readOnly} onChange={(ids) => form.set('term_ids', ids)} />
            </Section>

            <Section id="details" title="Highlights and specifications" icon={ListChecks}>
              <FormField form={form} name="highlights" label="Highlights" hint="Three to six short points, one per line.">
                {(f) => <StringListInput {...f} disabled={f.disabled || readOnly} noun="highlight" max={20} placeholder="Covers the full 2026 syllabus" />}
              </FormField>
              <FormField form={form} name="specs" label="Specifications" hint={values.is_book ? 'ISBN, pages and publisher are added from the book details.' : undefined}>
                {(f) => <KeyValueInput {...f} disabled={f.disabled || readOnly} suggestions={SPEC_NAMES} />}
              </FormField>
            </Section>

            <Section id="seo" title="Search engines" icon={SearchCheck} description="What Google shows for this product.">
              <SeoFields form={form} path={path} title={values.name} description={values.short_description || values.description} />
            </Section>
          </FormLayout>
        </fieldset>
        {!readOnly && (
          <SaveBar form={form} always={!product} saveLabel={product ? 'Save changes' : values.status === 'active' ? 'Add product' : 'Save as draft'}>
            {product && (
              <>
                <Button variant="ghost" size="sm" icon={<Copy size={16} />} loading={duplicating} onClick={() => void duplicate()}>
                  Duplicate
                </Button>
                <Button variant="ghost" size="sm" className="text-rose! hover:bg-rose-soft!" icon={<Trash2 size={16} />} onClick={() => void remove()}>
                  Delete
                </Button>
              </>
            )}
          </SaveBar>
        )}
      </Form>
      <AdjustStock key={stockPanel.key} open={stockPanel.open} onClose={stockPanel.close} product={stockPanel.item} onSaved={(row) => setStock(row.stock_qty)} />
    </>
  );
}

function Section({ id, ...props }: { id: string } & Parameters<typeof FormSection>[0]) {
  return (
    <section id={id} className="min-w-0">
      <FormSection {...props} />
    </section>
  );
}

function SkuInput({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return <Input value={value} disabled={disabled} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => onChange(e.target.value.toUpperCase().replace(/\s+/g, '-'))} />;
}

const Suggestions = ({ id, values }: { id: string; values: string[] }) => (
  <datalist id={id}>
    {values.map((value) => (
      <option key={value} value={value} />
    ))}
  </datalist>
);

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-ink-500">{label}</dt>
    <dd className="mt-0.5 font-medium text-ink-900">{children}</dd>
  </div>
);
