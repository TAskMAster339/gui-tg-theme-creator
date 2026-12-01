import androidTemplate from "./platform-palettes/android.txt?raw";
import iosTemplate from "./platform-palettes/ios.txt?raw";
import macosDarkTemplate from "./platform-palettes/macos-dark.txt?raw";
import macosTemplate from "./platform-palettes/macos.txt?raw";
import type { Palette } from "./palette.ts";
import { exportTheme, type ImportedTheme, type Wallpaper } from "./theme.ts";

export const platforms = {
  tdesktop: { label: "Telegram Desktop", extension: "tdesktop-theme" },
  android: { label: "Android", extension: "attheme" },
  ios: { label: "iOS", extension: "tgios-theme" },
  macos: { label: "Telegram для macOS", extension: "palette" },
} as const;

export type ThemePlatform = keyof typeof platforms;
type NativePlatform = Exclude<ThemePlatform, "tdesktop">;
export const nativePlatforms = ["android", "ios", "macos"] as const;

function readTemplate(source: string) {
  return new Map(source.trimEnd().split("\n").filter((line) => !line.startsWith("//")).map((line) => {
    const separator = line.indexOf(": ");
    return [line.slice(0, separator), line.slice(separator + 2)];
  }));
}

const templates = {
  android: readTemplate(androidTemplate),
  ios: readTemplate(iosTemplate),
  macos: readTemplate(macosTemplate),
};

const bindings = new Map<string, Record<NativePlatform, string[]>>();
const colorSources: Record<NativePlatform, Map<string, string>> = {
  android: new Map(), ios: new Map(), macos: new Map(),
};

function bind(desktop: string, android: string, ios: string, macos: string) {
  const targets = { android: android.split(" "), ios: ios.split(" "), macos: macos.split(" ") };
  for (const platform of nativePlatforms) {
    targets[platform] = targets[platform].filter(Boolean);
    for (const target of targets[platform]) {
      if (colorSources[platform].has(target)) throw new Error(`Повторная привязка ${platform}: ${target}`);
      colorSources[platform].set(target, desktop);
    }
  }
  bindings.set(desktop, targets);
}

bind("windowBg", "windowBackgroundWhite", "list_plainBg list_itemBlocksBg", "background");
bind("windowFg", "windowBackgroundWhiteBlackText actionBarDefaultSubmenuItem inappPlayerTitle inappPlayerPerformer actionBarActionModeDefaultIcon", "list_primaryText", "text");
bind("windowSubTextFg", "windowBackgroundWhiteGrayText actionBarDefaultSubtitle dialogTextGray2", "list_secondaryText", "grayText");
bind("windowBgOver", "listSelectorSDK21", "list_itemHighlightedBg", "grayForeground");
bind("windowActiveTextFg", "windowBackgroundWhiteBlueText windowBackgroundWhiteBlueIcon featuredStickers_addedIcon windowBackgroundWhiteLinkText dialogTextLink dialogTextBlue dialogTextBlue2 dialogTextBlue4 windowBackgroundWhiteBlueText4 windowBackgroundWhiteValueText telegram_color_text windowBackgroundWhiteBlueHeader windowBackgroundWhiteBlueText6 profile_tabSelectedText profile_tabSelectedLine chat_fieldOverlayText chat_topPanelTitle chat_topPanelLine chat_replyPanelName", "list_accent root_tabBar_selectedIcon root_tabBar_selectedText root_navBar_button root_navBar_accentText", "basicAccent accent accentIcon link");
bind("windowBgActive", "windowBackgroundChecked checkbox checkboxSquareBackground dialogCheckboxSquareBackground chat_attachCheckBoxBackground", "list_check_bg", "");
bind("windowFgActive", "windowBackgroundCheckText checkboxCheck checkboxSquareCheck dialogCheckboxSquareCheck chat_attachCheckBoxCheck", "list_check_fg", "selectText");
bind("windowBgRipple", "dialogButtonSelector actionBarDefaultSelector actionBarTabSelector", "list_controlSecondary", "");
bind("windowBoldFg", "profile_title", "chatList_authorName", "darkGrayText");
bind("windowSubTextFgOver", "windowBackgroundWhiteHintText", "list_placeholderText", "");
bind("windowFgOver", "", "chatList_messageHighlightedText", "");
bind("activeButtonFg", "chats_actionIcon featuredStickers_buttonText", "chat_inputPanel_actionControlFg", "");
bind("activeButtonBg", "chats_actionBackground featuredStickers_addButton picker_enabledButton", "chat_inputPanel_actionControlBg", "");
bind("activeButtonBgOver", "chats_actionPressedBackground featuredStickers_addButtonPressed", "", "");
bind("activeLineFgError", "windowBackgroundWhiteRedText text_RedRegular", "list_freeTextError", "redUI");
bind("shadowFg", "windowBackgroundGrayShadow", "", "");
bind("menuBg", "actionBarDefaultSubmenuBackground", "contextMenu_background", "");
bind("menuBgOver", "dialogBackgroundGray", "contextMenu_itemHighlightedBg", "");
bind("menuIconFg", "actionBarDefaultSubmenuItemIcon windowBackgroundWhiteGrayIcon chat_muteIcon", "", "grayIcon");
bind("menuSeparatorFg", "divider", "contextMenu_itemSeparator", "border");
bind("boxBg", "dialogBackground", "actionSheet_itemBg", "");
bind("boxTextFg", "dialogTextBlack", "", "");
bind("boxTextFgGood", "windowBackgroundWhiteGreenText", "list_freeTextSuccess", "greenUI");
bind("boxTextFgError", "dialogTextRed text_RedBold", "list_destructive", "");
bind("boxTitleFg", "", "actionSheet_primaryText", "");
bind("boxSearchBg", "dialogSearchBackground", "root_searchBar_inputFill", "grayBackground");
bind("boxDividerBg", "windowBackgroundGray", "list_blocksBg", "");
bind("boxDividerFg", "", "list_blocksSeparator list_plainSeparator", "");
bind("dialogsBg", "chats_menuBackground", "chatList_bg chatList_itemBg", "");
bind("dialogsBgOver", "", "chatList_itemHighlightedBg", "");
bind("dialogsBgActive", "chats_tabletSelectedOverlay", "chatList_itemSelectedBg", "accentSelect");
bind("dialogsNameFg", "chats_name chats_nameArchived chats_nameMessage_threeLines", "chatList_title", "");
bind("dialogsTextFgService", "chats_actionMessage chats_attachMessage chats_nameMessage", "", "");
bind("dialogsTextFg", "chats_message chats_message_threeLines chats_messageArchived chats_nameMessageArchived chats_nameMessageArchived_threeLines", "chatList_messageText", "");
bind("dialogsDateFg", "chats_date chats_date_bold chats_pinnedIcon", "chatList_dateText", "");
bind("dialogsDraftFg", "chats_draft", "chatList_messageDraftText", "");
bind("dialogsUnreadBg", "chats_unreadCounter chats_archiveBackground chat_goDownButtonCounterBackground", "chatList_unreadBadgeActiveBg", "badge");
bind("dialogsUnreadBgMuted", "chats_unreadCounterMuted", "chatList_unreadBadgeInactiveBg", "badgeMuted");
bind("dialogsUnreadFg", "chats_unreadCounterText chat_goDownButtonCounter", "chatList_unreadBadgeActiveText chatList_unreadBadgeInactiveText", "");
bind("dialogsOnlineBadgeFg", "chats_onlineCircle", "chatList_onlineDot", "");
bind("dialogsVerifiedIconBg", "chats_verifiedBackground", "chatList_verifiedIconBg", "");
bind("dialogsVerifiedIconFg", "chats_verifiedCheck", "chatList_verifiedIconFg", "");
bind("dialogsSendingIconFg", "chats_sentClock", "chatList_pendingIndicator", "");
bind("dialogsSentIconFg", "chats_sentCheck chats_sentReadCheck", "chatList_checkmark", "");
bind("topBarBg", "actionBarDefault actionBarActionModeDefault", "root_navBar_background root_navBar_opaqueBackground", "");
bind("windowBoldFgOver", "actionBarDefaultTitle telegram_color_dialogsLogo", "root_navBar_primaryText", "");
bind("historyTextInFg", "chat_messageTextIn chat_inReplyMessageText chat_inAudioPerfomerText", "chat_message_incoming_primaryText", "textBubble_incoming");
bind("historyTextOutFg", "chat_messageTextOut chat_outReplyMessageText chat_outAudioPerfomerText", "chat_message_outgoing_primaryText", "textBubble_outgoing");
bind("historyLinkInFg", "chat_messageLinkIn", "chat_message_incoming_linkText", "linkBubble_incoming");
bind("historyLinkOutFg", "chat_messageLinkOut", "chat_message_outgoing_linkText", "linkBubble_outgoing");
bind("historyFileNameInFg", "chat_inFileNameText", "chat_message_incoming_fileTitle", "");
bind("historyFileNameOutFg", "chat_outFileNameText", "chat_message_outgoing_fileTitle", "");
bind("msgInBg", "chat_inBubble", "chat_message_incoming_bubble_withWp_bg chat_message_incoming_bubble_withoutWp_bg", "bubbleBackground_incoming");
bind("msgOutBg", "chat_outBubble", "chat_message_outgoing_bubble_withWp_bg chat_message_outgoing_bubble_withoutWp_bg", "bubbleBackground_outgoing");
bind("msgInBgSelected", "chat_inBubbleSelected", "chat_message_incoming_bubble_withWp_highlightedBg chat_message_incoming_bubble_withoutWp_highlightedBg", "bubbleBackgroundHighlight_incoming selectMessage");
bind("msgOutBgSelected", "chat_outBubbleSelected", "chat_message_outgoing_bubble_withWp_highlightedBg chat_message_outgoing_bubble_withoutWp_highlightedBg", "bubbleBackgroundHighlight_outgoing");
bind("msgInShadow", "chat_inBubbleShadow", "", "");
bind("msgOutShadow", "chat_outBubbleShadow", "", "");
bind("msgInDateFg", "chat_inTimeText chat_inSentClock", "chat_message_incoming_secondaryText", "grayTextBubble_incoming");
bind("msgOutDateFg", "chat_outTimeText chat_outSentClock", "chat_message_outgoing_secondaryText", "grayTextBubble_outgoing");
bind("msgInDateFgSelected", "chat_inTimeSelectedText chat_inSentClockSelected", "", "");
bind("msgOutDateFgSelected", "chat_outTimeSelectedText chat_outSentClockSelected", "", "");
bind("msgInReplyBarColor", "chat_inReplyLine chat_inReplyNameText chat_inPreviewLine", "chat_message_incoming_accentText", "chatReplyTitleBubble_incoming");
bind("msgOutReplyBarColor", "chat_outReplyLine chat_outReplyNameText chat_outPreviewLine", "chat_message_outgoing_accentText", "chatReplyTitleBubble_outgoing");
bind("msgInMonoFg", "", "", "monospacedCodeBubble_incoming");
bind("msgOutMonoFg", "", "", "monospacedCodeBubble_outgoing");
bind("msgServiceBg", "chat_serviceBackground", "chat_serviceMessage_components_withDefaultWp_dateFillStatic chat_serviceMessage_components_withCustomWp_dateFillStatic", "chatDateActive");
bind("msgServiceFg", "chat_serviceText chat_serviceLink chat_serviceIcon", "chat_serviceMessage_dateText_withWp chat_serviceMessage_dateText_withoutWp", "chatDateText");
bind("msgDateImgBg", "chat_mediaTimeBackground", "chat_message_mediaDateAndStatusBg", "");
bind("msgDateImgFg", "chat_mediaTimeText", "chat_message_mediaDateAndStatusText", "");
bind("historyOutIconFg", "chat_outSentCheck chat_outSentCheckRead", "chat_message_outgoingCheck", "grayIconBubble_outgoing");
bind("historyComposeAreaBg", "chat_messagePanelBackground", "chat_inputPanel_panelBg chat_inputPanel_panelBgNoWallpaper", "");
bind("historyComposeAreaFg", "chat_messagePanelText chat_topPanelMessage", "chat_inputPanel_inputText_v2", "");
bind("historyComposeAreaFgService", "chat_messagePanelHint", "chat_inputPanel_inputPlaceholder_v2", "");
bind("historyComposeIconFg", "chat_messagePanelIcons", "chat_inputPanel_panelControl_v2 chat_inputPanel_inputControl_v2", "");
bind("historySendIconFg", "chat_messagePanelSend telegram_color chat_messagePanelVoiceBackground dialogFloatingButton", "chat_inputPanel_panelControlAccent", "");
bind("msgWaveformInActive", "chat_inVoiceSeekbarFill chat_inAudioSeekbarFill", "", "waveformForegroundBubble_incoming");
bind("msgWaveformInInactive", "chat_inVoiceSeekbar chat_inAudioSeekbar", "", "waveformBackgroundBubble_incoming");
bind("msgWaveformOutActive", "chat_outVoiceSeekbarFill chat_outAudioSeekbarFill", "", "waveformForegroundBubble_outgoing");
bind("msgWaveformOutInactive", "chat_outVoiceSeekbar chat_outAudioSeekbar", "", "waveformBackgroundBubble_outgoing");
bind("msgFileInBg", "chat_inFileBackground chat_inLoader", "chat_message_incoming_mediaActiveControl chat_message_incoming_polls_bar", "fileActivityBackgroundBubble_incoming");
bind("msgFileOutBg", "chat_outFileBackground chat_outLoader", "chat_message_outgoing_mediaActiveControl chat_message_outgoing_polls_bar", "fileActivityBackgroundBubble_outgoing");
bind("historyFileInIconFg", "chat_inAudioProgress", "", "fileActivityForegroundBubble_incoming");
bind("historyFileOutIconFg", "chat_outAudioProgress", "", "fileActivityForegroundBubble_outgoing");
bind("mediaInFg", "chat_inAudioDurationText chat_inFileInfoText", "chat_message_incoming_fileDuration", "");
bind("mediaOutFg", "chat_outAudioDurationText chat_outFileInfoText", "chat_message_outgoing_fileDuration", "");
bind("historyReplyIconFg", "chat_replyPanelIcons", "", "chatReplyTitle");
bind("historyReplyCancelFg", "chat_topPanelClose chat_replyPanelClose", "", "");
bind("historyPeerUserpicFg", "avatar_text", "", "");
bind("historyPeer1UserpicBg", "avatar_backgroundRed", "", "peerAvatarRedTop");
bind("historyPeer1UserpicBg2", "avatar_background2Red", "", "peerAvatarRedBottom");
bind("historyPeer2UserpicBg", "avatar_backgroundGreen", "", "peerAvatarGreenTop");
bind("historyPeer2UserpicBg2", "avatar_background2Green", "", "peerAvatarGreenBottom");
bind("historyPeer4UserpicBg", "avatar_backgroundBlue", "", "peerAvatarBlueTop");
bind("historyPeer4UserpicBg2", "avatar_background2Blue", "", "peerAvatarBlueBottom");
bind("historyPeer5UserpicBg", "avatar_backgroundViolet", "", "peerAvatarVioletTop");
bind("historyPeer5UserpicBg2", "avatar_background2Violet", "", "peerAvatarVioletBottom");
bind("historyPeer6UserpicBg", "avatar_backgroundPink", "", "peerAvatarPinkTop");
bind("historyPeer6UserpicBg2", "avatar_background2Pink", "", "peerAvatarPinkBottom");
bind("historyPeerSavedMessagesBg", "avatar_backgroundSaved", "", "");
bind("historyPeerSavedMessagesBg2", "avatar_background2Saved", "", "");
bind("historyPeer7UserpicBg", "avatar_backgroundCyan", "", "peerAvatarCyanTop");
bind("historyPeer7UserpicBg2", "avatar_background2Cyan", "", "peerAvatarCyanBottom");
bind("historyPeer8UserpicBg", "avatar_backgroundOrange", "", "peerAvatarOrangeTop");
bind("historyPeer8UserpicBg2", "avatar_background2Orange", "", "peerAvatarOrangeBottom");
bind("emojiPanBg", "chat_emojiPanelBackground", "chat_inputMediaPanel_stickersBg", "");
bind("emojiIconFg", "chat_emojiPanelIcon", "chat_inputMediaPanel_panelIcon", "");
bind("emojiPanHeaderFg", "chat_emojiPanelStickerSetName", "chat_inputMediaPanel_stickersSectionText", "");
bind("sliderBgActive", "switchTrackChecked switch2TrackChecked switchTrackBlueChecked radioBackgroundChecked player_progress", "", "");
bind("sliderBgInactive", "player_progressBackground", "", "");
bind("mediaPlayerBg", "inappPlayerBackground", "", "");
bind("mediaPlayerActiveFg", "inappPlayerPlayPause", "", "");
bind("historyPeer1NameFg", "avatar_nameInMessageRed", "", "");
bind("historyPeer2NameFg", "avatar_nameInMessageGreen", "", "");
bind("historyPeer4NameFg", "avatar_nameInMessageBlue", "", "");
bind("historyPeer5NameFg", "avatar_nameInMessageViolet", "", "");
bind("historyPeer6NameFg", "avatar_nameInMessagePink", "", "");
bind("historyPeer7NameFg", "avatar_nameInMessageCyan", "", "");
bind("historyPeer8NameFg", "avatar_nameInMessageOrange", "", "");
bind("activeLineFg", "chat_messagePanelCursor windowBackgroundWhiteInputFieldActivated dialogInputFieldActivated", "", "");
bind("dialogsMentionIconFg", "chats_mentionIcon", "", "");
bind("msgSelectOverlay", "chat_selectedBackground", "", "");
bind("msgInServiceFg", "chat_inInstant chat_inPreviewInstantText chat_inAudioTitleText", "", "");
bind("msgOutServiceFg", "chat_outInstant chat_outPreviewInstantText chat_outAudioTitleText", "", "");
bind("msgInServiceFgSelected", "chat_inInstantSelected", "", "");
bind("msgOutServiceFgSelected", "chat_outInstantSelected", "", "");
bind("msgServiceBgSelected", "chat_serviceBackgroundSelected", "", "");
bind("historyOutIconFgSelected", "chat_outSentCheckSelected chat_outSentCheckReadSelected", "", "");
bind("historyUnreadBarBg", "chat_unreadMessagesStartBackground", "", "");
bind("historyUnreadBarFg", "chat_unreadMessagesStartText chat_unreadMessagesStartArrowIcon", "", "");
bind("historyPinnedBg", "chat_topPanelBackground", "", "");
bind("historyToDownBg", "chat_goDownButton", "", "");
bind("msgWaveformInInactiveSelected", "chat_inVoiceSeekbarSelected chat_inAudioSeekbarSelected", "", "");
bind("msgWaveformOutInactiveSelected", "chat_outVoiceSeekbarSelected chat_outAudioSeekbarSelected", "", "");
bind("msgFileInBgSelected", "chat_inFileBackgroundSelected chat_inLoaderSelected", "", "");
bind("msgFileOutBgSelected", "chat_outFileBackgroundSelected chat_outLoaderSelected", "", "");
bind("historyFileInIconFgSelected", "chat_inAudioSelectedProgress", "", "");
bind("historyFileOutIconFgSelected", "chat_outAudioSelectedProgress", "", "");
bind("mediaInFgSelected", "chat_inAudioDurationSelectedText chat_inFileInfoSelectedText", "", "");
bind("mediaOutFgSelected", "chat_outAudioDurationSelectedText chat_outFileInfoSelectedText", "", "");
bind("historyPeerArchiveUserpicBg", "avatar_backgroundArchived", "", "");
bind("profileVerifiedCheckBg", "profile_verifiedBackground", "", "");
bind("profileVerifiedCheckFg", "profile_verifiedCheck", "", "");
bind("toastBg", "undo_background", "", "");
bind("toastFg", "undo_infoColor", "", "");

function argb(color: string) {
  const hex = color.slice(1);
  return hex.length === 8 ? hex.slice(6) + hex.slice(0, 6) : "FF" + hex;
}

function mappedColor(
  platform: NativePlatform, desktopKey: string, fields: ReadonlyMap<string, string> = templates[platform],
) {
  for (const target of bindings.get(desktopKey)?.[platform] ?? []) {
    const value = fields.get(target);
    if (value?.startsWith("#")) return value;
  }
  return undefined;
}

export function platformColor(
  platform: ThemePlatform, key: string, palette: Palette, base: Palette, android?: ReadonlyMap<string, string>,
) {
  const color = palette.color(key);
  if (platform === "tdesktop") return color;
  if (!bindings.get(key)?.[platform].length) return base.color(key);
  if (platform === "android") return mappedColor(platform, key, android) ?? base.color(key);
  return color === base.color(key) ? mappedColor(platform, key) ?? color : color;
}

const macosDark = readTemplate(macosDarkTemplate);

function changedColor(palette: Palette, base: Palette, keys: readonly string[]) {
  for (const key of keys) {
    const color = palette.color(key);
    if (color !== base.color(key)) return color;
  }
  return undefined;
}

function relativeLuminance(color: string) {
  const rgb = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}

export function contrastingText(background: string) {
  return relativeLuminance(background) > .179 ? "#000000" : "#FFFFFF";
}

export function macosThemeFields(palette: Palette, base: Palette) {
  const background = changedColor(palette, base, ["windowBg", "dialogsBg", "topBarBg", "historyComposeAreaBg"]);
  const dark = background !== undefined && relativeLuminance(background) <= .179;
  const entries = nativeFields("macos", palette, base, dark ? macosDark : templates.macos);

  if (background) {
    entries.set("background", background);
    entries.set("grayUI", background);
  }

  const sharedSources = {
    text: ["windowFg", "dialogsNameFg", "windowBoldFgOver", "historyComposeAreaFg"],
    grayText: ["windowSubTextFg", "dialogsTextFg", "historyComposeAreaFgService"],
    border: ["menuSeparatorFg", "boxDividerBg"],
    grayIcon: ["menuIconFg", "historyComposeIconFg"],
    listBackground: ["sideBarBg"],
    grayForeground: ["dialogsBgOver", "windowBgOver"],
    chatBackground: ["windowBg", "dialogsBg"],
  };
  for (const [field, keys] of Object.entries(sharedSources)) {
    const color = changedColor(palette, base, keys);
    if (color) entries.set(field, color);
  }
  return entries;
}

function nativeFields(platform: NativePlatform, palette: Palette, base: Palette, template = templates[platform]) {
  const entries = new Map(template);
  for (const [key, desktopKey] of colorSources[platform]) {
    if (!base.declaration(desktopKey)) throw new Error(`Неизвестный ключ Desktop: ${desktopKey}`);
    if (palette.color(desktopKey) !== base.color(desktopKey)) entries.set(key, palette.color(desktopKey));
  }
  return entries;
}

const androidExtraKeys = new Set([
  "actionBarDefaultIcon", "actionBarDefaultSearch", "actionBarDefaultSearchPlaceholder",
  "actionBarTabActiveText", "actionBarTabUnactiveText", "actionBarTabLine",
  "chats_tabUnreadActiveBackground", "chats_tabUnreadUnactiveBackground",
  "glass_tabSelected", "glass_tabSelectedText", "glass_tabUnselected",
  "chat_wallpaper", "chat_wallpaper_gradient_to1", "chat_wallpaper_gradient_to2", "chat_wallpaper_gradient_to3",
  "chat_outBubbleGradient", "chat_outBubbleGradient2", "chat_outBubbleGradient3",
]);

function readableOn(foreground: string, background: string, minimumContrast = 4.5) {
  const fg = relativeLuminance(foreground);
  const bg = relativeLuminance(background);
  return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) >= minimumContrast
    ? foreground.slice(0, 7) : contrastingText(background);
}

export function androidThemeFields(palette: Palette, base: Palette) {
  const entries = new Map(templates.android);
  const native = new Map<string, string>();
  for (const [key, value] of palette.fields) {
    if ((entries.has(key) || colorSources.android.has(key) || androidExtraKeys.has(key))
      && /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) native.set(key, value.toUpperCase());
  }
  for (const [key, color] of native) entries.set(key, color);
  for (const [key, desktopKey] of colorSources.android) {
    const color = palette.color(desktopKey);
    // Keep imported Android colors when the Desktop value is still at its default.
    if (color !== base.color(desktopKey) || (palette.fields.has(desktopKey) && !native.has(key))) {
      entries.set(key, color);
    }
  }

  // Keep the legacy keys for older clients and promote their colors for current Android.
  for (const [legacy, current] of [
    ["windowBackgroundWhiteRedText", "text_RedRegular"],
    ["dialogTextRed", "text_RedBold"],
  ] as const) {
    const color = native.get(legacy);
    if (color && !entries.has(current)) entries.set(current, color);
  }

  // Android uses a wide colored gap for menu groups. Keep grid and list dividers separate.
  entries.set("actionBarDefaultSubmenuSeparator", entries.get("actionBarDefaultSubmenuBackground")!);

  const defaultBar = templates.android.get("actionBarDefault")!;
  const bar = entries.get("actionBarDefault")!;
  const barChanged = bar !== defaultBar;
  const listBg = entries.get("windowBackgroundWhite")!;
  const listChanged = listBg !== templates.android.get("windowBackgroundWhite");
  const accent = changedColor(palette, base, ["windowActiveTextFg", "activeButtonBg", "dialogsBgActive"])
    ?? native.get("windowBackgroundWhiteBlueText") ?? native.get("chat_messagePanelSend");
  const muted = changedColor(palette, base, ["windowSubTextFg"]) ?? native.get("windowBackgroundWhiteGrayText");
  const icon = changedColor(palette, base, ["menuIconFg", "dialogsMenuIconFg"]);
  const fill = (keys: string[], color: string) => {
    for (const key of keys) {
      if (!native.has(key)) entries.set(key, color);
    }
  };

  // Expanded profiles use separate avatar keys over the profile surface.
  const profileBg = entries.get("windowBackgroundGray") ?? listBg;
  for (const [key, fallback] of [
    ["avatar_subtitleInProfileBlue", entries.get("windowBackgroundWhiteGrayText")!],
    ["avatar_actionBarIconBlue", entries.get("actionBarDefaultIcon")!],
  ] as const) {
    const color = entries.get(key) ?? fallback;
    if (listChanged && readableOn(color, profileBg) !== color.slice(0, 7)) {
      entries.set(key, readableOn(fallback, profileBg));
    }
  }
  if (icon && entries.get("chat_muteIcon") === templates.android.get("chat_muteIcon")) {
    entries.set("chat_muteIcon", icon);
  }
  if (listChanged && entries.get("chat_muteIcon") === templates.android.get("chat_muteIcon")) {
    entries.set("chat_muteIcon", entries.get("windowBackgroundWhiteGrayText")!);
  }

  if (barChanged || accent) {
    const selected = readableOn(accent ?? entries.get("actionBarDefaultTitle")!, bar);
    fill(["actionBarTabActiveText", "actionBarTabLine", "chats_tabUnreadActiveBackground"], selected);
  }
  if (barChanged || muted) {
    const unselected = readableOn(muted ?? palette.color("windowSubTextFg"), bar);
    fill(["actionBarTabUnactiveText", "chats_tabUnreadUnactiveBackground"], unselected);
  }
  if (barChanged || icon) {
    const foreground = readableOn(icon ?? entries.get("actionBarDefaultTitle")!, bar);
    fill(["actionBarDefaultIcon", "actionBarDefaultSearch", "actionBarDefaultSearchPlaceholder"], foreground);
  }
  if (listChanged) {
    for (const key of ["inappPlayerBackground", "actionBarActionModeDefault"]) {
      if (entries.get(key) === templates.android.get(key)) entries.set(key, barChanged ? bar : listBg);
    }
    // A translucent panel also picks up the color of the chat underneath.
    for (const [key, surface] of [
      ["inappPlayerTitle", "inappPlayerBackground"],
      ["inappPlayerPerformer", "inappPlayerBackground"],
      ["actionBarActionModeDefaultIcon", "actionBarActionModeDefault"],
    ] as const) {
      const foreground = entries.get(key)!;
      const fillColor = entries.get(surface)!;
      const background = fillColor.length === 7 ? fillColor : listBg;
      if (readableOn(foreground, background) !== foreground.slice(0, 7)) {
        entries.set(key, readableOn(entries.get("windowBackgroundWhiteBlackText")!, background));
      }
    }
  }
  if (accent && entries.get("radioBackgroundChecked") === templates.android.get("radioBackgroundChecked")) {
    entries.set("radioBackgroundChecked", changedColor(palette, base, ["sliderBgActive"])
      ?? native.get("windowBackgroundChecked") ?? accent);
  }

  if (accent) {
    // Older exports may carry the stock Android blue for controls that had no Desktop binding.
    for (const [key, color] of [
      ["featuredStickers_addedIcon", accent],
      ["chats_archiveBackground", entries.get("chats_unreadCounter") ?? accent],
      ["windowBackgroundWhiteBlueText4", accent],
      ["windowBackgroundWhiteValueText", accent],
      ["player_progress", changedColor(palette, base, ["sliderBgActive"]) ?? native.get("windowBackgroundChecked") ?? accent],
      ["dialogFloatingButton", changedColor(palette, base, ["historySendIconFg"]) ?? native.get("chat_messagePanelSend") ?? accent],
    ] as const) {
      if (entries.get(key) === templates.android.get(key)) entries.set(key, color);
    }
    if (!entries.has("telegram_color")) fill(["telegram_color"], entries.get("chat_messagePanelSend") ?? accent);
    if (!entries.has("telegram_color_text")) fill(["telegram_color_text"], accent);
  }
  // Android can derive the reply line and its tint from the quoted author's name color.
  const replyAccent = changedColor(palette, base, ["msgInReplyBarColor"]) ?? accent;
  if (replyAccent) {
    for (const [source, target] of [
      ["historyPeer4NameFg", "avatar_nameInMessageBlue"],
      ["historyPeer7NameFg", "avatar_nameInMessageCyan"],
    ] as const) {
      if (palette.color(source) === base.color(source)) fill([target], replyAccent);
    }
  }
  if (listChanged && !entries.has("telegram_color_dialogsLogo")) {
    fill(["telegram_color_dialogsLogo"], readableOn(entries.get("windowBackgroundWhiteBlackText")!, listBg));
  }
  if (listChanged || accent) {
    const selected = readableOn(accent ?? entries.get("chat_messagePanelSend")!, listBg);
    fill(["glass_tabSelected", "glass_tabSelectedText"], selected);
  }
  if (listChanged || native.has("windowBackgroundWhiteBlackText")) {
    fill(["glass_tabUnselected"], readableOn(entries.get("windowBackgroundWhiteBlackText")!, listBg));
  }
  return entries;
}

function iosPath(key: string) {
  const parts = key.split("_");
  if (parts.at(-1) === "v2") {
    parts.pop();
    parts[parts.length - 1] += "_v2";
  }
  return parts;
}

function iosText(entries: ReadonlyMap<string, string>) {
  const lines: string[] = [];
  let previous: string[] = [];
  for (const [key, value] of [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    const path = iosPath(key);
    const parents = path.slice(0, -1);
    parents.forEach((part, depth) => {
      if (part !== previous[depth] || parents.slice(0, depth).some((name, index) => name !== previous[index])) {
        lines.push(`${"  ".repeat(depth)}${part}:`);
      }
    });
    const encoded = !value.startsWith("#") ? value
      : value.length === 7 ? value.slice(1).toLowerCase()
      : argb(value).toLowerCase();
    lines.push(`${"  ".repeat(parents.length)}${path.at(-1)}: ${encoded}`);
    previous = parents;
  }
  return lines.join("\n") + "\n";
}

function wallpaperLink(value: string | undefined) {
  if (!value) return undefined;
  const match = /^(?:https:\/\/)?t\.me\/bg\/([A-Za-z0-9_~-]+)(?:\?[^#]*)?$/.exec(value);
  if (!match) return undefined;
  return { slug: match[1], url: new URL(value.startsWith("https://") ? value : `https://${value}`) };
}

function iosWallpaper(slug: string, params: URLSearchParams) {
  const colors = (params.get("bg_color") ?? "").split(/[~-]/).filter((value) => /^[a-f0-9]{6}$/i.test(value));
  const rotation = params.get("rotation");
  const intensity = params.get("intensity");
  const modes = (params.get("mode") ?? "").split(/\s+/).filter((mode) => mode === "blur" || mode === "motion");
  const result = [slug, ...colors];
  if (intensity && /^-?\d{1,3}$/.test(intensity)) result.push(intensity);
  else if (rotation) result.push("0");
  if (rotation && /^\d{1,3}$/.test(rotation)) result.push(rotation);
  return [...result, ...modes].join(" ");
}

function macosText(entries: ReadonlyMap<string, string>) {
  const lines: string[] = [];
  for (const [key, value] of entries) {
    const encoded = key !== "bubbleBackground_outgoing" && /^#[0-9a-f]{8}$/i.test(value)
      ? `${value.slice(0, 7)}:${Number.parseInt(value.slice(7), 16) / 255}`
      : value;
    lines.push(`${key} = ${encoded}`);
  }
  return lines.join("\n") + "\n";
}

export function exportPlatformTheme(
  platform: ThemePlatform,
  palette: Palette,
  base: Palette,
  imported?: ImportedTheme,
  wallpaper?: Wallpaper | null,
  options?: { includeDefaults?: boolean },
): Promise<Blob> {
  if (platform === "tdesktop") {
    const accent = changedColor(palette, base, ["historyLinkInFg", "windowActiveTextFg"]);
    let themed = accent && palette.color("mediaviewTextLinkFg") === base.color("mediaviewTextLinkFg")
      ? palette.withColor("mediaviewTextLinkFg", accent) : palette;
    for (const [icon, circle, text] of [
      ["historyFileOutIconFg", "msgFileOutBg", "historyTextOutFg"],
      ["historyFileOutIconFgSelected", "msgFileOutBgSelected", "historyTextOutFgSelected"],
    ] as const) {
      const foreground = themed.color(icon);
      const background = themed.color(circle);
      if ((foreground !== base.color(icon) || background !== base.color(circle))
        && readableOn(foreground, background, 3) !== foreground.slice(0, 7)) {
        themed = themed.withColor(icon, readableOn(themed.color(text), background, 3));
      }
    }
    return exportTheme(themed, imported, wallpaper, options);
  }
  const entries = platform === "android" ? androidThemeFields(palette, base)
    : platform === "macos" ? macosThemeFields(palette, base) : nativeFields(platform, palette, base);
  const name = palette.fields.get("name")?.replace(/[\r\n]/g, " ").trim() || "Telegram";
  const cloudWallpaper = wallpaperLink(palette.fields.get("wallpaper"));
  const image = wallpaper === undefined ? imported?.wallpaper : wallpaper;
  const contentType = `application/x-tgtheme-${platform}`;
  if (platform === "android") {
    if (image) {
      for (const key of entries.keys()) {
        if (key === "chat_wallpaper" || key.startsWith("chat_wallpaper_gradient_to")) entries.delete(key);
      }
    }
    const lines = [...entries].map(([key, value]) => `${key}=${Number.parseInt(argb(value), 16) | 0}`);
    if (cloudWallpaper && !image) {
      const link = new URL("https://attheme.org");
      link.search = cloudWallpaper.url.search;
      link.searchParams.set("slug", cloudWallpaper.slug);
      lines.unshift(`WLS=${link.origin}?${link.searchParams.toString()}`);
    }
    const parts: BlobPart[] = [new TextEncoder().encode(lines.join("\n") + "\n")];
    if (image) parts.push("WPS\n", new Uint8Array(image.bytes), "\nWPE\n");
    return Promise.resolve(new Blob(parts, { type: contentType }));
  }
  entries.set("name", name);
  if (platform === "ios") {
    entries.set("chat_defaultWallpaper", cloudWallpaper ? iosWallpaper(cloudWallpaper.slug, cloudWallpaper.url.searchParams) : "builtin");
    return Promise.resolve(new Blob([iosText(entries)], { type: contentType }));
  }
  if (cloudWallpaper) entries.set("wallpaper", cloudWallpaper.url.href);
  return Promise.resolve(new Blob([macosText(entries)], { type: contentType }));
}
