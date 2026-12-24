import {
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
} from 'discord.js'
import { prisma } from '../../db.ts'
import { framesUnlocked } from '../../features/frameRules.ts'
import { MOMENT_KEYS, QUOTE_LIMIT, cleanQuote, type MomentKey } from '../../features/momentRules.ts'
import { PLAIN_CARD, cardStyles } from '../../features/moments.ts'
import { withBoardLink } from '../boardLink.ts'
import type { CardEditorView } from '../embeds.ts'
import { replyOptions } from '../poster.ts'
import { CARD_IDS, NO_CHOICE } from '../render/cardEditor.ts'
import { dataDragonVersion } from '../render/champions.ts'
import { renderCardEditor } from '../render/index.ts'
import { skinsOf } from '../render/skins.ts'
import type { Command } from './index.ts'

/** Discord allows 25 choices in a menu, and the first one is "no choice". */
const CHAMPIONS_LISTED = 24

const NOT_LINKED = 'You have not linked an account here yet. Run `/link` first.'

type Owner = { readonly guildId: string; readonly discordUserId: string }

/** Everything `/card` shows, or null for someone who is not linked in this server. */
async function editorFor(owner: Owner): Promise<CardEditorView | null> {
  const { guildId } = owner
  const member = await prisma.guildMember.findUnique({
    where: { guildId_discordUserId: owner },
    select: { puuid: true, player: { select: { gameName: true, tagLine: true } } },
  })
  if (!member) return null
  const { puuid, player } = member

  const [styles, milestones, earned, played] = await Promise.all([
    cardStyles(guildId, puuid),
    prisma.milestone.findMany({ where: { guildId, puuid }, select: { key: true, detail: true } }),
    prisma.moment.findMany({ where: { guildId, puuid }, distinct: ['kind'], select: { kind: true } }),
    prisma.performance.groupBy({
      by: ['champion'],
      where: { puuid },
      _count: { champion: true },
      orderBy: [{ _count: { champion: 'desc' } }, { champion: 'asc' }],
      take: CHAMPIONS_LISTED,
    }),
  ])
  const kinds = new Set<MomentKey>(earned.map((moment) => moment.kind))
  const style = styles.get(puuid) ?? PLAIN_CARD

  return {
    ...player,
    ...style,
    titles: MOMENT_KEYS.filter((kind) => kinds.has(kind)),
    champions: played.map((row) => row.champion),
    skins: style.champion ? await skinsOf(await dataDragonVersion(), style.champion) : [],
    frames: framesUnlocked(milestones),
  }
}

async function replyFor(owner: Owner): Promise<ReturnType<typeof replyOptions> | null> {
  const view = await editorFor(owner)
  return view && replyOptions(await withBoardLink(owner.guildId, view, await renderCardEditor(view)))
}

/** Make your card your own: a title and a frame you earned, a champion you played, a line of your own. */
export const card: Command = {
  data: new SlashCommandBuilder()
    .setName('card')
    .setDescription('Pick the title, frame, champion, skin and quote on your player card')
    .addUserOption((option) =>
      option.setName('remove_quote_of').setDescription('Server managers only: take someone’s quote off their card'),
    ),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({ content: 'Run this in a server, not a DM.', flags: MessageFlags.Ephemeral })
      return
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })

    const target = interaction.options.getUser('remove_quote_of')
    if (target) {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.editReply('Only someone who manages this server can remove another player’s quote.')
        return
      }
      const { count } = await prisma.guildMember.updateMany({
        where: { guildId, discordUserId: target.id, cardQuote: { not: null } },
        data: { cardQuote: null },
      })
      await interaction.editReply(count > 0 ? `${target.username}’s quote is gone.` : `${target.username} has no quote.`)
      return
    }

    const reply = await replyFor({ guildId, discordUserId: interaction.user.id })
    await interaction.editReply(reply ?? NOT_LINKED)
  },
}

/** The menus, the quote button and the box it opens. All of them change only the presser's own card. */
export async function handleCardInteraction(
  interaction: ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction,
): Promise<void> {
  const { guildId } = interaction
  if (!guildId) return
  const owner = { guildId, discordUserId: interaction.user.id }

  if (interaction.isButton()) {
    const member = await prisma.guildMember.findUnique({
      where: { guildId_discordUserId: owner },
      select: { cardQuote: true },
    })
    await interaction.showModal(quoteBox(member?.cardQuote ?? ''))
    return
  }

  if (interaction.isModalSubmit()) {
    const checked = cleanQuote(interaction.fields.getTextInputValue(CARD_IDS.quote))
    if ('problem' in checked) {
      await interaction.reply({ content: checked.problem, flags: MessageFlags.Ephemeral })
      return
    }
    await interaction.deferUpdate()
    await prisma.guildMember.updateMany({ where: owner, data: { cardQuote: checked.quote } })
  } else {
    await interaction.deferUpdate()
    const picked = interaction.values[0]
    const view = picked === undefined ? null : await editorFor(owner)
    if (!view) return

    // The menu only offers what is theirs, but the choice arrives from outside.
    if (interaction.customId === CARD_IDS.title) {
      const title = view.titles.find((kind) => kind === picked) ?? null
      if (title || picked === NO_CHOICE) await prisma.guildMember.updateMany({ where: owner, data: { cardTitle: title } })
    } else if (interaction.customId === CARD_IDS.champion) {
      const champion = view.champions.find((name) => name === picked) ?? null
      // A skin belongs to the champion it was picked for.
      if (champion || picked === NO_CHOICE) {
        await prisma.guildMember.updateMany({ where: owner, data: { cardChampion: champion, cardSkin: null } })
      }
    } else if (interaction.customId === CARD_IDS.skin) {
      const skin = view.skins.find(({ num }) => String(num) === picked)
      if (skin) await prisma.guildMember.updateMany({ where: owner, data: { cardSkin: skin.num } })
    } else if (interaction.customId === CARD_IDS.frame) {
      const frame = view.frames.find((key) => key === picked) ?? null
      if (frame || picked === NO_CHOICE) await prisma.guildMember.updateMany({ where: owner, data: { cardFrame: frame } })
    }
  }

  const reply = await replyFor(owner)
  await interaction.editReply(reply ?? NOT_LINKED)
}

function quoteBox(current: string): ModalBuilder {
  const input = new TextInputBuilder()
    .setCustomId(CARD_IDS.quote)
    .setStyle(TextInputStyle.Short)
    .setMaxLength(QUOTE_LIMIT)
    .setRequired(false)
  if (current) input.setValue(current)

  return new ModalBuilder()
    .setCustomId(CARD_IDS.quote)
    .setTitle('Your quote')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('What should your card say?')
        .setDescription('Leave it empty to take it off.')
        .setTextInputComponent(input),
    )
}
