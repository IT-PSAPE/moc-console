import { Button } from '@moc/ui/components/controls/button'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { Dropdown } from '@moc/ui/components/overlays/dropdown'
import type { Request } from '@moc/types/requests'
import { Check, Copy, ImageSquare as MediaImagePlus, ShareNetwork as ShareAndroid } from '@moc/ui/icons'
import {
  createContext,
  useContext,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react'
import { useRequestShare } from './use-request-share'

type RequestShareActionsRootProps = {
  children: ReactNode
  request: Request
  targetRef: RefObject<HTMLDivElement | null>
}

type RequestShareActionsContextValue = ReturnType<typeof useRequestShare>
type IconVariant = ComponentProps<typeof Button.Icon>['variant']
type IconSize = ComponentProps<typeof Button.Icon>['size']

const RequestShareActionsContext = createContext<RequestShareActionsContextValue | null>(null)
const shareLabels = {
  link: 'Share request link',
  screenshot: 'Share request screenshot',
  copy: 'Copy request screenshot',
}

function Root({ children, request, targetRef }: RequestShareActionsRootProps) {
  const value = useRequestShare({ request, targetRef })
  return <RequestShareActionsContext value={value}>{children}</RequestShareActionsContext>
}

function LinkButton({ variant = 'secondary', size }: { variant?: IconVariant; size?: IconSize }) {
  const { actions, state } = useRequestShareActionsContext()

  return (
    <Button.Icon
      variant={variant}
      size={size}
      icon={state.isSharingLink ? <Spinner size="sm" /> : <ShareAndroid />}
      onClick={actions.shareLink}
      disabled={state.isSharing}
      aria-label={shareLabels.link}
    />
  )
}

function ScreenshotButton({ variant = 'secondary', size }: { variant?: IconVariant; size?: IconSize }) {
  const { actions, state } = useRequestShareActionsContext()

  return (
    <Button.Icon
      variant={variant}
      size={size}
      icon={state.isSharingScreenshot ? <Spinner size="sm" /> : <MediaImagePlus />}
      onClick={actions.shareScreenshot}
      disabled={state.isSharing}
      aria-label={shareLabels.screenshot}
    />
  )
}

function CopyButton({ variant = 'secondary', size }: { variant?: IconVariant; size?: IconSize }) {
  const { actions, state } = useRequestShareActionsContext()

  return (
    <Button.Icon
      variant={variant}
      size={size}
      icon={
        state.isCopyingScreenshot
          ? <Spinner size="sm" />
          : state.hasCopiedScreenshot
            ? <Check className="text-success" />
            : <Copy />
      }
      onClick={actions.copyScreenshot}
      disabled={state.isSharing || state.isCopyingScreenshot}
      aria-label={shareLabels.copy}
      title={shareLabels.copy}
    />
  )
}

function MenuItems() {
  const { actions, state } = useRequestShareActionsContext()

  return (
    <>
      <Dropdown.Item onSelect={actions.shareLink} disabled={state.isSharing}>
        <ShareAndroid className="size-4" />{shareLabels.link}
      </Dropdown.Item>
      <Dropdown.Item onSelect={actions.shareScreenshot} disabled={state.isSharing}>
        <MediaImagePlus className="size-4" />{shareLabels.screenshot}
      </Dropdown.Item>
      <Dropdown.Item onSelect={actions.copyScreenshot} disabled={state.isSharing || state.isCopyingScreenshot}>
        <Copy className="size-4" />{shareLabels.copy}
      </Dropdown.Item>
    </>
  )
}

function useRequestShareActionsContext() {
  const context = useContext(RequestShareActionsContext)

  if (!context) {
    throw new Error('RequestShareActions components must be used within RequestShareActions.Root.')
  }

  return context
}

export const RequestShareActions = {
  CopyButton,
  Root,
  LinkButton,
  MenuItems,
  ScreenshotButton,
}
