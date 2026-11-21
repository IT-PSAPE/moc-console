export function cloneElementTree(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement
  syncElementTree(source, clone)
  return clone
}

function syncElementTree(source: Element, clone: Element): void {
  if (source instanceof HTMLElement && clone instanceof HTMLElement) {
    copyComputedStyles(source, clone)
    syncFormValues(source, clone)
  }

  const sourceChildren = Array.from(source.children)
  const cloneChildren = Array.from(clone.children)

  sourceChildren.forEach((sourceChild, index) => {
    const cloneChild = cloneChildren[index]
    if (cloneChild) syncElementTree(sourceChild, cloneChild)
  })
}

function copyComputedStyles(source: HTMLElement, clone: HTMLElement): void {
  const computed = window.getComputedStyle(source)
  const cssText = Array.from(computed)
    .map((property) => `${property}:${computed.getPropertyValue(property)};`)
    .join('')
  clone.setAttribute('style', cssText)
}

function syncFormValues(source: HTMLElement, clone: HTMLElement): void {
  if (source instanceof HTMLInputElement && clone instanceof HTMLInputElement) {
    clone.value = source.value
    clone.setAttribute('value', source.value)
    clone.checked = source.checked
    return
  }

  if (source instanceof HTMLTextAreaElement && clone instanceof HTMLTextAreaElement) {
    clone.value = source.value
    clone.textContent = source.value
    return
  }

  if (source instanceof HTMLSelectElement && clone instanceof HTMLSelectElement) {
    clone.value = source.value
  }
}
