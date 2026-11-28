# Playculator

Konfigurierbarer Punkterechner für Brett- und Kartenspiele – optimiert für das Handy am Spieltisch, als statische Seite auf GitHub Pages deploybar.

Erstes unterstütztes Spiel: **Faraway** (8 Regionskarten in Wertungsreihenfolge 8 → 1, Heiligtümer, Gleichstand über die niedrigste Kartensumme).

## Funktionen

- Wertungsblock mit laufenden Summen, Platzierung und Sieger-Markierung
- Spielernamen und laufende Partien werden lokal im Browser gespeichert
- Eigene Spiele direkt in der App anlegen (Formular oder JSON-Import/-Export)
- Funktioniert offline (Service Worker) und lässt sich zum Home-Bildschirm hinzufügen
- Kein Build-Schritt, keine Abhängigkeiten

## Lokal starten

```sh
python3 -m http.server 8000
# http://localhost:8000
```

Tests (Node ≥ 20):

```sh
node --test
```

## Spiel hinzufügen

Eine JSON-Datei in `games/` anlegen und in `games/index.json` eintragen:

```json
{
  "id": "mein-spiel",
  "name": "Mein Spiel",
  "description": "Optionaler Hinweis über dem Wertungsblock",
  "minPlayers": 2,
  "maxPlayers": 5,
  "winner": "highest",
  "categories": [
    { "id": "gold", "label": "Gold", "multiplier": 3, "hint": "3 Punkte je Münze" },
    { "id": "strafen", "label": "Strafen", "multiplier": -1 },
    { "id": "bonus", "label": "Bonus", "allowNegative": true }
  ],
  "tiebreaker": { "label": "Restgeld", "winner": "highest" }
}
```

| Feld | Bedeutung |
| --- | --- |
| `winner` | `highest` (Standard) oder `lowest` |
| `categories[].multiplier` | Faktor für den eingegebenen Wert (Standard 1, negativ = Abzug) |
| `categories[].allowNegative` | Tastatur mit Minuszeichen anbieten |
| `categories[].hint` | Erklärung, die beim Eingeben angezeigt wird |
| `tiebreaker` | Optionaler Zusatzwert, der nur bei Punktgleichstand entscheidet |

## Deployment auf GitHub Pages

Der Workflow `.github/workflows/pages.yml` testet und deployt bei jedem Push auf `main`.
Einmalig in den Repository-Einstellungen unter **Settings → Pages → Source** „GitHub Actions“ auswählen.
