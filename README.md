# BlueGhost

Database di Destiny 2 costruito sul **manifest ufficiale dell'API Bungie**. Ogni definizione del gioco
(oggetti, perk, attività, trionfi, venditori, lore, statistiche…, oltre 190.000 voci in 80+ tabelle)
viene scaricata, indicizzata e resa navigabile, con tutti i riferimenti tra definizioni cliccabili.

## Avvio

Serve Node.js 22.13 o superiore (usa `node:sqlite`, nessuna dipendenza da installare).

```powershell
npm start
```

Poi apri http://localhost:3000. Al primo avvio il server scarica il manifest (circa 40 MB compressi, 1-2 minuti).

## Come funziona

1. `GET /Platform/Destiny2/Manifest/` restituisce la versione corrente e il percorso del database SQLite della lingua scelta.
2. Il database viene scaricato in `data/`, estratto e salvato così com'è (JSON completi di ogni definizione).
3. Da questo si costruisce un catalogo (`data/catalog_*.sqlite`) con nome, descrizione, icona, tipo, rarità, classe e danno, usato per ricerca e filtri.
   Nello stesso passaggio si crea un **indice inverso** (circa 2,4 milioni di riferimenti): per ogni definizione si sa chi la cita,
   così ogni scheda mostra "Dove compare" (venditori, attività, collezionabili, trionfi…) e, per perk e mod, "Può comparire su".
4. Il sito è organizzato come il gioco, non come le tabelle: sezioni **Armi** (armi, schemi), **Armature**, **Estetica**
   (decori, shader, emote, navi e astori, spettri, emblemi, mosse finali), **Sottoclassi** (super, aspetti, frammenti, abilità), **Valute e materiali**, **Attività** (una voce per attività, con le sue versioni) e **Altro**.
   La classificazione è in `server/sections.js` e usa solo dati indipendenti dalla lingua. Le versioni con lo stesso nome
   vengono raggruppate in una sola voce. **Trionfi**, **Titoli**, **Collezioni**, **Distintivi** e **Lore** seguono l'albero
   ufficiale di Bungie (radici da `/Platform/Settings`).
5. Tabelle grezze, JSON e hash si vedono solo in modalità sviluppatore: apri `#/dev` (e `#/dev/off` per uscire).
6. Il server controlla ogni 6 ore se Bungie ha pubblicato un nuovo manifest e in quel caso si aggiorna da solo.

## Dati della community

- **Sinergie**: `server/keywords.js` elenca le parole chiave del gioco (Scossa, Volatile, Sbrogliamento…). Costruendo il catalogo
  si cercano nei testi di perk, aspetti, frammenti, mod ed esotiche e si segna se la voce le *genera* o ne *approfitta* (euristica).
- **Clarity** (https://d2clarity.com): descrizioni della community con i numeri reali, in inglese. Il server le scarica in
  `data/clarity.json` e le aggiorna quando cambia la loro versione. Vanno mostrate senza modifiche e con la fonte visibile;
  oltre 150 utenti serve una partnership (gratuita per hobbisti), da chiedere sul loro Discord.

- **Roll consigliati** (https://github.com/48klocs/dim-wish-list-sources, licenza MIT, testo in `NOTICE.md`): la raccolta che DIM usa di serie.
  `server/rolls.js` la scarica (30 MB, letti a pezzi), ne tiene un riassunto in `data/rolls.json` e la ricontrolla insieme al manifest.
  `public/roll-grade.js` calcola da lì il voto da S a F: la scala è spiegata in cima al file.

- **Destiny Data Compendium** (foglio Google della community, in inglese): numeri di perk, esotiche, mod, bonus dei set,
  artefatto e abilità di classe. **Non ha una licenza**: si attiva solo con `COMPENDIUM=1` nel `.env`, in locale, finché
  l'autore (Discord: `destinydatacompendium`) non dà il permesso. Il server legge i fogli, collega i nomi inglesi agli oggetti
  con i nomi inglesi del manifest (`server/english.js`, `data/english.json`) e salva tutto in `data/compendium.json`, aggiornato una volta al giorno.

## Mappe

La pagina `#/mappe` è il Direttore, uguale alla schermata Destinazioni del gioco. `public/direttore-scena.js` monta in WebGL i pezzi originali
(`content/gioco/direttore`) nelle posizioni dello screenshot ufficiale a 1920×1080; `public/direttore.js` ha nomi, riquadro e collegamenti. Senza quei pezzi
o senza WebGL si vede il Direttore disegnato da `public/direttore-disegnato.js`. Per rifare i pezzi:
`pwsh scripts/mapdump/direttore.ps1 -Exe <mapdump.exe> -Out content/gioco/direttore`, dalla stessa cartella e con le stesse condizioni delle mappe (sotto).
Giri dei pianeti e degli anelli, spostamento con il puntatore e riquadro sono misurati su una registrazione del gioco del 23/12/2026:
i valori stanno in `SCENE` (`rot`, `turn`, `tilt`, `pitch`, `deep`), non cambiarli a occhio.
La **distorsione** (linee rosse) cambia destinazione ogni ora. Il gioco non la comunica: ordine e ora di partenza sono in `direttore.js` (`RIFTS`),
presi dalla community. Se il giro cambia, si corregge lì.

Le icone sono in `public/icone-mappa` (origine e licenza in `LEGGIMI.md`). Le mappe sono quelle del gioco. Le immagini stanno in `content/gioco/mappe` e sono di Bungie
(pubblicate per scelta dell'autore dal 23/12/2026). Nomi, venditori, attività e collezionabili vengono dal manifest, che però **non contiene le posizioni**.

- **Posizioni del gioco**: `content/map-auto.json` contiene forzieri, settori perduti, atterraggi, venditori ed eventi pubblici, calcolati dalle
  coordinate nei file del gioco. I collezionabili che nel manifest non hanno un luogo si trovano dentro gli oggetti delle mappe. Per rifarlo:
  `node scripts/mapdump/posizioni.mjs --hash > hash.txt`, `mapdump.exe tabella luoghi.bin`,
  `mapdump.exe raccolta "w64_(europa|luna|dreaming_city|throneworld|trident|schism|kepler)" hash.txt collezionabili.txt`,
  `mapdump.exe oggetti "w64_(europa_0|luna_|dreaming_city|trident_0|kepler)" <tipi> oggetti.txt` (i tipi li stampa `node scripts/mapdump/serie.mjs --tipi`),
  `node scripts/mapdump/serie.mjs luoghi.bin oggetti.txt collezionabili.txt` (si ferma se i numeri non combaciano) e infine
  `node scripts/mapdump/posizioni.mjs luoghi.bin collezionabili.txt`. Restano senza posizione i bit 10–15, le figure
  geometriche, le visioni e le falene (nei file si riconosce solo l'espositore) e ciò che sta in incursioni e missioni.
  La conversione da mondo a immagine di ogni mappa è in `posizioni.mjs` e vale finché non cambia l'immagine.
- **Cosmodromo**: la conversione viene da una registrazione del gioco: 16 icone su 16 cadono entro 3 pixel dai nostri punti.
- **Editor** (`public/mappe-editor.js`): dalla pagina di una mappa, sul computer dove gira il sito, "Modifica i punti". Si prende un'icona dalla
  tavolozza e si mette sulla mappa, poi si scrivono nome e nota. I punti si trascinano, si rinominano, cambiano icona e si tolgono; "Annulla"
  torna indietro. Tutto finisce subito in `content/map-points.json`, che vince sulle posizioni del gioco: è lavoro fatto a mano, va conservato.
  Per pubblicarlo basta metterlo nel commit. Online l'editor non esiste: il server rifiuta le modifiche che non vengono da questo computer.
- **Tavolozza**: `public/icone-mappa/icone.json` (una riga per icona) più le icone di venditori e attività di Bungie.
- **Rifare le immagini** (dopo un aggiornamento del gioco, con il gioco chiuso): serve [Charm](https://github.com/MontagueM/Charm) già
  configurato. Con `$env:CHARM` = cartella di Charm, compilare con `dotnet build -c Release scripts/mapdump` e copiare accanto
  all'eseguibile `DirectXTexNetImpl.dll` (in Charm, `runtimes/win-x64/native`); eseguire `mapdump.exe save <cartella>
  <file con un hash per riga>` da una cartella che contiene la configurazione di Charm; poi `pwsh scripts/mapdump/componi.ps1 -Da <cartella>`.
  Gli hash sono in `componi.ps1` e possono cambiare con gli aggiornamenti: `mapdump.exe list <pacchetti> 1500` elenca le immagini grandi.

## Claude come Spettro (server MCP)

Chi usa Claude può collegarlo a BlueGhost: la pagina `#/claude` mostra i passaggi già pronti.

**Sito online**: l'indirizzo da aggiungere a Claude è `https://<dominio>/mcp`. La persona accede con Bungie, dà il consenso e Claude legge solo il suo account.

- `server/mcp-remote.js`: accesso OAuth 2.1 (registrazione, consenso, token) e strumenti su `/mcp`. Accetta solo Claude: claude.ai e i programmi sul
  computer della persona, come Claude Code. Al massimo 60 richieste al minuto per account.
- `server/grants.js`: i permessi, cifrati in `grants.enc` accanto alle sessioni. Durano 90 giorni dall'ultimo rinnovo e si revocano dalla pagina.
- L'indirizzo del sito viene da `PUBLIC_URL` o, su Railway, dal dominio pubblico: con un dominio proprio va impostata `PUBLIC_URL`.

**Sul proprio computer**, con il sito acceso:

- `server/mcp.js` è il programma che Claude avvia (protocollo MCP su stdin/stdout). Passa le richieste al sito, con la chiave di `data/mcp.json`.
- `server/mcp-tools.js` contiene gli strumenti: `cerca`, `scheda`, `sinergie`, `oggi`, `personaggi`, `inventario`, `imprese`, `titoli`, `mappe`, `crea_build`.
- `crea_build` accetta momento, esigenze e minacce, e risponde con lo stesso controllo della pagina (regole comuni in `public/build-rules.js`).
- **Sola lettura**: per equipaggiare, `crea_build` dà un link al builder e la conferma resta alla persona.
- I dati personali si leggono solo per l'account collegato e solo finché la sua sessione è aperta (30 giorni; online si allunga finché Claude la usa). I token di Bungie non escono dal sito.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm start` | Avvia il sito |
| `npm run update` | Scarica il manifest solo se è cambiato |
| `npm run update:force` | Riscarica comunque il manifest |
| `npm run rebuild` | Ricostruisce il catalogo senza riscaricare (a server fermo) |
| `npm run mcp` | Avvia a mano il server MCP (di solito lo fa Claude) |
| `npm run cert` | Crea il certificato https per localhost (serve all'accesso con Bungie) |
| `npm run demo-profile` | Crea un profilo finto con oggetti veri, per provare la pagina del giocatore senza accesso |

## Configurazione

Copia `.env.example` in `.env`: porta, lingua (`LOCALE`, predefinita `it`), chiave API facoltativa e intervallo di controllo.

## Pubblicazione su Railway

Railway pubblica da solo ogni modifica che arriva in `main`.

- **Volume** montato in `/app/storage`: conserva solo le sessioni, quindi basta il più piccolo. Senza, a ogni pubblicazione tutti devono
  rientrare. In `/api/status` la voce `sessions` deve valere `volume`. Non montarlo in `/app/data`: il manifest occupa circa 500 MB (il doppio durante gli aggiornamenti) e si riscarica da solo.
- **Variabili**: `BUNGIE_API_KEY`, `BUNGIE_CLIENT_ID`, `BUNGIE_CLIENT_SECRET`, `PUBLIC_URL` (solo con un dominio proprio) e `SESSION_SECRET` (un testo lungo a caso; cambiandolo tutti
  devono rientrare). `HTTPS` e `DEMO_PROFILE` non servono; `COMPENDIUM` va lasciato spento finché manca il permesso dell'autore.
- **Negozi per tutti**: `SITE_OWNER` con il proprio nome Bungie (`Nome#1234`), poi si apre `/auth/negozi` una volta e si accede. È un accesso del sito,
  separato da quello personale: sta cifrato in `shops.enc`, sul volume, e uscire dal sito non lo tocca. In locale `SITE_OWNER` non serve. Mai mettere token nei file del repository.
- **App Bungie**: l'indirizzo di ritorno è `https://<dominio>/auth/callback`.

## Accesso con Bungie

Serve solo per la parte personale (`#/me`: personaggi, build addosso, taglie, missioni, trionfi, deposito);
il database resta consultabile senza. Il sito sposta ed equipaggia oggetti solo
dal builder, dopo aver mostrato l'elenco dei passi e avuto la conferma; non smonta mai niente.

1. Su https://www.bungie.net/en/Application crea un'applicazione:
   - **OAuth Client Type**: `Confidential` (dà il token di rinnovo: si resta collegati fino a 90 giorni);
   - **Redirect URL**: `https://localhost:3000/auth/callback` (con la porta che usi);
   - **Scope**: "Read your Destiny 2 information (Vault, Inventory, and Vendors)…" e, per equipaggiare le build,
     "Move or equip Destiny gear and other items". Se cambi i permessi dopo, rifai l'accesso;
   - **Origin Header**: lascia vuoto o `*`.
2. Copia nel `.env` la API Key, l'OAuth client_id e l'OAuth client_secret (`BUNGIE_API_KEY`, `BUNGIE_CLIENT_ID`, `BUNGIE_CLIENT_SECRET`)
   e aggiungi `HTTPS=1`.
3. `npm run cert` crea il certificato in `data/certs`. Riavvia il server e apri `https://localhost:3000`:
   il browser avvisa che il certificato non è verificato, è normale in locale.
4. In alto a destra, **Accedi** → pagina di Bungie → si torna su `#/me`.

I token restano sul server (il browser ha solo un cookie di sessione casuale); le sessioni durano 30 giorni
e sopravvivono ai riavvii in `data/sessions.enc`, cifrato con `SESSION_SECRET` (se manca, con il client_secret). Il client_secret non va mai condiviso. Per provare senza accesso: `npm run demo-profile` e
`DEMO_PROFILE=data/demo_profile.json` nel `.env` (funziona solo da localhost).

## API interna

| Endpoint | Descrizione |
| --- | --- |
| `GET /api/status` | Versione del manifest e totali |
| `GET /api/tables` | Elenco tabelle con conteggi |
| `GET /api/search?q=&tbl=&itemType=&typeName=&tier=&cls=&dmg=&sort=&limit=&offset=` | Ricerca e filtri |
| `GET /api/facets?itemType=` | Valori disponibili per i filtri oggetti |
| `GET /api/def/:tabella/:hash` | Definizione completa, riferimenti risolti e (per gli oggetti) statistiche, perk, lore |
| `GET /api/sections` | Sezioni e alberi del sito, con conteggi |
| `GET /api/section/:id?tab=&q=&typeName=&tier=&cls=&dmg=&sort=&variants=&all=` | Elenco di una sezione con i filtri |
| `GET /api/node/:hash` | Un nodo dell'albero (Trionfi, Collezioni…) con figli e briciole di pane |
| `GET /api/lookup/:hash` | Tutte le definizioni con quell'hash |
| `GET /api/usedby/:tabella/:hash?limit=` | Chi cita questa definizione, raggruppato per tabella, e su quali oggetti può comparire un plug |
| `POST /api/update?force=1` | Forza un controllo aggiornamenti (solo da localhost) |
| `GET /auth/login`, `GET /auth/callback` | Accesso con Bungie (OAuth) |
| `GET /api/builder?cls=` | Sottoclassi ed esotiche di una classe, per il builder |
| `GET /api/weapon-info?ids=` | Tipo, elemento e perk di più armi insieme (massimo 200), per la guida del builder |
| `GET /api/perk-info?ids=` | Testi dei perk delle armi, per la guida del builder |
| `GET /api/brief`, `/api/brief/:hash` | Segrete e incursioni che la guida conosce; scudi, campioni e regole di ogni difficoltà |
| `GET /api/kwfor?ids=a,b` | Parole chiave (genera/sfrutta) di più oggetti insieme |
| `GET /api/today` | Reset, incursioni della settimana e Xûr (serve `BUNGIE_API_KEY`, senza accesso) |
| `GET /api/me/today?c=` | Per un personaggio: attività in evidenza, avanzamento settimanale, imprese in scadenza, armi dei venditori |
| `GET /api/me` | Stato dell'accesso |
| `GET /api/me/profile?refresh=1` | Personaggi, equipaggiamento con i perk, taglie, missioni, trionfi, valute e deposito, tradotti col manifest |
| `GET /api/maps`, `/api/maps/:id` | Elenco delle mappe; zone, venditori, attività e collezionabili di una mappa |
| `POST /api/maps/:id/points` | Salva, sposta o toglie un punto (solo dal computer dove gira il sito) |
| `GET /api/me/found` | Collezionabili già trovati (con accesso) |
| `GET /api/mcp`, `POST /api/mcp/link`, `/unlink` | Stato del collegamento con Claude; collega o scollega il proprio account |
| `POST /api/mcp/call` | Esegue uno strumento per `server/mcp.js` (solo da questo computer, con la chiave) |
| `GET /api/challenges` | Tipi di arma e attività da cui pescare per le sfide |
| `POST /api/me/equip/plan` | Prepara i passi per equipaggiare una build, senza eseguirli (`server/equip.js`) |
| `POST /api/me/equip/run` | Esegue un piano già mostrato (una volta, entro 5 minuti), una riga JSON per passo |
| `POST /api/me/logout` | Esce |

BlueGhost non è affiliato a Bungie. Destiny è un marchio di Bungie, Inc.
