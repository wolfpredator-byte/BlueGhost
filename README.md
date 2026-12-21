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

- **Destiny Data Compendium** (foglio Google della community, in inglese): numeri di perk, esotiche, mod, bonus dei set,
  artefatto e abilità di classe. **Non ha una licenza**: si attiva solo con `COMPENDIUM=1` nel `.env`, in locale, finché
  l'autore (Discord: `destinydatacompendium`) non dà il permesso. Il server legge i fogli, collega i nomi inglesi agli oggetti
  con i nomi inglesi del manifest (`data/names_en.json`) e salva tutto in `data/compendium.json`, aggiornato una volta al giorno.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm start` | Avvia il sito |
| `npm run update` | Scarica il manifest solo se è cambiato |
| `npm run update:force` | Riscarica comunque il manifest |
| `npm run rebuild` | Ricostruisce il catalogo senza riscaricare (a server fermo) |
| `npm run cert` | Crea il certificato https per localhost (serve all'accesso con Bungie) |
| `npm run demo-profile` | Crea un profilo finto con oggetti veri, per provare la pagina del giocatore senza accesso |

## Configurazione

Copia `.env.example` in `.env`: porta, lingua (`LOCALE`, predefinita `it`), chiave API facoltativa e intervallo di controllo.

## Accesso con Bungie

Serve solo per la parte personale (`#/me`: personaggi, build addosso, taglie, missioni, trionfi, deposito);
il database resta consultabile senza. Il sito legge soltanto: non sposta oggetti e non cambia niente nel gioco.

1. Su https://www.bungie.net/en/Application crea un'applicazione:
   - **OAuth Client Type**: `Confidential` (dà il token di rinnovo: si resta collegati fino a 90 giorni);
   - **Redirect URL**: `https://localhost:3000/auth/callback` (con la porta che usi);
   - **Scope**: solo "Read your Destiny 2 information (Vault, Inventory, and Vendors)…";
   - **Origin Header**: lascia vuoto o `*`.
2. Copia nel `.env` la API Key, l'OAuth client_id e l'OAuth client_secret (`BUNGIE_API_KEY`, `BUNGIE_CLIENT_ID`, `BUNGIE_CLIENT_SECRET`)
   e aggiungi `HTTPS=1`.
3. `npm run cert` crea il certificato in `data/certs`. Riavvia il server e apri `https://localhost:3000`:
   il browser avvisa che il certificato non è verificato, è normale in locale.
4. In alto a destra, **Accedi** → pagina di Bungie → si torna su `#/me`.

I token restano sul server (il browser ha solo un cookie di sessione casuale); le sessioni stanno in memoria, quindi dopo un
riavvio del server bisogna rientrare. Il client_secret non va mai condiviso. Per provare senza accesso: `npm run demo-profile` e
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
| `GET /api/kwfor?ids=a,b` | Parole chiave (genera/sfrutta) di più oggetti insieme |
| `GET /api/me` | Stato dell'accesso |
| `GET /api/me/profile?refresh=1` | Personaggi, equipaggiamento con i perk, taglie, missioni, trionfi, valute e deposito, tradotti col manifest |
| `POST /api/me/logout` | Esce |

BlueGhost non è affiliato a Bungie. Destiny è un marchio di Bungie, Inc.
