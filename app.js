// ===== Einstellungen =====
const SPEICHER = "deckbox-decks";          // Name, unter dem gespeichert wird
const API = "https://api.scryfall.com";    // Kartendatenbank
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
    el("button", { className: "haupt", onclick: deckUebersicht }, "Decks")));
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
    el("button", { className: "name", onclick: () => kartenAnsicht(n, deck) },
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
async function kartenAnsicht(name, deck) {
  seite(name, () => deckAnsicht(deck));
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
