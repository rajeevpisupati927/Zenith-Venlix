package org.chandrapuri.swasthyasaathi;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import org.chandrapuri.swasthyasaathi.ai.SwasthyaAiPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OfflineVoicePlugin.class);
        registerPlugin(SwasthyaAiPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
