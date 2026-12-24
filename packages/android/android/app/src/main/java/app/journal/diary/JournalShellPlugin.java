package app.journal.diary;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Switches Tailscale on for the web app (plugin methods) and for the local
 * error page, which has no bridge and uses journal-shell:// links.
 */
@CapacitorPlugin(name = "JournalShell")
public class JournalShellPlugin extends Plugin {

    private static final String TAILSCALE = "com.tailscale.ipn";
    private static final String CONNECT_ACTION = TAILSCALE + ".CONNECT_VPN";
    private static final String PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=" + TAILSCALE;
    private static final int REQUEST_TIMEOUT_MS = 2000;
    private static final long POLL_INTERVAL_MS = 2000;
    private static final long GIVE_UP_MS = 30000;

    // The running health poll. Read and written on the UI thread only.
    private Thread poll;

    @PluginMethod
    public void connectTailscale(PluginCall call) {
        askTailscaleToConnect();
        call.resolve();
    }

    @PluginMethod
    public void openTailscale(PluginCall call) {
        openTailscaleApp();
        call.resolve();
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!"journal-shell".equals(url.getScheme())) return null;

        String host = String.valueOf(url.getHost());
        switch (host) {
            case "connect-tailscale":
                askTailscaleToConnect();
                startPoll();
                break;
            case "open-tailscale":
                openTailscaleApp();
                break;
            case "retry":
                // A poll left running would reload the journal again, over anything typed since.
                stopPoll();
                loadJournal();
                break;
        }
        return true;
    }

    @Override
    protected void handleOnDestroy() {
        stopPoll();
    }

    // Newer Tailscale has a no-UI activity for this; older versions only the receiver.
    private void askTailscaleToConnect() {
        Intent activity = new Intent(CONNECT_ACTION)
            .setClassName(TAILSCALE, TAILSCALE + ".AutomationActivity")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(activity);
        } catch (ActivityNotFoundException | SecurityException e) {
            Intent broadcast = new Intent(CONNECT_ACTION).setClassName(TAILSCALE, TAILSCALE + ".IPNReceiver");
            getContext().sendBroadcast(broadcast);
        }
    }

    private void openTailscaleApp() {
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage(TAILSCALE);
        if (intent == null) {
            intent = new Intent(Intent.ACTION_VIEW, Uri.parse(PLAY_STORE_URL));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private void loadJournal() {
        getBridge().getWebView().loadUrl(getBridge().getAppUrl());
    }

    private void startPoll() {
        if (poll != null) return;

        poll = new Thread(this::waitForJournal);
        poll.start();
    }

    private void stopPoll() {
        if (poll == null) return;

        poll.interrupt();
        poll = null;
    }

    // Loads the journal once it answers, or after giving up, which brings the error page back.
    private void waitForJournal() {
        Thread self = Thread.currentThread();
        long deadline = SystemClock.elapsedRealtime() + GIVE_UP_MS;

        try {
            while (!isJournalUp() && SystemClock.elapsedRealtime() < deadline) {
                Thread.sleep(POLL_INTERVAL_MS);
            }
        } catch (InterruptedException e) {
            return;
        }

        getActivity().runOnUiThread(() -> {
            // Stopped while this was queued.
            if (poll != self) return;

            poll = null;
            loadJournal();
        });
    }

    private boolean isJournalUp() {
        Uri health = Uri.parse(getBridge().getAppUrl()).buildUpon().path("/api/health").clearQuery().fragment(null).build();

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(health.toString()).openConnection();
            connection.setConnectTimeout(REQUEST_TIMEOUT_MS);
            connection.setReadTimeout(REQUEST_TIMEOUT_MS);
            return connection.getResponseCode() == HttpURLConnection.HTTP_OK;
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
