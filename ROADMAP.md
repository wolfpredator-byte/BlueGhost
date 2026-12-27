# BlueGhost · Roadmap

Decisioni prese il 21 dicembre 2026. La visione del prodotto è in [DESTINY_BUILDER_PRODUCT_SPEC.md](DESTINY_BUILDER_PRODUCT_SPEC.md).

## Principi

- **Per tutti**: deve servire a chi ha appena iniziato e a chi gioca da anni. Il builder è la parte più elaborata, ma non l'unica.
- **Niente di nascosto**: nessun menu "tre puntini" come su Braytech. Le cose meno importanti si **accorpano** e si mettono più in basso, non si nascondono.
- **Il login non è obbligatorio**: la parte database (armi, armature, attività, come si ottengono le cose…) si usa senza account.
  Il login Bungie serve a personalizzare: inventario, build, statistiche del giocatore.
- **Nome**: BlueGhost. **Lingua**: per ora solo italiano. **Hosting**: sito pubblico (per ora si sviluppa in locale).
- **Costi**: nessun servizio a pagamento oltre all'abbonamento Claude dell'autore.

## Cosa cambia nel sito attuale

| Cosa | Decisione |
| --- | --- |
| Tabelle, vista JSON grezza, ricerca per hash | Fuori dalla navigazione, solo in modalità sviluppatore (`#/dev`) |
| Estetica | Resta, bassa priorità |
| Valute e materiali | Restano: fanno parte del gioco |
| Taglie, missioni attive | Nella pagina del giocatore (serve il login); nel database restano consultabili |
| Medaglie | Nelle statistiche del giocatore |
| Trionfi e titoli storici | Dentro Trionfi, sotto quelli attivi, come in gioco |
| Attività | Una voce per attività (es. "Campo di battaglia"); aprendola si vedono le versioni (esperto, privata, matchmaking…) e cosa può dare |
| Sottoclassi | Sezione principale, con super, aspetti, frammenti e abilità |
| Armi, armature, mod, artefatto, "Dove compare", "Può comparire su" | Da potenziare |

## Pilastri

1. **Enciclopedia** (alla light.gg): perk per colonna, calcolatore di statistiche, versioni a confronto, come si ottiene.
2. **Pagina del giocatore** (login): personaggio con la build attuale, taglie, missioni attive, trionfi, medaglie, statistiche.
3. **Inventario e Vault** (alla DIM): il minimo che serve al builder, poi loadout equipaggiabili.
4. **Builder**: pianificatore, ottimizzatore di statistiche armature, proposte con quello che possiedi, spiegazione delle sinergie.
5. **Cosa faccio oggi** (in home): rotazioni giornaliere e settimanali, Xûr, venditori, build consigliate, arma consigliata da farmare,
   percorso per i pezzi mancanti di una build.
6. **Sfide**: sfide personalizzate e casuali. Esempio: "da zero a eroe" in una campagna (si parte con equipaggiamento grigio e si usa solo
   quello che si ottiene), classe o sottoclasse casuale, come il randomizer di DIM.
7. **Mappe** (alla Braytech, ma di più): collezionabili e anche attività, venditori, punti di interesse, come una Google Maps di Destiny.
8. **Lore**: lettura comoda dei libri.
9. **Voto dei roll**: un grado per ogni arma (S god roll, A good roll, poi B, C, D, E, F), mostrato ovunque compare un'arma.
10. **Companion**: una pagina da tenere aperta mentre si gioca, con i propri loadout e un avviso sonoro per ogni arma ottenuta e il suo grado.
11. **Pulizia del deposito**: segna le armi da scartare in base al grado e ai filtri scelti.

## Dati oltre il manifest

Il manifest non contiene i numeri reali dei perk, le sinergie né la popolarità dei roll. Fonti:
- descrizioni della community (quelle che usa DIM, da Clarity) per gli effetti reali di perk ed esotiche;
- wiki di Destiny;
- fogli di calcolo della community con le statistiche reali (l'autore li sta cercando);
- curati a mano da noi: roll consigliati e build di riferimento;
- un **livello di parole chiave** su perk, aspetti, frammenti ed esotiche (Volatile, Incendio, Scossa, Orbi…) per far ragionare il builder.

## Il "compagno che parla": Claude come Spettro

Nessun LLM a pagamento dentro il sito. BlueGhost espone i suoi dati tramite un **server MCP**: chi usa Claude collega BlueGhost
come connettore e parla con Claude, che legge database, inventario e build dal sito. Claude diventa il proprio Spettro.
Il sito funziona comunque anche senza: il builder si basa su regole e parole chiave, non sull'LLM.

## Ordine di lavoro

1. Pulizia: fatto quanto descritto in "Cosa cambia nel sito attuale" (sviluppatore, sottoclassi, trionfi storici, attività raggruppate).
2. Schede arma, armatura e sottoclasse da companion: perk per colonna e calcolatore di statistiche. *Fatto*: perk selezionabili
   con perk migliorati, statistiche ricalcolate come in gioco, roll condivisibile nell'indirizzo (`?r=`), set e archetipi delle
   armature, sottoclassi con aspetti che sbloccano gli slot dei frammenti.
3. Livello di parole chiave e sinergie, e importazione dei dati della community. *Fatto*: 31 parole chiave (`server/keywords.js`),
   pagine Sinergie con "cosa la genera / cosa ne approfitta", descrizioni Clarity su perk, esotiche e abilità.
   **Prima di andare online**: chiedere la partnership a Clarity (gratuita per hobbisti) dal loro Discord,
   perché oltre 150 utenti è richiesta. Il Destiny Data Compendium è importato (1.188 voci collegate) ma acceso solo in locale (`COMPENDIUM=1`):
   **prima di andare online** serve il permesso dell'autore (Discord: destinydatacompendium).
4. Login Bungie e lettura dell'inventario; pagina del giocatore. *Fatto, da provare con un account vero*: accesso OAuth con sessione
   sul server, pagina `#/me` (personaggi, statistiche, build addosso con i perk reali, taglie e missioni con il progresso,
   trionfi, valute, zaino) e `#/me/deposito` (tutti gli oggetti, cerca anche per perk). Ogni oggetto si apre nel calcolatore
   con il proprio roll. Manca: medaglie e statistiche di gioco (API delle statistiche storiche).
   Le sessioni sopravvivono ai riavvii (`server/sessions.js`).
5. Builder. *Fatto (prima versione)*: pagina `#/b` con classe, sottoclasse (super, abilità, aspetti, frammenti con gli slot
   giusti), armatura ed arma esotica, sinergie della build ("si alimentano a vicenda", "manca chi la genera", "generate ma non
   sfruttate"), obiettivi per le sei statistiche e ottimizzatore sulle armature possedute (statistiche di base + frammenti +
   fino a 5 mod da +10, con i bonus dei set). Build nell'indirizzo, salvabili nel browser; dal profilo "Apri questa build nel
   builder". Dal 23/12/2026 anche le altre armi con i perk scelti e le proprie copie a confronto, e le mod da combattimento con il
   costo in energia (`server/builder.js`): contano nelle sinergie, nell'ottimizzatore e quando si equipaggia. Anche la
   calibrazione delle armature di livello 5 (la sceglie l'ottimizzatore), il manufatto (sette tra cui scegliere, sette posti per grado; si pianifica: le API non permettono
   di attivarlo) e "crea_build" del server MCP con armi, mod e manufatto. Da provare con un account vero: mod e calibrazione.
   Dal 24/12/2026 si parte dalla domanda (momento, esigenze, minacce) e un "Controllo della build" segnala i posti sprecati:
   regole in `public/build-rules.js`, ricavate dalla Loadout Masterclass di Aegis (https://youtu.be/Re8O9nyPajU, dicembre 2026)
   e riscritte con parole nostre. Sono pareri legati al bilanciamento di allora: da rivedere quando il gioco cambia.
   Controlli dell'ottimizzatore: priorità tra le statistiche, bonus dei set, pezzi bloccati o esclusi, armature contate come già al
   capolavoro, Spiriti degli oggetti di classe esotici. Pagina Loadout: build salvate sull'account
   (cifrate in `builds.enc`), dotazioni del gioco da applicare o sostituire, confronto con ciò che si ha addosso. Equipaggiando si attivano i perk scelti,
   se la copia li ha; gli oggetti smarriti si ritirano dal Deposito; "Torna a com'era" rimette l'equipaggiamento di prima dell'ultimo
   cambio. Per arrivare a DIM manca l'estetica (shader e decori nelle build).
6. Home "Cosa faccio oggi", sfide, loadout equipaggiabili, mappe, server MCP.
   *"Cosa faccio oggi": prima versione* (`server/today.js`): reset, incursioni con sfida, Xûr; con l'accesso anche attività in
   evidenza, imprese in scadenza o quasi finite e armi dei venditori con i perk. Manca: build consigliate e arma consigliata da
   farmare (serve una lista curata: Bungie dice cosa è disponibile, non cosa vale la pena).
   *Guida a passi* (25/12/2026): `#/b-guida`, otto passi (missione, armi, sottoclasse, esotica, mod, manufatto, armature, verifica).
   Ogni passo mostra i suoi traguardi e il pulsante per sistemare quello che manca; alla fine apre `#/b` con la stessa build.
   Regole in `public/guide-rules.js`, pagina in `public/builder-guida.js`. `#/b` senza una build porta qui.
   *Guida, seconda versione* (25/12/2026): si parte da quello che serve, da un'esotica, un'arma, una super o abilità, una sottoclasse o un
   effetto (`j` nell'indirizzo), e volendo da una segreta o incursione precisa (`at`, dati in `server/activity-brief.js`). L'ordine dei passi
   segue il punto di partenza. "Tre strade diverse" propone tre build per la stessa missione. Contano i gradi di armi e armature, i perk,
   gli Spiriti della copia e il campione fermato dal telaio (`public/gear-rules.js`, `championOf` in `server/builder.js`: tabella dalle
   note della 9.7.0, da rivedere quando Bungie la cambia).
   *Condizioni prima degli effetti* (26/12/2026, `public/perk-needs.js`): di ogni perk del manufatto, esotica e Spirito si legge cosa chiede
   (elemento, sottoclasse, effetto, tipo di arma) prima di contare le parole "corpo a corpo" o "granata". Se la build non può attivarlo,
   resta fuori e la pagina dice perché. È un'euristica sui testi italiani.
   *Esame con build di esperti* (26/12/2026, `public/expert-builds.js`): 33 build diverse (32 nel file, tolta una quasi uguale) di Mactics, Plunderthabooty e Llama, prese dai link DIM
   sotto i loro video. Lasciando fisse armi ed esotica, il motore sceglieva il 36% dei loro frammenti e ora il 55%; aspetti dal 55% al 61% contando
   anche la seconda opinione. Le build pesano poco nei voti, si citano sempre, e in Verifica si vedono le due più vicine.
   *Esotiche* (dopo la lettura di altre 5 trascrizioni di Mactics, Plunderthabooty e Llama): contano ricarica automatica, danni alle armi e danni
   corpo a corpo. Quella dell'esperto è tra le nostre prime cinque 25 volte su 33 (erano 18), ma è la prima solo 6 volte (erano 8).
   I lavori pesanti (catalogo del manifest, indici di Collezioni, Lore, Estetica, Trionfi) girano in un thread a parte (`server/heavy.js`): il sito risponde sempre.
   Quando la guida propone un'esotica mette da sola l'abilità che questa potenzia, mai nei posti scelti a mano (`pa` nel link: posti della guida).
   Fulminatore, Valicatore e Camminatore del vuoto restano senza esempi: le build vecchie avrebbero dati superati (scelta del proprietario).
   *Avvisi sulle armature nuove* (`public/upgrade-watch.js`, calcolo in `upgrade-worker.js` con `armor-optimizer.js`): quando arriva un pezzo
   che avvicina una build salvata al traguardo iniziale (`tg`), il sito dice quali pezzi cambiare, cosa sale e cosa scende. Vale per il
   browser in uso e a sito aperto. Mancano: avvisi a sito chiuso; boss e picco elementale, che il manifest non dichiara.
   *Loadout equipaggiabili: prima versione* (`server/equip.js`): dal builder, armi, armature, sottoclasse con aspetti e frammenti e
   mod (da +10 e da combattimento); prima l'elenco dei passi, poi la conferma, poi il controllo sul profilo. Manca: oggetti smarriti,
   loadout del gioco.
   *Sfide: prima versione* (`public/sfide.js`, `server/challenges.js`): build e attività a caso (anche solo tra la propria roba), "da zero
   a eroe" con controllo dell'equipaggiamento, altri percorsi, sfide proprie. Manca: condividere una sfida con un link.
   *Mappe: prima versione* (`public/mappe.js`, `server/maps.js`): 11 mappe estratte dal gioco, zoom, filtri, ricerca, "già trovato", editor.
   Poi il Direttore uguale a quello del gioco (`public/direttore.js`), le immagini del gioco (`content/gioco`, pubblicate dal 23/12/2026), le icone e le posizioni prese dai file del gioco (`content/map-auto.json`).
   L'editor a tavolozza (`public/mappe-editor.js`) serve all'autore per mettere i punti a mano: poi si pubblicano, e nessuno può spostarli.
   Manca: posizioni di pochi collezionabili, delle zone e di parte delle attività; Marte e le destinazioni minori.
   *Server MCP: prima versione* (`server/mcp.js`, `server/mcp-tools.js`, pagina `#/claude`): dieci strumenti di sola lettura, sul
   proprio computer e dal sito online con accesso OAuth (`server/mcp-remote.js`).

7. Dopo il builder (idee dell'autore, 23 dicembre 2026), in quest'ordine perché ognuna usa la precedente:
   - **Voto dei roll.** *Fatto* (`server/rolls.js`, `public/roll-grade.js`): grado da S a F per ogni arma posseduta, con il perché, più i roll
     consigliati nella pagina di ogni arma. Fonte: la raccolta usata da DIM (licenza MIT). Le armi appena uscite possono non avere ancora consigli.
     Manca: le correzioni dell'autore.
   - **Pulizia del deposito.** *Fatto* (`#/me/pulizia`, `server/junk.js`, `public/cleanup.js`, regole in `public/cleanup-rules.js`), sul modello
     del Vault Cleaner di Destiny Recipes: si segna cosa scartare, il sito mette e toglie i lucchetti in gioco, poi si smonta dal deposito.
     Armi per voto, livello e doppioni; armature superate da un altro pezzo, per livello, totale, set, archetipo e terza statistica.
     Idee: un ornamento scelto dalla persona per riconoscere in gioco le armature da scartare, come fa Destiny Recipes.
   - **Builder, da D2 Armor Picker** (licenza AGPL: solo le idee, non il codice): non sprecare punti statistica, limite al numero di mod usate,
     usare solo pezzi al capolavoro, escludere le armature vecchie, tutti i set possibili in una tabella ordinabile.
   - **Companion** (`#/me/companion`, `server/live.js`, `public/companion.js`, verdetti in `public/cleanup-rules.js`). *Fatto*: loadout a sinistra;
     a destra gli ultimi pezzi ottenuti con voto, confronto con quelli che si hanno, "Tieni" (lucchetto) e "Scarta" (Pulizia), suono e voce.
     Un loadout scelto durante un'attività resta in attesa e parte appena si torna in orbita. "Ti conviene" (`server/advice.js`): venditori con
     armi da S o A e armature migliori di quelle che si hanno, attività con armi e pezzi di set che mancano.
     Da controllare in gioco: il ritardo di Bungie, il cambio in attesa e i perk dei venditori (chiesti uno alla volta).
     Che si stia giocando si può sapere: il profilo di Bungie dice l'attività in corso. Le novità arrivano con un po' di ritardo (da misurare).
