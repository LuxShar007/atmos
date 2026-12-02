# Atmos — Secure Release Checklist

Every beta (`vX.Y.Z-rc.N`) and stable (`vX.Y.Z`) release must pass all automated gates and manual Windows verification before publication.

## 1. Automated CI Gates
1. Desktop frontend `typecheck`, `lint`, `test`, and `build` pass.
2. Website `typecheck`, `test`, and `build` pass.
3. Rust `fmt --check`, `clippy --all-targets -- -D warnings`, and `cargo test` pass for `src-tauri` and `installer/src-tauri`.
4. `npm audit --omit=dev` (root and `website/`) and Rust dependency vulnerability audit (`cargo audit`) pass.
5. Version consistency verified across tag and all 6 manifests (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `installer/package.json`, `installer/src-tauri/tauri.conf.json`, `installer/src-tauri/Cargo.toml`).
6. Authenticode signing (`SHA-256` + RFC 3161 timestamp) and `signtool verify /pa /v` + `WINDOWS_CODESIGN_SUBJECT` check pass on all PE binaries and `Atmos-Setup.exe`.
7. Tauri updater `.sig` and `latest.json` / `latest-beta.json` verification passes; channels remain isolated.
8. `SHA256SUMS.txt` matches final signed artifacts; SBOM and provenance attestation generated.

## 2. Manual Windows Clean-Environment Verification
Run on a clean Windows 10/11 x64 environment with **Windows Defender and SmartScreen enabled**:
- [ ] Download `Atmos-Setup.exe` and `SHA256SUMS.txt` from the draft release and verify `Get-FileHash -Algorithm SHA256`.
- [ ] Run `MpCmdRun.exe -Scan -ScanType 3 -File .\Atmos-Setup.exe` (Microsoft Defender scan) and record zero detections.
- [ ] Verify Authenticode signature & timestamp in PowerShell: `Get-AuthenticodeSignature .\Atmos-Setup.exe | Format-List` (`Status : Valid`, trusted timestamp present).
- [ ] Install Atmos to `%LOCALAPPDATA%\Atmos`, verify launch, media/audio/scene features, and confirm Defender/SmartScreen remain enabled.
- [ ] Uninstall via Windows Apps & Features (`Uninstall.exe --uninstall`) and verify clean removal.
- [ ] Test in-app update from the previous signed release to the new release.
- [ ] Manually publish the verified draft release in `LuxShar007/atmos-releases`.
