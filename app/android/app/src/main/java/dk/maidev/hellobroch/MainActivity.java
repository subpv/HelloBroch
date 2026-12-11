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
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Installiert App-Updates direkt vom eigenen Server (siehe app/src/update.ts)
        registerPlugin(InstallerPlugin.class);
        super.onCreate(savedInstanceState);
        systemBars();
    }

    /**
     * Status- und Navigationsleiste in den Farben der App (hell/dunkel wie das Handy).
     * Ab Android 15 zeichnen Apps immer unter die Leisten: deshalb Abstand für Leisten und Tastatur selbst setzen,
     * damit nichts unter der Uhr oder der Navigationsleiste verschwindet.
     */
    private void systemBars() {
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int bg = dark ? 0xFF1A1714 : 0xFFFBF6EF;   // --bg aus styles.css
        int nav = dark ? 0xFF24201C : 0xFFFFFFFF;  // --surface (Navigationsleiste der App)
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
