import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const root = join(import.meta.dirname, '../../../..')
const sources = ['apps/console/src', 'apps/request/src', 'apps/broadcast/src', 'packages/ui/src']
  .flatMap((folder) => readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).map((file) => join(folder, file)))
  .filter((file) => file.endsWith('.tsx') || file.endsWith('.ts'))
  .map((file) => ({ file, lines: readFileSync(join(root, file), 'utf8').split('\n') }))

function linesMatching(pattern: RegExp): string[] {
  return sources.flatMap(({ file, lines }) => lines.flatMap((line, index) => pattern.test(line) ? [`${file}:${index + 1}`] : []))
}

// Each rule is written out in docs/design-system.md.
test.each([
  ['layers use the named z-index steps, never a number of their own', /\bz-\[\d+\]/],
  ['no text is smaller than 12px', /\btext-\[(?:(?:[0-9]|1[01])(?:\.\d+)?px|0?\.(?:[0-6]\d*|7[0-4]\d*)rem)\]/],
  ['viewport variants are the shared desktop-first ones', /[\s"'`](?:mobile|sm|md|lg|xl|2xl):[a-z[-]/],
  ['reduced motion is handled once, in motion.css', /\bmotion-(?:reduce|safe):/],
])('%s', (_rule, pattern) => {
  expect(linesMatching(pattern)).toEqual([])
})

test('a transition list names scale, rotate and translate, which `transform` does not cover', () => {
  const moving = /["'\s]transition-\[(?=[^\]]*\btransform\b)(?![^\]]*\b(?:scale|rotate|translate)\b)[^\]]*\]/
  const files = sources.filter(({ lines }) => lines.some((line) => moving.test(line)) && !lines.some((line) => line.includes('[transform:')))
  expect(files.map(({ file }) => file)).toEqual([])
})
