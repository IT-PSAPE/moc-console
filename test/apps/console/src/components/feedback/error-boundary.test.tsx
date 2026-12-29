import { expect, test, vi } from 'vitest'
import { ErrorBoundary } from '../../../../../../apps/console/src/components/feedback/error-boundary'

function boundaryAt(resetKey: string, error: Error | null) {
  const boundary = new ErrorBoundary({ children: 'page', resetKey })
  boundary.state = { error }
  const setState = vi.spyOn(boundary, 'setState').mockImplementation(() => undefined)
  return { boundary, setState }
}

test('moving to another address clears an error, so the next panel gets a fresh start', () => {
  const { boundary, setState } = boundaryAt('/scheduled-messages', new Error('The composer broke'))
  boundary.componentDidUpdate({ children: 'page', resetKey: '/scheduled-messages/new' })
  expect(setState).toHaveBeenCalledWith({ error: null })
})

test('an update at the same address keeps the error on screen', () => {
  const { boundary, setState } = boundaryAt('/scheduled-messages', new Error('The list broke'))
  boundary.componentDidUpdate({ children: 'page', resetKey: '/scheduled-messages' })
  expect(setState).not.toHaveBeenCalled()
})
