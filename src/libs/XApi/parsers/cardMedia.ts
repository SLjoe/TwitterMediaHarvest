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

const isCardPhotoUrl = (value: unknown): value is string =>
  isCdnUrl(value, 'pbs.twimg.com') &&
  /^\/(?:card_img|media)\//.test(new URL(value).pathname)

const readUnifiedMedia = (value: unknown): XApi.Media[] => {
  if (!isRecord(value) || typeof value.string_value !== 'string') return []

  let data: unknown
  try {
    data = JSON.parse(value.string_value)
  } catch {
    return []
  }

  if (!isRecord(data) || !isRecord(data.media_entities)) return []
  return Object.values(data.media_entities).flatMap((media): XApi.Media[] => {
    if (
      isRecord(media) &&
      media.type === 'photo' &&
      isCardPhotoUrl(media.media_url_https)
    ) {
      const status = isRecord(media.ext_media_availability)
        ? media.ext_media_availability.status
        : undefined
      if (status === 'Unavailable') return []
      return [
        {
          type: 'photo',
          media_url_https: media.media_url_https,
          ext_alt_text:
            typeof media.ext_alt_text === 'string'
              ? media.ext_alt_text
              : undefined,
        },
      ]
    }
    return readVideo(media)
  })
}

const summaryImageKeys = [
  'summary_photo_image_original',
  'photo_image_full_size_original',
  'thumbnail_image_original',
  'summary_photo_image_x_large',
  'photo_image_full_size_x_large',
  'thumbnail_image_x_large',
  'summary_photo_image_large',
  'photo_image_full_size_large',
  'thumbnail_image_large',
  'summary_photo_image',
  'photo_image_full_size',
  'thumbnail_image',
]

const readSummaryPhoto = (
  bindings: Map<string, unknown>
): XApi.ImageMedia[] => {
  const altText = bindings.get('summary_photo_image_alt_text')
  for (const key of summaryImageKeys) {
    const binding = bindings.get(key)
    if (!isRecord(binding) || !isRecord(binding.image_value)) continue
    const url = binding.image_value.url
    if (!isCardPhotoUrl(url)) continue
    return [
      {
        type: 'photo',
        media_url_https: url,
        ext_alt_text:
          isRecord(altText) && typeof altText.string_value === 'string'
            ? altText.string_value
            : undefined,
      },
    ]
  }
  return []
}

/** X supplies card assets separately from the external destination URL. */
export const readCardMedia = (card: unknown): XApi.Media[] => {
  if (!isRecord(card)) return []
  const { name, binding_values: values } = isRecord(card.legacy)
    ? card.legacy
    : card
  const bindings = Array.isArray(values)
    ? new Map<string, unknown>(
        values.flatMap(binding =>
          isRecord(binding) && typeof binding.key === 'string'
            ? [[binding.key, binding.value]]
            : []
        )
      )
    : new Map(isRecord(values) ? Object.entries(values) : [])

  if (name === 'summary' || name === 'summary_large_image')
    return readSummaryPhoto(bindings)
  return readUnifiedMedia(bindings.get('unified_card'))
}
