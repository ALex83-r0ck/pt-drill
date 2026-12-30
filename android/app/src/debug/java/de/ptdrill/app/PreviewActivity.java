package de.ptdrill.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/** Zeichnet das Widget in ein Fenster in der Größe von etwa 4 x 2 Feldern. */
public class PreviewActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        float d = getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(this), box = new FrameLayout(this);
        root.setBackgroundColor(0xFF6C7A89);
        root.setPadding(0, (int) (120 * d), 0, 0);
        box.addView(Widget.build(this).apply(this, box));
        root.addView(box, new FrameLayout.LayoutParams((int) (330 * d), ViewGroup.LayoutParams.WRAP_CONTENT, android.view.Gravity.CENTER_HORIZONTAL));
        setContentView(root);
    }
}
