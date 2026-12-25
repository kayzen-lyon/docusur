package com.kayzen.docusur;

import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Donne à la fenêtre, visible derrière les barres du système, la couleur de l'écran affiché. */
@CapacitorPlugin(name = "Fenetre")
public class FenetrePlugin extends Plugin {

    private Integer derniere;

    @PluginMethod
    public void fond(PluginCall call) {
        try {
            int couleur = Color.parseColor(call.getString("couleur", "#ffffff"));
            getActivity().runOnUiThread(() -> {
                derniere = couleur;
                getActivity().getWindow().getDecorView().setBackgroundColor(couleur);
                call.resolve();
            });
        } catch (IllegalArgumentException erreur) {
            call.reject("Couleur inconnue", erreur);
        }
    }

    /** À chaque rotation, Capacitor remet la couleur du thème d'Android : la nôtre passe après. */
    @Override
    protected void handleOnConfigurationChanged(Configuration configuration) {
        super.handleOnConfigurationChanged(configuration);
        if (derniere == null) return;
        View fenetre = getActivity().getWindow().getDecorView();
        fenetre.post(() -> fenetre.post(() -> fenetre.setBackgroundColor(derniere)));
    }
}
