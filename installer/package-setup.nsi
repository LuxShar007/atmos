!include "FileFunc.nsh"

Name "Atmos Setup"
OutFile "Atmos-Setup.exe"
Icon "src-tauri\icons\icon.ico"
RequestExecutionLevel user
ManifestDPIAware true
SilentInstall silent
SetCompressor /SOLID lzma
VIProductVersion "1.1.0.0"
VIAddVersionKey "ProductName" "Atmos Desktop Experience Engine"
VIAddVersionKey "CompanyName" "A5mos Studio"
VIAddVersionKey "FileDescription" "Atmos Installer"
VIAddVersionKey "FileVersion" "1.1.0.0"
VIAddVersionKey "ProductVersion" "1.1.0.0"

Section "RunAtmosSetup"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "src-tauri\target\release\atmos-setup.exe"
!ifdef INCLUDE_WEBVIEW2_LOADER
  File "src-tauri\target\release\WebView2Loader.dll"
!endif
  ExecWait '"$PLUGINSDIR\atmos-setup.exe"'
SectionEnd
