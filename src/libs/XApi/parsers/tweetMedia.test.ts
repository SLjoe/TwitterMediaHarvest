import { parseMedias, parseTweetMedias } from './tweetMedia'

describe('parseTweetMedias website card fallback', () => {
  const mp4 = 'https://video.twimg.com/video.mp4?tag=14'
  const media = {
    type: 'video',
    media_url_https: 'https://pbs.twimg.com/amplify_video_thumb/video.jpg',
    video_info: { variants: [{ content_type: 'video/mp4', url: mp4 }] },
  }
  const card = (stringValue: string) => ({
    legacy: {
      binding_values: [
        { key: 'unified_card', value: { string_value: stringValue } },
      ],
    },
  })
  const wrap = (mediaEntity: unknown) =>
    card(JSON.stringify({ media_entities: { '13_1': mediaEntity } }))

  it('uses a valid MP4 even when the card lacks a thumbnail', () => {
    const result = parseTweetMedias(
      [],
      wrap({ ...media, media_url_https: null })
    )
    expect(result.videos.map(video => video.getVariantUrl('orig'))).toEqual([
      mp4,
    ])
    expect(result.images).toEqual([])
  })

  it('prefers standard attachments when present', () => {
    const photo = 'https://pbs.twimg.com/media/photo.jpg'
    const result = parseTweetMedias(
      [{ type: 'photo', media_url_https: photo }],
      wrap(media)
    )
    expect(result.videos).toEqual([])
    expect(result.images.map(image => image.mapBy(props => props.url))).toEqual(
      [photo]
    )
  })

  it.each([
    { name: 'a photo preview', input: wrap({ ...media, type: 'photo' }) },
    { name: 'malformed card JSON', input: card('{') },
    { name: 'malformed media', input: wrap(null) },
    {
      name: 'a video marked unavailable',
      input: wrap({
        ...media,
        ext_media_availability: { status: 'Unavailable' },
      }),
    },
    {
      name: 'a playlist without an MP4',
      input: wrap({
        ...media,
        video_info: {
          variants: [
            {
              content_type: 'application/x-mpegURL',
              url: 'https://video.twimg.com/video.m3u8',
            },
          ],
        },
      }),
    },
    {
      name: 'an MP4 on another host',
      input: wrap({
        ...media,
        video_info: {
          variants: [
            {
              content_type: 'video/mp4',
              url: 'https://video.twimg.com.example.com/video.mp4',
            },
          ],
        },
      }),
    },
  ])('returns no media for $name', ({ input }) => {
    expect(parseTweetMedias([], input)).toEqual({ images: [], videos: [] })
  })
})

describe('parseMedias alt text parsing', () => {
  const gifVariants = [
    { bitrate: 0, content_type: 'video/mp4', url: 'https://foo.bar/c.mp4' },
  ] satisfies XApi.VideoVariant[]

  it.each([
    [
      'photo with alt text',
      {
        type: 'photo',
        media_url_https: 'https://foo.bar/a.png',
        ext_alt_text: 'a photo',
      },
      ['a photo'],
      [],
    ],
    [
      'photo without alt text',
      { type: 'photo', media_url_https: 'https://foo.bar/b.png' },
      [undefined],
      [],
    ],
    [
      'photo with null alt text',
      {
        type: 'photo',
        media_url_https: 'https://foo.bar/b.png',
        ext_alt_text: null,
      },
      [undefined],
      [],
    ],
    [
      'photo with empty alt text',
      {
        type: 'photo',
        media_url_https: 'https://foo.bar/b.png',
        ext_alt_text: '',
      },
      [undefined],
      [],
    ],
    [
      'video without alt text',
      {
        type: 'video',
        media_url_https: 'https://foo.bar/v.jpg',
        video_info: { variants: gifVariants },
      },
      [undefined],
      [undefined],
    ],
    [
      'gif with alt text',
      {
        type: 'animated_gif',
        media_url_https: 'https://foo.bar/c.jpg',
        ext_alt_text: 'a gif',
        video_info: { variants: gifVariants },
      },
      ['a gif'],
      ['a gif'],
    ],
  ] satisfies [
    string,
    XApi.Media,
    (string | undefined)[],
    (string | undefined)[],
  ][])('maps ext_alt_text to altText: %s', (_, media, imageAlts, videoAlts) => {
    const result = parseMedias([media])

    expect(result.images.map(m => m.mapBy(p => p.altText))).toEqual(imageAlts)
    expect(result.videos.map(m => m.mapBy(p => p.altText))).toEqual(videoAlts)
  })
})

describe('parseMedias availability parsing', () => {
  it('marks media unavailable when ext_media_availability.status === "Unavailable"', () => {
    const medias = [
      {
        type: 'photo',
        media_url_https: 'https://foo.bar/avail.png',
      },
      {
        type: 'photo',
        media_url_https: 'https://foo.bar/unavail.png',
        ext_media_availability: {
          reason: 'Dmcaed',
          status: 'Unavailable',
        },
      },
      {
        type: 'video',
        media_url_https: 'https://foo.bar/video.mp4',
        video_info: {
          variants: [
            {
              bitrate: 100,
              content_type: 'video/mp4',
              url: 'https://foo.bar/video.mp4',
            },
          ],
        },
      },
      {
        type: 'video',
        media_url_https: 'https://foo.bar/video_unavail.mp4',
        video_info: {
          variants: [
            {
              bitrate: 50,
              content_type: 'video/mp4',
              url: 'https://foo.bar/video_unavail.mp4',
            },
          ],
        },
        ext_media_availability: { status: 'Unavailable' },
      },
    ] satisfies XApi.Media[]

    const result = parseMedias(medias)

    const imageAvailabilities = result.images.map(m =>
      m.mapBy(p => p.available)
    )
    const videoAvailabilities = result.videos.map(m =>
      m.mapBy(p => p.available)
    )

    // Images includes video thumbnails, so expect 4 image entries (2 photos + 2 thumbnails)
    expect(imageAvailabilities).toEqual([true, false, true, false])
    expect(videoAvailabilities).toEqual([true, false])
  })
})
