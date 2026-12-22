// Tutta l'estetica in un colpo solo, per le tre modalità di #/w/est-*: ogni voce con la sua stagione e la sua provenienza.
// La stagione non è scritta sugli oggetti: si riconosce dalla filigrana che il gioco mette sull'icona.
const ITEM = 'DestinyInventoryItemDefinition';
const ICONS = '/common/destiny2_content/icons/', PGCR = '/img/destiny_content/pgcr/';

// Inizio del nome della filigrana (ultimi 20 caratteri del file) → stagione, o evento annuale.
export const MARKS = {
  '16ac8f62': 28, dc445fb6: 28, '47acf973': 28, f2b8c447: 27, '27bae0d8': 27, '7699c22f': 27, '59eac467': 26, '16ddb15d': 26, '570bffda': 25,
  ef125281: 24, '8a1fc38b': 24, '6bfe6b9d': 24, b7959223: 23, '086d88a9': 23, '4144e76c': 22, c2f68c65: 21, a3f88faa: 20, b6b89f59: 20, '4af07ee9': 19,
  bbf00caf: 18, '237e492d': 17, f2959848: 16, d0e2abc8: 16, '839a5388': 15, b2fc8cb9: 15, '3b95a023': 14, '80168d58': 13, '26140df7': 12, '7f388bd1': 12,
  a90a2847: 11, '7b52ef37': 10, '43b0e5e8': 9, b1b00aad: 8, '708bca95': 8, a2e0cf90: 7, b1daec1c: 6, cbffc448: 5, '1fe2573d': 4, '3cc49897': 3,
  ec20fcdb: 2, '5d298a89': 1, '47a42743': 1, '98178375': 1,
  '29934d79': 'solstizio', '1517af33': 'anime', '9af4b7ab': 'aurora', cc25efb6: 'giochi', c69dfb64: 'scarlatti', d4e0414f: 'rievocazione',
};
const EVENTS = { solstizio: 'Solstizio', anime: 'Festa delle Anime Perdute', aurora: 'Aurora', giochi: 'Giochi dei Guardiani', scarlatti: 'Giorni Scarlatti', rievocazione: 'Rievocazione' };
// Il manifest non ha uno sfondo per ogni stagione: dove manca si usa l'attività simbolo di quel periodo.
export const ART = {
  1: 'raid_gluttony', 2: 'raids_leviathan_eater_of_worlds', 3: 'raid_greed', 4: 'raid_beanstalk', 5: 'raids.1305rh0093145r13t5hn10tnz.raid_sunset', 6: 'arena_sundial', 7: 'raid_eclipse',
  8: 'raid_garden_of_salvation', 9: 'sundial_spire', 10: 'mission_labyrinth', 11: 'dungeon_prophecy', 12: 'europa-raid-deep-stone-crypt', 13: 'cosmodrome_fallen_saber', 14: 'vault_of_glass',
  15: '30th-anniversary-grasp-of-avarice', 16: 'raid_nemesis', 17: 'dungeon_duality', 18: 'raid_kings_fall', 19: 'dungeon_spire_of_the_watcher', 20: 'raid_root_of_nightmares', 21: 'dungeon_ghosts_of_the_deep',
  22: 'raid_crotas_end', 23: 'dungeon_ridgeline', 24: 'raid_splinter', 25: 'raid_garden_of_salvation', 26: 'dungeon_delver', 27: 'raid_gateways', 28: 'dungeon_equilibrium',
};
const NAMES = { 1: 'La Guerra Rossa' };

// Provenienze: la prima regola che riconosce il testo vince. kind: attivita, evento, negozio.
const SOURCES = [
  ['vetro', 'Volta di Vetro', 'attivita', 'vault_of_glass', /Volta di Vetro/i],
  ['desiderio', 'Ultimo desiderio', 'attivita', 'raid_beanstalk', /Ultimo Desiderio/i],
  ['giardino', 'Giardino della Salvezza', 'attivita', 'raid_garden_of_salvation', /Giardino della Salvezza/i],
  ['cripta', 'Cripta di Pietrafonda', 'attivita', 'europa-raid-deep-stone-crypt', /Pietrafonda/i],
  ['discepolo', 'Promessa del Discepolo', 'attivita', 'raid_nemesis', /Promessa del Discepolo/i],
  ['re', 'La caduta di un Re', 'attivita', 'raid_kings_fall', /caduta di un Re/i],
  ['incubi', 'La radice degli incubi', 'attivita', 'raid_root_of_nightmares', /radice degli incubi/i],
  ['crota', 'La fine di Crota', 'attivita', 'raid_crotas_end', /fine di Crota/i],
  ['orlo', 'Orlo della Salvezza', 'attivita', 'raid_splinter', /Orlo della Salvezza/i],
  ['deserto', 'Deserto perpetuo', 'attivita', 'raid_gateways', /Deserto perpetuo/i],
  ['pantheon', 'Pantheon', 'attivita', 'pantheon_calus', /Pantheon/i],
  ['leviatano', 'Leviatano', 'attivita', 'raid_gluttony', /Leviatano|Corona del tormento|Serraglio|Sciagura del passato/i],
  ['segrete', 'Segrete', 'attivita', 'dungeon_equilibrium', /segreta|Equilibrio|Dottrina dilaniata/i],
  ['osiride', 'Prove di Osiride', 'attivita', 'sundial_spire', /Prove|Faro/],
  ['ferro', 'Stendardo di Ferro', 'attivita', 'crucible_bannerfall', /Stendardo di Ferro|Saladin/i],
  ['anime', 'Festa delle Anime Perdute', 'evento', 'mission_labyrinth', /Anime Perdute/i],
  ['aurora', 'Aurora', 'evento', 'dawning', /Aurora/],
  ['solstizio', 'Solstizio', 'evento', 'supremacy', /Solstizio/i],
  ['giochi', 'Giochi dei Guardiani', 'evento', 'cosmodrome_fallen_saber', /Giochi dei Guardiani/i],
  ['eventi', 'Altri eventi', 'evento', 'lawless_frontier_europa', /event|Scarlatti|Rievocazione|Rito dei Nove|Chiamata alle Armi|Gare di Astori/i],
  ['pass', 'Pass ricompense', 'negozio', 'season_19_exotic_mission', /\bPass\b/i],
  ['everversum', 'Everversum', 'negozio', 'social_traveler', /Everversum|engrammi luminosi/i],
  ['offerte', 'Offerte e bonus di Bungie', 'negozio', 'black_armory-ba_quests.nux_cinematic', /offerta speciale|prenotazione|deluxe|beneficenza|Porta un amico/i],
  ['trionfo', 'Monumento al trionfo', 'attivita', 'throneworld_freeroam', /Monumento al trionfo|Momenti di trionfo|trionfo/i],
  ['xur', 'Xûr', 'attivita', '30th-anniversary-grasp-of-avarice', /X[uû]r/i],
  ['azzardo', 'Azzardo', 'attivita', 'empire-hunt-chowder', /Azzardo|Ramingo/i],
  ['crogiolo', 'Crogiolo', 'attivita', 'crucible_bannerfall', /Crogiolo|Shaxx/i],
  ['assalti', 'Assalti e Cala la Notte', 'attivita', 'rituals_a_garden_world', /assalt|Cala la Notte|Zavala|Avanguardia/i],
  ['stagioni', 'Stagioni ed episodi', 'attivita', 'season_20_battleground_bulkhead', /stagion|episodio|Ribelli/i],
  ['imprese', 'Campagne e imprese', 'attivita', 'lightfall_mission_chaos_orbit', /campagna|impresa|missione|sottoclasse/i],
  ['pianeti', 'Esplorazione', 'attivita', 'nessus_battleground_oracle', /esplorazione|Completa le attività|mappe del tesoro|Forzieri|su Io|evento pubblico/i],
  ['altro', 'Altre provenienze', 'attivita', 'arena_sundial', /./],
];

const short = (p) => (p || '').startsWith(ICONS) ? p.slice(ICONS.length) : p || '';
let made = null; // { store, data }
export function cosmetics(store) {
  if (made?.store === store) return made.data;
  const seasons = store.cat.prepare("SELECT id FROM catalog WHERE tbl = 'DestinySeasonDefinition'").all().map(r => store.getDef('DestinySeasonDefinition', r.id)).filter(s => s?.seasonNumber)
    .map(s => ({ n: s.seasonNumber, name: NAMES[s.seasonNumber] || (s.displayProperties?.name || '').replace(/^Stag\. /, 'Stagione '), date: s.startDate || '', icon: s.displayProperties?.icon || '', art: `${PGCR}${ART[s.seasonNumber]}.jpg` }))
    .sort((a, b) => b.n - a.n);
  const rows = store.cat.prepare("SELECT id, name, type_name, sec_tab, tier_type, class_type, icon, image, sort_index FROM catalog WHERE sec = 'estetica' AND name <> '' AND redacted = 0 AND coalesce(type_name, '') <> 'Torna ai predefiniti' ORDER BY sort_index DESC").all();
  const items = rows.map(r => {
    const def = store.getDef(ITEM, r.id) || {};
    const mark = MARKS[(def.iconWatermark || '').slice(-20, -12)];
    const text = def.collectibleHash ? store.getDef('DestinyCollectibleDefinition', def.collectibleHash)?.sourceString || '' : '';
    const from = text ? SOURCES.find(s => s[4].test(text))[0] : '';
    return [r.id, r.name, r.type_name || '', r.sec_tab, r.tier_type || 0, r.class_type ?? 3, short(r.icon), r.sec_tab === 'emblemi' ? short(def.secondarySpecial || def.secondaryIcon) : r.image || '', mark || 0, from, text.replace(/^Fonte:\s*/i, '').replace(/\.$/, '')];
  });
  const data = { icons: ICONS, seasons, events: EVENTS, sources: SOURCES.map(([id, name, kind, art]) => ({ id, name, kind, art: `${PGCR}${art}.jpg` })), items };
  made = { store, data };
  return data;
}
