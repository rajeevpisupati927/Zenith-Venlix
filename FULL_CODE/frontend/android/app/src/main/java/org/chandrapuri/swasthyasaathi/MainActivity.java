package org.chandrapuri.swasthyasaathi;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import org.chandrapuri.swasthyasaathi.ai.SwasthyaAiPlugin;

public class MainActivity extends BridgeActivity {
    private boolean lastImeVisible = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OfflineVoicePlugin.class);
        registerPlugin(SwasthyaAiPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#03045E"));
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), contentView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false);
                controller.setAppearanceLightNavigationBars(false);
            }

            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
                    && ime.bottom > bars.bottom;

                int bottomPadding = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottomPadding);

                if (imeVisible != lastImeVisible) {
                    lastImeVisible = imeVisible;
                    WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                    if (webView != null) {
                        final boolean open = imeVisible;
                        webView.post(() -> webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('swasthya:ime', { detail: { open: "
                                + open + " } }));",
                            null
                        ));
                    }
                }
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }
}
