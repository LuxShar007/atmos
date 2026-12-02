# Atmos Peach — Device Policy

## 1. Device Fingerprint
Atmos computes a privacy-minimizing one-way fingerprint in `src-tauri/src/licensing/mod.rs`:
- Reads Windows `MachineGuid` from `HKLM\SOFTWARE\Microsoft\Cryptography`.
- Hashes `"atmos-peach-v1:" + MachineGuid` with `SHA-256`.
- **Never** collects or transmits raw MAC addresses, motherboard serials, or raw `MachineGuid`.

## 2. Two-Device Limit & Transfer
- Each **Atmos Peach** license allows **up to 2 simultaneously activated Windows devices**.
- A 3rd activation attempt is rejected with a clear message until one existing slot is deactivated.
- Customers can deactivate a slot directly in **Atmos → Settings → License** or via the time-limited email-verified **Manage Devices** page (`/manage`), allowing clean transfers when reinstalling Windows or replacing a PC.
