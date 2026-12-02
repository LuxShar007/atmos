# Atmos — Security Response & Reputation Verification

## 1. Reporting Vulnerabilities
Report security issues privately via GitHub Security Advisories on `LuxShar007/atmos` rather than public issues.

## 2. Website Reputation Checks
Before and after major releases, verify the website and download domain:
- **Google Safe Browsing:** Check site status at `https://transparencyreport.google.com/safe-browsing/search`.
- **Microsoft SmartScreen:** Verify no warning banners appear when downloading `Atmos-Setup.exe` in Microsoft Edge on a clean Windows VM.

## 3. Handling Defender / SmartScreen False Positives
If a legitimate signed Atmos binary triggers a detection or SmartScreen warning:
1. **Pause distribution immediately:** Mark the affected release as Draft/Pre-release or remove `latest.json` so auto-updates do not serve it.
2. **Verify integrity:** Confirm the distributed binary's SHA-256 hash, Authenticode signature, and GitHub Actions build provenance match the source commit.
3. **Never bypass or suppress:** Never disable Defender/SmartScreen, add exclusions, or obfuscate binaries.
4. **Submit for vendor review:** Submit the exact signed binary to Microsoft Security Intelligence (`https://www.microsoft.com/en-us/wdsi/filesubmission`) as a software developer false-positive submission.
5. **Resume only after clearance:** Re-verify on a clean Windows VM with updated Defender definitions before re-publishing.
