import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Platform, View } from 'react-native';

// Read-only labels (ADR-023). Category badges pass their cat-* classes through `className`.
const badgeVariants = cva(
  cn(
    'group min-h-7 shrink-0 flex-row items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-3',
    Platform.select({
      web: 'w-fit whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-4',
    })
  ),
  {
    variants: {
      variant: {
        default: 'bg-muted',
        secondary: 'bg-muted',
        outline: 'border-border border-[1.5px] bg-transparent',
        success: 'bg-success-soft',
        brand: 'bg-brand-soft',
        destructive: 'bg-danger-soft',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

const badgeTextVariants = cva('font-sans-medium text-label-sm', {
  variants: {
    variant: {
      default: 'text-muted-foreground',
      secondary: 'text-muted-foreground',
      outline: 'text-muted-foreground',
      success: 'text-success',
      brand: 'text-brand-ink',
      destructive: 'text-danger',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type BadgeProps = React.ComponentProps<typeof View> & React.RefAttributes<View> & {
  asChild?: boolean;
} & VariantProps<typeof badgeVariants>;

function Badge({ className, variant, asChild, ...props }: BadgeProps) {
  const Component = asChild ? Slot : View;
  return (
    <TextClassContext.Provider value={badgeTextVariants({ variant })}>
      <Component className={cn(badgeVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  );
}

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };
