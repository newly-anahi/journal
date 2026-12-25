package app.journal.diary;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Has to come before super.onCreate, which builds the bridge.
        registerPlugin(JournalShellPlugin.class);
        registerPlugin(NotificationSettingsPlugin.class);
        super.onCreate(savedInstanceState);

        // Back goes to the page first, then the WebView history, then the background.
        // Capacitor core has no back handling of its own.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript("window.journalBack ? window.journalBack() === true : false", handled -> {
                    if ("true".equals(handled)) return;

                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        // Not finish(): text the server doesn't have yet lives in the page.
                        moveTaskToBack(true);
                    }
                });
            }
        });
    }
}
