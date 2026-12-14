/** Saves data as a file. The link is made and used on the page; nothing is
 * sent anywhere. The Content Security Policy does not let a page show a
 * `blob:` address as a picture, but saving one is allowed. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** Saves a text as a file. */
export function saveText(text: string, name: string) {
  saveBlob(new Blob([text], { type: 'text/plain' }), name)
}
