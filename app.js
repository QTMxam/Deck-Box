// ===== Einstellungen =====
const SPEICHER = "deckbox-decks";          // Name, unter dem gespeichert wird
const API = "https://api.scryfall.com";    // Kartendatenbank
const FERTIG = "https://mtgjson.com/api/v5"; // Fertige, kaufbare Decks
// Symbole, die du für ein Deck auswählen kannst: [Zeichen, Farbe]
const SYMBOLE = [["☀️", "#f3e9c6"], ["💧", "#9cc7e8"], ["💀", "#8d8791"],
                 ["🔥", "#eba083"], ["🌳", "#9ccca0"], ["💎", "#cfd3d6"]];

// ===== Daten laden und speichern =====
let decks = [];
let zusammenfassen = false;
try { decks = JSON.parse(localStorage.getItem(SPEICHER)) || []; } catch (e) {}

function speichern() {
  try { localStorage.setItem(SPEICHER, JSON.stringify(decks)); }
  catch (e) { alert("Speichern fehlgeschlagen. Bitte sichere deine Decks."); }
}

// ===== Kleine Helfer =====
const view = document.getElementById("view");
const back = document.getElementById("back");

// Baut ein HTML-Element, z. B. el("button", {onclick: ...}, "Text")
function el(tag, eigenschaften = {}, ...kinder) {
  const e = Object.assign(document.createElement(tag), eigenschaften);
  e.append(...kinder);
  return e;
}

// Leert die Seite und setzt Überschrift und Zurück-Button
function seite(titel, zurueck) {
  document.getElementById("title").textContent = titel;
  back.hidden = !zurueck;
  back.onclick = zurueck;
  view.replaceChildren();
  window.scrollTo(0, 0);
}

// Liest Zeilen wie "4 Lightning Bolt" oder "4x Lightning Bolt"
function listeLesen(text) {
  const karten = [];
  for (const zeile of text.split("\n")) {
    const t = zeile.trim();
    if (!t || /^(deck|sideboard|commander):?$/i.test(t)) continue;
    const [, zahl, name] = t.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\([A-Za-z0-9]+\)\s*\S*)?$/);
    const anzahl = Math.min(Number(zahl || 1), 99);
    for (let i = 0; i < anzahl; i++) karten.push(name);
  }
  return karten;
}

// Zählt Karten: {"Forest": 4, ...}
function zaehlen(karten) {
  const zahl = {};
  karten.forEach(k => zahl[k] = (zahl[k] || 0) + 1);
  return zahl;
}

// ===== Ansicht: Home =====
function home() {
  seite("Deckbox");
  view.append(el("div", { className: "reihe" },
    el("button", { id: "knopf-decks", className: "haupt", onclick: deckUebersicht }, "Decks")));
  view.append(el("div", { className: "reihe" },
    el("button", { id: "knopf-vergleich", className: "haupt", onclick: () => vergleich() }, "Vergleich")));
  // Neue Bereiche kannst du hier als weiteren Button ergänzen.
}

// ===== Ansicht: alle Decks =====
function deckUebersicht() {
  seite("Decks", home);
  const raster = el("div", { className: "raster" });
  decks.forEach(deck => {
    const [zeichen, farbe] = SYMBOLE[deck.symbol] || SYMBOLE[5];
    const bild = el("span", { className: "symbol" }, zeichen);
    bild.style.background = farbe;
    raster.append(el("button", { className: "deck", onclick: () => deckAnsicht(deck) }, bild, deck.name));
  });
  raster.append(el("button", { className: "deck", onclick: neuesDeck },
    el("span", { className: "symbol" }, "+"), "Neues Deck"));

  const datei = el("input", { type: "file", accept: ".json,application/json", hidden: true });
  datei.onchange = async () => {
    try {
      const neu = JSON.parse(await datei.files[0].text());
      if (!neu.every(d => d.name && Array.isArray(d.karten))) throw new Error();
      // Importierte Decks werden hinzugefügt, nichts wird überschrieben
      decks.push(...neu);
      speichern(); deckUebersicht();
    } catch (e) { alert("Das ist keine gültige Deckbox-Sicherung."); }
  };

  view.append(raster, el("h2", {}, "Sicherung"), el("div", { className: "reihe" },
    el("button", { onclick: sichern }, "Alle Decks sichern"),
    el("button", { onclick: () => datei.click() }, "Sicherung laden"), datei));
}

function sichern() {
  const blob = new Blob([JSON.stringify(decks)], { type: "application/json" });
  el("a", { href: URL.createObjectURL(blob), download: "deckbox-sicherung.json" }).click();
}

function neuesDeck() {
  seite("Neues Deck", deckUebersicht);
  let symbol = 0;
  const name = el("input", { type: "text", placeholder: "Name des Decks" });
  const auswahl = el("div", { className: "reihe" });
  SYMBOLE.forEach(([zeichen], i) => {
    const knopf = el("button", { className: i === 0 ? "haupt" : "" }, zeichen);
    knopf.onclick = () => {
      symbol = i;
      [...auswahl.children].forEach(k => k.className = k === knopf ? "haupt" : "");
    };
    auswahl.append(knopf);
  });
  const anlegen = el("button", { className: "haupt", onclick: () => {
    const deck = { name: name.value.trim() || "Deck " + (decks.length + 1), symbol, karten: [] };
    decks.push(deck); speichern(); deckAnsicht(deck);
  } }, "Deck anlegen");
  view.append(el("div", { className: "reihe" }, name), auswahl, anlegen);
  fertigSuche(() => symbol);
}

// ===== Fertige Decks suchen (Daten von MTGJSON) =====
let fertigListe;   // wird nur einmal pro App-Start geladen

async function json(adresse) {
  const r = await fetch(adresse);
  if (!r.ok) throw new Error();
  return (await r.json()).data;
}

async function fertigSuche(symbolHolen) {
  const box = el("div", {}, "Lade Deckliste …");
  view.append(el("h2", {}, "Fertiges Deck hinzufügen"), box);
  try {
    fertigListe = fertigListe || await json(FERTIG + "/DeckList.json");
  } catch (e) {
    box.textContent = "Die Deckliste konnte nicht geladen werden. Bist du online?";
    return;
  }
  const feld = el("input", { type: "text", placeholder: "Deckname (englisch)" });
  const typen = [...new Set(fertigListe.map(d => d.type))].sort();
  const art = el("select", {}, el("option", { value: "" }, "Alle außer Commander"),
    ...typen.map(t => el("option", { value: t }, t)));
  art.setAttribute("aria-label", "Deck-Art");
  const treffer = el("ul", {});

  const suchen = () => {
    const wort = feld.value.trim().toLowerCase();
    const passend = fertigListe
      .filter(d => art.value ? d.type === art.value : !/commander/i.test(d.type))
      .filter(d => d.name.toLowerCase().includes(wort))
      .sort((x, y) => (y.releaseDate || "").localeCompare(x.releaseDate || ""));  // neueste zuerst
    treffer.replaceChildren(...passend.slice(0, 30).map(d => el("li", {},
      el("button", { className: "name", onclick: () => fertigLaden(d, symbolHolen()) },
        d.name, el("br"), el("small", { className: "leise" },
          [d.type, d.code, d.releaseDate].filter(Boolean).join(" · "))))));
    if (!passend.length) treffer.append(el("li", {}, "Nichts gefunden."));
  };
  feld.oninput = art.onchange = suchen;
  box.replaceChildren(el("div", { className: "reihe" }, feld, art), treffer);
  suchen();
}

async function fertigLaden(eintrag, symbol) {
  try {
    const daten = await json(FERTIG + "/decks/" + encodeURIComponent(eintrag.fileName) + ".json");
    const karten = [];
    // Commander (falls vorhanden) und Hauptdeck, ohne Sideboard
    [...(daten.commander || []), ...daten.mainBoard].forEach(k => {
      for (let i = 0; i < k.count; i++) karten.push(k.name);
    });
    if (!confirm("„" + eintrag.name + "“ mit " + karten.length + " Karten hinzufügen?")) return;
    const deck = { name: eintrag.name, symbol, karten };
    decks.push(deck); speichern(); deckAnsicht(deck);
  } catch (e) { alert("Dieses Deck konnte nicht geladen werden."); }
}

// ===== Ansicht: ein Deck =====
function deckAnsicht(deck) {
  seite(deck.name, deckUebersicht);

  // Karte suchen und hinzufügen
  const vorschlaege = el("datalist", { id: "vorschlaege" });
  const feld = el("input", { type: "text", placeholder: "Kartenname (englisch)", autocomplete: "off" });
  feld.setAttribute("list", "vorschlaege");
  const menge = el("input", { type: "number", min: 1, max: 99, value: 1 });
  menge.setAttribute("aria-label", "Anzahl");
  let warten;
  feld.oninput = () => {
    clearTimeout(warten);                       // erst suchen, wenn kurz Pause ist
    warten = setTimeout(async () => {
      if (feld.value.length < 2) return;
      try {
        const r = await fetch(API + "/cards/autocomplete?q=" + encodeURIComponent(feld.value));
        const daten = await r.json();
        vorschlaege.replaceChildren(...daten.data.map(n => el("option", { value: n })));
      } catch (e) {}
    }, 250);
  };
  const dazu = el("button", { className: "haupt", onclick: async () => {
    const eingabe = feld.value.trim();
    if (!eingabe) return;
    dazu.disabled = true;
    try {
      const karte = await karteLaden(eingabe);  // prüft, ob es die Karte gibt
      const anzahl = Math.max(1, Math.min(99, Number(menge.value) || 1));
      for (let i = 0; i < anzahl; i++) deck.karten.push(karte.name);
      speichern(); deckAnsicht(deck);
    } catch (e) { alert(e.message); dazu.disabled = false; }
  } }, "Hinzufügen");
  view.append(el("div", { className: "reihe" }, feld, menge, dazu), vorschlaege);

  // Schalter für doppelte Karten
  const haken = el("input", { type: "checkbox", checked: zusammenfassen });
  haken.onchange = () => { zusammenfassen = haken.checked; deckAnsicht(deck); };
  view.append(el("p", {}, el("label", {}, haken, " Doppelte zusammenfassen")),
    el("p", { className: "leise" }, deck.karten.length + " Karten"));

  // Kartenliste (alphabetisch)
  const zahl = zaehlen(deck.karten);
  const namen = zusammenfassen ? Object.keys(zahl) : [...deck.karten];
  view.append(el("ul", { className: "stapel" }, ...namen.sort().map(n => el("li", {},
    el("button", { className: "name", onclick: () => kartenAnsicht(n, () => deckAnsicht(deck)) },
      zusammenfassen ? zahl[n] + "× " + n : n),
    el("button", { className: "weg", onclick: () => {
      deck.karten.splice(deck.karten.indexOf(n), 1);   // entfernt genau eine
      speichern(); deckAnsicht(deck);
    } }, "Entfernen")))));

  // Ganze Liste einfügen
  const text = el("textarea", { rows: 5, placeholder: "4 Lightning Bolt\n20 Mountain" });
  text.style.width = "100%";
  view.append(el("h2", {}, "Liste einfügen"), text, el("div", { className: "reihe" },
    el("button", { onclick: () => {
      deck.karten.push(...listeLesen(text.value));
      speichern(); deckAnsicht(deck);
    } }, "Liste übernehmen")));

  view.append(el("h2", {}, "Deck verwalten"), el("div", { className: "reihe" },
    el("button", { onclick: () => teilen(deck) }, "Teilen"),
    el("button", { onclick: () => {
      const neu = prompt("Neuer Name", deck.name);
      if (neu && neu.trim()) { deck.name = neu.trim(); speichern(); deckAnsicht(deck); }
    } }, "Umbenennen"),
    el("button", { onclick: () => {
      if (!confirm("Deck „" + deck.name + "“ wirklich löschen?")) return;
      decks.splice(decks.indexOf(deck), 1); speichern(); deckUebersicht();
    } }, "Löschen")));
}

// Teilt das Deck als Textliste (z. B. per WhatsApp)
async function teilen(deck) {
  const text = Object.entries(zaehlen(deck.karten)).map(([n, z]) => z + " " + n).join("\n");
  try {
    if (navigator.share) await navigator.share({ title: deck.name, text });
    else { await navigator.clipboard.writeText(text); alert("Liste kopiert."); }
  } catch (e) {}
}

// ===== Ansicht: zwei Decks vergleichen =====
// a und b sind die Nummern der gewählten Decks in der Liste
function vergleich(a = 0, b = 1) {
  seite("Vergleich", home);
  if (decks.length < 2) {
    view.append(el("p", {}, "Du brauchst mindestens zwei Decks."));
    return;
  }

  // Auswahlfeld für ein Deck
  const wahl = (nummer, titel) => {
    const feld = el("select", {}, ...decks.map((d, i) => el("option", { value: i }, d.name)));
    feld.value = nummer;
    feld.setAttribute("aria-label", titel);
    return feld;
  };
  const wahlA = wahl(a, "Deck A");
  const wahlB = wahl(b, "Deck B");
  wahlA.onchange = wahlB.onchange = () => vergleich(Number(wahlA.value), Number(wahlB.value));

  const haken = el("input", { type: "checkbox", checked: zusammenfassen });
  haken.onchange = () => { zusammenfassen = haken.checked; vergleich(a, b); };
  view.append(
    el("div", { className: "reihe wahl" }, el("label", {}, "A ", wahlA), el("label", {}, "B ", wahlB)),
    el("p", {}, el("label", {}, haken, " Doppelte zusammenfassen")));

  // Aufteilen: nur A, in beiden, nur B
  const zahlA = zaehlen(decks[a].karten);
  const zahlB = zaehlen(decks[b].karten);
  const nurA = {}, beide = {}, nurB = {};
  Object.keys({ ...zahlA, ...zahlB }).sort().forEach(n => {
    const x = zahlA[n] || 0, y = zahlB[n] || 0;
    const gemeinsam = Math.min(x, y);
    if (gemeinsam) beide[n] = gemeinsam;
    if (x > gemeinsam) nurA[n] = x - gemeinsam;
    if (y > gemeinsam) nurB[n] = y - gemeinsam;
  });

  // Eine Spalte als Kartenstapel
  const spalte = (titel, zahl) => {
    const namen = Object.entries(zahl).flatMap(([n, z]) =>
      zusammenfassen ? [[n, z + "× " + n]] : Array(z).fill([n, n]));
    const summe = Object.values(zahl).reduce((s, z) => s + z, 0);
    return el("section", {},
      el("h2", {}, titel + " (" + summe + ")"),
      el("ul", { className: "stapel" }, ...namen.map(([n, text]) => el("li", {},
        el("button", { className: "name", onclick: () => kartenAnsicht(n, () => vergleich(a, b)) }, text)))));
  };
  view.append(el("div", { className: "spalten" },
    spalte("Nur A", nurA), spalte("A + B", beide), spalte("Nur B", nurB)));
}

// ===== Kartendaten von Scryfall =====
const zwischenspeicher = {};
async function karteLaden(name) {
  if (zwischenspeicher[name]) return zwischenspeicher[name];
  let r;
  try { r = await fetch(API + "/cards/named?fuzzy=" + encodeURIComponent(name)); }
  catch (e) { throw new Error("Keine Verbindung zu Scryfall. Bist du online?"); }
  if (!r.ok) throw new Error("Karte „" + name + "“ nicht gefunden. Prüfe die Schreibweise.");
  return zwischenspeicher[name] = await r.json();
}

// ===== Ansicht: eine Karte =====
async function kartenAnsicht(name, zurueck) {
  seite(name, zurueck);
  const box = el("div", { className: "karte" }, "Lade Karte …");
  view.append(box);
  try {
    const karte = await karteLaden(name);
    // Doppelseitige Karten haben zwei "faces"
    const seiten = karte.card_faces || [karte];
    box.replaceChildren();
    seiten.forEach((s, i) => {
      const bilder = s.image_uris || (i === 0 ? karte.image_uris : null);
      if (bilder) box.append(el("img", { src: bilder.normal, alt: s.name }));
      box.append(
        el("h2", {}, s.name + " " + (s.mana_cost || "")),
        el("p", { className: "leise" }, s.type_line || ""),
        el("p", { className: "regeltext" }, s.oracle_text || ""));
    });
    box.append(el("a", { className: "knopf haupt", href: karte.scryfall_uri,
      target: "_blank", rel: "noopener" }, "Regeln"));
  } catch (e) { box.textContent = e.message; }
}

home();
