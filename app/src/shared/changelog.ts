/**
 * What changed in each version, newest first: one short line per change (its Spanish in
 * shared/i18n.es.ts), shown on the dashboard's
 * What's new page (the sidebar's App group), and this version's on the Updates page. Add the next
 * version's lines at the top as they land; the release takes them as they are (updates.md).
 */
export interface ChangelogEntry {
  version: string
  items: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.3.18',
    items: [
      "Cooldowns: a skill can now prompt you to keep a buff up. For the Gladiator, Ruinous Blow flashes while Furor is about to run out (or just did) and a charge is ready; set how early it warns and how long it keeps prompting, per skill.",
      "Cooldowns: optional sounds, none by default. Each skill can play a sound when a charge comes back and when the keep-up prompt starts: one of ours or your own mp3, with its own volume. The available and keep-up highlights have their own style and colour.",
      "Characters: one the game no longer lists on the character selection screen (deleted in game) is hidden from the Characters page and from the Lokthar site, which also hides it. Nothing is deleted: it comes back if the game lists it again.",
    ],
  },
  {
    version: '0.3.17',
    items: [
      "Updated for the 2026-12-16 patch: the new monsters, bosses (Nightmare Layer II) and renamed ones are named in the meter, and the skill and buff names (Tempest's Call, Furor) are current.",
      "Cooldowns: a skill with charges, such as Focused Block, no longer gains charges as you play, and a use that reached the app twice counts once. If it shows more than 2 charges, set it back to 2.",
    ],
  },
  {
    version: '0.3.16',
    items: [
      'New Cooldowns page: pick the skills you want to track and each gets its own floating icon over the game, with the seconds left and a highlight while it is ready (a green glow, a pulse, a border or one flash, your choice). It follows skills with charges, such as Focused Block, and learns how many charges a skill has by itself.',
      'Cooldowns are kept per character and swap when you change character, and only your class\' skills are offered. The first time, the app needs to see you enter the game (go back to the character selection screen and enter again): it remembers your character after that, and tells your skills from other players\' by your own casts.',
      'Enemies nearby is a widget of its own again, switched on from Home or the PvP page even with the Unified HUD up; the PvP settings sit at the top of that page, folded away until you open them.',
      'Gathering: nodes that are up around you are marked on the maps, and one that just respawned stands out with a glowing plate and a ring; an arrow on the mini map and Map V2 points to the nearest one (or to a resource you gave priority, set in Gatherables).',
      'Character cards show each character\'s unbound and bound Kina, as last read at login and followed as you spend them or put the unbound in the server storage (log in with each character once with the overlay open to fill them in).',
      'Large Hidden Cubes are recognised and drawn in aquamarine on the maps and the Unified HUD.',
      'Map V2 keeps working when Windows stops feeding the screen capture: it places the map by your position meanwhile.',
    ],
  },
  {
    version: '0.3.15',
    items: [
      'Enemies nearby and its alert sound work again in the Abyss: players of your own faction from another server, who can now fight you there, count as enemies.',
      'The Guild page filters characters by gear score (700+ up to 3000+, the minimums to enter dungeons such as Ludra).',
    ],
  },
  {
    version: '0.3.14',
    items: [
      'New Guild page: every member of your Lokthar roster with all their characters, their gear score, combat power and Odyle energy, by member or as one list, filtered by class and name.',
      'Your characters sync with lokthar.com: it shows them on its dashboard with their energy and entries, your main is starred on the Characters page, and characters it has no alt for become your alts there (only if one of your characters is on an Aion 2 roster).',
      'New Join requests widget: everyone who asks to join your party, with class, combat power and gear score (the game shows only the first), up while people apply and hidden after a time you set.',
      'Odyle Energy updates the moment you open a chest or use a recharge item.',
      'Abyssal Forge: Ludra Easy and Hard fights are recorded, and the Combat history tells the difficulty (and the other dungeons\') apart.',
    ],
  },
  {
    version: '0.3.13',
    items: [
      'New Unified HUD (its own page): one small bar at the top of the game with the next two events and your ping, which unfolds on hover into buttons for the DPS meter, map, kill feed, pets and Boss Runs, a speaker that mutes every sound, and a cog that opens the app. It shows what you are hitting, Kina and Abyss Points per hour while they come in (a rift\'s total during a Spacetime Rift), a Hidden Cube in view, the enemies who can attack you, a field boss alive, a guild event about to start and where you last died, each only while it matters.',
      'The Unified HUD is on from this version and the other widgets (map, timer bar, Boss Runs, kill feed, Enemies, My skills, Training dummy and Buffs) start closed, once: the DPS meter and the pets HUD stay as you had them, and each widget is a click away from the HUD\'s buttons or its page. The HUD shows your Odyle Energy and ping by default, and its settings page is reorganised.',
      'The Unified HUD shows a player the moment you select them (name, class, legion, combat power, gear score), and keeps what it learns of each player between runs; the DPS meter can follow your last hit so hitting a player shows at once.',
      'Abyss Points per hour, like the Kina: at the top right of the HUD and on the Session page, with this week\'s total against its limit.',
      'New Cache page (in Records): the disk the app uses, with buttons to clear it.',
      'Combat history (was History): a fight opens in the page with a Back button, keeps real player names, and fights are grouped by dungeon.',
      'DPS meter: three row styles, combat power next to names, and a bars-only mode.',
      'PvP fights: Details lists everyone in them, with a rotation timeline and each kill\'s Abyss Points.',
      'Abyss Points count from your balance, so corridor kills show; My skills has an X.',
      'The PvP page lists your rift farms with the Abyss Points earned in each.',
      'The DPS meter reads the game\'s traffic again after the 2026-11-04 patch.',
      'Pets keep the souls past a level\'s cost, and a pet from a chest counts at once.',
      'A field boss that is up stays on the timer bar as Alive.',
    ],
  },
  {
    version: '0.3.12',
    items: [
      'Eternal Gartua and High Commander Lagta respawn 11 hours after they die (the 2026-11-04 patch), on both sides, and Argo, the Spirit King spawns at 10:30 and 22:30 every day: lokthar.com has the new times, and the Field Bosses page takes them from the game as before.',
      'Watcher Kaira no longer stays dead on the Abyss tab after you see it killed: it counts down to its next scheduled spawn.',
    ],
  },
  {
    version: '0.3.11',
    items: [
      'New Guild Events page: the guild\'s events on lokthar.com that ask who is coming (the Rift at 23, a raid night...), answered Sign up, Maybe or Decline, here or from a popup over the game in the bottom right corner of the screen, as soon as an event is made. Open one to see who comes, going first, then maybe, with each player\'s class, gear score and combat power. The site knows you by your characters: no sign-in.',
      'The Field Bosses page has an Abyss tab: Argo, Watcher Kaira, the three Guardian Lord Nahmas and the Executors, with their respawns and alerts, updated each time you enter the Abyss.',
      'The timer bar names a timer the moment you hover its icon, with the time it starts.',
      'Watcher Kaira has its time on the Abyss tab (the game sends none: it follows its schedule, every 3 hours), and the Kaira alert now matches the game\'s countdown. Guardian Lord Nahma\'s alert takes the game\'s own time once you enter the Abyss, and is at 21:10, as the game has it. The South America region is confirmed (UTC-3).',
      'The Lokthar sync sends the Abyss\'s bosses too, so lokthar.com follows Argo, the Spirit King from the game (it respawns 12 hours after it dies).',
      'New Boss Runs page: Verteron\'s bosses in the order they spawn, each with its closest Kibelisk as chat calls it (Dartan, TP 33), and a list over the game that comes up by itself when more than 2 spawn within 10 minutes of each other; a boss killed near you is struck out and fades away. Move it by its header, size it by its corner, minimize it, or close it until the next run. How far ahead it looks, how many it lists, and whether it also comes up when several bosses are alive at once (leaving out the bosses you mark low priority there; Neikel, Kutar and Kernon, back every 30 minutes, start marked) are set on the page.',
      'The Field Bosses page has an Asmodian bosses tab: Altgard\'s 24 field bosses, with their respawns and alerts, updated when you open Altgard\'s map in game (an Elyos can too).',
    ],
  },
  {
    version: '0.3.10',
    items: [
      'The kill feed no longer wraps its title bar onto two lines, and it can be resized from its corner (a double-click there resets it).',
      'The Black Cloud Merchant\'s pets window goes away once the shop is gone from the screen, and comes back when you open a tab of the shop again.',
      'The Black Cloud Merchant\'s pets are forgotten when you switch characters: each character has its own shop.',
      'Hidden Cubes are cleared when you switch characters, like the merchant\'s pets.',
      'The Characters page takes a Nightmare or an Ascension Trial off as soon as you enter it, and the Ascension Trial shows the entries you have left (it showed the weekly cap before).',
      'Escape puts the dashboard away (back to the game); in a text box it leaves the box first, and on a pet\'s map it closes the map first.',
    ],
  },
  {
    version: '0.3.9',
    items: [
      'Where you last died in PvP is marked with a skull on the maps (Map page, map overlay, Map V2), and the kill feed\'s skull opens a small map of it.',
      'The floating icon shows a yellow "!" when a newer version is out (looked up by itself now and then), in place of the session\'s soul count.',
      'Enemies on the map are red when they can attack you (PvP on, or anyone in the Abyss) and grey with their PvP off.',
      'The kill feed has a speaker button to mute or unmute the enemy sound.',"Enemies nearby reads players' PvP right: some with it off were marked PvP (and set off the sound), and a player switching it on in view is marked straight away.",
      'The DPS meter has a button to show or hide the My skills overlay.',
      "The Characters page shows each character's Abyss corridors (Reshanta's Root, Sulfur Tree Island, Archipelago of Siel's Wings): which are still to do since the last reset, on Mondays, Thursdays and Saturdays at 21:00.",
      "Markers on the game's own map: pick the part of the screen where you keep the game's map, and gatherables, your tracked pets' spawns, Hidden Cubes and enemies are drawn on it, following it as you zoom and move it (the new Map V2 page).",
      "The markers on the game's map follow it more surely: the game's own map of your zone at full detail is downloaded the first time you are there and kept (the one the app comes with is used meanwhile).",
      'Gatherables on the maps: ores, gemstones, logs and plants in Verteron and Altgard, as their icons, on the Map page and the map overlay (a switch on each). A new Gatherables page pins the ones you are after, so the maps show only those.',
      'The Map page keeps its switches (Pets you still need, Hidden Cubes, the pets hidden) as you left them.',
      'Resizable map overlay: drag its bottom-right corner (double-click it for the default size). Hovering the map shows a slider for its opacity.',
      'Resizable DPS meter: drag its bottom-right corner (double-click it for the default size). It can also hide itself when no damage has come in for a while (15 s by default), in its settings on the Combat Meter page and in Settings.',
      "The Characters page: every character of your account with its class, level, gear score, combat power and portrait, and their Odyle Energy, Nightmare and Ascension Trial at a glance, read at each login and refilled on the game's schedule in between.",
      'What the game sends as you connect, before the overlay found its connection, is read too: nothing from the login is missed when the overlay opens with the game.'],
  },
  {
    version: '0.3.8',
    items: ['The Spacetime Rift and the daily and weekly resets were an hour off: the rift is now at 2, 5, 8... UTC (17:00 in Buenos Aires) and the resets at 07:00 UTC (04:00 in Buenos Aires).'],
  },
  {
    version: '0.3.7',
    items: [
      'In the Abyss, where everyone fights, the enemy sound plays for every enemy, PvP on or not.',
      'The app is now lokthar-overlay.exe (was Aion2DropTracker.exe). A taskbar pin to the old one needs pinning again; a portable copy of 0.3.6 or older updates by hand this once.',
    ],
  },
  {
    version: '0.3.6',
    items: [
      'Alt+Shift+R starts and stops the packet log from the game, with a pill over the game while it records.',
      'The packet log can be copied while it runs: it is written to disk every second.',
      'Enemies nearby and the PvP log show combat power as soon as a player comes into view.',
      'PvP fight details include your allies\' hits on the enemy and the enemy\'s hits on them.',
      'Alt+E hides the dashboard again when it is open.',
      'PvP fight details show the enemy\'s name in red.',
      'The app is in Spanish (with the community\'s game words), or English: switch on Home or in Settings.',
      'The app opens on Home, with a greeting that knows the time and what is going on.',
      'Enemies nearby marks the players with their PvP on and lists them first; the enemy sound plays only for them (a setting on the PvP page).',
      'Without Npcap, Home says so with a link to download it, and the overlay starts by itself once it is installed.',
    ],
  },
  {
    version: '0.3.5',
    items: [
      'Check for updates now downloads, installs and restarts by itself, the portable copy included.',
      'Updates and What\'s new have their own place in the sidebar.',
    ],
  },
  {
    version: '0.3.4',
    items: [
      'Click your PvP kills and deaths to see the fight: damage, DPS and skills on both sides.',
      'Fights are saved for assists too, when someone else takes the kill.',
      'Enemy players show as red pins on the map overlay.',
      'Fixed: enemies stayed on the Enemies nearby list after leaving or dying.',
      'Players\' classes are read from the skills they use: class icons on kills, enemies and fights.',
    ],
  },
  {
    version: '0.3.3',
    items: [
      'New Enemies nearby overlay: enemy players around you, with class, server and combat power.',
      'Sound alert when an enemy comes into view (Enemy spotted by default).',
      'Your target under the kill feed: class icon, name, server and combat power.',
      'Class icons on the kill feed, the PvP page and the Enemies list.',
      'Kill feed and Enemies: background opacity down to none, with glowing text.',
      'Kill feed and Enemies can be minimized from their header.',
      'All PvP overlay settings are now on the PvP page.',
      'Choose the Hidden Cube sound, test it, or add your own mp3.',
      'Pin as many pets as you like; the HUD shows the first 15 and counts the rest.',
      'Pin or unpin a pet from its own page.',
      'HUD mode (this session or pinned) can be switched from the Pets page.',
      'The map overlay always shows your pinned pets that spawn in your zone.',
      'Pets page: "only in Verteron/Altgard" and "only in Reshanta" labels per faction filter.',
      'Bigger, square map on a pet\'s page.',
      'Fixed: pets jumping to "max" before reaching Lv3.',
      'This What\'s new page.',
    ],
  },
  {
    version: '0.3.2',
    items: [
      'Portable zip: run without installing.',
      'Sync now button for field boss timers.',
      'Field Bosses page shows time left and exact respawn times.',
      'Packet log for debugging, in Settings → Developer.',
    ],
  },
  {
    version: '0.3.1',
    items: [
      'Minimize buttons on the damage meter, map and training overlays.',
      'The dashboard hides when you click back into the game.',
      'Fixed: clicks ignored on the meter and map overlays.',
      'Fixed: the CC overlay could not be dragged.',
      'Centre on me button on the map overlay; the map stays shown when you fly.',
      'Training runs keep a full skill breakdown, with Details.',
    ],
  },
]
