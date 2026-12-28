import type { ComponentPropsWithoutRef, ElementType } from "react"
import { cn } from "@moc/utils/cn"
import { useStepDirection } from '../hooks/use-step-direction'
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
  return <div className={cn("my-8 portrait:my-6", className)} {...props} />
}

function PublicFlowActions({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn("mt-6 flex w-full flex-col gap-2 *:w-full", className)} {...props} />
}

const stepEntranceClassName = {
  none: undefined,
  forward: 'animate-slide-in [--enter-x:1.5rem] [--enter-y:0]',
  back: 'animate-slide-in [--enter-x:-1.5rem] [--enter-y:0]',
}

function PublicFlowStep({ step, className, children, ...props }: ComponentPropsWithoutRef<'div'> & { step: number }) {
  const registerStep = useStepFocus(step)
  const direction = useStepDirection(step)
  return (
    <div ref={registerStep} tabIndex={-1} role="group" className={cn("min-w-0 scroll-mt-20 outline-none", className)} {...props}>
      <div key={step} className={stepEntranceClassName[direction]}>{children}</div>
    </div>
  )
}

export const PublicFlow = Object.assign(PublicFlowRoot, {
  Actions: PublicFlowActions,
  Narrow: PublicFlowNarrow,
  Progress: PublicFlowProgress,
  Step: PublicFlowStep,
})
