package io.github.thomasaurh.gipfelundgasse;

import java.util.regex.Pattern;

/** Links von außen (z. B. aus Zenithora), jeweils zu einem Anker, den die Web-Oberfläche versteht:
 *  gipfelundgasse://ort/<lat>_<lon>~<Name, URL-kodiert>  wird  #ort-<lat>_<lon>~<Name> (00-rechnen.js ortLinkLesen),
 *  gipfelundgasse://anker/<anker>                         wird  #<anker> (reise-…, ziele-…, ort-…, tour-…; 80-start.js). */
final class OrtLink {
    // Name nur in URL-kodierter Form (encodeURIComponent): Buchstaben, Ziffern, %XX und - _ . ! ~ * ' ( )
    private static final Pattern PFAD = Pattern.compile("^/(-?\\d{1,2}(?:\\.\\d+)?_-?\\d{1,3}(?:\\.\\d+)?(?:~[A-Za-z0-9%._~!*'()-]{1,600})?)$");
    // Allgemeiner Anker: dieselben Zeichen, beginnt mit Buchstabe oder Ziffer, höchstens 8000 Zeichen
    private static final Pattern ANKER = Pattern.compile("^/([A-Za-z0-9][A-Za-z0-9%._~!*'()-]{0,7999})$");

    private OrtLink() {}

    /** Anker „#…“ oder null, wenn der Link nicht passt. */
    static String anker(String schema, String host, String kodierterPfad) {
        if (!"gipfelundgasse".equals(schema) || kodierterPfad == null) return null;
        boolean ort = "ort".equals(host);
        if (!ort && !"anker".equals(host)) return null;
        java.util.regex.Matcher m = (ort ? PFAD : ANKER).matcher(kodierterPfad);
        if (!m.matches()) return null;
        return (ort ? "#ort-" : "#") + m.group(1);
    }
}
