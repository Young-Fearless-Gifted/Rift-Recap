/**
 * The messages about cards: the `/card` menu, a card drop and `/profile`.
 *
 * The last two carry a picture, the only ones that do. The site draws it, so a
 * card in the channel and the same card on the page look alike. Everything else
 * stays Discord's own components.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  escapeMarkdown,
} from 'discord.js'
import { MOMENTS } from '../../features/momentRules.ts'
import { momentAlert, profileDescription, type CardEditorView, type MomentView, type ProfileView } from '../embeds.ts'
import { opggRow } from './container.ts'
import { COLORS } from './tokens.ts'

export const CARD_IDS = { title: 'card:title', champion: 'card:champion', quote: 'card:quote' } as const
export const NO_CHOICE = 'none'

const text = (content: string): TextDisplayBuilder => new TextDisplayBuilder().setContent(content)
const championName = (champion: string): string => (champion === 'MonkeyKing' ? 'Wukong' : champion)

const quoteLine = (quote: string): string => `> *“${escapeMarkdown(quote)}”*`

export function cardEditorContainer(view: CardEditorView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text('## Your card'), text('**Title** · from cards you’ve earned'))

  if (view.titles.length === 0) {
    container.addTextDisplayComponents(text('-# Do something special in a game and its name unlocks here.'))
  } else {
    container.addActionRowComponents(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder().setCustomId(CARD_IDS.title).addOptions(
          { label: 'No title', value: NO_CHOICE, default: view.title === null },
          ...view.titles.map((kind) => ({
            label: MOMENTS[kind].title, description: MOMENTS[kind].how, value: kind, default: view.title === kind,
          })),
        ),
      ),
    )
  }

  if (view.champions.length > 0) {
    container.addTextDisplayComponents(text('**Champion art** · from champions you’ve played')).addActionRowComponents(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder().setCustomId(CARD_IDS.champion).addOptions(
          { label: 'My most played', value: NO_CHOICE, default: !view.champions.includes(view.champion ?? '') },
          ...view.champions.map((champion) => ({
            label: championName(champion), value: champion, default: view.champion === champion,
          })),
        ),
      ),
    )
  }

  return container
    .addTextDisplayComponents(text(`**Quote**\n${view.quote ? quoteLine(view.quote) : '-# Nothing yet.'}`))
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(CARD_IDS.quote)
          .setStyle(ButtonStyle.Secondary)
          .setLabel(view.quote ? 'Change quote' : 'Add a quote'),
      ),
    )
}

/** A card landing in the channel, as the card itself. */
export const momentContainer = (view: MomentView, pictureUrl: string): ContainerBuilder =>
  new ContainerBuilder()
    .setAccentColor(momentAlert(view).accent ?? COLORS.gold)
    .addTextDisplayComponents(text(`## ${escapeMarkdown(view.gameName)} earned a card`))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(pictureUrl)
          .setDescription(`${MOMENTS[view.kind].title}: ${view.line}. Card No. ${view.number}.`),
      ),
    )

/** A profile, as the card itself with its collection and quests beside it. */
export function profilePictureContainer(view: ProfileView, pictureUrl: string): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(pictureUrl).setDescription(profileDescription(view)),
      ),
    )
  return view.opggUrl ? container.addActionRowComponents(opggRow(view.opggUrl)) : container
}
