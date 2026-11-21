import { expect, test } from 'vitest'
import { appTitle, formatDocumentTitle, getRouteTitle } from '../../../../../apps/console/src/lib/route-titles'

test('names collection and detail routes', () => {
    expect(getRouteTitle('/requests')).toEqual({ title: 'Requests', usesRecordTitle: false })
    expect(getRouteTitle('/requests/abc')).toEqual({ title: 'Request', usesRecordTitle: true })
    expect(getRouteTitle('/checklists/templates')).toEqual({ title: 'Checklist templates', usesRecordTitle: false })
    expect(getRouteTitle('/checklists/run-1')).toEqual({ title: 'Checklist', usesRecordTitle: true })
    expect(getRouteTitle('/streams/meeting/7')).toEqual({ title: 'Meeting', usesRecordTitle: true })
})

test('falls back to the app name for unknown routes', () => {
    expect(getRouteTitle('/nowhere')).toEqual({ title: appTitle, usesRecordTitle: false })
})

test('formats the document title with the app name last', () => {
    expect(formatDocumentTitle('Requests')).toBe('Requests · MOC Console')
    expect(formatDocumentTitle('Studio request')).toBe('Studio request · MOC Console')
    expect(formatDocumentTitle(appTitle)).toBe(appTitle)
})
