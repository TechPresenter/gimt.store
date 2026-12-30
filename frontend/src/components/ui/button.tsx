import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { SmartLink } from './smart-link';
import { Spinner } from './spinner';

const VARIANTS = {
  primary: 'rounded-btn bg-btn text-btn-ink btn-ring shadow-card hover:bg-btn-hover',
  yellow: 'rounded-btn-lg bg-sun-400 text-sun-ink hover:bg-sun-500',
  white: 'rounded-btn-pill bg-white text-ink-950 shadow-card hover:bg-brand-50',
  outline: 'rounded-btn border border-brand-300 bg-surface text-brand-700 hover:border-brand-400 hover:bg-brand-50',
  ghost: 'rounded-btn text-brand-700 hover:bg-brand-50',
  danger: 'rounded-btn bg-rose text-on-rose hover:bg-rose/90',
} as const;

const SIZES = {
  sm: 'min-h-9 gap-1.5 px-3.5 py-1.5 text-[13px]',
  md: 'min-h-10 gap-2 px-5 py-2 text-sm',
  lg: 'min-h-12 gap-2.5 px-7 py-2.5 text-base',
} as const;

interface Look {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Fully rounded ends. */
  pill?: boolean;
  full?: boolean;
}

/** Button classes for elements that cannot be a <Button>, e.g. a Dropdown trigger. */
export const buttonClass = ({ variant = 'primary', size = 'md', pill, full }: Look = {}, className?: string) =>
  cn(
    'inline-flex shrink-0 items-center justify-center text-center font-semibold transition duration-150 select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55',
    VARIANTS[variant],
    SIZES[size],
    pill && 'rounded-full!',
    full && 'w-full',
    className,
  );

type Common = Look & { loading?: boolean; icon?: ReactNode; iconRight?: ReactNode };
type ButtonProps =
  | (Common & { href?: undefined } & ComponentProps<'button'>)
  | (Common & { href: string } & Omit<ComponentProps<typeof SmartLink>, 'href'>);

/** With `href` it renders a link, otherwise a <button type="button">. */
export function Button({ variant, size, pill, full, loading, icon, iconRight, className, children, ...props }: ButtonProps) {
  const classes = buttonClass({ variant, size, pill, full }, className);
  const content = (
    <>
      {loading ? <Spinner /> : icon}
      {children}
      {iconRight}
    </>
  );
  if (props.href !== undefined) {
    return (
      <SmartLink data-btn {...props} className={classes} aria-disabled={loading || undefined}>
        {content}
      </SmartLink>
    );
  }
  const { disabled, type = 'button', ...rest } = props;
  return (
    <button data-btn {...rest} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={classes}>
      {content}
    </button>
  );
}

const ICON_VARIANTS = {
  ghost: 'text-ink-900 hover:bg-brand-50 hover:text-brand-700',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
  outline: 'border border-line bg-surface text-ink-900 hover:border-brand-300 hover:text-brand-700',
  primary: 'bg-btn text-btn-ink btn-ring hover:bg-btn-hover',
  /** Round button with a shadow, for arrows on banners. */
  float: 'bg-surface text-ink-950 shadow-lift hover:text-brand-700',
  danger: 'text-rose hover:bg-rose-soft',
} as const;

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Accessible name; also the native tooltip. */
  label: string;
  icon: ReactNode;
  variant?: keyof typeof ICON_VARIANTS;
  size?: 'sm' | 'md' | 'lg';
  round?: boolean;
  loading?: boolean;
}

export function IconButton({ label, icon, variant = 'ghost', size = 'md', round, loading, className, disabled, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      title={props.title ?? label}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition duration-150 active:scale-95 disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' ? 'size-8' : size === 'md' ? 'size-10' : 'size-12',
        round || variant === 'float' ? 'rounded-full' : 'rounded-btn',
        ICON_VARIANTS[variant],
        className,
      )}
    >
      {loading ? <Spinner /> : icon}
    </button>
  );
}
