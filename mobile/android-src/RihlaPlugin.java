package fr.lepublicitaire.coursstudio;

import android.Manifest;
import android.app.DownloadManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Ce que la page web ne peut pas faire seule dans l'appli (côté page : public/native.js).
 * - Téléchargements : une WebView ignore les fichiers à télécharger. Ils sont confiés à Android, qui les range dans « Téléchargements ».
 * - awake({ on }) : garde l'écran allumé pendant l'enregistrement d'un cours, car Android coupe le micro d'une appli passée en arrière-plan.
 */
@CapacitorPlugin(name = "Rihla")
public class RihlaPlugin extends Plugin {

    private static final Pattern NAME = Pattern.compile("filename\\*=UTF-8''([^;]+)", Pattern.CASE_INSENSITIVE);

    private ActivityResultLauncher<String> askStorage;
    private Runnable afterStorage;

    @Override
    public void load() {
        askStorage = bridge.registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (granted && afterStorage != null) afterStorage.run();
            else say("Sans cette autorisation, le fichier ne peut pas être enregistré.");
            afterStorage = null;
        });
        bridge.getWebView().setDownloadListener((url, agent, disposition, type, size) -> {
            Runnable job = () -> download(url, agent, disposition, type);
            // avant Android 10, écrire dans « Téléchargements » demande une autorisation
            boolean allowed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ||
                ContextCompat.checkSelfPermission(getContext(), Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
            if (allowed) {
                job.run();
            } else {
                afterStorage = job;
                askStorage.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE);
            }
        });
    }

    private void download(String url, String agent, String disposition, String type) {
        try {
            String name = fileName(url, disposition, type);
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
                .setTitle(name)
                .setMimeType(type)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                .addRequestHeader("User-Agent", agent);
            // le téléchargement se fait hors de la page : il lui faut la session de l'utilisateur
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) request.addRequestHeader("Cookie", cookie);
            ((DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(request);
            say("Téléchargement lancé. Le fichier sera dans « Téléchargements ».");
        } catch (RuntimeException e) {
            Logger.error("Téléchargement refusé par Android", e);
            say("Téléchargement impossible : " + e.getMessage());
        }
    }

    /** URLUtil ne lit pas le nom avec accents (filename*) sur toutes les versions d'Android. */
    private static String fileName(String url, String disposition, String type) {
        Matcher m = NAME.matcher(disposition == null ? "" : disposition);
        return m.find() ? Uri.decode(m.group(1)).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ") : URLUtil.guessFileName(url, disposition, type);
    }

    private void say(String text) {
        getActivity().runOnUiThread(() -> Toast.makeText(getContext(), text, Toast.LENGTH_LONG).show());
    }

    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }
}
