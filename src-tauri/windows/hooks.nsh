; DocuSûr 1.0 (Electron) s'installait sous un autre identifiant : on le retire
; avant de poser la version Tauri, pour ne pas laisser deux DocuSûr.
; L'identifiant est celui qu'electron-builder calcule pour com.kayzen.docusur.
!define ANCIEN_ID "485bf70d-0cfa-5cb4-ad5a-b0aab41a1ac2"

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R8 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ANCIEN_ID}" "UninstallString"
  ReadRegStr $R9 HKCU "Software\${ANCIEN_ID}" "InstallLocation"
  ${If} $R8 != ""
  ${AndIf} $R9 != ""
    DetailPrint "Retrait de l'ancienne version…"
    ; Lancé tel quel, un désinstalleur NSIS se copie ailleurs et rend la main
    ; aussitôt : il effacerait ensuite le nouveau raccourci. On lance donc une
    ; copie avec « _?= », qui oblige à attendre la fin.
    InitPluginsDir
    FindFirst $R7 $R6 "$R9\Uninstall*.exe"
    ${If} $R6 != ""
      CopyFiles /SILENT "$R9\$R6" "$PLUGINSDIR\ancien.exe"
      ExecWait '"$PLUGINSDIR\ancien.exe" /S /currentuser _?=$R9'
    ${EndIf}
    FindClose $R7
    ; Vide à ce stade ; sans « /r », rien d'autre ne peut être effacé.
    RMDir "$R9"
  ${EndIf}
!macroend
