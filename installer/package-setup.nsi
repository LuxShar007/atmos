!include "FileFunc.nsh"

Name "Atmos Setup"
OutFile "Atmos-Setup.exe"
Icon "src-tauri\icons\icon.ico"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma

Section "RunAtmosSetup"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "src-tauri\target\release\atmos-setup.exe"
  File "src-tauri\target\release\WebView2Loader.dll"
  ExecWait '"$PLUGINSDIR\atmos-setup.exe"'
SectionEnd
