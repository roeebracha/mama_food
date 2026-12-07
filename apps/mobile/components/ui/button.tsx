import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { Platform, Pressable } from 'react-native';

// Pill buttons (ADR-023). `default` is the ink primary: at most one per screen.
const buttonVariants = cva(
  cn(
    'group shrink-0 flex-row items-center justify-center gap-2 rounded-full active:opacity-80',
    Platform.select({
      web: "focus-visible:ring-ring focus-visible:ring-offset-background aria-invalid:border-destructive whitespace-nowrap outline-none transition-all focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none [&_svg:not([class*='size-'])]:size-5 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    })
  ),
  {
    variants: {
      variant: {
        default: cn('bg-primary', Platform.select({ web: 'hover:bg-primary/90' })),
        destructive: cn('bg-destructive', Platform.select({ web: 'hover:bg-destructive/90' })),
        outline: cn(
          'border-input bg-card active:bg-accent border-[1.5px]',
          Platform.select({ web: 'hover:bg-accent' })
        ),
        secondary: cn('bg-secondary', Platform.select({ web: 'hover:bg-secondary/80' })),
        ghost: cn('active:bg-accent', Platform.select({ web: 'hover:bg-accent' })),
        link: '',
      },
      size: {
        default: 'h-touch px-6',
        sm: 'h-touch px-4',
        lg: 'h-14 px-8',
        icon: 'h-touch w-touch',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva(
  cn(
    'text-foreground font-sans-semibold text-label',
    Platform.select({ web: 'pointer-events-none transition-colors' })
  ),
  {
    variants: {
      variant: {
        default: 'text-primary-foreground',
        destructive: 'text-destructive-foreground',
        outline: 'text-foreground',
        secondary: 'text-secondary-foreground',
        ghost: 'text-foreground',
        link: cn(
          'text-brand-ink group-active:underline',
          Platform.select({ web: 'underline-offset-4 group-hover:underline' })
        ),
      },
      size: {
        default: '',
        sm: '',
        lg: '',
        icon: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

type ButtonProps = React.ComponentProps<typeof Pressable> & React.RefAttributes<typeof Pressable> & VariantProps<typeof buttonVariants>;

function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <Pressable
        className={cn(props.disabled && 'opacity-40', buttonVariants({ variant, size }), className)}
        role="button"
        {...props}
      />
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
