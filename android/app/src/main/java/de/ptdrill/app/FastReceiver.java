package de.ptdrill.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Wecker, Neustart, App-Update oder geänderte Uhrzeit: melden, Anzeige erneuern, nächsten Wecker stellen. */
public class FastReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Fasting.channels(c);
        if ("phase".equals(i.getAction())) Fasting.ring(c, i.getLongExtra("at", 0));
        Fasting.update(c);
        Widget.refresh(c);
    }
}
