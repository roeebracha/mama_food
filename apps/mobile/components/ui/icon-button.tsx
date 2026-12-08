import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';

// A 48pt circle holding one icon (ADR-023). `ink` is the one main action in a bar.
const iconButtonVariants = cva('h-touch w-touch items-center justify-center rounded-full active:opacity-80', {
  variants: {
    variant: {
      surface: 'bg-card shadow-md shadow-black/10',
      muted: 'bg-muted',
      ghost: 'active:bg-accent',
      ink: 'bg-primary',
    },
  },
  defaultVariants: {
    variant: 'surface',
  },
});

const ICON_CLASS = {
  surface: 'text-foreground',
  muted: 'text-foreground',
  ghost: 'text-foreground',
  ink: 'text-primary-foreground',
} as const;

type IconButtonProps = Omit<React.ComponentProps<typeof Pressable>, 'children'> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof iconButtonVariants> & {
    icon: LucideIcon;
    /** Required: the Hebrew name of the action, read by screen readers. */
    accessibilityLabel: string;
  };

function IconButton({ icon, variant, className, ...props }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      className={cn(props.disabled && 'opacity-40', iconButtonVariants({ variant }), className)}
      {...props}
    >
      <Icon as={icon} className={ICON_CLASS[variant ?? 'surface']} size={24} />
    </Pressable>
  );
}

export { IconButton, iconButtonVariants };
export type { IconButtonProps };
