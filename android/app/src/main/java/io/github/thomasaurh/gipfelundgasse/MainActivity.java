package io.github.thomasaurh.gipfelundgasse;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // eigene Plugins vor dem Start der Brücke anmelden
        registerPlugin(NaviPlugin.class);
        registerPlugin(KartenPlugin.class);
        registerPlugin(RoutingPlugin.class);
        super.onCreate(savedInstanceState);
        // Kartenpakete über einen eigenen Datei-Server mit echten Byte-Bereichen ausliefern
        getBridge().setWebViewClient(new KartenServer(getBridge()));
        // Zurück-Taste: zuerst die Oberfläche fragen (Fenster, Kartenwahl, großes Blatt schließen, zurück zu „Planen“);
        // hat sie nichts mehr zu schließen, geht die App in den Hintergrund statt sich zu beenden
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript("window.gugZurueck ? window.gugZurueck() : false", wert -> {
                    if (!"true".equals(wert)) moveTaskToBack(true);
                });
            }
        });
        ortLinkAus(getIntent());
    }

    // App läuft schon (singleTask): der Ort-Link kommt hier an
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        ortLinkAus(intent);
    }

    // Ort-Link (gipfelundgasse://ort/…) an die Oberfläche geben: sie öffnet bei einem neuen Anker #ort-… die Karte dort.
    // Beim Kaltstart ist die Seite noch nicht geladen; darum warten, bis die App-Teile stehen (window.gugZurueck).
    private void ortLinkAus(Intent intent) {
        Uri u = intent == null ? null : intent.getData();
        if (u == null) return;
        String anker = OrtLink.anker(u.getScheme(), u.getHost(), u.getEncodedPath());
        if (anker == null) return;
        String js = "(window.gugZurueck && document.readyState === 'complete') ? (location.hash = " + JSONObject.quote(anker) + ", 'ok') : 'warte'";
        Handler h = new Handler(Looper.getMainLooper());
        Runnable[] versuch = new Runnable[1];
        int[] n = { 0 };
        versuch[0] = () -> getBridge().getWebView().evaluateJavascript(js, wert -> {
            if (!"\"ok\"".equals(wert) && ++n[0] < 60) h.postDelayed(versuch[0], 250);
        });
        h.post(versuch[0]);
    }
}
