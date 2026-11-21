import type { ComponentPropsWithoutRef, ElementType } from "react"
import { cn } from "@moc/utils/cn"
import { useStepFocus } from '../hooks/use-step-focus'

type PublicFlowRootProps<T extends ElementType> = {
  as?: T
} & Omit<ComponentPropsWithoutRef<T>, 'as'>

const rootClassName = 'mx-auto w-full'

function PublicFlowRoot<T extends ElementType = 'div'>({ as, className, ...props }: PublicFlowRootProps<T>) {
  const Component = as ?? 'div'

  return <Component className={cn(rootClassName, 'max-w-content', className)} {...props} />
}

function PublicFlowNarrow<T extends ElementType = 'div'>({ as, className, ...props }: PublicFlowRootProps<T>) {
  const Component = as ?? 'div'

  return <Component className={cn(rootClassName, 'max-w-2xl', className)} {...props} />
}

function PublicFlowProgress({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn("my-16 portrait:my-10", className)} {...props} />
}

function PublicFlowActions({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn("mt-10 flex w-full flex-col gap-2 *:w-full", className)} {...props} />
}

function PublicFlowStep({ step, className, ...props }: ComponentPropsWithoutRef<'div'> & { step: number }) {
  const registerStep = useStepFocus(step)
  return <div ref={registerStep} tabIndex={-1} role="group" className={cn("min-w-0 scroll-mt-20 outline-none", className)} {...props} />
}

export const PublicFlow = Object.assign(PublicFlowRoot, {
  Actions: PublicFlowActions,
  Narrow: PublicFlowNarrow,
  Progress: PublicFlowProgress,
  Step: PublicFlowStep,
})
