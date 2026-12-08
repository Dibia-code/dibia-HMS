// Rules for photos and videos a lab scientist attaches to a result.
// Demo Hospital keeps these as Blobs in the browser, so sizes stay modest.
export const RESULT_MEDIA_MAX_FILES = 6
export const RESULT_MEDIA_MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const RESULT_MEDIA_MAX_VIDEO_BYTES = 50 * 1024 * 1024
export const RESULT_MEDIA_ACCEPT = 'image/*,video/*'

export function resultMediaKind(type = '') {
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('video/')) return 'video'
  return null
}

export function resultMediaProblem(file) {
  if (!file) return 'Choose a photo or video.'
  const kind = resultMediaKind(file.type)
  if (!kind) return 'Only photos and videos can be attached.'
  const limit = kind === 'image' ? RESULT_MEDIA_MAX_IMAGE_BYTES : RESULT_MEDIA_MAX_VIDEO_BYTES
  if (file.size > limit) return `${kind === 'image' ? 'Photos' : 'Videos'} must be ${limit / 1024 / 1024} MB or smaller.`
  return null
}

export function fileSize(bytes = 0) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
