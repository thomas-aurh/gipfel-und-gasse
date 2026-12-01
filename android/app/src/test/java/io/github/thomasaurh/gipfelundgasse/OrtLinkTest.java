package io.github.thomasaurh.gipfelundgasse;

import static org.junit.Assert.*;
import org.junit.Test;

public class OrtLinkTest {
    @Test public void mitName() {
        assertEquals("#ort-46.28000_13.88000~Bohinj%20%2B%20So%C4%8Da-Tal%20(Kobarid)",
            OrtLink.anker("gipfelundgasse", "ort", "/46.28000_13.88000~Bohinj%20%2B%20So%C4%8Da-Tal%20(Kobarid)"));
    }
    @Test public void ohneName() { assertEquals("#ort-47.6_-11.34", OrtLink.anker("gipfelundgasse", "ort", "/47.6_-11.34")); }
    @Test public void fremdesSchema() { assertNull(OrtLink.anker("https", "ort", "/47.6_11.34")); }
    @Test public void fremderHost() { assertNull(OrtLink.anker("gipfelundgasse", "tour", "/47.6_11.34")); }
    @Test public void keineZahlen() { assertNull(OrtLink.anker("gipfelundgasse", "ort", "/abc_def")); }
    @Test public void anfuehrungszeichenUndSkript() {
        assertNull(OrtLink.anker("gipfelundgasse", "ort", "/47.6_11.34~a\"b"));
        assertNull(OrtLink.anker("gipfelundgasse", "ort", "/47.6_11.34~<script>"));
        assertNull(OrtLink.anker("gipfelundgasse", "ort", "/47.6_11.34~a b"));
    }
    @Test public void leer() { assertNull(OrtLink.anker("gipfelundgasse", "ort", null)); assertNull(OrtLink.anker("gipfelundgasse", "ort", "/")); }

    // Allgemeiner Anker gipfelundgasse://anker/<anker>
    @Test public void ankerReise() {
        assertEquals("#reise-eyJ2IjoxfQ", OrtLink.anker("gipfelundgasse", "anker", "/reise-eyJ2IjoxfQ"));
        assertEquals("#ziele-ab_CD-12", OrtLink.anker("gipfelundgasse", "anker", "/ziele-ab_CD-12"));
    }
    @Test public void ankerOrtUndTour() {
        assertEquals("#ort-47.6_11.34~Kochel%20(See)", OrtLink.anker("gipfelundgasse", "anker", "/ort-47.6_11.34~Kochel%20(See)"));
        assertEquals("#tour-x.y!z*'", OrtLink.anker("gipfelundgasse", "anker", "/tour-x.y!z*'"));
    }
    @Test public void ankerLaenge() {
        StringBuilder s = new StringBuilder("reise-");
        while (s.length() < 8000) s.append('A');
        assertEquals("#" + s, OrtLink.anker("gipfelundgasse", "anker", "/" + s));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/" + s + "A"));
    }
    @Test public void ankerFremdeZeichen() {
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a\"b"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-<script>"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a b"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a/b"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a#b"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a?b"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a+b=="));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/reise-a\\b"));
    }
    @Test public void ankerLeer() {
        assertNull(OrtLink.anker("gipfelundgasse", "anker", null));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", ""));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "/-reise"));
        assertNull(OrtLink.anker("gipfelundgasse", "anker", "reise-abc"));
    }
    @Test public void ankerFremdesSchema() { assertNull(OrtLink.anker("zenithora", "anker", "/reise-abc")); }
}
