// Etichette italiane e raggruppamento delle tabelle del manifest.
export const GROUPS = [
  'Oggetti', 'Attività', 'Progressione e Trionfi', 'Venditori ed Economia',
  'Combattimento e Statistiche', 'Mondo e Lore', 'Personaggio', 'Sistema',
];

export const TABLES = {
  DestinyInventoryItemDefinition: ['Oggetti', 'Oggetti (tutti)'],
  DestinyInventoryItemLiteDefinition: ['Oggetti', 'Oggetti (lite)'],
  DestinyCollectibleDefinition: ['Oggetti', 'Collezionabili'],
  DestinyPlugSetDefinition: ['Oggetti', 'Set di plug'],
  DestinySocketTypeDefinition: ['Oggetti', 'Tipi di socket'],
  DestinySocketCategoryDefinition: ['Oggetti', 'Categorie di socket'],
  DestinyItemCategoryDefinition: ['Oggetti', 'Categorie di oggetti'],
  DestinyItemTierTypeDefinition: ['Oggetti', 'Rarità'],
  DestinyEquipmentSlotDefinition: ['Oggetti', 'Slot equipaggiamento'],
  DestinyInventoryBucketDefinition: ['Oggetti', 'Contenitori inventario'],
  DestinyEquipableItemSetDefinition: ['Oggetti', 'Set di armatura'],
  DestinyPowerCapDefinition: ['Oggetti', 'Limiti di potere'],
  DestinySandboxPatternDefinition: ['Oggetti', 'Schemi sandbox'],
  DestinyArtDyeChannelDefinition: ['Oggetti', 'Canali tinture'],
  DestinyArtDyeReferenceDefinition: ['Oggetti', 'Riferimenti tinture'],
  DestinyItemFilterDefinition: ['Oggetti', 'Filtri oggetti'],

  DestinyActivityDefinition: ['Attività', 'Attività'],
  DestinyActivityModeDefinition: ['Attività', 'Modalità attività'],
  DestinyActivityTypeDefinition: ['Attività', 'Tipi di attività'],
  DestinyActivityModifierDefinition: ['Attività', 'Modificatori'],
  DestinyActivityGraphDefinition: ['Attività', 'Mappe del Direttore'],
  DestinyActivityInteractableDefinition: ['Attività', 'Elementi interattivi'],
  DestinyActivityFamilyDefinition: ['Attività', 'Famiglie di attività'],
  DestinyActivitySelectableSkullCategoryDefinition: ['Attività', 'Categorie di teschi'],
  DestinyActivitySelectableSkullExclusionGroupDefinition: ['Attività', 'Esclusioni teschi'],
  DestinyActivitySkullCategoryDefinition: ['Attività', 'Categorie teschi'],
  DestinyActivityDifficultyTierCollectionDefinition: ['Attività', 'Livelli di difficoltà'],
  DestinyActivityLoadoutRestrictionDefinition: ['Attività', 'Restrizioni equipaggiamento'],
  DestinyFireteamFinderActivityGraphDefinition: ['Attività', 'Cerca squadra: mappe'],
  DestinyFireteamFinderActivitySetDefinition: ['Attività', 'Cerca squadra: set'],
  DestinyFireteamFinderOptionDefinition: ['Attività', 'Cerca squadra: opzioni'],
  DestinyFireteamFinderOptionGroupDefinition: ['Attività', 'Cerca squadra: gruppi'],
  DestinyFireteamFinderLabelDefinition: ['Attività', 'Cerca squadra: etichette'],
  DestinyFireteamFinderLabelGroupDefinition: ['Attività', 'Cerca squadra: gruppi etichette'],
  DestinyFireteamFinderConstantsDefinition: ['Attività', 'Cerca squadra: costanti'],
  DestinyPortalActivityDefinition: ['Attività', 'Portale: attività'],
  DestinyRewardSourceDefinition: ['Attività', 'Fonti di ricompense'],

  DestinyRecordDefinition: ['Progressione e Trionfi', 'Trionfi e record'],
  DestinyPresentationNodeDefinition: ['Progressione e Trionfi', 'Nodi di presentazione'],
  DestinyObjectiveDefinition: ['Progressione e Trionfi', 'Obiettivi'],
  DestinyProgressionDefinition: ['Progressione e Trionfi', 'Progressioni'],
  DestinyProgressionLevelRequirementDefinition: ['Progressione e Trionfi', 'Requisiti di livello'],
  DestinyProgressionMappingDefinition: ['Progressione e Trionfi', 'Mappature progressione'],
  DestinySeasonDefinition: ['Progressione e Trionfi', 'Stagioni'],
  DestinySeasonPassDefinition: ['Progressione e Trionfi', 'Pass stagionali'],
  DestinyEventCardDefinition: ['Progressione e Trionfi', 'Carte evento'],
  DestinyMetricDefinition: ['Progressione e Trionfi', 'Metriche'],
  DestinyMilestoneDefinition: ['Progressione e Trionfi', 'Traguardi'],
  DestinyTalentGridDefinition: ['Progressione e Trionfi', 'Griglie talenti'],
  DestinyArtifactDefinition: ['Progressione e Trionfi', 'Artefatti'],
  DestinyGuardianRankDefinition: ['Progressione e Trionfi', 'Gradi Guardiano'],
  DestinyGuardianRankConstantsDefinition: ['Progressione e Trionfi', 'Gradi: costanti'],
  DestinyLoadoutConstantsDefinition: ['Progressione e Trionfi', 'Equipaggiamenti: costanti'],
  DestinyLoadoutColorDefinition: ['Progressione e Trionfi', 'Equipaggiamenti: colori'],
  DestinyLoadoutIconDefinition: ['Progressione e Trionfi', 'Equipaggiamenti: icone'],
  DestinyLoadoutNameDefinition: ['Progressione e Trionfi', 'Equipaggiamenti: nomi'],

  DestinyVendorDefinition: ['Venditori ed Economia', 'Venditori'],
  DestinyVendorGroupDefinition: ['Venditori ed Economia', 'Gruppi di venditori'],
  DestinyFactionDefinition: ['Venditori ed Economia', 'Fazioni'],
  DestinyMaterialRequirementSetDefinition: ['Venditori ed Economia', 'Requisiti materiali'],
  DestinyUnlockDefinition: ['Venditori ed Economia', 'Sblocchi'],
  DestinyUnlockValueDefinition: ['Venditori ed Economia', 'Valori di sblocco'],

  DestinyStatDefinition: ['Combattimento e Statistiche', 'Statistiche'],
  DestinyStatGroupDefinition: ['Combattimento e Statistiche', 'Gruppi di statistiche'],
  DestinySandboxPerkDefinition: ['Combattimento e Statistiche', 'Perk sandbox'],
  DestinyDamageTypeDefinition: ['Combattimento e Statistiche', 'Tipi di danno'],
  DestinyBreakerTypeDefinition: ['Combattimento e Statistiche', 'Tipi di campione'],
  DestinyTraitDefinition: ['Combattimento e Statistiche', 'Tratti'],
  DestinyTraitCategoryDefinition: ['Combattimento e Statistiche', 'Categorie di tratti'],
  DestinyHistoricalStatsDefinition: ['Combattimento e Statistiche', 'Statistiche storiche'],
  DestinyEnergyTypeDefinition: ['Combattimento e Statistiche', 'Tipi di energia'],

  DestinyDestinationDefinition: ['Mondo e Lore', 'Destinazioni'],
  DestinyPlaceDefinition: ['Mondo e Lore', 'Luoghi'],
  DestinyLocationDefinition: ['Mondo e Lore', 'Posizioni'],
  DestinyLoreDefinition: ['Mondo e Lore', 'Lore'],
  DestinyBondDefinition: ['Mondo e Lore', 'Legami'],
  DestinyCharacterCustomizationOptionDefinition: ['Personaggio', 'Personalizzazione'],
  DestinyCharacterCustomizationCategoryDefinition: ['Personaggio', 'Categorie personalizzazione'],

  DestinyClassDefinition: ['Personaggio', 'Classi'],
  DestinyRaceDefinition: ['Personaggio', 'Razze'],
  DestinyGenderDefinition: ['Personaggio', 'Generi'],
  DestinyRaceGenderMappingDefinition: ['Personaggio', 'Razza/genere'],
  DestinySocialCommendationDefinition: ['Personaggio', 'Encomi'],
  DestinySocialCommendationNodeDefinition: ['Personaggio', 'Gruppi di encomi'],
  DestinyMedalTierDefinition: ['Personaggio', 'Livelli medaglie'],
  DestinyRewardAdjusterPointerDefinition: ['Sistema', 'Regolatori ricompense'],
  DestinyRewardAdjusterProgressionMapDefinition: ['Sistema', 'Mappe regolatori'],
  DestinyRewardItemListDefinition: ['Sistema', 'Liste ricompense'],
  DestinyRewardMappingDefinition: ['Sistema', 'Mappature ricompense'],
  DestinyRewardSheetDefinition: ['Sistema', 'Schede ricompense'],
  DestinyChecklistDefinition: ['Sistema', 'Checklist'],
  DestinyReportReasonCategoryDefinition: ['Sistema', 'Motivi segnalazione'],
  DestinyEntitlementOfferDefinition: ['Sistema', 'Offerte'],
  DestinyNodeStepSummaryDefinition: ['Sistema', 'Riepiloghi nodi'],
  DestinyAchievementDefinition: ['Sistema', 'Obiettivi piattaforma'],
  DestinyIconDefinition: ['Sistema', 'Icone'],
  DestinyGlobalConstantsDefinition: ['Sistema', 'Costanti globali'],
  DestinyInventoryItemConstantsDefinition: ['Sistema', 'Costanti oggetti'],
  DestinyPlatformBucketMappingDefinition: ['Sistema', 'Mappature piattaforma'],
  DestinySackRewardItemListDefinition: ['Sistema', 'Liste ricompense sacche'],
  DestinyUnlockCountMappingDefinition: ['Sistema', 'Conteggi sblocchi'],
  DestinyUnlockEventDefinition: ['Sistema', 'Eventi di sblocco'],
  DestinyUnlockExpressionMappingDefinition: ['Sistema', 'Espressioni di sblocco'],
};

export function tableInfo(name) {
  const t = TABLES[name];
  if (t) return { group: t[0], label: t[1] };
  const pretty = name.replace(/^Destiny/, '').replace(/Definition$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return { group: 'Sistema', label: pretty };
}

// Enum DestinyItemType
export const ITEM_TYPES = {
  0: 'Nessuno', 1: 'Valute', 2: 'Armature', 3: 'Armi', 7: 'Messaggi', 8: 'Engrammi', 9: 'Consumabili',
  10: 'Materiali di scambio', 11: 'Ricompense missione', 12: 'Passi missione', 13: 'Passi completati',
  14: 'Emblemi', 15: 'Missioni', 16: 'Sottoclassi', 17: 'Stendardi clan', 18: 'Aure', 19: 'Mod',
  20: 'Segnaposto', 21: 'Navi', 22: 'Veicoli', 23: 'Emote', 24: 'Spettri', 25: 'Pacchetti',
  26: 'Taglie', 27: 'Involucri', 28: 'Artefatti stagionali', 29: 'Finali', 30: 'Schemi',
};

// Sezioni principali in home: [itemType, icona]
export const FEATURED = [3, 2, 19, 24, 16, 14, 21, 22, 23, 29, 9, 15, 26, 30];

export const CLASSES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone', 3: 'Tutte le classi' };

export const TIER_COLORS = { 6: '#ceae33', 5: '#7a4a9c', 4: '#5076a3', 3: '#366f42', 2: '#8c8680', 1: '#8c8680', 0: '#444' };

export const AMMO = { 1: 'Primarie', 2: 'Speciali', 3: 'Pesanti' };
