package de.ptdrill.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Letzter Stand aus der Web-Seite. Die Seite bleibt die einzige Quelle, hier wird nichts verändert. */
final class State {
    static final class Phase {
        long at;
        String title, text;
        boolean goal;
    }

    final JSONObject o;
    final Phase[] phases;
    final long start, end;

    private State(JSONObject o) {
        this.o = o;
        JSONObject f = o.optJSONObject("fast");
        JSONArray a = f == null ? null : f.optJSONArray("phases");
        start = f == null ? 0 : f.optLong("start");
        end = f == null ? 0 : f.optLong("end");
        phases = new Phase[a == null ? 0 : a.length()];
        for (int i = 0; i < phases.length; i++) {
            JSONObject x = a.optJSONObject(i);
            Phase p = phases[i] = new Phase();
            if (x == null) continue;
            p.at = x.optLong("at");
            p.title = x.optString("title");
            p.text = x.optString("text");
            p.goal = x.optBoolean("goal");
        }
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("state", Context.MODE_PRIVATE);
    }

    static State load(Context c) {
        try {
            return new State(new JSONObject(prefs(c).getString("json", "{}")));
        } catch (JSONException e) {
            return new State(new JSONObject());
        }
    }

    boolean fasting() {
        return start > 0 && end > start && phases.length > 0;
    }

    /** Phase, die zum Zeitpunkt läuft. */
    Phase current(long now) {
        Phase p = phases[0];
        for (Phase x : phases) if (x.at <= now) p = x;
        return p;
    }

    /** Nächste Phase oder null, wenn das Ziel erreicht ist. */
    Phase next(long now) {
        for (Phase x : phases) if (x.at > now) return x;
        return null;
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
    }

    static String time(long ms) {
        return new SimpleDateFormat("HH:mm", Locale.GERMANY).format(new Date(ms));
    }

    /** Gelten die Tageswerte noch für heute? Nach Mitternacht beginnen sie bei null. */
    boolean fresh() {
        return today().equals(o.optString("day"));
    }

    JSONObject dayInfo() {
        JSONArray a = o.optJSONArray("days");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject d = a.optJSONObject(i);
            if (d != null && today().equals(d.optString("d"))) return d;
        }
        return new JSONObject();
    }
}
