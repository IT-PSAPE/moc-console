import { Toast as BaseToast } from '@base-ui/react/toast'
import type { ReactNode } from 'react'
import { FeedbackRoot } from './feedback-root'

export { useFeedback } from './feedback-context'

export function FeedbackProvider({ children }: { children: ReactNode }) {
    return (
        // Keep every retained notice actionable; the viewport bounds visible height and scrolls.
        <BaseToast.Provider timeout={4000} limit={Number.MAX_SAFE_INTEGER}>
            <FeedbackRoot>{children}</FeedbackRoot>
        </BaseToast.Provider>
    )
}
