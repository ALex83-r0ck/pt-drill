package de.ptdrill.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Locale;

public class Widget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, build(c));
    }

    static void refresh(Context c) {
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, Widget.class), build(c));
    }

    private static int part(double v, double max) {
        return max <= 0 ? 0 : (int) Math.min(1000, Math.round(1000 * v / max));
    }

    private static String num(double v, String f) {
        return String.format(Locale.GERMANY, f, v);
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        State s = State.load(c);
        JSONObject d = s.dayInfo();
        boolean fresh = s.fresh();
        String train = d.optString("train");
        v.setTextViewText(R.id.train, train.isEmpty() ? c.getString(R.string.app_name) : (fresh && s.o.optBoolean("done") ? "✓ " : "") + train);

        double kcal = fresh ? s.o.optDouble("kcal", 0) : 0, protein = fresh ? s.o.optDouble("protein", 0) : 0, water = fresh ? s.o.optDouble("water", 0) : 0;
        double pg = s.o.optDouble("proteinGoal", 0), wg = d.optDouble("water", 0);
        v.setTextViewText(R.id.kcal, num(kcal, "%,.0f kcal"));
        v.setTextViewText(R.id.protein, num(protein, "%.0f") + (pg > 0 ? num(pg, "/%.0f g") : " g"));
        v.setProgressBar(R.id.protein_bar, 1000, part(protein, pg), false);
        v.setTextViewText(R.id.water, num(water / 1000, "%.1f") + (wg > 0 ? num(wg / 1000, "/%.1f l") : " l"));
        v.setProgressBar(R.id.water_bar, 1000, part(water, wg), false);

        long now = System.currentTimeMillis();
        boolean on = s.fasting();
        v.setViewVisibility(R.id.fast, on ? View.VISIBLE : View.GONE);
        if (on) {
            v.setTextViewText(R.id.phase, s.current(now).title + (now < s.end ? " · bis " + State.time(s.end) : ""));
            v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() - (now - s.start), null, true);
            v.setProgressBar(R.id.fast_bar, 1000, part(now - s.start, s.end - s.start), false);
        } else v.setChronometer(R.id.clock, SystemClock.elapsedRealtime(), null, false);
        v.setOnClickPendingIntent(R.id.root, open(c, ""));
        v.setOnClickPendingIntent(R.id.fast, open(c, "fasten"));
        return v;
    }

    /** Öffnet die App, bei Bedarf auf einer bestimmten Seite. */
    static PendingIntent open(Context c, String page) {
        Intent i = new Intent(c, MainActivity.class).setAction("open." + page).putExtra("page", page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
