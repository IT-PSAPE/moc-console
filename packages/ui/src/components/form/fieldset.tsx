import type { ComponentProps } from 'react'
import { cn } from '@moc/utils/cn'

export function Fieldset({ children, className, ...props }: ComponentProps<'fieldset'>) {
  return <fieldset className={cn('contents', className)} {...props}>{children}</fieldset>
}
