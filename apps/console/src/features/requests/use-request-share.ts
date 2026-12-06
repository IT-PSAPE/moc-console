import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import type { Request } from '@moc/types/requests'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useWorkspace } from '@/lib/workspace-context'
import {
  buildRequestScreenshotFileName,
  buildRequestShareUrl,
  captureElementAsPngBlob,
  captureElementAsPngFile,
} from './request-share-utils'

type UseRequestShareOptions = {
  request: Request
  targetRef: RefObject<HTMLDivElement | null>
}

export function useRequestShare({ request, targetRef }: UseRequestShareOptions) {
  const { toast } = useFeedback()
  const copyResetTimeoutRef = useRef<number | null>(null)
  const [isSharingLink, setIsSharingLink] = useState(false)
  const [isSharingScreenshot, setIsSharingScreenshot] = useState(false)
  const [isCopyingScreenshot, setIsCopyingScreenshot] = useState(false)
  const [hasCopiedScreenshot, setHasCopiedScreenshot] = useState(false)
  const { currentWorkspaceId } = useWorkspace()
  const shareUrl = currentWorkspaceId ? buildRequestShareUrl(request.id, currentWorkspaceId) : null

  useEffect(() => {
    return () => {
      if (copyResetTimeoutRef.current !== null) {
        window.clearTimeout(copyResetTimeoutRef.current)
      }
    }
  }, [])

  const shareLink = useCallback(async () => {
    if (!shareUrl) return
    if (!navigator.share) {
      toast({
        title: 'Sharing is not supported here',
        description: 'This browser does not support the native share sheet.',
        variant: 'error',
      })
      return
    }

    setIsSharingLink(true)

    try {
      await navigator.share({
        title: request.title,
        text: request.title,
        url: shareUrl,
      })
    } catch (error) {
      if (!isShareCancelled(error)) {
        toast({
          title: "Couldn't share link",
          description: getErrorMessage(error, 'The request link could not be shared.'),
          variant: 'error',
        })
      }
    } finally {
      setIsSharingLink(false)
    }
  }, [request.title, shareUrl, toast])

  const shareScreenshot = useCallback(async () => {
    if (!navigator.share) {
      toast({
        title: 'Sharing is not supported here',
        description: 'This browser does not support the native share sheet.',
        variant: 'error',
      })
      return
    }

    const target = targetRef.current
    if (!target) {
      toast({
        title: "Couldn't share screenshot",
        description: 'The request details are not ready yet.',
        variant: 'error',
      })
      return
    }

    setIsSharingScreenshot(true)

    try {
      const file = await captureElementAsPngFile(target, buildRequestScreenshotFileName(request.title))

      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        toast({
          title: 'Image sharing is not supported here',
          description: 'This browser can share links, but not screenshot files.',
          variant: 'error',
        })
        return
      }

      await navigator.share({
        title: request.title,
        text: request.title,
        files: [file],
      })
    } catch (error) {
      if (!isShareCancelled(error)) {
        toast({
          title: "Couldn't share screenshot",
          description: getErrorMessage(error, 'The request screenshot could not be shared.'),
          variant: 'error',
        })
      }
    } finally {
      setIsSharingScreenshot(false)
    }
  }, [request.title, targetRef, toast])

  const copyScreenshot = useCallback(async () => {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      toast({
        title: 'Image copy is not supported here',
        description: 'This browser does not support copying images to the clipboard.',
        variant: 'error',
      })
      return
    }

    const target = targetRef.current
    if (!target) {
      toast({
        title: "Couldn't copy screenshot",
        description: 'The request details are not ready yet.',
        variant: 'error',
      })
      return
    }

    setIsCopyingScreenshot(true)

    try {
      const blob = await captureElementAsPngBlob(target)

      if (ClipboardItem.supports && !ClipboardItem.supports(blob.type)) {
        toast({
          title: 'Image copy is not supported here',
          description: `This browser does not support copying ${blob.type} to the clipboard.`,
          variant: 'error',
        })
        return
      }

      await navigator.clipboard.write([
        new ClipboardItem({
          [blob.type]: blob,
        }),
      ])

      if (copyResetTimeoutRef.current !== null) {
        window.clearTimeout(copyResetTimeoutRef.current)
      }

      setHasCopiedScreenshot(true)
      copyResetTimeoutRef.current = window.setTimeout(() => {
        setHasCopiedScreenshot(false)
        copyResetTimeoutRef.current = null
      }, 2000)
      toast({ title: 'Screenshot copied', variant: 'success' })
    } catch (error) {
      toast({
        title: "Couldn't copy screenshot",
        description: getErrorMessage(error, 'The request screenshot could not be copied.'),
        variant: 'error',
      })
    } finally {
      setIsCopyingScreenshot(false)
    }
  }, [targetRef, toast])

  return {
    state: {
      hasCopiedScreenshot,
      isSharing: isSharingLink || isSharingScreenshot,
      isCopyingScreenshot,
      isSharingLink,
      isSharingScreenshot,
    },
    actions: {
      copyScreenshot,
      shareLink,
      shareScreenshot,
    },
    meta: {
      shareUrl,
    },
  }
}

function isShareCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}
