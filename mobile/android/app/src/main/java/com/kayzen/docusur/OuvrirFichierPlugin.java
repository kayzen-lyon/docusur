package com.kayzen.docusur;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/** Ouvre un document enregistré par DocuSûr dans l'application choisie par l'utilisateur. */
@CapacitorPlugin(name = "OuvrirFichier")
public class OuvrirFichierPlugin extends Plugin {

    @PluginMethod
    public void ouvrir(PluginCall call) {
        String adresse = call.getString("uri");
        String type = call.getString("type", "application/octet-stream");
        if (adresse == null) {
            call.reject("Document manquant");
            return;
        }
        try {
            File fichier = new File(Uri.parse(adresse).getPath());
            Uri partage = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", fichier);
            Intent intention = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(partage, type)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(intention);
            call.resolve();
        } catch (ActivityNotFoundException erreur) {
            call.reject("Aucune application ne peut ouvrir ce document", erreur);
        } catch (IllegalArgumentException | NullPointerException erreur) {
            call.reject("Document inaccessible", erreur);
        }
    }
}
