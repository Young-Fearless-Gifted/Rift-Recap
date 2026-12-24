/**
 * The messages about cards: the `/card` menu and a card drop.
 *
 * The drop is a picture the site draws, so a card in the channel and the same
 * card on the page look alike.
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
import { milestoneLabel } from '../../features/alertRules.ts'
import { FRAMES } from '../../features/frameRules.ts'
import { MOMENTS } from '../../features/momentRules.ts'
import { momentAlert, type CardEditorView, type MomentView } from '../embeds.ts'
import { COLORS, championName } from './tokens.ts'

export const CARD_IDS = {
  title: 'card:title', champion: 'card:champion', skin: 'card:skin', frame: 'card:frame', quote: 'card:quote',
} as const
export const NO_CHOICE = 'none'

const text = (content: string): TextDisplayBuilder => new TextDisplayBuilder().setContent(content)

const quoteLine = (quote: string): string => `> *“${escapeMarkdown(quote)}”*`

/** Discord allows 25 choices in a menu. No champion has more skins than that yet. */
const CHOICES = 25

const menu = (
  id: string,
  options: readonly { readonly label: string; readonly value: string; readonly description?: string; readonly default?: boolean }[],
): ActionRowBuilder<StringSelectMenuBuilder> =>
  new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder().setCustomId(id).addOptions(...options.slice(0, CHOICES)),
  )

export function cardEditorContainer(view: CardEditorView): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addTextDisplayComponents(text('## Your card'), text('**Title** · from cards you’ve earned'))

  if (view.titles.length === 0) {
    container.addTextDisplayComponents(text('-# Do something special in a game and its name unlocks here.'))
  } else {
    container.addActionRowComponents(menu(CARD_IDS.title, [
      { label: 'No title', value: NO_CHOICE, default: view.title === null },
      ...view.titles.map((kind) => ({
        label: MOMENTS[kind].title, description: MOMENTS[kind].how, value: kind, default: view.title === kind,
      })),
    ]))
  }

  container.addTextDisplayComponents(text('**Frame** · from quests you’ve finished'))
  if (view.frames.length === 0) {
    container.addTextDisplayComponents(text('-# Finish a quest and it unlocks one. `/profile` has yours.'))
  } else {
    container.addActionRowComponents(menu(CARD_IDS.frame, [
      { label: 'No frame', value: NO_CHOICE, default: view.frame === null },
      ...view.frames.map((key) => ({
        label: FRAMES[key].title,
        description: milestoneLabel({ key: FRAMES[key].quest, detail: String(FRAMES[key].rung) }),
        value: key,
        default: view.frame === key,
      })),
    ]))
  }

  if (view.champions.length > 0) {
    container
      .addTextDisplayComponents(text('**Champion art** · from champions you’ve played'))
      .addActionRowComponents(menu(CARD_IDS.champion, [
        { label: 'My most played', value: NO_CHOICE, default: !view.champions.includes(view.champion ?? '') },
        ...view.champions.map((champion) => ({
          label: championName(champion), value: champion, default: view.champion === champion,
        })),
      ]))
  }
  if (view.skins.length > 1) {
    container.addActionRowComponents(menu(CARD_IDS.skin, view.skins.map((skin) => ({
      label: skin.name, value: String(skin.num), default: skin.num === view.skin,
    }))))
  } else if (view.champions.length > 0 && !view.champion) {
    container.addTextDisplayComponents(text('-# Pick a champion and you can pick a skin too.'))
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
