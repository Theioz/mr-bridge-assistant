package com.jlinfralab.mrbridge;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.core.content.IntentCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static final String SCANNER = "/meals?tab=scanner";

    /** Set by the app shortcuts in res/xml/shortcuts.xml. */
    private static final String EXTRA_PATH = "path";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedPhotoPlugin.class);
        super.onCreate(savedInstanceState);
        // A recreated activity gets its old intent again; only a fresh start should act on it.
        if (savedInstanceState == null) open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        open(intent);
    }

    /** Goes where a shortcut, a link or a shared photo points. A plain launch opens the dashboard. */
    private void open(Intent intent) {
        // Reopening from Recents repeats the intent that first started the app.
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;

        List<Uri> photos = sharedPhotos(intent);
        if (!photos.isEmpty()) {
            SharedPhotoPlugin.queue(photos);
            // Reloading an open scanner would lose its unsaved scans, so tell it instead.
            String current = getBridge().getWebView().getUrl();
            if (current != null && current.endsWith(SCANNER)) {
                getBridge().triggerWindowJSEvent("mrb:shared-photo");
            } else {
                load(SCANNER);
            }
            return;
        }

        Uri link = intent.getData();
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && link != null) {
            if (server().getHost().equals(link.getHost()) && link.getEncodedPath() != null) {
                String query = link.getEncodedQuery();
                load(link.getEncodedPath() + (query == null ? "" : "?" + query));
            }
            return;
        }

        String path = intent.getStringExtra(EXTRA_PATH);
        if (path != null) load(path);
    }

    private static List<Uri> sharedPhotos(Intent intent) {
        List<Uri> photos = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            photos.add(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class));
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            List<Uri> many = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (many != null) photos.addAll(many);
        }
        // Only other apps' shared content: a file:// address could name this app's own private files.
        photos.removeIf(uri -> uri == null || !"content".equals(uri.getScheme()));
        return photos;
    }

    private Uri server() {
        return Uri.parse(getBridge().getServerUrl());
    }

    /** Any app can start this activity, so only a path on the configured server is ever loaded. */
    private void load(String path) {
        if (!path.startsWith("/")) return;
        WebView web = getBridge().getWebView();
        web.loadUrl(server().getScheme() + "://" + server().getEncodedAuthority() + path);
    }

    // The WebView writes cookies to disk on its own schedule, and Capacitor only flushes when its
    // CapacitorCookies API is used, which the live site doesn't. A process killed before that
    // write (a low-memory kill, a crash, `am force-stop`) lost the Supabase session and reopened
    // on /login. Flush whenever the app leaves the foreground, the last moment Android guarantees.
    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
