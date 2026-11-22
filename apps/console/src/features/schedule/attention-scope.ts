export type AttentionScope = 'all' | 'attention'

export const attentionScopeKey = 'workView'

export const attentionScopeOptions: { value: AttentionScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'attention', label: 'Attention' },
]

/** Reads the URL-backed scope; anything unrecognised is the default, All. */
export function readAttentionScope(raw: string | null): AttentionScope {
  return raw === 'attention' ? 'attention' : 'all'
}

/** The query change for a scope: All is the default and leaves no trace in the URL. */
export function writeAttentionScope(value: string): string | null {
  return readAttentionScope(value) === 'all' ? null : 'attention'
}
