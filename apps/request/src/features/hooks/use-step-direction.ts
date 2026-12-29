import { useState } from 'react'

type StepDirection = 'none' | 'forward' | 'back'

/** Which way the flow just moved, so the next step can arrive from that side. The first step does not move. */
export function useStepDirection(step: number): StepDirection {
  const [current, setCurrent] = useState<{ step: number; direction: StepDirection }>({ step, direction: 'none' })
  if (current.step === step) return current.direction

  const direction = step > current.step ? 'forward' : 'back'
  setCurrent({ step, direction })
  return direction
}
