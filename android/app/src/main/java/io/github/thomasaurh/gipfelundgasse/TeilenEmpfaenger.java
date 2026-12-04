package io.github.thomasaurh.gipfelundgasse;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Meldet, dass im Teilen-Menü ein Ziel gewählt wurde (Intent.createChooser mit IntentSender, NaviPlugin.teilen).
 * Wer das Menü abbricht, löst nichts aus; so erfährt die Seite, ob eine Sicherung wirklich weitergegeben wurde.
 * Ob das Ziel (Drive, Mail …) die Datei danach auch speichert, sieht Android nicht.
 */
public class TeilenEmpfaenger extends BroadcastReceiver {
    interface Hoerer { void gewaehlt(String name, String ziel); }
    /** gesetzt von NaviPlugin.load(), abgeräumt in NaviPlugin.handleOnDestroy (hält sonst Bridge und WebView fest) */
    static volatile Hoerer hoerer;

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context ctx, Intent intent) {
        String name = intent.getStringExtra("name");
        ComponentName ziel = Build.VERSION.SDK_INT >= 33
            ? intent.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT, ComponentName.class)
            : intent.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT);
        Hoerer h = hoerer;
        if (h != null && name != null) h.gewaehlt(name, ziel != null ? ziel.getPackageName() : "");
    }
}
