package dk.maidev.hellobroch;

import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean dark;
    private int bg, nav;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Installiert App-Updates direkt vom eigenen Server (siehe app/src/update.ts)
        registerPlugin(InstallerPlugin.class);
        // Status- und Navigationsleiste folgen der Darstellung der App (siehe app/src/theme.ts)
        registerPlugin(ThemePlugin.class);
        super.onCreate(savedInstanceState);
        dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        bg = dark ? 0xFF0E1311 : 0xFFF5F6F1;   // --bg aus styles.css (dunkel wie Sport, hell und frisch)
        nav = dark ? 0xFF0E1311 : 0xFFFFFFFF;  // Farbe der App-Navigation unten
        systemBars();
    }

    /** Neue Farben aus der Oberfläche übernehmen (Einstellung „Darstellung“) */
    void applyBars(boolean dark, int bg, int nav) {
        this.dark = dark; this.bg = bg; this.nav = nav;
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(!dark);
        c.setAppearanceLightNavigationBars(!dark);
        View content = findViewById(android.R.id.content);
        ViewCompat.requestApplyInsets(content);
    }

    /**
     * Status- und Navigationsleiste in den Farben der App.
     * Ab Android 15 zeichnen Apps immer unter die Leisten: deshalb Abstand für Leisten und Tastatur selbst setzen,
     * damit nichts unter der Uhr oder der Navigationsleiste verschwindet.
     */
    private void systemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(0x00000000);
        getWindow().setNavigationBarColor(0x00000000);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(!dark);
        c.setAppearanceLightNavigationBars(!dark);
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            int bottom = Math.max(bars.bottom, ime.bottom);
            v.setPadding(bars.left, bars.top, bars.right, bottom);
            // oben Seitenfarbe (hinter der Uhr), unten Farbe der App-Navigation (hinter den Systemknöpfen)
            LayerDrawable layers = new LayerDrawable(new Drawable[] { new ColorDrawable(nav), new ColorDrawable(bg) });
            layers.setLayerInset(1, 0, 0, 0, bottom);
            v.setBackground(layers);
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
