package com.jlinfralab.mrbridge;

import android.content.ContentResolver;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.List;

/**
 * Hands photos from Android's share sheet to the meal scanner (#804). MainActivity queues them and
 * opens the scanner, which calls take() until it returns nothing. One photo per call, so several
 * large ones are never held in memory together.
 */
@CapacitorPlugin(name = "SharedPhoto")
public class SharedPhotoPlugin extends Plugin {

    private static final int MAX_BYTES = 25 * 1024 * 1024;

    /** A share that never reached the scanner (signed out, say) must not turn up in it days later. */
    private static final long KEEP_MS = 10 * 60 * 1000;

    private static final ArrayDeque<Uri> queue = new ArrayDeque<>();
    private static long queuedAt;

    static synchronized void queue(List<Uri> photos) {
        queue.clear();
        queue.addAll(photos);
        queuedAt = SystemClock.elapsedRealtime();
    }

    private static synchronized Uri next() {
        if (SystemClock.elapsedRealtime() - queuedAt > KEEP_MS) queue.clear();
        return queue.poll();
    }

    /** Resolves { data, type } with the photo as base64, or {} when there is none. */
    @PluginMethod
    public void take(PluginCall call) {
        Uri uri = next();
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) throw new IOException("no data");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[64 * 1024];
            for (int n; (n = in.read(buffer)) != -1; ) {
                out.write(buffer, 0, n);
                if (out.size() > MAX_BYTES) throw new IOException("too large");
            }
            JSObject photo = new JSObject();
            photo.put("type", resolver.getType(uri));
            photo.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            call.resolve(photo);
        } catch (IOException | SecurityException e) {
            call.reject("Couldn't read the shared photo", e);
        }
    }
}
