export function focusFormField(id: string): void {
  requestAnimationFrame(() => {
    document.getElementById(id)?.focus()
  })
}
