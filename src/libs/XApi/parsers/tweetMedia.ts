/**
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { TweetMedia } from '#domain/valueObjects/tweetMedia'
import { readCardVideos } from './videoCard'

type MediaCollection = { images: TweetMedia[]; videos: TweetMedia[] }

export const parseTweetMedias = (
  medias: XApi.Media[],
  card: unknown,
  readQuote?: () => MediaCollection | undefined
): MediaCollection => {
  const own = parseMedias(medias.length ? medias : readCardVideos(card))
  if (own.images.length || own.videos.length) return own

  const quoted = readQuote?.()
  if (!quoted?.videos.some(video => video.isAvailable)) return own
  return {
    videos: quoted.videos,
    images: quoted.images.filter(image => image.isThumbnail),
  }
}

export const parseMedias = (medias: XApi.Media[]): MediaCollection => {
  const images: TweetMedia[] = []
  const videos: TweetMedia[] = []

  for (const media of medias) {
    const mediaProps = {
      available: media.ext_media_availability?.status !== 'Unavailable',
      ...altTextProp(media),
    }
    if (media.media_url_https) {
      images.push(
        new TweetMedia({
          index: images.length,
          type: media.type === 'photo' ? 'photo' : 'thumbnail',
          url: media.media_url_https,
          ...mediaProps,
        })
      )
    }

    const url = isVideoMedia(media) ? parseBestVideoVariant(media) : undefined
    if (url) {
      videos.push(
        new TweetMedia({
          index: videos.length,
          type: 'video',
          url,
          ...mediaProps,
        })
      )
    }
  }
  return { images, videos }
}

// Spread only when present so props stay unchanged for media without alt text
const altTextProp = (media: XApi.Media) =>
  media.ext_alt_text ? { altText: media.ext_alt_text } : {}

const parseBestVideoVariant = (media: XApi.VideoMedia): string | undefined => {
  let best: XApi.Mp4Variant | undefined
  for (const variant of media.video_info?.variants ?? []) {
    if (
      isMp4(variant) &&
      (!best || (variant.bitrate ?? 0) >= (best.bitrate ?? 0))
    )
      best = variant
  }
  return best?.url
}

const isVideoMedia = (media: XApi.Media): media is XApi.VideoMedia =>
  media.type === 'animated_gif' || media.type === 'video'

const isMp4 = (variant: XApi.VideoVariant): variant is XApi.Mp4Variant =>
  variant.content_type === 'video/mp4'
