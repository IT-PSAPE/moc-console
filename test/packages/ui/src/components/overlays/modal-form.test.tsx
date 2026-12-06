import { describe, expect, test, vi } from 'vitest'
import type { FormEvent, ReactElement } from 'react'
import { ModalForm } from '../../../../../../packages/ui/src/components/overlays/modal-form'

type FormProps = { onSubmit: (event: FormEvent<HTMLFormElement>) => void; noValidate: boolean }

describe('Modal.Form', () => {
    test('submits through the handler without a page navigation or a bubbled submit', () => {
        const onSubmit = vi.fn()
        const form = ModalForm({ onSubmit, children: null }) as ReactElement<FormProps>
        const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as FormEvent<HTMLFormElement>

        form.props.onSubmit(event)

        expect(event.preventDefault).toHaveBeenCalledOnce()
        expect(event.stopPropagation).toHaveBeenCalledOnce()
        expect(onSubmit).toHaveBeenCalledOnce()
    })

    test('leaves validation to the handler instead of browser bubbles', () => {
        const form = ModalForm({ onSubmit: vi.fn(), children: null }) as ReactElement<FormProps>

        expect(form.props.noValidate).toBe(true)
    })
})
