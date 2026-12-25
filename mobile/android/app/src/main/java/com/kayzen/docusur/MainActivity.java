package com.kayzen.docusur;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        oublierAncienCache();
        registerPlugin(OuvrirFichierPlugin.class);
        registerPlugin(FenetrePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Pas de voile gris derrière les boutons du système : la barre prend la couleur de l'écran.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        suivreRetour();
    }

    /** Touche ou geste Retour : revient à l'écran précédent, et ne quitte que depuis le premier. */
    private void suivreRetour() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView page = getBridge() == null ? null : getBridge().getWebView();
                if (page != null && page.canGoBack()) {
                    page.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    /**
     * Jusqu'à la 1.2, l'application gardait une copie d'elle-même dans le cache hors ligne du
     * site : après une mise à jour, cette copie afficherait l'ancienne version. Tout est déjà
     * dans l'APK, ce cache ne sert à rien.
     */
    private void oublierAncienCache() {
        effacer(new File(getApplicationInfo().dataDir, "app_webview/Default/Service Worker"));
    }

    private static void effacer(File element) {
        File[] contenu = element.listFiles();
        if (contenu != null) {
            for (File enfant : contenu) effacer(enfant);
        }
        element.delete();
    }
}
