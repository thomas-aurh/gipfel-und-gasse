package io.github.thomasaurh.gipfelundgasse;

import java.util.regex.Pattern;

/** Ort-Link von außen (z. B. aus Zenithora): gipfelundgasse://ort/<lat>_<lon>~<Name, URL-kodiert>.
 *  Wird zum Anker #ort-<lat>_<lon>~<Name>, den die Web-Oberfläche schon versteht (00-rechnen.js ortLinkLesen). */
final class OrtLink {
    // Name nur in URL-kodierter Form (encodeURIComponent): Buchstaben, Ziffern, %XX und - _ . ! ~ * ' ( )
    private static final Pattern PFAD = Pattern.compile("^/(-?\\d{1,2}(?:\\.\\d+)?_-?\\d{1,3}(?:\\.\\d+)?(?:~[A-Za-z0-9%._~!*'()-]{1,600})?)$");

    private OrtLink() {}

    /** Anker „#ort-…“ oder null, wenn der Link nicht passt. */
    static String anker(String schema, String host, String kodierterPfad) {
        if (!"gipfelundgasse".equals(schema) || !"ort".equals(host) || kodierterPfad == null) return null;
        java.util.regex.Matcher m = PFAD.matcher(kodierterPfad);
        return m.matches() ? "#ort-" + m.group(1) : null;
    }
}
