import {Slot} from '@radix-ui/react-slot'
import {cva, type VariantProps} from 'class-variance-authority'
import type {ComponentProps} from 'react'
import {cn} from '@/lib/utils'

// Adapted from the shadcn/ui Button registry pattern for field touch targets.
const buttonVariants = cva(
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-none px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted [&_svg]:size-5 [&_svg]:shrink-0',
  {
    variants: {variant: {
      primary: 'bg-primary text-white hover:bg-primary-hover',
      outline: 'border border-edge bg-white text-ink hover:bg-surface',
    }},
    defaultVariants: {variant: 'primary'},
  },
)

export function Button({asChild, className, variant, ...props}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & {asChild?: boolean}) {
  const Component = asChild ? Slot : 'button'
  return <Component className={cn(buttonVariants({variant, className}))} {...props} />
}
