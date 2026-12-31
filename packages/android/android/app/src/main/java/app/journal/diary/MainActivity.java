package app.journal.diary;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import app.journal.diary.widgets.WidgetTap;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    // Whether the page shown is dark, null while it hasn't said.
    private Boolean darkPage;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Has to come before super.onCreate, which builds the bridge.
        registerPlugin(JournalShellPlugin.class);
        registerPlugin(NotificationSettingsPlugin.class);
        registerPlugin(CalendarEventsPlugin.class);
        registerPlugin(OpenEventPlugin.class);
        registerPlugin(WidgetsPlugin.class);
        // A widget's tap counts once: Android hands a start's intent over again.
        boolean fromRecents = (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (savedInstanceState != null || fromRecents) WidgetTap.forget(getIntent());
        super.onCreate(savedInstanceState);

        // Back goes to the page first, then the background. Never the WebView's
        // history: loading a page from before a reload drops unsaved text.
        // Capacitor core has no back handling of its own.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript("window.journalBack ? window.journalBack() === true : false", handled -> {
                    // Not finish(): text the server doesn't have yet lives in the page.
                    if (!"true".equals(handled)) moveTaskToBack(true);
                });
            }
        });

        // The error page follows the phone's theme, so each new page starts with
        // it. The journal then asks for its own.
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageStarted(WebView view) {
                matchSystemBars(null);
            }
        });
    }

    // Capacitor's SystemBars puts the phone's style back on every change.
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        matchSystemBars(darkPage);
    }

    // The bars' icons, for a dark or light page, or null for the phone's theme.
    void matchSystemBars(Boolean dark) {
        darkPage = dark;
        // Before Android 15 the page stops short of the bars, which keep the
        // app theme's colour: their icons stay with the phone.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;

        int nightMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean light = dark == null ? nightMode != Configuration.UI_MODE_NIGHT_YES : !dark;

        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(light);
        bars.setAppearanceLightNavigationBars(light);
    }
}
