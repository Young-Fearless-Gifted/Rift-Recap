import {
  AttachmentBuilder,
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
 * Three shapes rather than one because Discord will not mix them: a message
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
      /** Attachments the container references as `attachment://name`. */
      readonly files?: readonly AttachmentBuilder[]
    }
  | { readonly kind: 'image'; readonly png: Buffer; readonly name: string }

/** Send a rendered post to a channel. Returns whether it was delivered. */
export async function post(channelId: string, payload: Post): Promise<boolean> {
  if (!client) {
    logger.warn('no Discord client set; nothing posted')
    return false
  }

  try {
    const channel = await client.channels.fetch(channelId)
    if (!channel?.isTextBased() || !channel.isSendable()) {
      logger.warn({ channelId }, 'report channel is not a sendable text channel')
      return false
    }

    switch (payload.kind) {
      case 'embed':
        await channel.send({
          embeds: [payload.embed],
          components: payload.components ? [...payload.components] : undefined,
        })
        break
      case 'container':
        await channel.send({
          components: [payload.container],
          files: payload.files ? [...payload.files] : undefined,
          flags: MessageFlags.IsComponentsV2,
        })
        break
      case 'image':
        await channel.send({
          files: [new AttachmentBuilder(payload.png, { name: payload.name })],
        })
        break
    }

    return true
  } catch (error) {
    logger.error({ error, channelId, kind: payload.kind }, 'failed to post to the report channel')
    return false
  }
}

/** The long-standing shorthand. Every embed-only caller still uses this. */
export const postEmbed = (channelId: string, embed: EmbedBuilder): Promise<boolean> =>
  post(channelId, { kind: 'embed', embed })

/**
 * The same rendered post, shaped for a slash-command reply.
 *
 * `editReply` and `channel.send` take the same three shapes but through
 * different option types, and the Components V2 flag has to travel with the
 * message either way.
 */
export function replyOptions(payload: Post): {
  embeds?: EmbedBuilder[]
  components?: Array<ContainerBuilder | ActionRowBuilder<ButtonBuilder>>
  files?: AttachmentBuilder[]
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
    case 'image':
      return { files: [new AttachmentBuilder(payload.png, { name: payload.name })] }
  }
}

/**
 * The same rendered post shaped for editing an existing reply (for example,
 * when a pager button switches lineup variants). Clearing `attachments: []`
 * drops the previous attachment so the new strip replaces it cleanly.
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
