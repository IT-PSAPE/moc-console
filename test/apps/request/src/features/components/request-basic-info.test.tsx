import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { RequestBasicInfo } from '../../../../../../apps/request/src/features/components/request-basic-info'
import { OverlayProvider } from '../../../../../../packages/ui/src/components/overlays/overlay-provider'
import type { RequestCategoryOption } from '../../../../../../apps/request/src/types/tracking'

const data = {
  title: '', requestedBy: '', dueDate: '', category: '', who: '', what: '',
  whenText: '', whereText: '', why: '', how: '', flow: '',
}

function renderRequestBasicInfo(categoryUnavailable: boolean, categoryPlaceholder: string, categories: RequestCategoryOption[] = [], category = '') {
  return renderToStaticMarkup(createElement(OverlayProvider, null, createElement(RequestBasicInfo, {
    data: { ...data, category },
    categories,
    categoryUnavailable,
    categoryPlaceholder,
    onChange: () => undefined,
    errors: {},
  })))
}

describe('RequestBasicInfo category field', () => {
  test('shows a loading placeholder and disables the empty category selector', () => {
    const markup = renderRequestBasicInfo(true, 'Loading categories…')

    expect(markup).toContain('Loading categories…')
    expect(markup).toContain('disabled=""')
  })

  test('shows an unavailable placeholder and disables the selector after a category error', () => {
    const markup = renderRequestBasicInfo(true, 'Categories unavailable')

    expect(markup).toContain('Categories unavailable')
    expect(markup).toContain('disabled=""')
  })

  test('offers the normal category prompt when options are available', () => {
    const markup = renderRequestBasicInfo(false, 'Select a category', [{ value: 'general', label: 'General' }])

    expect(markup).toContain('Select a category')
    expect(markup).not.toContain('disabled=""')
  })

  test('associates a retired category error with the visibly labeled selector', () => {
    const markup = renderRequestBasicInfo(false, 'Select a category', [{ value: 'general', label: 'General' }], 'retired')
    const trigger = markup.match(/<button[^>]*\bid="category"[^>]*>/)?.[0]

    expect(markup).toContain('for="category"')
    expect(trigger).toContain('aria-label="Category"')
    expect(trigger).toContain('aria-invalid="true"')
    expect(trigger).toContain('aria-describedby="category-error"')
    expect(markup).toContain('id="category-error"')
    expect(markup).toContain('retired (unavailable)')
  })
})
