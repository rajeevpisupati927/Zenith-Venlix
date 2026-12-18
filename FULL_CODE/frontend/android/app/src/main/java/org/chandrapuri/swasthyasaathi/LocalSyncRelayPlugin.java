package org.chandrapuri.swasthyasaathi;

import android.content.Context;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

/**
 * On-device persistent PHC Sync Relay used only when no remote/USB backend is attached
 * while device connectivity is active, preserving idempotent batch receipts in app storage.
 */
@CapacitorPlugin(name = "LocalSyncRelay")
public class LocalSyncRelayPlugin extends Plugin {
    private static final String ARCHIVE_FILE = "phc_sync_archive.jsonl";
    private final Object archiveLock = new Object();

    @PluginMethod
    public void syncBatch(PluginCall call) {
        final String ashaId = call.getString("asha_id", "");
        final JSArray ops = call.getArray("operations");
        if (ops == null) {
            call.reject("Missing operations array.", "INVALID_ARGUMENT");
            return;
        }

        final Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.", "UNAVAILABLE");
            return;
        }

        final String serverTime = Instant.now().toString();
        final JSArray receipts = new JSArray();
        int acceptedCount = 0;
        int duplicateCount = 0;
        int rejectedCount = 0;

        synchronized (archiveLock) {
            File archiveFile = new File(ctx.getFilesDir(), ARCHIVE_FILE);
            Set<String> seenIds = loadArchivedIds(archiveFile);

            try (BufferedWriter writer = new BufferedWriter(
                new OutputStreamWriter(new FileOutputStream(archiveFile, true), StandardCharsets.UTF_8)
            )) {
                for (int i = 0; i < ops.length(); i++) {
                    JSONObject op = ops.optJSONObject(i);
                    if (op == null) continue;
                    String opId = op.optString("operation_id", "").trim();
                    String opType = op.optString("operation_type", "").trim();
                    String entityKey = op.optString("entity_key", "").trim();
                    if (opId.isEmpty() || opType.isEmpty() || entityKey.isEmpty()) {
                        rejectedCount++;
                        JSObject rec = new JSObject();
                        rec.put("operation_id", opId);
                        rec.put("operation_type", opType);
                        rec.put("entity_key", entityKey);
                        rec.put("status", "rejected");
                        rec.put("detail", "Incomplete sync operation metadata.");
                        receipts.put(rec);
                        continue;
                    }

                    String shortAck = "LOCAL-ACK-" + opId.substring(0, Math.min(8, opId.length()));
                    if (seenIds.contains(opId)) {
                        duplicateCount++;
                        JSObject rec = new JSObject();
                        rec.put("operation_id", opId);
                        rec.put("operation_type", opType);
                        rec.put("entity_key", entityKey);
                        rec.put("status", "duplicate");
                        rec.put("server_ack_id", shortAck);
                        receipts.put(rec);
                        continue;
                    }

                    JSONObject entry = new JSONObject();
                    entry.put("operation_id", opId);
                    entry.put("operation_type", opType);
                    entry.put("entity_key", entityKey);
                    entry.put("asha_id", op.optString("asha_id", ashaId));
                    entry.put("created_at", op.optString("created_at", serverTime));
                    entry.put("archived_at", serverTime);
                    entry.put("payload", op.opt("payload"));
                    writer.write(entry.toString());
                    writer.newLine();

                    seenIds.add(opId);
                    acceptedCount++;
                    JSObject rec = new JSObject();
                    rec.put("operation_id", opId);
                    rec.put("operation_type", opType);
                    rec.put("entity_key", entityKey);
                    rec.put("status", "accepted");
                    rec.put("server_ack_id", shortAck);
                    receipts.put(rec);
                }
                writer.flush();
            } catch (Exception e) {
                call.reject("Local relay write failed: " + e.getMessage(), "IO_ERROR");
                return;
            }
        }

        JSObject out = new JSObject();
        out.put("server_time", serverTime);
        out.put("asha_id", ashaId);
        out.put("total_received", ops.length());
        out.put("accepted_count", acceptedCount);
        out.put("duplicate_count", duplicateCount);
        out.put("conflict_count", 0);
        out.put("rejected_count", rejectedCount);
        out.put("receipts", receipts);
        out.put("local_relay", true);
        call.resolve(out);
    }

    private static Set<String> loadArchivedIds(File archiveFile) {
        Set<String> ids = new HashSet<>();
        if (!archiveFile.exists()) return ids;
        try (BufferedReader reader = new BufferedReader(
            new InputStreamReader(new FileInputStream(archiveFile), StandardCharsets.UTF_8)
        )) {
            String line;
            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) continue;
                try {
                    JSONObject obj = new JSONObject(trimmed);
                    String id = obj.optString("operation_id", "").trim();
                    if (!id.isEmpty()) ids.add(id);
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }
        return ids;
    }
}
