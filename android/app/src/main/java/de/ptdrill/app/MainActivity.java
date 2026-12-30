package de.ptdrill.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Zeigt PT Drill und gibt der Seite, was der Browser nicht kann. */
public class MainActivity extends Activity {
    private static final String BASE = BuildConfig.BASE;
    private static final int PICK = 1, SAVE = 2, NOTIFY = 3;

    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady, awake, loaded;
    private ValueCallback<Uri[]> picker;
    private String saveText, saveType;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Fasting.channels(this);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        tts = new TextToSpeech(this, r -> {
            if (r == TextToSpeech.SUCCESS) ttsReady = tts.setLanguage(Locale.GERMANY) >= TextToSpeech.LANG_AVAILABLE;
        });
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setBackgroundColor(getColor(R.color.bg));
        web.addJavascriptInterface(new Bridge(), "PTApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        web.loadUrl(BASE + page(getIntent()));
    }

    private static String page(Intent i) {
        String p = i.getStringExtra("page");
        return p == null || !p.matches("[a-z]+") ? "" : "#" + p;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String p = page(i);
        if (p.isEmpty()) return;
        // Lädt die Seite noch, ginge der Sprung verloren. Dann gleich mit der richtigen Seite laden
        if (loaded) js("location.hash='" + p + "'");
        else web.loadUrl(BASE + p);
    }

    private void js(String code) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(code, null);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        // Während einer Einheit läuft der Timer weiter, sonst spart die Pause Akku
        if (!awake) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        tts.shutdown();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK && picker != null) {
            picker.onReceiveValue(u == null ? null : new Uri[]{u});
            picker = null;
        }
        if (code == SAVE) {
            boolean ok = false;
            if (u != null && saveText != null) {
                try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) {
                    if (o != null) {
                        o.write(saveText.getBytes(StandardCharsets.UTF_8));
                        ok = true;
                    }
                } catch (IOException | RuntimeException ignored) {
                    // ok bleibt false, die Seite meldet dann keinen Erfolg
                }
            }
            // Kalenderdatei gleich öffnen, damit der Kalender die Termine übernimmt
            if (ok && "text/calendar".equals(saveType)) launch(new Intent(Intent.ACTION_VIEW).setDataAndType(u, saveType).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            saveText = null;
            js("ptSaved(" + ok + ")");
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (code == NOTIFY) js("ptNotify(" + Fasting.notes(this).areNotificationsEnabled() + ")");
    }

    private boolean launch(Intent i) {
        try {
            startActivity(i);
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }

    private final class Client extends WebViewClient {
        // Nur PT Drill selbst läuft in der App und sieht die Brücke, alles andere öffnet der Browser
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (r.getUrl().toString().startsWith(BASE)) return false;
            String s = r.getUrl().getScheme();
            if ("https".equals(s) || "http".equals(s)) launch(new Intent(Intent.ACTION_VIEW, r.getUrl()));
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            loaded = url != null && url.startsWith(BASE);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            v.loadData("<meta name=viewport content='width=device-width'><body style='font:18px sans-serif;background:#f3efe3;color:#2b3021;padding:32px'><h2>Keine Verbindung</h2><p>Beim ersten Start braucht PT Drill einmal Internet. Danach geht es auch offline.</p><p><a href='" + BASE + "'>Nochmal versuchen</a>", "text/html; charset=utf-8", null);
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            try {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
                return true;
            } catch (ActivityNotFoundException e) {
                picker = null;
                return false;
            }
        }
    }

    /** Aufrufe aus der Seite. Sie kommen nicht auf dem Haupt-Thread an. */
    private final class Bridge {
        @JavascriptInterface
        public void sync(String json) {
            if (json == null || json.length() > 100_000) return;
            State.prefs(MainActivity.this).edit().putString("json", json).commit();
            boolean dark = json.contains("\"dark\":true");
            runOnUiThread(() -> {
                Fasting.update(MainActivity.this);
                Widget.refresh(MainActivity.this);
                theme(dark);
            });
        }

        @JavascriptInterface
        public void say(String t) {
            if (ttsReady && t != null) tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "pt");
        }

        @JavascriptInterface
        public void awake(boolean on) {
            runOnUiThread(() -> {
                awake = on;
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public boolean canNotify() {
            return Fasting.notes(MainActivity.this).areNotificationsEnabled();
        }

        @JavascriptInterface
        public void askNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !canNotify()) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
                else js("ptNotify(" + canNotify() + ")");
            });
        }

        @JavascriptInterface
        public void save(String name, String type, String text) {
            runOnUiThread(() -> {
                saveText = text;
                saveType = type;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
                } catch (ActivityNotFoundException e) {
                    js("ptSaved(false)");
                }
            });
        }
    }

    private void theme(boolean dark) {
        int c = dark ? 0xFF0E110B : getColor(R.color.bg);
        getWindow().setStatusBarColor(c);
        getWindow().setNavigationBarColor(c);
        getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (web != null) web.setBackgroundColor(c);
    }
}
