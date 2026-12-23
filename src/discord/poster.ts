import {
  MessageFlags,
  type ActionRowBuilder,
  type ButtonBuilder,
  type Client,
  type ContainerBuilder,
  type EmbedBuilder,
} from 'discord.js'
import { logger } from '../logger.ts'

let client: Client | null = null

/** Set once at startup, so the poller can post without importing Discord wiring. */
export function setPosterClient(next: Client): void {
  client = next
}

/**
 * One post, in whichever form its renderer produced.
 *
 * Two shapes rather than one because Discord will not mix them: a message
 * sent with `IsComponentsV2` may carry no `content` and no `embeds`, so the
 * choice has to be made before the message is built, not after.
 */
export type Post =
  | {
      readonly kind: 'embed'
      readonly embed: EmbedBuilder
      readonly components?: readonly ActionRowBuilder<ButtonBuilder>[]
    }
  | {
      readonly kind: 'container'
      readonly container: ContainerBuilder
      /** Pictures the container shows as `attachment://name`. */
      readonly files?: readonly { readonly name: string; readonly attachment: Buffer }[]
    }

export interface PostOptions {
  /** Reply to this message in the same channel. A deleted one is ignored, not an error. */
  readonly replyTo?: string | null
}

/**
 * Send a rendered post to a channel. Returns the sent message's id, or null
 * when nothing was delivered — so `if (await post(...))` still reads as "it went".
 */
export async function post(
  channelId: string,
  payload: Post,
  options: PostOptions = {},
): Promise<string | null> {
  if (!client) {
    logger.warn('no Discord client set; nothing posted')
    return null
  }

  try {
    const channel = await client.channels.fetch(channelId)
    if (!channel?.isTextBased() || !channel.isSendable()) {
      logger.warn({ channelId }, 'report channel is not a sendable text channel')
      return null
    }

    const reply = options.replyTo
      ? { reply: { messageReference: options.replyTo, failIfNotExists: false } }
      : {}
    const sent =
      payload.kind === 'embed'
        ? await channel.send({
            embeds: [payload.embed],
            components: payload.components ? [...payload.components] : undefined,
            ...reply,
          })
        : await channel.send({
            components: [payload.container],
            files: [...(payload.files ?? [])],
            flags: MessageFlags.IsComponentsV2,
            ...reply,
          })

    return sent.id
  } catch (error) {
    logger.error({ error, channelId, kind: payload.kind }, 'failed to post to the report channel')
    return null
  }
}

/** The long-standing shorthand. Every embed-only caller still uses this. */
export const postEmbed = (channelId: string, embed: EmbedBuilder): Promise<string | null> =>
  post(channelId, { kind: 'embed', embed })

/**
 * The same rendered post, shaped for a slash-command reply.
 *
 * `editReply` and `channel.send` take the same two shapes but through
 * different option types, and the Components V2 flag has to travel with the
 * message either way.
 */
export function replyOptions(payload: Post): {
  embeds?: EmbedBuilder[]
  components?: Array<ContainerBuilder | ActionRowBuilder<ButtonBuilder>>
  files?: { name: string; attachment: Buffer }[]
  flags?: MessageFlags.IsComponentsV2
} {
  switch (payload.kind) {
    case 'embed':
      return {
        embeds: [payload.embed],
        ...(payload.components ? { components: [...payload.components] } : {}),
      }
    case 'container':
      return {
        components: [payload.container],
        ...(payload.files ? { files: [...payload.files] } : {}),
        flags: MessageFlags.IsComponentsV2,
      }
  }
}

/**
 * The same rendered post shaped for editing an existing reply (for example,
 * when a pager button switches lineup variants). Clearing `attachments: []`
 * drops the lineup PNG that `/stack` replies carried before the card went
 * all-components, so paging an old reply leaves no stale picture behind.
 */
export function editReplyOptions(payload: Post): ReturnType<typeof replyOptions> & {
  attachments: []
} {
  const base = replyOptions(payload)
  return {
    ...base,
    ...(payload.kind === 'embed' && !payload.components ? { components: [] } : {}),
    attachments: [],
  }
}
