package de.ptdrill.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import java.util.Calendar;

/** Wecker und Mitteilungen zum laufenden Fasten. */
final class Fasting {
    private static final int RUNNING = 1, EVENT = 2;
    private static final long HOUR = 3600_000L;

    private Fasting() {}

    static NotificationManager notes(Context c) {
        return c.getSystemService(NotificationManager.class);
    }

    static void channels(Context c) {
        NotificationManager m = notes(c);
        m.createNotificationChannel(new NotificationChannel("laufend", "Laufendes Fasten", NotificationManager.IMPORTANCE_LOW));
        m.createNotificationChannel(new NotificationChannel("phase", "Neue Fastenphase", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel("leise", "Fasten nachts, ohne Ton", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel goal = new NotificationChannel("ziel", "Fastenziel erreicht (Weckton)", NotificationManager.IMPORTANCE_HIGH);
        goal.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        goal.enableVibration(true);
        goal.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 800});
        m.createNotificationChannel(goal);
    }

    /** Stellt den Wecker für die nächste Phase. Es ist immer nur einer aktiv, er stellt den folgenden selbst. */
    static void update(Context c) {
        State s = State.load(c);
        long now = System.currentTimeMillis();
        State.Phase n = s.fasting() ? s.next(now) : null;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        Intent i = new Intent(c, FastReceiver.class).setAction("phase");
        if (n != null) i.putExtra("at", n.at);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (n == null) am.cancel(p);
        else if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, n.at, p);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, n.at, p);

        if (!s.fasting()) notes(c).cancel(EVENT);
        if (!s.fasting() || !s.o.optBoolean("alarm") || now >= s.end) {
            notes(c).cancel(RUNNING);
            return;
        }
        notes(c).notify(RUNNING, base(c, "laufend").setContentTitle("Fasten bis " + State.time(s.end) + " Uhr").setContentText(s.current(now).title)
                .setWhen(s.start).setShowWhen(true).setUsesChronometer(true).setOngoing(true).setOnlyAlertOnce(true).build());
    }

    /** Der Wecker hat ausgelöst. Kommt er sehr verspätet, etwa nach ausgeschaltetem Handy, bleibt er still. */
    static void ring(Context c, long at) {
        State s = State.load(c);
        if (!s.fasting() || !s.o.optBoolean("alarm")) return;
        for (State.Phase p : s.phases) {
            if (p.at != at || !p.goal && at - s.start < 12 * HOUR) continue;
            int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            boolean quiet = h >= 22 || h < 7 || System.currentTimeMillis() - at > HOUR / 2;
            notes(c).notify(EVENT, base(c, quiet ? "leise" : p.goal ? "ziel" : "phase").setContentTitle(p.title).setContentText(p.text)
                    .setStyle(new Notification.BigTextStyle().bigText(p.text)).setCategory(p.goal ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER).setAutoCancel(true).build());
        }
    }

    private static Notification.Builder base(Context c, String channel) {
        return new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.green)).setContentIntent(Widget.open(c, "fasten"));
    }
}
