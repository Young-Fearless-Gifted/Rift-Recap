import {
  MessageFlags,
  PermissionFlagsBits,
  type ActionRowBuilder,
  type ButtonBuilder,
  type Client,
  type ContainerBuilder,
  type EmbedBuilder,
  type SendableChannels,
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
      /** The same thing without them, for a channel where the bot may not attach files. */
      readonly words?: () => Promise<Post>
    }

export interface PostOptions {
  /** Reply to this message in the same channel. A deleted one is ignored, not an error. */
  readonly replyTo?: string | null
  /** Start the reactions off, so cheering for it takes one tap. */
  readonly cheer?: boolean
}

const CHEER = '🔥'

const may = (channel: SendableChannels, permission: bigint): boolean =>
  channel.isDMBased() || (channel.permissionsFor(channel.client.user)?.has(permission) ?? true)

async function send(channel: SendableChannels, payload: Post, { replyTo, cheer }: PostOptions): Promise<string> {
  if (payload.kind === 'container' && payload.files && payload.words && !may(channel, PermissionFlagsBits.AttachFiles)) {
    return send(channel, await payload.words(), { replyTo, cheer })
  }
  // Without the message history, Discord refuses the whole message over the reply.
  const reply = replyTo && may(channel, PermissionFlagsBits.ReadMessageHistory)
    ? { reply: { messageReference: replyTo, failIfNotExists: false } }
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
  if (cheer) await sent.react(CHEER).catch(() => undefined)
  return sent.id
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

    return await send(channel, payload, options)
  } catch (error) {
    logger.error({ error, channelId, kind: payload.kind }, 'failed to post to the report channel')
    return null
  }
}

/**
 * Who reacted to one of the bot's own posts. Null when it cannot be read, as
 * when somebody deleted it. This looks up a post by its id and never reads the
 * channel.
 */
export async function cheersOn(channelId: string, messageId: string): Promise<ReadonlySet<string> | null> {
  try {
    const channel = await client?.channels.fetch(channelId)
    if (!channel?.isTextBased()) return null
    const message = await channel.messages.fetch({ message: messageId, force: true })
    const people = new Set<string>()
    for (const reaction of message.reactions.cache.values()) {
      for (const user of (await reaction.users.fetch()).values()) if (!user.bot) people.add(user.id)
    }
    return people
  } catch (error) {
    logger.debug({ error, channelId, messageId }, 'reactions could not be counted')
    return null
  }
}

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
