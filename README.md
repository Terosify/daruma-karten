# Daruma Karten

Japanische Vokabeln mit Karteikarten üben: Bild und deutsches Wort ansehen, das japanische Wort sprechen oder tippen, oder die Karte umdrehen.

- Richtige Wörter kommen nach 1, 3, 7, 14, 30 und 60 Tagen wieder, schwierige öfter.
- 1047 Wörter in 27 Themen, dazu eigene Wörter und Sätze von Hand oder aus einem Foto. Was nicht im Wörterbuch steht, übersetzt die App selbst.
- Ein Lernplan in Etappen zu 100 Wörtern bringt die wichtigsten zuerst.
- Ein eigener Kanji-Modus fragt die Lesung von Wörtern ab, die schon gelernt sind, mit eigenem Lernstand und Strichfolge zu jedem Zeichen.
- Ein Hörmodus spielt gelernte Wörter vor, gesucht ist das passende von vier Bildern. Auch er hat einen eigenen Lernstand.
- Spracherkennung, Vorlesen, Texterkennung und Übersetzung laufen auf dem Gerät. Den Übersetzer (rund 70 MB) lädt die App erst, wenn du ihn brauchst. Stimme, Fotos, eigene Wörter und Lernstand werden nicht übertragen.
- Unbekannte Wörter aus [Daruma Lesen](https://github.com/Terosify/daruma-lesen) kommen auf Nachfrage in den Stapel.
- Funktioniert nach dem ersten Laden ohne Internet und lässt sich in Chrome als App installieren.

## Technik

Eine statische Seite ohne Bauschritt: `index.html`, `stil.css` und die Module in `js/`. Zum Ausprobieren reicht ein beliebiger lokaler Webserver.

- Bei jeder Änderung `VERSION` in `sw.js` erhöhen, sonst bekommen installierte Apps sie nicht.
- Ändern sich Dateien in `data/` oder `vendor/`, dort auch den Namen `daruma-teile-…` erhöhen.
- Die Reihenfolge in `data/woerter.json` ist der Lernplan. Die Kennung `id` eines Wortes nie ändern, daran hängt der Lernstand.
- In `data/woerter.json` gelten nur im Kanji-Modus: `l` weitere gültige Lesungen, `f` typische Fehllesungen, `b` Bild bleibt sichtbar, weil die Schreibung mehrdeutig ist.
- Der Lernstand liegt in der IndexedDB `daruma-karten` im Browser, nie in diesem Repository.
- Wörter aus Daruma Lesen warten in der IndexedDB `daruma-postfach`. Beide Apps legen sie gleich an (`js/postfach.js`).

Quellen und Lizenzen stehen in [lizenzen/QUELLEN.md](lizenzen/QUELLEN.md).
