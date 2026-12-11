package dk.maidev.hellobroch;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Installiert App-Updates direkt vom eigenen Server (siehe app/src/update.ts)
        registerPlugin(InstallerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
