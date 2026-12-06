import { useCallback, useLayoutEffect, useRef } from 'react'

const focusableControls = [
  'input:not([type="hidden"]):not(:disabled):not([aria-hidden="true"]):not([tabindex="-1"])',
  'textarea:not(:disabled)', 'select:not(:disabled)', 'button:not(:disabled)',
  '[role="combobox"]:not([aria-disabled="true"])',
  '[role="checkbox"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
].join(', ')

export function useStepFocus(step: number): (element: HTMLDivElement | null) => void {
  const stepRef = useRef<HTMLDivElement | null>(null)
  const previousStep = useRef(step)

  useLayoutEffect(() => {
    if (previousStep.current === step) return
    previousStep.current = step
    const region = stepRef.current
    if (!region) return
    const control = region.querySelector<HTMLElement>(focusableControls)
    const target = control ?? region
    region.scrollIntoView({ block: 'start' })
    target.focus({ preventScroll: true })
  }, [step])

  return useCallback((element: HTMLDivElement | null): void => {
    stepRef.current = element
  }, [])
}
