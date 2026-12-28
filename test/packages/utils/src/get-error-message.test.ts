import { expect, test } from 'vitest'
import { getErrorMessage } from '../../../../packages/utils/src/get-error-message'

const fallback = "Couldn't save. Try again."

test('shows a message that was written for people', () => {
    expect(getErrorMessage(new Error(' The booking has changed. '), fallback)).toBe('The booking has changed.')
    expect(getErrorMessage(new TypeError('Use a public HTTPS image address.'), fallback)).toBe('Use a public HTTPS image address.')
    expect(getErrorMessage({ message: '', details: 'The name is taken.' }, fallback)).toBe('The name is taken.')
    expect(getErrorMessage('The name is taken.', fallback)).toBe('The name is taken.')
})

test.each([
    new TypeError("Cannot read properties of null (reading 'id')"),
    new TypeError('undefined is not an object'),
    new TypeError('Failed to fetch'),
    new TypeError('Load failed'),
    new TypeError('NetworkError when attempting to fetch resource.'),
    new ReferenceError('total is not defined'),
    new SyntaxError('Unexpected token < in JSON'),
    new Error('  '),
    null,
])('replaces technical or missing wording: %s', error => {
    expect(getErrorMessage(error, fallback)).toBe(fallback)
})
