/**
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCdnUrl = (
  value: unknown,
  host: string,
  extension?: string
): value is string => {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const url = new URL(value)
  return (
    url.origin === `https://${host}` &&
    !url.username &&
    !url.password &&
    (!extension || url.pathname.endsWith(extension))
  )
}

const readMp4 = (variant: unknown): XApi.Mp4Variant[] => {
  if (
    !isRecord(variant) ||
    variant.content_type !== 'video/mp4' ||
    !isCdnUrl(variant.url, 'video.twimg.com', '.mp4')
  )
    return []

  return [
    {
      content_type: 'video/mp4',
      url: variant.url,
      bitrate: typeof variant.bitrate === 'number' ? variant.bitrate : 0,
    },
  ]
}

const readVideo = (media: unknown): XApi.VideoMedia[] => {
  if (
    !isRecord(media) ||
    (media.type !== 'video' && media.type !== 'animated_gif') ||
    !isRecord(media.video_info) ||
    !Array.isArray(media.video_info.variants)
  )
    return []
  if (
    isRecord(media.ext_media_availability) &&
    media.ext_media_availability.status === 'Unavailable'
  )
    return []

  const variants = media.video_info.variants.flatMap(readMp4)
  if (!variants.length) return []

  return [
    {
      type: media.type,
      media_url_https: isCdnUrl(media.media_url_https, 'pbs.twimg.com')
        ? media.media_url_https
        : undefined,
      ext_alt_text:
        typeof media.ext_alt_text === 'string' ? media.ext_alt_text : undefined,
      video_info: { variants },
    },
  ]
}

/** A unified card's media is independent of its external destination URL. */
export const readCardVideos = (card: unknown): XApi.VideoMedia[] => {
  if (!isRecord(card) || !isRecord(card.legacy)) return []

  const bindings = card.legacy.binding_values
  if (!Array.isArray(bindings)) return []
  const binding = bindings.find(
    item => isRecord(item) && item.key === 'unified_card'
  )
  const value: unknown = binding?.value
  if (!isRecord(value) || typeof value.string_value !== 'string') return []

  let data: unknown
  try {
    data = JSON.parse(value.string_value)
  } catch {
    return []
  }

  if (!isRecord(data) || !isRecord(data.media_entities)) return []
  return Object.values(data.media_entities).flatMap(readVideo)
}
