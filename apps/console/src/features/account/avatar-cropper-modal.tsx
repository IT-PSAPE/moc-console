import type { RefObject } from 'react'
import { Button } from '@moc/ui/components/controls/button'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { Modal } from '@moc/ui/components/overlays/modal'
import { Input } from '@moc/ui/components/form/input'
import { Fieldset } from '@moc/ui/components/form/fieldset'
import { Alert } from '@moc/ui/components/feedback/alert'
import { AVATAR_CROP_VIEWPORT, useAvatarCropper } from './use-avatar-cropper'

type AvatarCropperModalProps = {
    open: boolean
    file: File | null
    onCancel: () => void
    onConfirm: (blob: Blob) => Promise<void> | void
    onPickPhoto: () => void
    pickerButtonRef: RefObject<HTMLButtonElement | null>
    error?: { title: string; description: string } | null
}

export function AvatarCropperModal({ open, file, onCancel, onConfirm, onPickPhoto, pickerButtonRef, error }: AvatarCropperModalProps) {
    const cropper = useAvatarCropper(file, onConfirm)
    const { isExporting, natural, objectUrl, offset, scale, decodeError } = cropper.state
    const saveError = error ?? cropper.state.error

    function handleOpenChange(nextOpen: boolean): void {
        if (!nextOpen) onCancel()
    }

    return (
        <Modal open={open} onOpenChange={handleOpenChange}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.FullScreenPanel finalFocus={pickerButtonRef}>
                        <Modal.Header>
                            <div className="flex flex-col gap-0.5">
                                <Label.md>Adjust your photo</Label.md>
                                {natural && <Paragraph.xs className="text-tertiary">
                                    Drag to reposition, or use the arrow keys when the photo is focused. Use the slider to zoom.
                                </Paragraph.xs>}
                            </div>
                        </Modal.Header>
                        <Modal.Content aria-busy={isExporting}>
                            {decodeError ? <Alert {...decodeError} variant="error" /> : (
                                <>
                                    {!natural && <Paragraph.xs className="text-tertiary" role="status">Loading photo…</Paragraph.xs>}
                                    <Fieldset disabled={isExporting}>
                                        <div className="flex flex-col items-center gap-4">
                                            <Button.Unstyled
                                                type="button"
                                                aria-label="Position photo. Use arrow keys to move it; hold Shift for larger movements."
                                                className="relative overflow-hidden rounded-full bg-secondary touch-none cursor-grab select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand active:cursor-grabbing"
                                                style={{ width: AVATAR_CROP_VIEWPORT, height: AVATAR_CROP_VIEWPORT }}
                                                disabled={!natural}
                                                onPointerDown={cropper.actions.startDrag}
                                                onPointerMove={cropper.actions.drag}
                                                onPointerUp={cropper.actions.stopDrag}
                                                onPointerCancel={cropper.actions.stopDrag}
                                                onKeyDown={cropper.actions.handlePositionKeyDown}
                                            >
                                                {objectUrl && (
                                                    <img
                                                        key={objectUrl}
                                                        src={objectUrl}
                                                        alt=""
                                                        width={natural?.w ?? AVATAR_CROP_VIEWPORT}
                                                        height={natural?.h ?? AVATAR_CROP_VIEWPORT}
                                                        onLoad={cropper.actions.loadImage}
                                                        onError={cropper.actions.failImage}
                                                        draggable={false}
                                                        className="absolute top-0 left-0 max-w-none origin-top-left"
                                                        style={natural ? {
                                                            width: natural.w,
                                                            height: natural.h,
                                                            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                                                            transformOrigin: '0 0',
                                                        } : undefined}
                                                    />
                                                )}
                                            </Button.Unstyled>
                                            <Input
                                                name="avatar-zoom"
                                                type="range"
                                                min={cropper.meta.minScale}
                                                max={cropper.meta.maxScale}
                                                step={(cropper.meta.maxScale - cropper.meta.minScale) / 100 || 0.01}
                                                value={scale}
                                                disabled={!natural || isExporting}
                                                onChange={cropper.actions.changeZoom}
                                                style="ghost"
                                                className="w-full max-w-xs accent-background-brand_solid"
                                                aria-label="Zoom"
                                            />
                                        </div>
                                    </Fieldset>
                                </>
                            )}
                        </Modal.Content>
                        <Modal.Footer feedback={saveError && <Alert {...saveError} variant="error" />}>
                            <Button variant="ghost" onClick={onCancel} disabled={isExporting}>Cancel</Button>
                            <Button onClick={natural ? cropper.actions.confirm : onPickPhoto} disabled={isExporting}>
                                {isExporting ? 'Saving…' : natural ? 'Use photo' : 'Choose another photo'}
                            </Button>
                        </Modal.Footer>
                    </Modal.FullScreenPanel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
