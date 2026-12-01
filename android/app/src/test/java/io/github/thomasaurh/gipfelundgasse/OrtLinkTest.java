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
}
