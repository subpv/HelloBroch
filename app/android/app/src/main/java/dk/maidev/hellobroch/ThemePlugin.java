package dk.maidev.hellobroch;

import android.graphics.Color;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Die Oberfläche meldet ihre Darstellung (hell/dunkel), damit Status- und Navigationsleiste dazu passen. */
@CapacitorPlugin(name = "Theme")
public class ThemePlugin extends Plugin {
    @PluginMethod
    public void setBars(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", true));
        int bg, nav;
        try {
            bg = Color.parseColor(call.getString("bg", dark ? "#0d1016" : "#f7f8fa"));
            nav = Color.parseColor(call.getString("nav", dark ? "#0d1016" : "#ffffff"));
        } catch (IllegalArgumentException e) {
            call.reject("Ungültige Farbe");
            return;
        }
        if (getActivity() instanceof MainActivity) {
            MainActivity a = (MainActivity) getActivity();
            a.runOnUiThread(() -> a.applyBars(dark, bg, nav));
        }
        call.resolve();
    }
}
